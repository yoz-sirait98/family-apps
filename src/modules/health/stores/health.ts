import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { healthRepository } from '@/modules/health/repositories/healthRepository'
import {
  buildHealthAlerts,
  getActiveMedications,
  getAgeLabel,
  getLatestMeasurement,
  getUpcomingFollowUps,
  getUpcomingVaccinations,
  sortMeasurementsNewestFirst
} from '@/modules/health/services/healthService'
import type {
  HealthMeasurement,
  HealthMeasurementInput,
  HealthMedication,
  HealthMedicationInput,
  HealthProfile,
  HealthProfileInput,
  HealthVaccination,
  HealthVaccinationInput,
  HealthVisit,
  HealthVisitInput
} from '@/modules/health/types/health'
import { getTodayIso } from '@/utils/date'

function toErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

export const useHealthStore = defineStore('health', () => {
  const selectedMemberId = ref<string | null>(null)
  const profile = ref<HealthProfile | null>(null)
  const vaccinations = ref<HealthVaccination[]>([])
  const medications = ref<HealthMedication[]>([])
  const measurements = ref<HealthMeasurement[]>([])
  const visits = ref<HealthVisit[]>([])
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

  const memberBirthDate = computed(() => {
    const household = useHouseholdStore()
    return household.activeMembers.find((member) => member.id === memberId.value)?.birthDate ?? null
  })

  const memberAgeLabel = computed(() => getAgeLabel(memberBirthDate.value, todayIso.value))
  const hasProfile = computed(() => profile.value !== null)

  const activeMedications = computed(() =>
    getActiveMedications(medications.value, todayIso.value)
  )
  const latestMeasurement = computed(() => getLatestMeasurement(measurements.value))
  const alerts = computed(() =>
    buildHealthAlerts(vaccinations.value, visits.value, todayIso.value)
  )
  const upcomingVaccinations = computed(() =>
    getUpcomingVaccinations(vaccinations.value, todayIso.value)
  )
  const upcomingFollowUps = computed(() => getUpcomingFollowUps(visits.value, todayIso.value))

  const vaccinationsSorted = computed(() =>
    [...vaccinations.value].sort((a, b) => {
      const aDue = a.nextDueOn ?? ''
      const bDue = b.nextDueOn ?? ''
      if (aDue && bDue && aDue !== bDue) return aDue.localeCompare(bDue)
      if (aDue && !bDue) return -1
      if (!aDue && bDue) return 1
      return (b.administeredOn ?? '').localeCompare(a.administeredOn ?? '')
    })
  )

  const medicationsSorted = computed(() =>
    [...medications.value].sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
      return (b.startedOn ?? '').localeCompare(a.startedOn ?? '')
    })
  )

  const measurementsSorted = computed(() => sortMeasurementsNewestFirst(measurements.value))

  const visitsSorted = computed(() =>
    [...visits.value].sort((a, b) => b.visitedOn.localeCompare(a.visitedOn))
  )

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
      const [fetchedProfile, fetchedVaccinations, fetchedMedications, fetchedMeasurements, fetchedVisits] =
        await Promise.all([
          healthRepository.getProfile(familyId, targetMemberId),
          healthRepository.listVaccinations(familyId, targetMemberId),
          healthRepository.listMedications(familyId, targetMemberId),
          healthRepository.listMeasurements(familyId, targetMemberId),
          healthRepository.listVisits(familyId, targetMemberId)
        ])
      if (token !== loadToken) return
      profile.value = fetchedProfile
      vaccinations.value = fetchedVaccinations
      medications.value = fetchedMedications
      measurements.value = fetchedMeasurements
      visits.value = fetchedVisits
      loaded.value = true
    } catch (err) {
      if (token !== loadToken) return
      error.value = toErrorMessage(err, 'Gagal memuat catatan kesehatan.')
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
    vaccinations.value = []
    medications.value = []
    measurements.value = []
    visits.value = []
    loaded.value = false
    error.value = null
    await loadForMember(targetMemberId)
  }

  async function saveProfile(input: HealthProfileInput): Promise<void> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      profile.value = await healthRepository.saveProfile(familyId, currentMemberId, input)
    } finally {
      saving.value = false
    }
  }

  async function addVaccination(input: HealthVaccinationInput): Promise<HealthVaccination> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      const created = await healthRepository.createVaccination(familyId, currentMemberId, input)
      vaccinations.value = [...vaccinations.value, created]
      return created
    } finally {
      saving.value = false
    }
  }

  async function updateVaccination(
    id: string,
    input: HealthVaccinationInput
  ): Promise<HealthVaccination> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      const updated = await healthRepository.updateVaccination(
        familyId,
        currentMemberId,
        id,
        input
      )
      vaccinations.value = vaccinations.value.map((item) => (item.id === id ? updated : item))
      return updated
    } finally {
      saving.value = false
    }
  }

  async function deleteVaccination(id: string): Promise<void> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      await healthRepository.deleteVaccination(familyId, currentMemberId, id)
      vaccinations.value = vaccinations.value.filter((item) => item.id !== id)
    } finally {
      saving.value = false
    }
  }

  async function addMedication(input: HealthMedicationInput): Promise<HealthMedication> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      const created = await healthRepository.createMedication(familyId, currentMemberId, input)
      medications.value = [...medications.value, created]
      return created
    } finally {
      saving.value = false
    }
  }

  async function updateMedication(
    id: string,
    input: HealthMedicationInput
  ): Promise<HealthMedication> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      const updated = await healthRepository.updateMedication(
        familyId,
        currentMemberId,
        id,
        input
      )
      medications.value = medications.value.map((item) => (item.id === id ? updated : item))
      return updated
    } finally {
      saving.value = false
    }
  }

  async function stopMedication(id: string): Promise<HealthMedication> {
    const existing = medications.value.find((item) => item.id === id)
    if (!existing) throw new Error('Catatan obat tidak ditemukan.')
    const today = todayIso.value
    return updateMedication(id, {
      name: existing.name,
      dose: existing.dose,
      frequency: existing.frequency,
      purpose: existing.purpose,
      startedOn: existing.startedOn,
      endedOn: existing.endedOn && existing.endedOn < today ? existing.endedOn : today,
      isActive: false,
      notes: existing.notes
    })
  }

  async function deleteMedication(id: string): Promise<void> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      await healthRepository.deleteMedication(familyId, currentMemberId, id)
      medications.value = medications.value.filter((item) => item.id !== id)
    } finally {
      saving.value = false
    }
  }

  async function addMeasurement(input: HealthMeasurementInput): Promise<HealthMeasurement> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      const created = await healthRepository.createMeasurement(familyId, currentMemberId, input)
      measurements.value = [...measurements.value, created]
      return created
    } finally {
      saving.value = false
    }
  }

  async function updateMeasurement(
    id: string,
    input: HealthMeasurementInput
  ): Promise<HealthMeasurement> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      const updated = await healthRepository.updateMeasurement(
        familyId,
        currentMemberId,
        id,
        input
      )
      measurements.value = measurements.value.map((item) => (item.id === id ? updated : item))
      return updated
    } finally {
      saving.value = false
    }
  }

  async function deleteMeasurement(id: string): Promise<void> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      await healthRepository.deleteMeasurement(familyId, currentMemberId, id)
      measurements.value = measurements.value.filter((item) => item.id !== id)
    } finally {
      saving.value = false
    }
  }

  async function addVisit(input: HealthVisitInput): Promise<HealthVisit> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      const created = await healthRepository.createVisit(familyId, currentMemberId, input)
      visits.value = [...visits.value, created]
      return created
    } finally {
      saving.value = false
    }
  }

  async function updateVisit(id: string, input: HealthVisitInput): Promise<HealthVisit> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      const updated = await healthRepository.updateVisit(familyId, currentMemberId, id, input)
      visits.value = visits.value.map((item) => (item.id === id ? updated : item))
      return updated
    } finally {
      saving.value = false
    }
  }

  async function deleteVisit(id: string): Promise<void> {
    const { familyId, memberId: currentMemberId } = requireIds()
    saving.value = true
    try {
      await healthRepository.deleteVisit(familyId, currentMemberId, id)
      visits.value = visits.value.filter((item) => item.id !== id)
    } finally {
      saving.value = false
    }
  }

  function reset(): void {
    loadToken += 1
    selectedMemberId.value = null
    profile.value = null
    vaccinations.value = []
    medications.value = []
    measurements.value = []
    visits.value = []
    todayIso.value = getTodayIso()
    loading.value = false
    loaded.value = false
    error.value = null
    saving.value = false
  }

  return {
    selectedMemberId,
    profile,
    vaccinations,
    medications,
    measurements,
    visits,
    todayIso,
    loading,
    loaded,
    error,
    saving,
    memberId,
    memberName,
    memberBirthDate,
    memberAgeLabel,
    hasProfile,
    activeMedications,
    latestMeasurement,
    alerts,
    upcomingVaccinations,
    upcomingFollowUps,
    vaccinationsSorted,
    medicationsSorted,
    measurementsSorted,
    visitsSorted,
    loadForMember,
    refreshToday,
    ensureLoaded,
    setMember,
    saveProfile,
    addVaccination,
    updateVaccination,
    deleteVaccination,
    addMedication,
    updateMedication,
    stopMedication,
    deleteMedication,
    addMeasurement,
    updateMeasurement,
    deleteMeasurement,
    addVisit,
    updateVisit,
    deleteVisit,
    reset
  }
})
