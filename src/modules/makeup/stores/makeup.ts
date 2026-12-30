import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { makeupRepository } from '@/modules/makeup/repositories/makeupRepository'
import { makeupStorageRepository } from '@/modules/makeup/repositories/makeupStorageRepository'
import {
  getMakeupUrgency,
  makeupService,
  sortMakeupItems
} from '@/modules/makeup/services/makeupService'
import type {
  MakeupItem,
  MakeupStatus,
  SaveMakeupResult,
  SaveMakeupWithPhotoInput
} from '@/modules/makeup/types/makeup'
import { getTodayIso } from '@/utils/date'

export const useMakeupStore = defineStore('makeup', () => {
  const householdStore = useHouseholdStore()

  const items = ref<MakeupItem[]>([])
  const photoUrls = ref<Record<string, string>>({})
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<string | null>(null)

  const activeItems = computed(() => items.value.filter((item) => item.status === 'active'))
  const historyItems = computed(() => items.value.filter((item) => item.status !== 'active'))

  const sortedActiveItems = computed(() => sortMakeupItems(activeItems.value))

  const urgentItems = computed(() => {
    const today = getTodayIso()
    return sortedActiveItems.value.filter((item) => {
      const urg = getMakeupUrgency(item, today)
      return urg === 'expired' || urg === 'expiring_soon'
    })
  })

  const unopenedItems = computed(() =>
    sortedActiveItems.value.filter((item) => item.openedAt === null)
  )

  async function refreshSignedPhotoUrls(targetItems: readonly MakeupItem[]): Promise<void> {
    const paths = targetItems
      .map((item) => item.photoPath)
      .filter((path): path is string => Boolean(path))
    if (paths.length === 0) return

    const map = await makeupStorageRepository.createSignedUrls(paths)
    if (map.size > 0) {
      const next = { ...photoUrls.value }
      map.forEach((url, path) => {
        next[path] = url
      })
      photoUrls.value = next
    }
  }

  async function loadAll(): Promise<void> {
    const familyId = householdStore.family?.id
    if (!familyId) {
      items.value = []
      loaded.value = false
      return
    }

    loading.value = true
    error.value = null
    try {
      const rows = await makeupRepository.listByFamily(familyId)
      items.value = rows
      loaded.value = true
      await refreshSignedPhotoUrls(rows)
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Gagal memuat koleksi makeup.'
    } finally {
      loading.value = false
    }
  }

  async function ensureLoaded(): Promise<void> {
    if (!loaded.value && !loading.value) {
      await loadAll()
    }
  }

  async function saveItem(
    itemId: string | null,
    input: SaveMakeupWithPhotoInput
  ): Promise<SaveMakeupResult> {
    const familyId = householdStore.family?.id
    if (!familyId) {
      throw new Error('Profil keluarga belum siap.')
    }

    const result = await makeupService.saveItemWithPhoto(familyId, itemId, input)
    const idx = items.value.findIndex((x) => x.id === result.item.id)
    if (idx >= 0) {
      items.value = items.value.map((x) => (x.id === result.item.id ? result.item : x))
    } else {
      items.value = [result.item, ...items.value]
    }
    await refreshSignedPhotoUrls([result.item])
    return result
  }

  async function markOpenedToday(id: string): Promise<MakeupItem> {
    const familyId = householdStore.family?.id
    if (!familyId) {
      throw new Error('Profil keluarga belum siap.')
    }

    const updated = await makeupRepository.updateItem(familyId, id, {
      openedAt: getTodayIso()
    })
    items.value = items.value.map((item) => (item.id === id ? updated : item))
    return updated
  }

  async function markStatus(id: string, status: MakeupStatus): Promise<MakeupItem> {
    const familyId = householdStore.family?.id
    if (!familyId) {
      throw new Error('Profil keluarga belum siap.')
    }

    const updated = await makeupRepository.updateItem(familyId, id, { status })
    items.value = items.value.map((item) => (item.id === id ? updated : item))
    return updated
  }

  async function removeItem(item: MakeupItem): Promise<void> {
    const familyId = householdStore.family?.id
    if (!familyId) {
      throw new Error('Profil keluarga belum siap.')
    }

    await makeupService.deleteItemWithPhoto(familyId, item)
    items.value = items.value.filter((x) => x.id !== item.id)
  }

  function reset(): void {
    items.value = []
    photoUrls.value = {}
    loading.value = false
    loaded.value = false
    error.value = null
  }

  return {
    items,
    photoUrls,
    loading,
    loaded,
    error,
    activeItems,
    historyItems,
    sortedActiveItems,
    urgentItems,
    unopenedItems,
    loadAll,
    ensureLoaded,
    saveItem,
    markOpenedToday,
    markStatus,
    removeItem,
    reset
  }
})
