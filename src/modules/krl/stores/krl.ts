import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { krlFavoriteRepository } from '@/modules/krl/repositories/krlFavoriteRepository'
import { buildTimetableIndex, type KrlTimetableIndex } from '@/modules/krl/services/krlService'
import type {
  KrlFavoriteRoute,
  KrlSearchSelection,
  KrlService,
  KrlStation,
  KrlTimetableData,
  KrlTrip
} from '@/modules/krl/types/krl'

export const useKrlStore = defineStore('krl', () => {
  // Indeks besar tidak perlu reaktif mendalam; cukup diganti utuh saat data dimuat.
  const timetable = shallowRef<KrlTimetableData | null>(null)
  const timetableIndex = shallowRef<KrlTimetableIndex | null>(null)
  const timetableLoading = ref(false)
  const timetableLoaded = ref(false)
  const timetableError = ref<string | null>(null)

  const favorites = ref<KrlFavoriteRoute[]>([])
  const favoritesLoading = ref(false)
  const favoritesLoaded = ref(false)
  const favoritesError = ref<string | null>(null)
  const favoriteSaving = ref(false)

  // Pencarian terakhir disimpan di store agar hasil tetap ada saat kembali dari halaman rute.
  const selection = ref<KrlSearchSelection | null>(null)

  const meta = computed(() => timetable.value?.meta ?? null)
  const lines = computed(() => timetable.value?.lines ?? [])
  const stations = computed<KrlStation[]>(() => timetable.value?.stations ?? [])
  const services = computed<Record<string, KrlService>>(() => timetable.value?.services ?? {})
  const trips = computed<KrlTrip[]>(() => timetable.value?.trips ?? [])

  function requireFamilyId(): string {
    const household = useHouseholdStore()
    const id = household.family?.id
    if (!id) {
      throw new Error('Data keluarga belum siap. Muat ulang halaman terlebih dahulu.')
    }
    return id
  }

  async function loadTimetable(): Promise<void> {
    if (timetableLoaded.value || timetableLoading.value) return
    timetableLoading.value = true
    timetableError.value = null
    try {
      // Berkas jadwal dimuat terpisah dari bundel utama agar halaman lain tetap ringan.
      const module = await import('@/modules/krl/data/krl-timetable.json')
      const data = module.default as unknown as KrlTimetableData
      timetableIndex.value = buildTimetableIndex(data)
      timetable.value = data
      timetableLoaded.value = true
    } catch {
      timetableError.value =
        'Data jadwal KRL gagal dimuat. Periksa koneksi internet lalu coba lagi.'
    } finally {
      timetableLoading.value = false
    }
  }

  async function loadFavorites(): Promise<void> {
    const familyId = requireFamilyId()
    favoritesLoading.value = true
    favoritesError.value = null
    try {
      favorites.value = await krlFavoriteRepository.listByFamily(familyId)
      favoritesLoaded.value = true
    } catch (err) {
      favoritesError.value =
        err instanceof Error && err.message ? err.message : 'Gagal memuat rute tersimpan.'
    } finally {
      favoritesLoading.value = false
    }
  }

  async function ensureLoaded(): Promise<void> {
    const tasks: Promise<void>[] = []
    if (!timetableLoaded.value && !timetableLoading.value) {
      tasks.push(loadTimetable())
    }
    const household = useHouseholdStore()
    if (
      household.family?.id &&
      !favoritesLoaded.value &&
      !favoritesLoading.value &&
      !favoritesError.value
    ) {
      tasks.push(loadFavorites())
    }
    await Promise.all(tasks)
  }

  function findFavorite(originStationId: string, destinationStationId: string): KrlFavoriteRoute | null {
    return (
      favorites.value.find(
        (entry) =>
          entry.originStationId === originStationId &&
          entry.destinationStationId === destinationStationId
      ) ?? null
    )
  }

  async function saveFavorite(
    originStationId: string,
    destinationStationId: string,
    label: string | null = null
  ): Promise<KrlFavoriteRoute> {
    const familyId = requireFamilyId()
    favoriteSaving.value = true
    try {
      const saved = await krlFavoriteRepository.saveFavorite(familyId, {
        originStationId,
        destinationStationId,
        label
      })
      const isSameRoute = (entry: KrlFavoriteRoute): boolean =>
        entry.id === saved.id ||
        (entry.originStationId === saved.originStationId &&
          entry.destinationStationId === saved.destinationStationId)
      const exists = favorites.value.some(isSameRoute)
      favorites.value = exists
        ? favorites.value.map((entry) => (isSameRoute(entry) ? saved : entry))
        : [...favorites.value, saved]
      favoritesLoaded.value = true
      return saved
    } finally {
      favoriteSaving.value = false
    }
  }

  async function deleteFavorite(favoriteId: string): Promise<void> {
    const familyId = requireFamilyId()
    await krlFavoriteRepository.deleteFavorite(familyId, favoriteId)
    favorites.value = favorites.value.filter((entry) => entry.id !== favoriteId)
  }

  function reset(): void {
    timetable.value = null
    timetableIndex.value = null
    timetableLoading.value = false
    timetableLoaded.value = false
    timetableError.value = null
    favorites.value = []
    favoritesLoading.value = false
    favoritesLoaded.value = false
    favoritesError.value = null
    favoriteSaving.value = false
    selection.value = null
  }

  return {
    timetable,
    timetableIndex,
    timetableLoading,
    timetableLoaded,
    timetableError,
    favorites,
    favoritesLoading,
    favoritesLoaded,
    favoritesError,
    favoriteSaving,
    selection,
    meta,
    lines,
    stations,
    services,
    trips,
    loadTimetable,
    loadFavorites,
    ensureLoaded,
    findFavorite,
    saveFavorite,
    deleteFavorite,
    reset
  }
})
