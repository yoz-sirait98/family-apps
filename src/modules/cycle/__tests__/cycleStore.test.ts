import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { useCycleStore } from '@/modules/cycle/stores/cycle'
import { cycleRepository } from '@/modules/cycle/repositories/cycleRepository'
import { addDays, getTodayIso } from '@/modules/cycle/services/cycleService'
import type { CycleDayLog, CyclePeriod } from '@/modules/cycle/types/cycle'

vi.mock('@/modules/cycle/repositories/cycleRepository', () => ({
  cycleRepository: {
    getProfile: vi.fn(),
    saveProfile: vi.fn(),
    listPeriods: vi.fn(),
    createPeriod: vi.fn(),
    updatePeriod: vi.fn(),
    deletePeriod: vi.fn(),
    listDayLogs: vi.fn(),
    saveDayLog: vi.fn(),
    deleteDayLog: vi.fn()
  }
}))

const FAMILY_ID = '11111111-1111-1111-1111-111111111111'
const MEMBER_ID = '22222222-2222-2222-2222-222222222222'
const OTHER_MEMBER_ID = '33333333-3333-3333-3333-333333333333'

const today = getTodayIso()

function makePeriod(overrides: Partial<CyclePeriod>): CyclePeriod {
  return {
    id: 'period-1',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    startedOn: addDays(today, -30),
    endedOn: addDays(today, -26),
    notes: null,
    createdAt: `${addDays(today, -30)}T00:00:00Z`,
    updatedAt: `${addDays(today, -30)}T00:00:00Z`,
    ...overrides
  }
}

function makeLog(overrides: Partial<CycleDayLog>): CycleDayLog {
  return {
    id: 'log-1',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    logDate: addDays(today, -1),
    flow: 'medium',
    painLevel: 3,
    mood: 'neutral',
    notes: null,
    symptoms: ['cramps'],
    createdAt: `${addDays(today, -1)}T00:00:00Z`,
    updatedAt: `${addDays(today, -1)}T00:00:00Z`,
    ...overrides
  }
}

describe('useCycleStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()

    const household = useHouseholdStore()
    household.family = {
      id: FAMILY_ID,
      ownerUserId: 'user-1',
      name: 'Keluarga Uji',
      timezone: 'Asia/Jakarta',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    }
    household.members = [
      {
        id: MEMBER_ID,
        familyId: FAMILY_ID,
        displayName: 'Istri',
        relationship: 'istri',
        birthDate: null,
        avatarPath: null,
        isActive: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z'
      },
      {
        id: OTHER_MEMBER_ID,
        familyId: FAMILY_ID,
        displayName: 'Suami',
        relationship: 'suami',
        birthDate: null,
        avatarPath: null,
        isActive: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z'
      }
    ]
  })

  it('memuat profil, periode, dan catatan gejala untuk anggota pertama', async () => {
    vi.mocked(cycleRepository.getProfile).mockResolvedValue(null)
    vi.mocked(cycleRepository.listPeriods).mockResolvedValue([
      makePeriod({ startedOn: addDays(today, -30), endedOn: addDays(today, -26) }),
      makePeriod({ id: 'period-2', startedOn: addDays(today, -3), endedOn: addDays(today, -1) })
    ])
    vi.mocked(cycleRepository.listDayLogs).mockResolvedValue([makeLog({})])

    const store = useCycleStore()
    await store.loadForMember(MEMBER_ID)

    expect(store.loaded).toBe(true)
    expect(store.loading).toBe(false)
    expect(store.error).toBeNull()
    expect(store.memberId).toBe(MEMBER_ID)
    expect(store.memberName).toBe('Istri')
    expect(store.settings).toEqual({ cycleLengthDays: 28, periodLengthDays: 5 })
    expect(store.periods).toHaveLength(2)
    expect(store.dayLogs).toHaveLength(1)
    expect(store.prediction.hasData).toBe(true)
    expect(store.prediction.averageCycleLength).toBe(27)
  })

  it('memakai pengaturan tersimpan saat profil tersedia', async () => {
    vi.mocked(cycleRepository.getProfile).mockResolvedValue({
      id: 'profile-1',
      familyId: FAMILY_ID,
      memberId: MEMBER_ID,
      cycleLengthDays: 31,
      periodLengthDays: 6,
      notes: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    })
    vi.mocked(cycleRepository.listPeriods).mockResolvedValue([])
    vi.mocked(cycleRepository.listDayLogs).mockResolvedValue([])

    const store = useCycleStore()
    await store.loadForMember(MEMBER_ID)

    expect(store.settings).toEqual({ cycleLengthDays: 31, periodLengthDays: 6 })
    expect(store.hasProfile).toBe(true)
  })

  it('mencatat hari pertama haid dan menolak duplikat, rentang bertumpuk, serta tanggal mendatang', async () => {
    vi.mocked(cycleRepository.getProfile).mockResolvedValue(null)
    vi.mocked(cycleRepository.listPeriods).mockResolvedValue([
      makePeriod({ id: 'open-1', startedOn: addDays(today, -3), endedOn: null })
    ])
    vi.mocked(cycleRepository.listDayLogs).mockResolvedValue([])

    const store = useCycleStore()
    await store.loadForMember(MEMBER_ID)

    await expect(store.startPeriod(addDays(today, -3))).rejects.toThrow('sudah tercatat')
    await expect(store.startPeriod(today)).rejects.toThrow('masih berada dalam rentang')
    await expect(store.startPeriod(addDays(today, 1))).rejects.toThrow('mendatang')
    expect(cycleRepository.createPeriod).not.toHaveBeenCalled()
  })

  it('menyimpan periode baru lalu memperbarui perkiraan', async () => {
    vi.mocked(cycleRepository.getProfile).mockResolvedValue(null)
    vi.mocked(cycleRepository.listPeriods).mockResolvedValue([])
    vi.mocked(cycleRepository.listDayLogs).mockResolvedValue([])
    vi.mocked(cycleRepository.createPeriod).mockResolvedValue(
      makePeriod({ id: 'period-new', startedOn: today, endedOn: null })
    )

    const store = useCycleStore()
    await store.loadForMember(MEMBER_ID)
    expect(store.prediction.hasData).toBe(false)

    const created = await store.startPeriod(today)

    expect(created.id).toBe('period-new')
    expect(store.periods).toHaveLength(1)
    expect(store.prediction.hasData).toBe(true)
    expect(store.prediction.cycleDay).toBe(1)
    expect(cycleRepository.createPeriod).toHaveBeenCalledWith(FAMILY_ID, MEMBER_ID, {
      startedOn: today,
      endedOn: null,
      notes: null
    })
  })

  it('menutup periode yang sedang berjalan pada tanggal yang dipilih', async () => {
    const openPeriod = makePeriod({ id: 'open-1', startedOn: addDays(today, -5), endedOn: null })
    vi.mocked(cycleRepository.getProfile).mockResolvedValue(null)
    vi.mocked(cycleRepository.listPeriods).mockResolvedValue([openPeriod])
    vi.mocked(cycleRepository.listDayLogs).mockResolvedValue([])
    vi.mocked(cycleRepository.updatePeriod).mockResolvedValue({ ...openPeriod, endedOn: today })

    const store = useCycleStore()
    await store.loadForMember(MEMBER_ID)
    const updated = await store.endPeriod('open-1', today)

    expect(updated.endedOn).toBe(today)
    expect(store.periods[0]?.endedOn).toBe(today)
    expect(cycleRepository.updatePeriod).toHaveBeenCalledWith(FAMILY_ID, MEMBER_ID, 'open-1', {
      startedOn: addDays(today, -5),
      endedOn: today,
      notes: null
    })
  })

  it('menyimpan catatan gejala dan mengganti catatan pada tanggal yang sama', async () => {
    const existing = makeLog({ id: 'log-old', logDate: today })
    vi.mocked(cycleRepository.getProfile).mockResolvedValue(null)
    vi.mocked(cycleRepository.listPeriods).mockResolvedValue([])
    vi.mocked(cycleRepository.listDayLogs).mockResolvedValue([existing])
    vi.mocked(cycleRepository.saveDayLog).mockResolvedValue(
      makeLog({ id: 'log-new', logDate: today, symptoms: ['cramps', 'headache'] })
    )

    const store = useCycleStore()
    await store.loadForMember(MEMBER_ID)
    const saved = await store.saveDayLog({
      logDate: today,
      flow: 'heavy',
      painLevel: 6,
      mood: 'irritable',
      notes: 'Nyeri menjalar',
      symptoms: ['cramps', 'headache']
    })

    expect(saved.id).toBe('log-new')
    expect(store.dayLogs).toHaveLength(1)
    expect(store.dayLogs[0]?.id).toBe('log-new')
    expect(store.logForDate(today)?.symptoms).toEqual(['cramps', 'headache'])
  })

  it('menolak tingkat nyeri di luar 0-10 sebelum memanggil repository', async () => {
    vi.mocked(cycleRepository.getProfile).mockResolvedValue(null)
    vi.mocked(cycleRepository.listPeriods).mockResolvedValue([])
    vi.mocked(cycleRepository.listDayLogs).mockResolvedValue([])

    const store = useCycleStore()
    await store.loadForMember(MEMBER_ID)

    await expect(
      store.saveDayLog({
        logDate: today,
        flow: null,
        painLevel: 12,
        mood: null,
        notes: null,
        symptoms: []
      })
    ).rejects.toThrow('0 dan 10')
    expect(cycleRepository.saveDayLog).not.toHaveBeenCalled()
  })

  it('menghapus catatan gejala dan catatan haid dari state', async () => {
    const period = makePeriod({ id: 'period-1' })
    const log = makeLog({ id: 'log-1' })
    vi.mocked(cycleRepository.getProfile).mockResolvedValue(null)
    vi.mocked(cycleRepository.listPeriods).mockResolvedValue([period])
    vi.mocked(cycleRepository.listDayLogs).mockResolvedValue([log])
    vi.mocked(cycleRepository.deleteDayLog).mockResolvedValue(undefined)
    vi.mocked(cycleRepository.deletePeriod).mockResolvedValue(undefined)

    const store = useCycleStore()
    await store.loadForMember(MEMBER_ID)

    await store.deleteDayLog('log-1')
    expect(store.dayLogs).toHaveLength(0)

    await store.deletePeriod('period-1')
    expect(store.periods).toHaveLength(0)
    expect(cycleRepository.deletePeriod).toHaveBeenCalledWith(FAMILY_ID, MEMBER_ID, 'period-1')
  })

  it('berpindah anggota memuat ulang data untuk anggota yang dipilih', async () => {
    vi.mocked(cycleRepository.getProfile).mockResolvedValue(null)
    vi.mocked(cycleRepository.listPeriods).mockResolvedValue([])
    vi.mocked(cycleRepository.listDayLogs).mockResolvedValue([])

    const store = useCycleStore()
    await store.loadForMember(MEMBER_ID)
    await store.setMember(OTHER_MEMBER_ID)

    expect(store.memberId).toBe(OTHER_MEMBER_ID)
    expect(store.memberName).toBe('Suami')
    expect(cycleRepository.listPeriods).toHaveBeenLastCalledWith(FAMILY_ID, OTHER_MEMBER_ID)
  })

  it('menyimpan pengaturan profil dan memakai nilai barunya', async () => {
    vi.mocked(cycleRepository.getProfile).mockResolvedValue(null)
    vi.mocked(cycleRepository.listPeriods).mockResolvedValue([])
    vi.mocked(cycleRepository.listDayLogs).mockResolvedValue([])
    vi.mocked(cycleRepository.saveProfile).mockResolvedValue({
      id: 'profile-1',
      familyId: FAMILY_ID,
      memberId: MEMBER_ID,
      cycleLengthDays: 30,
      periodLengthDays: 4,
      notes: 'Siklus sering bergeser',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    })

    const store = useCycleStore()
    await store.loadForMember(MEMBER_ID)
    await store.saveProfile({ cycleLengthDays: 30, periodLengthDays: 4, notes: 'Siklus sering bergeser' })

    expect(store.settings).toEqual({ cycleLengthDays: 30, periodLengthDays: 4 })
    expect(store.profile?.notes).toBe('Siklus sering bergeser')
  })

  it('menyimpan pesan error yang jelas saat pemuatan gagal', async () => {
    vi.mocked(cycleRepository.getProfile).mockRejectedValue(new Error('Jaringan terputus'))
    vi.mocked(cycleRepository.listPeriods).mockResolvedValue([])
    vi.mocked(cycleRepository.listDayLogs).mockResolvedValue([])

    const store = useCycleStore()
    await store.loadForMember(MEMBER_ID)

    expect(store.loaded).toBe(false)
    expect(store.error).toBe('Jaringan terputus')
  })
})
