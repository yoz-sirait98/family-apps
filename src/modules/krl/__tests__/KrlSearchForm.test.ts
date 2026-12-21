import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import KrlSearchForm from '../components/KrlSearchForm.vue'
import type { KrlSearchFormInitial } from '@/modules/krl/types/krl'
import { fixtureIndex, MONDAY } from './fixtures'

function mountForm(initial?: KrlSearchFormInitial) {
  return mount(KrlSearchForm, {
    props: {
      index: fixtureIndex,
      todayIso: MONDAY,
      ...(initial ? { initial } : {})
    }
  })
}

describe('KrlSearchForm', () => {
  it('menolak form kosong dan menampilkan pesan untuk kedua stasiun', async () => {
    const wrapper = mountForm()

    await wrapper.find('form').trigger('submit')

    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.text()).toContain('Stasiun asal wajib diisi.')
    expect(wrapper.text()).toContain('Stasiun tujuan wajib diisi.')
  })

  it('menolak stasiun yang tidak dikenali', async () => {
    const wrapper = mountForm()
    await wrapper.find('input[placeholder*="Manggarai"]').setValue('Zzz')
    await wrapper.find('input[placeholder*="Bogor"]').setValue('Yyy')

    await wrapper.find('form').trigger('submit')

    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.text()).toContain('Stasiun asal tidak dikenali')
    expect(wrapper.text()).toContain('Stasiun tujuan tidak dikenali')
  })

  it('menolak stasiun tujuan yang sama dengan stasiun asal', async () => {
    const wrapper = mountForm()
    await wrapper.find('input[placeholder*="Manggarai"]').setValue('Alfa')
    await wrapper.find('input[placeholder*="Bogor"]').setValue('AA')

    await wrapper.find('form').trigger('submit')

    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.text()).toContain('Stasiun tujuan harus berbeda dari stasiun asal.')
  })

  it('menolak tanggal sebelum hari ini', async () => {
    const wrapper = mountForm()
    await wrapper.find('input[placeholder*="Manggarai"]').setValue('Alfa (AA)')
    await wrapper.find('input[placeholder*="Bogor"]').setValue('Charlie (CC)')
    await wrapper.find('input[type="date"]').setValue('2026-12-20')

    await wrapper.find('form').trigger('submit')

    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.text()).toContain('Tanggal tidak boleh sebelum hari ini.')
  })

  it('mengirim payload setelah label stasiun dan kode terbaca', async () => {
    const wrapper = mountForm()
    await wrapper.find('input[placeholder*="Manggarai"]').setValue('Alfa (AA)')
    await wrapper.find('input[placeholder*="Bogor"]').setValue('Charlie')
    await wrapper.find('input[type="date"]').setValue('2026-12-22')
    await wrapper.find('input[type="time"]').setValue('07:30')

    await wrapper.find('form').trigger('submit')

    expect(wrapper.emitted('submit')).toHaveLength(1)
    expect(wrapper.emitted('submit')?.[0]?.[0]).toEqual({
      originStationId: 'AA',
      destinationStationId: 'CC',
      dateIso: '2026-12-22',
      afterSec: 27000
    })
  })

  it('menukar stasiun asal dan tujuan lewat tombol Tukar arah', async () => {
    const wrapper = mountForm({
      originQuery: 'Alfa (AA)',
      destinationQuery: 'Charlie (CC)',
      dateIso: MONDAY,
      timeText: '07:00'
    })
    const originInput = wrapper.find('input[placeholder*="Manggarai"]')
    const destinationInput = wrapper.find('input[placeholder*="Bogor"]')

    const swapButton = wrapper.findAll('button').find((button) => button.text().includes('Tukar arah'))
    expect(swapButton).toBeDefined()
    await swapButton?.trigger('click')

    expect((originInput.element as HTMLInputElement).value).toBe('Charlie (CC)')
    expect((destinationInput.element as HTMLInputElement).value).toBe('Alfa (AA)')
  })

  it('mengisi nilai awal dan menyediakan saran stasiun di datalist', () => {
    const wrapper = mountForm({
      originQuery: 'Alfa (AA)',
      destinationQuery: 'Charlie (CC)',
      dateIso: MONDAY,
      timeText: '07:00'
    })

    expect((wrapper.find('input[placeholder*="Manggarai"]').element as HTMLInputElement).value).toBe('Alfa (AA)')
    expect((wrapper.find('input[type="date"]').element as HTMLInputElement).value).toBe(MONDAY)
    expect((wrapper.find('input[type="time"]').element as HTMLInputElement).value).toBe('07:00')

    const options = wrapper.findAll('datalist option')
    expect(options).toHaveLength(5)
    expect(options.map((option) => option.attributes('value'))).toContain('Charlie (CC)')
  })
})
