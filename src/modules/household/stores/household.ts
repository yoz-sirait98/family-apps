import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { householdRepository } from '@/modules/household/repositories/householdRepository'
import type {
  CreateFamilyInput,
  CreateMemberInput,
  Family,
  FamilyMember,
  UpdateFamilyInput,
  UpdateMemberInput
} from '@/modules/household/types/household'

export interface SetupFamilyOptions extends CreateFamilyInput {
  firstMember?: CreateMemberInput | null
}

function toErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

export const useHouseholdStore = defineStore('household', () => {
  const family = ref<Family | null>(null)
  const members = ref<FamilyMember[]>([])
  const loaded = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)

  let loadPromise: Promise<void> | null = null

  const hasFamily = computed(() => family.value !== null)
  const activeMembers = computed(() => members.value.filter((member) => member.isActive))
  const inactiveMembers = computed(() => members.value.filter((member) => !member.isActive))

  async function loadHousehold(): Promise<void> {
    if (loadPromise) {
      return loadPromise
    }

    loadPromise = (async () => {
      loading.value = true
      error.value = null
      try {
        const fetchedFamily = await householdRepository.getMyFamily()
        family.value = fetchedFamily
        members.value = fetchedFamily ? await householdRepository.listMembers(fetchedFamily.id) : []
        loaded.value = true
      } catch (err) {
        error.value = toErrorMessage(err, 'Gagal memuat data keluarga.')
        loaded.value = false
      } finally {
        loading.value = false
        loadPromise = null
      }
    })()

    return loadPromise
  }

  async function setupFamily(
    input: SetupFamilyOptions,
    firstMemberArg?: CreateMemberInput | null
  ): Promise<Family> {
    let targetFamily = family.value

    if (!targetFamily) {
      const createPayload: CreateFamilyInput = {
        name: input.name,
        timezone: input.timezone
      }
      if (input.ownerUserId) {
        createPayload.ownerUserId = input.ownerUserId
      }
      targetFamily = await householdRepository.createFamily(createPayload)
      family.value = targetFamily
      members.value = []
      loaded.value = true
      error.value = null
    }

    const memberInput = firstMemberArg ?? input.firstMember
    const firstMemberName = memberInput?.displayName.trim() ?? ''
    if (firstMemberName && memberInput) {
      const createdMember = await householdRepository.createMember(targetFamily.id, {
        displayName: firstMemberName,
        relationship: memberInput.relationship,
        birthDate: memberInput.birthDate
      })
      members.value = [...members.value, createdMember]
    }

    return targetFamily
  }

  async function saveFamily(input: UpdateFamilyInput): Promise<Family> {
    if (!family.value) {
      throw new Error('Profil keluarga belum tersedia.')
    }

    const updated = await householdRepository.updateFamily(family.value.id, input)
    family.value = updated
    return updated
  }

  async function addMember(input: CreateMemberInput): Promise<FamilyMember> {
    if (!family.value) {
      throw new Error('Profil keluarga belum tersedia.')
    }

    const created = await householdRepository.createMember(family.value.id, input)
    members.value = [...members.value, created]
    return created
  }

  async function editMember(memberId: string, input: UpdateMemberInput): Promise<FamilyMember> {
    const updated = await householdRepository.updateMember(memberId, input)
    members.value = members.value.map((member) => (member.id === memberId ? updated : member))
    return updated
  }

  async function toggleMemberActive(memberId: string, nextActive?: boolean): Promise<FamilyMember> {
    let targetActive = nextActive
    if (typeof targetActive !== 'boolean') {
      const existing = members.value.find((member) => member.id === memberId)
      if (!existing) {
        throw new Error('Anggota keluarga tidak ditemukan.')
      }
      targetActive = !existing.isActive
    }

    const updated = await householdRepository.setMemberActive(memberId, targetActive)
    members.value = members.value.map((member) => (member.id === memberId ? updated : member))
    return updated
  }

  function reset(): void {
    family.value = null
    members.value = []
    loaded.value = false
    loading.value = false
    error.value = null
    loadPromise = null
  }

  return {
    family,
    members,
    loaded,
    loading,
    error,
    hasFamily,
    activeMembers,
    inactiveMembers,
    loadHousehold,
    setupFamily,
    saveFamily,
    addMember,
    editMember,
    toggleMemberActive,
    reset
  }
})
