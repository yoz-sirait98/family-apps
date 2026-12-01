import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import CycleDayPanel from '../components/CycleDayPanel.vue'
import {
  addDays,
  formatFullDate,
  getTodayIso,
  predictCycle
} from '../services/cycleService'
import type { CycleDayLog, CyclePeriod } from '@/modules/cycle/types/cycle'

const today = getTodayIso()
const SETTINGS = { cycleLengthDays: 28, periodLengthDays: 5 }

function makePeriod(overrides: Partial<CyclePeriod>): CyclePeriod {
  return {
    id: 'period-1',
    familyId: 'fam-1',
    memberId: 'member-1',
    startedOn: addDays(today, -20),
    endedOn: addDays(today, -16),
    notes: null,
    createdAt: `${addDays(today, -20)}T00:00:00Z`,
    updatedAt: `${addDays(today, -20)}T00:00:00Z`,
    ...overrides
  }
}

function makeLog(overrides: Partial<CycleDayLog>): CycleDayLog {
  return {
    id: 'log-1',
    familyId: 'fam-1',
    memberId: 'member-1',
    logDate: today,
    flow: null,
    painLevel: null,
    mood: null,
    notes: null,
    symptoms: [],
    createdAt: `${today}T00:00:00Z`,
    updatedAt: `${today}T00:00:00Z`,
    ...overrides
  }
}

function mountPanel(options: {
  selectedIso?: string
  periods?: CyclePeriod[]
  logs?: CycleDayLog[]
}) {
  const periods = options.periods ?? [makePeriod({})]
  const logs = options.logs ?? []
  const selectedIso = options.selectedIso ?? today
  const prediction = predictCycle(periods, SETTINGS, today)

  return mount(CycleDayPanel, {
    props: { selectedIso, periods, prediction, logs, saving: false }
  })
}

describe('CycleDayPanel', () => {
  it('menampilkan tanggal terpilih dan tombol mulai haid saat tanggal belum tercatat', async () => {
    const wrapper = mountPanel({})

    expect(wrapper.text()).toContain(formatFullDate(today))
    expect(wrapper.text()).toContain('Belum ada haid tercatat pada tanggal ini.')

    const startButton = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Catat haid mulai tanggal ini'))
    expect(startButton).toBeDefined()

    await startButton!.trigger('click')
    expect(wrapper.emitted('start-period')?.[0]).toEqual([today])
  })

  it('mengirim catatan gejala yang diisi lewat form', async () => {
    const wrapper = mountPanel({})

    const selects = wrapper.findAll('select')
    await selects[0]!.setValue('medium')
    await selects[1]!.setValue('calm')
    await wrapper.find('input[type="range"]').setValue('4')

    const crampCheckbox = wrapper
      .findAll('input[type="checkbox"]')
      .find((checkbox) => checkbox.element.closest('label')?.textContent?.includes('Kram perut'))
    expect(crampCheckbox).toBeDefined()
    await crampCheckbox!.setValue(true)

    await wrapper.find('textarea').setValue('Nyeri ringan di perut bawah')

    await wrapper.find('form').trigger('submit')

    const payload = wrapper.emitted('save-log')?.[0]?.[0]
    expect(payload).toMatchObject({
      logDate: today,
      flow: 'medium',
      painLevel: 4,
      mood: 'calm',
      notes: 'Nyeri ringan di perut bawah',
      symptoms: ['cramps']
    })
  })

  it('menolak submit saat form kosong dan menampilkan pesan validasi', async () => {
    const wrapper = mountPanel({})

    await wrapper.find('form').trigger('submit')

    expect(wrapper.emitted('save-log')).toBeUndefined()
    expect(wrapper.text()).toContain('Isi minimal satu catatan agar tersimpan.')
  })

  it('memuat catatan yang sudah ada dan menyediakan tombol hapus', async () => {
    const log = makeLog({ id: 'log-existing', flow: 'light', symptoms: ['cramps', 'headache'] })
    const wrapper = mountPanel({ logs: [log] })

    expect((wrapper.findAll('select')[0]!.element as HTMLSelectElement).value).toBe('light')

    const checked = wrapper.findAll('input[type="checkbox"]').filter(
      (checkbox) => (checkbox.element as HTMLInputElement).checked
    )
    expect(checked).toHaveLength(2)

    const deleteButton = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Hapus catatan tanggal ini'))
    expect(deleteButton).toBeDefined()

    await deleteButton!.trigger('click')
    expect(wrapper.emitted('delete-log')?.[0]).toEqual(['log-existing'])
  })

  it('menawarkan tombol selesai haid saat tanggal berada dalam periode yang belum ditutup', async () => {
    const openPeriod = makePeriod({ id: 'open-1', startedOn: addDays(today, -2), endedOn: null })
    const wrapper = mountPanel({ periods: [openPeriod] })

    expect(wrapper.text()).toContain('belum ditutup')

    const endButton = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Tandai haid selesai di tanggal ini'))
    expect(endButton).toBeDefined()

    await endButton!.trigger('click')
    expect(wrapper.emitted('end-period')?.[0]).toEqual(['open-1', today])
  })

  it('menonaktifkan pencatatan untuk tanggal mendatang', async () => {
    const futureIso = addDays(today, 3)
    const wrapper = mountPanel({ selectedIso: futureIso })

    expect(wrapper.text()).toContain('Tanggal mendatang hanya menampilkan perkiraan.')

    const startButton = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Catat haid mulai tanggal ini'))
    expect(startButton).toBeUndefined()

    const submit = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Simpan catatan'))
    expect(submit?.attributes('disabled')).toBeDefined()
    expect((wrapper.find('textarea').element as HTMLTextAreaElement).disabled).toBe(true)
  })
})
