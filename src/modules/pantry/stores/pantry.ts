import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { pantryRepository } from '@/modules/pantry/repositories/pantryRepository'
import { getExpiryUrgency, sortPantryItems } from '@/modules/pantry/services/pantryService'
import type {
  PantryCondition,
  PantryItem,
  PantryStatus,
  SavePantryItemInput
} from '@/modules/pantry/types/pantry'

export const usePantryStore = defineStore('pantry', () => {
  const items = ref<PantryItem[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<string | null>(null)

  const sortedItems = computed(() => sortPantryItems(items.value))

  const urgentItems = computed(() =>
    sortedItems.value.filter((item) => {
      const urgency = getExpiryUrgency(item)
      return urgency === 'expired' || urgency === 'expiring_soon'
    })
  )

  const expiredCount = computed(
    () => items.value.filter((item) => getExpiryUrgency(item) === 'expired').length
  )

  const expiringSoonCount = computed(
    () => items.value.filter((item) => getExpiryUrgency(item) === 'expiring_soon').length
  )

  function requireFamilyId(): string {
    const household = useHouseholdStore()
    const id = household.family?.id
    if (!id) {
      throw new Error('Data keluarga belum siap. Muat ulang halaman terlebih dahulu.')
    }
    return id
  }

  async function loadAvailable(): Promise<void> {
    const familyId = requireFamilyId()
    loading.value = true
    error.value = null
    try {
      items.value = await pantryRepository.listByFamily(familyId, 'available')
      loaded.value = true
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Gagal memuat stok kulkas.'
    } finally {
      loading.value = false
    }
  }

  async function addItems(inputs: SavePantryItemInput[]): Promise<PantryItem[]> {
    const familyId = requireFamilyId()
    const created = await pantryRepository.createMany(familyId, inputs)
    items.value = [...created, ...items.value]
    return created
  }

  async function updateCondition(id: string, condition: PantryCondition): Promise<void> {
    const familyId = requireFamilyId()
    const updated = await pantryRepository.updateItem(familyId, id, { condition })
    items.value = items.value.map((item) => (item.id === id ? updated : item))
  }

  async function updateItem(id: string, patch: Partial<SavePantryItemInput>): Promise<PantryItem> {
    const familyId = requireFamilyId()
    const updated = await pantryRepository.updateItem(familyId, id, patch)
    items.value = items.value.map((item) => (item.id === id ? updated : item))
    return updated
  }

  async function markStatus(id: string, status: Exclude<PantryStatus, 'available'>): Promise<void> {
    const familyId = requireFamilyId()
    await pantryRepository.updateItem(familyId, id, { status })
    items.value = items.value.filter((item) => item.id !== id)
  }

  async function deleteItem(id: string): Promise<void> {
    const familyId = requireFamilyId()
    await pantryRepository.deleteItem(familyId, id)
    items.value = items.value.filter((item) => item.id !== id)
  }

  function reset(): void {
    items.value = []
    loading.value = false
    loaded.value = false
    error.value = null
  }

  return {
    items,
    sortedItems,
    urgentItems,
    expiredCount,
    expiringSoonCount,
    loading,
    loaded,
    error,
    loadAvailable,
    addItems,
    updateCondition,
    updateItem,
    markStatus,
    deleteItem,
    reset
  }
})
