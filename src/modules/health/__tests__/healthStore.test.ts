import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { useHealthStore } from '@/modules/health/stores/health'
import { healthRepository } from '@/modules/health/repositories/healthRepository'
import { addDays, getTodayIso } from '@/utils/date'
import type {
  HealthMeasurement,
  HealthMedication,
  HealthProfile,
  HealthVaccination,
  HealthVisit
} from '@/modules/health/types/health'

vi.mock('@/modules/health/repositories/healthRepository', () => ({
  healthRepository: {
    getProfile: vi.fn(),
    saveProfile: vi.fn(),
    listVaccinations: vi.fn(),
    createVaccination: vi.fn(),
    updateVaccination: vi.fn(),
    deleteVaccination: vi.fn(),
    listMedications: vi.fn(),
    createMedication: vi.fn(),
    updateMedication: vi.fn(),
    deleteMedication: vi.fn(),
    listMeasurements: vi.fn(),
    createMeasurement: vi.fn(),
    updateMeasurement: vi.fn(),
    deleteMeasurement: vi.fn(),
    listVisits: vi.fn(),
    createVisit: vi.fn(),
    updateVisit: vi.fn(),
    deleteVisit: vi.fn()
  }
}))

const FAMILY_ID = '11111111-1111-1111-1111-111111111111'
const MEMBER_ID = '22222222-2222-2222-2222-222222222222'
const OTHER_MEMBER_ID = '33333333-3333-3333-3333-333333333333'
const today = getTodayIso()

function makeProfile(overrides: Partial<HealthProfile> = {}): HealthProfile {
  return {
    id: 'profile-1',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    bloodType: 'O',
    allergies: 'udang',
    conditions: null,
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides
  }
}

function makeVaccination(overrides: Partial<HealthVaccination> = {}): HealthVaccination {
  return {
    id: 'vacc-1',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    vaccineName: 'Campak',
    doseLabel: 'Dosis 1',
    administeredOn: addDays(today, -40),
    nextDueOn: addDays(today, -2),
    place: null,
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides
  }
}

function makeMedication(overrides: Partial<HealthMedication> = {}): HealthMedication {
  return {
    id: 'med-1',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    name: 'Paracetamol',
    dose: '500 mg',
    frequency: '2x sehari',
    purpose: 'demam',
    startedOn: addDays(today, -3),
    endedOn: null,
    isActive: true,
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides
  }
}

function makeMeasurement(overrides: Partial<HealthMeasurement> = {}): HealthMeasurement {
  return {
    id: 'measure-1',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    measuredOn: addDays(today, -1),
    weightKg: 60,
    heightCm: 165,
    systolic: 120,
    diastolic: 80,
    temperatureC: null,
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides
  }
}

function makeVisit(overrides: Partial<HealthVisit> = {}): HealthVisit {
  return {
    id: 'visit-1',
    familyId: FAMILY_ID,
    memberId: MEMBER_ID,
    visitedOn: addDays(today, -5),
    place: 'Puskesmas',
    doctorName: 'dr. Sari',
    reason: 'demam',
    diagnosis: null,
    followUpOn: addDays(today, 5),
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides
  }
}

describe('useHealthStore', () => {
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
        birthDate: '1990-05-10',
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

  it('memuat profil dan seluruh catatan anggota, lalu menghitung ringkasan', async () => {
    vi.mocked(healthRepository.getProfile).mockResolvedValue(makeProfile())
    vi.mocked(healthRepository.listVaccinations).mockResolvedValue([makeVaccination()])
    vi.mocked(healthRepository.listMedications).mockResolvedValue([makeMedication()])
    vi.mocked(healthRepository.listMeasurements).mockResolvedValue([makeMeasurement()])
    vi.mocked(healthRepository.listVisits).mockResolvedValue([makeVisit()])

    const store = useHealthStore()
    await store.loadForMember(MEMBER_ID)

    expect(store.loaded).toBe(true)
    expect(store.error).toBeNull()
    expect(store.memberName).toBe('Istri')
    expect(store.memberAgeLabel).not.toBeNull()
    expect(store.profile?.bloodType).toBe('O')
    expect(store.vaccinations).toHaveLength(1)
    expect(store.medications).toHaveLength(1)
    expect(store.measurements).toHaveLength(1)
    expect(store.visits).toHaveLength(1)
    expect(store.activeMedications).toHaveLength(1)
    expect(store.latestMeasurement?.id).toBe('measure-1')
    expect(store.alerts).toHaveLength(2)
    expect(store.upcomingVaccinations).toHaveLength(0)
    expect(store.upcomingFollowUps).toHaveLength(1)
  })

  it('menyimpan profil kesehatan', async () => {
    vi.mocked(healthRepository.getProfile).mockResolvedValue(null)
    vi.mocked(healthRepository.listVaccinations).mockResolvedValue([])
    vi.mocked(healthRepository.listMedications).mockResolvedValue([])
    vi.mocked(healthRepository.listMeasurements).mockResolvedValue([])
    vi.mocked(healthRepository.listVisits).mockResolvedValue([])
    vi.mocked(healthRepository.saveProfile).mockResolvedValue(makeProfile())

    const store = useHealthStore()
    await store.loadForMember(MEMBER_ID)
    await store.saveProfile({
      bloodType: 'O',
      allergies: 'udang',
      conditions: null,
      notes: null
    })

    expect(store.profile?.bloodType).toBe('O')
    expect(healthRepository.saveProfile).toHaveBeenCalledWith(FAMILY_ID, MEMBER_ID, {
      bloodType: 'O',
      allergies: 'udang',
      conditions: null,
      notes: null
    })
  })

  it('menambah, mengubah, dan menghapus imunisasi', async () => {
    vi.mocked(healthRepository.getProfile).mockResolvedValue(null)
    vi.mocked(healthRepository.listVaccinations).mockResolvedValue([])
    vi.mocked(healthRepository.listMedications).mockResolvedValue([])
    vi.mocked(healthRepository.listMeasurements).mockResolvedValue([])
    vi.mocked(healthRepository.listVisits).mockResolvedValue([])
    vi.mocked(healthRepository.createVaccination).mockResolvedValue(makeVaccination({ id: 'vacc-new' }))
    vi.mocked(healthRepository.updateVaccination).mockResolvedValue(
      makeVaccination({ id: 'vacc-new', vaccineName: 'Campak Rubella' })
    )
    vi.mocked(healthRepository.deleteVaccination).mockResolvedValue(undefined)

    const store = useHealthStore()
    await store.loadForMember(MEMBER_ID)

    const input = {
      vaccineName: 'Campak',
      doseLabel: 'Dosis 1',
      administeredOn: addDays(today, -40),
      nextDueOn: null,
      place: null,
      notes: null
    }
    await store.addVaccination(input)
    expect(store.vaccinations).toHaveLength(1)

    await store.updateVaccination('vacc-new', { ...input, vaccineName: 'Campak Rubella' })
    expect(store.vaccinations[0]?.vaccineName).toBe('Campak Rubella')

    await store.deleteVaccination('vacc-new')
    expect(store.vaccinations).toHaveLength(0)
  })

  it('menghentikan obat dengan tanggal hari ini dan status nonaktif', async () => {
    const medication = makeMedication()
    vi.mocked(healthRepository.getProfile).mockResolvedValue(null)
    vi.mocked(healthRepository.listVaccinations).mockResolvedValue([])
    vi.mocked(healthRepository.listMedications).mockResolvedValue([medication])
    vi.mocked(healthRepository.listMeasurements).mockResolvedValue([])
    vi.mocked(healthRepository.listVisits).mockResolvedValue([])
    vi.mocked(healthRepository.updateMedication).mockResolvedValue({
      ...medication,
      endedOn: today,
      isActive: false
    })

    const store = useHealthStore()
    await store.loadForMember(MEMBER_ID)
    await store.stopMedication('med-1')

    expect(store.medications[0]?.isActive).toBe(false)
    expect(store.activeMedications).toHaveLength(0)
    expect(healthRepository.updateMedication).toHaveBeenCalledWith(
      FAMILY_ID,
      MEMBER_ID,
      'med-1',
      {
        name: 'Paracetamol',
        dose: '500 mg',
        frequency: '2x sehari',
        purpose: 'demam',
        startedOn: addDays(today, -3),
        endedOn: today,
        isActive: false,
        notes: null
      }
    )
  })

  it('menambah, mengubah, dan menghapus pengukuran serta kunjungan', async () => {
    vi.mocked(healthRepository.getProfile).mockResolvedValue(null)
    vi.mocked(healthRepository.listVaccinations).mockResolvedValue([])
    vi.mocked(healthRepository.listMedications).mockResolvedValue([])
    vi.mocked(healthRepository.listMeasurements).mockResolvedValue([])
    vi.mocked(healthRepository.listVisits).mockResolvedValue([])
    vi.mocked(healthRepository.createMeasurement).mockResolvedValue(makeMeasurement({ id: 'm-new' }))
    vi.mocked(healthRepository.updateMeasurement).mockResolvedValue(
      makeMeasurement({ id: 'm-new', weightKg: 61 })
    )
    vi.mocked(healthRepository.deleteMeasurement).mockResolvedValue(undefined)
    vi.mocked(healthRepository.createVisit).mockResolvedValue(makeVisit({ id: 'v-new' }))
    vi.mocked(healthRepository.deleteVisit).mockResolvedValue(undefined)

    const store = useHealthStore()
    await store.loadForMember(MEMBER_ID)

    const measurementInput = {
      measuredOn: today,
      weightKg: 60,
      heightCm: null,
      systolic: null,
      diastolic: null,
      temperatureC: null,
      notes: null
    }
    await store.addMeasurement(measurementInput)
    expect(store.measurements).toHaveLength(1)

    await store.updateMeasurement('m-new', { ...measurementInput, weightKg: 61 })
    expect(store.measurements[0]?.weightKg).toBe(61)

    await store.deleteMeasurement('m-new')
    expect(store.measurements).toHaveLength(0)

    const visitInput = {
      visitedOn: today,
      place: 'Klinik',
      doctorName: null,
      reason: 'kontrol',
      diagnosis: null,
      followUpOn: null,
      notes: null
    }
    await store.addVisit(visitInput)
    expect(store.visits).toHaveLength(1)

    await store.deleteVisit('v-new')
    expect(store.visits).toHaveLength(0)
  })

  it('berpindah anggota memuat ulang data untuk anggota yang dipilih', async () => {
    vi.mocked(healthRepository.getProfile).mockResolvedValue(null)
    vi.mocked(healthRepository.listVaccinations).mockResolvedValue([])
    vi.mocked(healthRepository.listMedications).mockResolvedValue([])
    vi.mocked(healthRepository.listMeasurements).mockResolvedValue([])
    vi.mocked(healthRepository.listVisits).mockResolvedValue([])

    const store = useHealthStore()
    await store.loadForMember(MEMBER_ID)
    await store.setMember(OTHER_MEMBER_ID)

    expect(store.memberId).toBe(OTHER_MEMBER_ID)
    expect(store.memberName).toBe('Suami')
    expect(store.memberAgeLabel).toBeNull()
    expect(healthRepository.listVisits).toHaveBeenLastCalledWith(FAMILY_ID, OTHER_MEMBER_ID)
  })

  it('menyimpan pesan error yang jelas saat pemuatan gagal', async () => {
    vi.mocked(healthRepository.getProfile).mockRejectedValue(new Error('Jaringan terputus'))
    vi.mocked(healthRepository.listVaccinations).mockResolvedValue([])
    vi.mocked(healthRepository.listMedications).mockResolvedValue([])
    vi.mocked(healthRepository.listMeasurements).mockResolvedValue([])
    vi.mocked(healthRepository.listVisits).mockResolvedValue([])

    const store = useHealthStore()
    await store.loadForMember(MEMBER_ID)

    expect(store.loaded).toBe(false)
    expect(store.error).toBe('Jaringan terputus')
  })
})
