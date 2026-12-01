import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { cycleRepository } from '@/modules/cycle/repositories/cycleRepository'
import {
  findOverlappingPeriod,
  getTodayIso,
  predictCycle,
  sortPeriodsByStart,
  validatePeriodRange
} from '@/modules/cycle/services/cycleService'
import {
  DEFAULT_CYCLE_LENGTH_DAYS,
  DEFAULT_PERIOD_LENGTH_DAYS,
  type CycleDayLog,
  type CyclePeriod,
  type CycleProfile,
  type CycleProfileSettings,
  type SaveCycleDayLogInput,
  type SaveCyclePeriodInput
} from '@/modules/cycle/types/cycle'

function toErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

export const useCycleStore = defineStore('cycle', () => {
  const selectedMemberId = ref<string | null>(null)
  const profile = ref<CycleProfile | null>(null)
  const periods = ref<CyclePeriod[]>([])
  const dayLogs = ref<CycleDayLog[]>([])
  const todayIso = ref(getTodayIso())
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<string | null>(null)
  const saving = ref(false)

  let loadToken = 0

  const memberId = computed(() => {
    const household = useHouseholdStore()
    return selectedMemberId.value ?? household.activeMembers[0]?.id ?? null
  })

  const memberName = computed(() => {
    const household = useHouseholdStore()
    return household.activeMembers.find((member) => member.id === memberId.value)?.displayName ?? ''
  })

  const settings = computed<CycleProfileSettings>(() => ({
    cycleLengthDays: profile.value?.cycleLengthDays ?? DEFAULT_CYCLE_LENGTH_DAYS,
    periodLengthDays: profile.value?.periodLengthDays ?? DEFAULT_PERIOD_LENGTH_DAYS
  }))

  const prediction = computed(() => predictCycle(periods.value, settings.value, todayIso.value))

  const periodsNewestFirst = computed(() =>
    [...periods.value].sort((a, b) => b.startedOn.localeCompare(a.startedOn))
  )

  const logsNewestFirst = computed(() =>
    [...dayLogs.value].sort((a, b) => b.logDate.localeCompare(a.logDate))
  )

  const hasProfile = computed(() => profile.value !== null)

  function requireIds(): { familyId: string; memberId: string } {
    const household = useHouseholdStore()
    const familyId = household.family?.id
    const currentMemberId = memberId.value
    if (!familyId) {
      throw new Error('Data keluarga belum siap. Muat ulang halaman terlebih dahulu.')
    }
    if (!currentMemberId) {
      throw new Error('Pilih anggota keluarga terlebih dahulu di halaman Pengaturan keluarga.')
    }
    return { familyId, memberId: currentMemberId }
  }

  async function loadForMember(targetMemberId: string): Promise<void> {
    const household = useHouseholdStore()
    const familyId = household.family?.id
    if (!familyId) {
      error.value = 'Data keluarga belum siap. Muat ulang halaman terlebih dahulu.'
      return
    }

    const token = ++loadToken
    loading.value = true
    error.value = null
    try {
      const [fetchedProfile, fetchedPeriods, fetchedLogs] = await Promise.all([
        cycleRepository.getProfile(familyId, targetMemberId),
        cycleRepository.listPeriods(familyId, targetMemberId),
        cycleRepository.listDayLogs(familyId, targetMemberId)
      ])
      if (token !== loadToken) return
      profile.value = fetchedProfile
      periods.value = fetchedPeriods
      dayLogs.value = fetchedLogs
      loaded.value = true
    } catch (err) {
      if (token !== loadToken) return
      error.value = toErrorMessage(err, 'Gagal memuat data siklus.')
      loaded.value = false
    } finally {
      if (token === loadToken) loading.value = false
    }
  }

  function refreshToday(): void {
    todayIso.value = getTodayIso()
  }

  async function ensureLoaded(): Promise<void> {
    refreshToday()
    if (!loaded.value && !loading.value && memberId.value) {
      await loadForMember(memberId.value)
    }
  }

  async function setMember(targetMemberId: string): Promise<void> {
    if (memberId.value === targetMemberId && loaded.value) return
    selectedMemberId.value = targetMemberId
    profile.value = null
    periods.value = []
    dayLogs.value = []
    loaded.value = false
    error.value = null
    await loadForMember(targetMemberId)
  }

  async function saveProfile(input: CycleProfileSettings & { notes: string | null }): Promise<void> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      profile.value = await cycleRepository.saveProfile(familyId, currentMemberId, input)
    } finally {
      saving.value = false
    }
  }

  async function startPeriod(dateIso: string): Promise<CyclePeriod> {
    const { familyId, memberId: currentMemberId } = requireIds()
    const rangeError = validatePeriodRange(dateIso, null)
    if (rangeError) throw new Error(rangeError)
    if (dateIso > getTodayIso()) {
      throw new Error('Hari pertama haid tidak boleh dicatat di tanggal mendatang.')
    }

    const duplicate = periods.value.find((period) => period.startedOn === dateIso)
    if (duplicate) {
      throw new Error('Hari pertama haid pada tanggal itu sudah tercatat.')
    }

    const overlap = findOverlappingPeriod(periods.value, { startedOn: dateIso, endedOn: null })
    if (overlap) {
      throw new Error(
        `Tanggal itu masih berada dalam rentang haid yang tercatat mulai ${overlap.startedOn}. Tutup atau ubah catatan tersebut lebih dulu.`
      )
    }

    saving.value = true
    try {
      const created = await cycleRepository.createPeriod(familyId, currentMemberId, {
        startedOn: dateIso,
        endedOn: null,
        notes: null
      })
      periods.value = sortPeriodsByStart([...periods.value, created])
      return created
    } finally {
      saving.value = false
    }
  }

  async function updatePeriod(periodId: string, input: SaveCyclePeriodInput): Promise<CyclePeriod> {
    const { familyId, memberId: currentMemberId } = requireIds()
    const rangeError = validatePeriodRange(input.startedOn, input.endedOn)
    if (rangeError) throw new Error(rangeError)

    const today = getTodayIso()
    if (input.startedOn > today) {
      throw new Error('Tanggal mulai haid tidak boleh di masa mendatang.')
    }
    if (input.endedOn !== null && input.endedOn > today) {
      throw new Error('Tanggal selesai haid tidak boleh di masa mendatang.')
    }

    const overlap = findOverlappingPeriod(periods.value, input, periodId)
    if (overlap) {
      throw new Error(
        `Rentang ini bertumpuk dengan catatan haid mulai ${overlap.startedOn}. Periksa kembali tanggalnya.`
      )
    }

    saving.value = true
    try {
      const updated = await cycleRepository.updatePeriod(familyId, currentMemberId, periodId, input)
      periods.value = periods.value.map((period) => (period.id === periodId ? updated : period))
      return updated
    } finally {
      saving.value = false
    }
  }

  async function endPeriod(periodId: string, dateIso: string): Promise<CyclePeriod> {
    const period = periods.value.find((item) => item.id === periodId)
    if (!period) throw new Error('Catatan haid tidak ditemukan.')
    return updatePeriod(periodId, {
      startedOn: period.startedOn,
      endedOn: dateIso,
      notes: period.notes
    })
  }

  async function deletePeriod(periodId: string): Promise<void> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      await cycleRepository.deletePeriod(familyId, currentMemberId, periodId)
      periods.value = periods.value.filter((period) => period.id !== periodId)
    } finally {
      saving.value = false
    }
  }

  async function saveDayLog(input: SaveCycleDayLogInput): Promise<CycleDayLog> {
    const { familyId, memberId: currentMemberId } = requireIds()
    if (input.painLevel !== null && (input.painLevel < 0 || input.painLevel > 10)) {
      throw new Error('Tingkat nyeri harus berada di antara 0 dan 10.')
    }

    saving.value = true
    try {
      const saved = await cycleRepository.saveDayLog(familyId, currentMemberId, input)
      dayLogs.value = [saved, ...dayLogs.value.filter((log) => log.logDate !== saved.logDate)]
      return saved
    } finally {
      saving.value = false
    }
  }

  async function deleteDayLog(logId: string): Promise<void> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      await cycleRepository.deleteDayLog(familyId, currentMemberId, logId)
      dayLogs.value = dayLogs.value.filter((log) => log.id !== logId)
    } finally {
      saving.value = false
    }
  }

  function logForDate(dateIso: string): CycleDayLog | null {
    return dayLogs.value.find((log) => log.logDate === dateIso) ?? null
  }

  function reset(): void {
    loadToken += 1
    selectedMemberId.value = null
    profile.value = null
    periods.value = []
    dayLogs.value = []
    todayIso.value = getTodayIso()
    loading.value = false
    loaded.value = false
    error.value = null
    saving.value = false
  }

  return {
    selectedMemberId,
    profile,
    periods,
    dayLogs,
    todayIso,
    loading,
    loaded,
    error,
    saving,
    memberId,
    memberName,
    settings,
    prediction,
    periodsNewestFirst,
    logsNewestFirst,
    hasProfile,
    refreshToday,
    loadForMember,
    ensureLoaded,
    setMember,
    saveProfile,
    startPeriod,
    updatePeriod,
    endPeriod,
    deletePeriod,
    saveDayLog,
    deleteDayLog,
    logForDate,
    reset
  }
})
