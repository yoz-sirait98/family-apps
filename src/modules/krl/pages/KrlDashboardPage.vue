<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowRight, Bookmark, BookmarkCheck, Info, TrainFront } from 'lucide-vue-next'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import KrlItineraryCard from '@/modules/krl/components/KrlItineraryCard.vue'
import KrlSearchForm from '@/modules/krl/components/KrlSearchForm.vue'
import { useToast } from '@/composables/useToast'
import { useKrlStore } from '@/modules/krl/stores/krl'
import {
  findNextServiceDate,
  formatDateLabel,
  formatDuration,
  formatServiceTime,
  formatStationName,
  getFavoriteLabel,
  getLineOverview,
  getLocalSeconds,
  hasServiceOnDate,
  isWeekendDate,
  isWithinValidity,
  parseTimeInput,
  previewFavoriteRoute,
  searchItineraries,
  secondsToTimeInput,
  stationOptionLabel,
  type KrlFavoritePreview,
  type KrlTimetableIndex
} from '@/modules/krl/services/krlService'
import type {
  KrlFavoriteRoute,
  KrlLine,
  KrlSearchFormInitial,
  KrlSearchSelection,
  KrlStation
} from '@/modules/krl/types/krl'
import { formatMediumDate, getTodayIso } from '@/utils/date'

const store = useKrlStore()
const toast = useToast()

interface SearchView {
  origin: KrlStation
  destination: KrlStation
  dateIso: string
  afterSec: number
  serviceAvailable: boolean
  weekend: boolean
  withinValidity: boolean
  itineraries: ReturnType<typeof searchItineraries>
  nextServiceDateIso: string | null
}

interface PreviewItem {
  key: number
  timeLabel: string
  detailLabel: string
}

interface FavoriteView {
  favorite: KrlFavoriteRoute
  label: string
  routeLabel: string
  preview: KrlFavoritePreview
  previewItems: PreviewItem[]
}

const PREVIEW_LIMIT = 2
const INITIAL_RESULT_LIMIT = 6

const now = ref(new Date())
let clockTimer: number | undefined

const todayIso = computed(() => getTodayIso(now.value))
const localSec = computed(() => getLocalSeconds(now.value))
const currentMinuteSec = computed(() => parseTimeInput(secondsToTimeInput(localSec.value)) ?? 0)

const index = computed(() => store.timetableIndex)
const meta = computed(() => store.meta)

const formInitial = ref<KrlSearchFormInitial>({
  originQuery: '',
  destinationQuery: '',
  dateIso: todayIso.value,
  timeText: secondsToTimeInput(localSec.value)
})
const formKey = ref(0)

const selection = computed<KrlSearchSelection | null>({
  get: () => store.selection,
  set: (value) => {
    store.selection = value
  }
})
const showAllResults = ref(false)
const saveBusy = ref(false)
const pendingDelete = ref<KrlFavoriteRoute | null>(null)
const deletingId = ref<string | null>(null)

onMounted(() => {
  void store.ensureLoaded()
  clockTimer = window.setInterval(() => {
    now.value = new Date()
  }, 60_000)
})

onBeforeUnmount(() => {
  if (clockTimer !== undefined) window.clearInterval(clockTimer)
})

function stationDisplay(idx: KrlTimetableIndex, stationId: string): string {
  const station = idx.stationById.get(stationId)
  return station ? formatStationName(station.name) : stationId
}

/** Nilai awal form: pakai pencarian terakhir di store bila ada, agar kembali dari halaman rute tidak mereset hasil. */
function initialFromSelection(
  idx: KrlTimetableIndex | null,
  current: KrlSearchSelection | null
): KrlSearchFormInitial {
  if (idx && current) {
    const origin = idx.stationById.get(current.originStationId)
    const destination = idx.stationById.get(current.destinationStationId)
    if (origin && destination) {
      return {
        originQuery: stationOptionLabel(origin),
        destinationQuery: stationOptionLabel(destination),
        dateIso: current.dateIso,
        timeText: secondsToTimeInput(current.afterSec)
      }
    }
  }
  return {
    originQuery: '',
    destinationQuery: '',
    dateIso: todayIso.value,
    timeText: secondsToTimeInput(localSec.value)
  }
}

formInitial.value = initialFromSelection(index.value, store.selection)

function handleSubmit(payload: KrlSearchSelection): void {
  selection.value = payload
  showAllResults.value = false
}

const searchView = computed<SearchView | null>(() => {
  const idx = index.value
  const current = selection.value
  if (!idx || !current) return null

  const origin = idx.stationById.get(current.originStationId)
  const destination = idx.stationById.get(current.destinationStationId)
  if (!origin || !destination) return null

  const serviceAvailable = hasServiceOnDate(idx, current.dateIso)
  const itineraries = serviceAvailable
    ? searchItineraries(idx, {
        originStationId: current.originStationId,
        destinationStationId: current.destinationStationId,
        dateIso: current.dateIso,
        afterSec: current.afterSec,
        maxTransfers: 1,
        maxResults: 24
      })
    : []

  return {
    origin,
    destination,
    dateIso: current.dateIso,
    afterSec: current.afterSec,
    serviceAvailable,
    weekend: isWeekendDate(current.dateIso),
    withinValidity: isWithinValidity(idx, current.dateIso),
    itineraries,
    nextServiceDateIso: findNextServiceDate(idx, current.dateIso)
  }
})

const visibleResults = computed(() => {
  const view = searchView.value
  if (!view) return []
  return showAllResults.value
    ? view.itineraries
    : view.itineraries.slice(0, INITIAL_RESULT_LIMIT)
})

const hasHiddenResults = computed(
  () => (searchView.value?.itineraries.length ?? 0) > INITIAL_RESULT_LIMIT && !showAllResults.value
)

const currentFavorite = computed(() => {
  const current = selection.value
  if (!current) return null
  return store.findFavorite(current.originStationId, current.destinationStationId)
})

function applySelection(
  originStationId: string,
  destinationStationId: string,
  dateIso: string,
  afterSec: number
): void {
  const idx = index.value
  if (!idx) return
  const origin = idx.stationById.get(originStationId)
  const destination = idx.stationById.get(destinationStationId)
  if (!origin || !destination) return

  formInitial.value = {
    originQuery: stationOptionLabel(origin),
    destinationQuery: stationOptionLabel(destination),
    dateIso,
    timeText: secondsToTimeInput(afterSec)
  }
  formKey.value += 1
  selection.value = { originStationId, destinationStationId, dateIso, afterSec }
  showAllResults.value = false
}

function searchFavorite(favorite: KrlFavoriteRoute): void {
  applySelection(
    favorite.originStationId,
    favorite.destinationStationId,
    todayIso.value,
    currentMinuteSec.value
  )
}

function searchNextDate(): void {
  const view = searchView.value
  if (!view || !view.nextServiceDateIso) return
  applySelection(view.origin.id, view.destination.id, view.nextServiceDateIso, 0)
}

function searchFromMidnight(): void {
  const view = searchView.value
  if (!view) return
  applySelection(view.origin.id, view.destination.id, view.dateIso, 0)
}

async function saveCurrentRoute(): Promise<void> {
  const current = selection.value
  if (!current || currentFavorite.value) return
  saveBusy.value = true
  try {
    await store.saveFavorite(current.originStationId, current.destinationStationId)
    toast.success('Rute tersimpan untuk keluarga.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan rute tersimpan.')
  } finally {
    saveBusy.value = false
  }
}

const pendingDeleteLabel = computed(() => {
  const target = pendingDelete.value
  const idx = index.value
  if (!target || !idx) return ''
  return getFavoriteLabel(idx, target)
})

async function confirmDeleteFavorite(): Promise<void> {
  const target = pendingDelete.value
  if (!target) return
  deletingId.value = target.id
  try {
    await store.deleteFavorite(target.id)
    toast.success('Rute tersimpan dihapus.')
    pendingDelete.value = null
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghapus rute tersimpan.')
  } finally {
    deletingId.value = null
  }
}

function retryFavorites(): void {
  void store.loadFavorites()
}

const favoriteViews = computed<FavoriteView[]>(() => {
  const idx = index.value
  if (!idx) return []
  return store.favorites.map((favorite) => {
    const preview = previewFavoriteRoute(idx, favorite, todayIso.value, localSec.value, PREVIEW_LIMIT)
    const originName = stationDisplay(idx, favorite.originStationId)
    const destinationName = stationDisplay(idx, favorite.destinationStationId)
    return {
      favorite,
      label: getFavoriteLabel(idx, favorite),
      routeLabel: `${originName} → ${destinationName}`,
      preview,
      previewItems: preview.itineraries.map((itinerary) => ({
        key: itinerary.departSec,
        timeLabel: `${formatServiceTime(itinerary.departSec, true)} → ${formatServiceTime(itinerary.arriveSec, true)}`,
        detailLabel:
          itinerary.kind === 'direct'
            ? `Langsung · ${formatDuration(itinerary.departSec, itinerary.arriveSec)}`
            : `Transit di ${itinerary.transferStationIds.map((id) => stationDisplay(idx, id)).join(', ')} · ${formatDuration(itinerary.departSec, itinerary.arriveSec)}`
      }))
    }
  })
})

interface LineView {
  line: KrlLine
  endpointLabel: string
  stationCount: number
  tripCount: number
}

const lineViews = computed<LineView[]>(() => {
  const idx = index.value
  if (!idx) return []
  return store.lines.map((line) => {
    const overview = getLineOverview(idx, line.id)
    const trunk = overview?.patterns[0]?.stationIds ?? []
    const firstId = trunk[0]
    const lastId = trunk[trunk.length - 1]
    const first = firstId ? stationDisplay(idx, firstId) : ''
    const last = lastId ? stationDisplay(idx, lastId) : ''
    return {
      line,
      endpointLabel: first && last ? `${first} ↔ ${last}` : '',
      stationCount: overview?.stationCount ?? 0,
      tripCount: overview?.tripCount ?? 0
    }
  })
})

const coverageLabel = computed(() => {
  if (!meta.value) return ''
  return `${store.lines.length} jalur · ${store.stations.length} stasiun · jadwal hari kerja (Senin–Jumat)`
})

const validityLabel = computed(() => {
  if (!meta.value) return ''
  return `Berlaku menurut data ${formatMediumDate(meta.value.validFrom)} s.d. ${formatMediumDate(meta.value.validUntil)}`
})
</script>

<template>
  <div class="krl-page">
    <header class="krl-hero">
      <h1>Kereta KRL</h1>
      <p class="krl-hero__lead">
        Jadwal dan rute Commuter Line Jabodetabek untuk berangkat bersama keluarga.
      </p>
      <p v-if="meta" class="krl-hero__meta">
        {{ coverageLabel }} · {{ validityLabel }}
      </p>
    </header>

    <LoadingState
      v-if="store.timetableLoading && !store.timetableLoaded"
      message="Memuat data jadwal KRL..."
    />

    <ErrorState
      v-else-if="store.timetableError"
      title="Data jadwal KRL belum bisa dimuat"
      :message="store.timetableError"
      retry-label="Coba lagi"
      @retry="store.loadTimetable()"
    />

    <template v-else-if="index">
      <KrlSearchForm
        :key="formKey"
        :index="index"
        :today-iso="todayIso"
        :initial="formInitial"
        @submit="handleSubmit"
      />

      <section v-if="searchView" class="krl-results" aria-labelledby="krl-results-title">
        <div class="krl-results__head">
          <div>
            <h2 id="krl-results-title">
              {{ formatStationName(searchView.origin.name) }} → {{ formatStationName(searchView.destination.name) }}
            </h2>
            <p>
              {{ formatDateLabel(searchView.dateIso) }} · mulai pukul
              {{ secondsToTimeInput(searchView.afterSec) }}
            </p>
          </div>

          <span v-if="currentFavorite" class="status-pill status-pill--success">
            <BookmarkCheck :size="14" aria-hidden="true" />
            Tersimpan
          </span>
          <button
            v-else
            type="button"
            class="btn-app btn-app--ghost btn-app--sm"
            :disabled="saveBusy"
            @click="saveCurrentRoute"
          >
            <Bookmark :size="16" aria-hidden="true" />
            <span>{{ saveBusy ? 'Menyimpan...' : 'Simpan rute' }}</span>
          </button>
        </div>

        <div v-if="!searchView.withinValidity" class="krl-notice" role="status">
          <Info :size="20" aria-hidden="true" />
          <p>
            Tanggal ini di luar masa berlaku data ({{ formatMediumDate(meta?.validFrom ?? '') }} s.d.
            {{ formatMediumDate(meta?.validUntil ?? '') }}). Jadwal bisa sudah berubah; cek aplikasi
            resmi KAI Commuter sebelum berangkat.
          </p>
        </div>

        <div v-if="!searchView.serviceAvailable" class="krl-notice krl-notice--stacked" role="status">
          <Info :size="20" aria-hidden="true" />
          <div>
            <h3>{{ searchView.weekend ? 'Jadwal akhir pekan belum tersedia' : 'Tidak ada layanan pada tanggal ini' }}</h3>
            <p>
              Data yang tersimpan baru memuat jadwal hari kerja (Senin–Jumat).
              <template v-if="searchView.nextServiceDateIso">
                Hari kerja berikutnya: {{ formatDateLabel(searchView.nextServiceDateIso) }}.
              </template>
            </p>
            <button
              v-if="searchView.nextServiceDateIso"
              type="button"
              class="btn-app btn-app--primary btn-app--sm krl-notice__action"
              @click="searchNextDate"
            >
              Cari {{ formatDateLabel(searchView.nextServiceDateIso) }}
            </button>
          </div>
        </div>

        <EmptyState
          v-else-if="searchView.itineraries.length === 0"
          title="Tidak ada keberangkatan mulai jam itu"
          :message="`Jadwal hari kerja ${formatStationName(searchView.origin.name)} ke ${formatStationName(searchView.destination.name)} pada tanggal ini sudah berakhir untuk waktu yang dipilih.`"
          :icon="TrainFront"
        >
          <div class="krl-empty-actions">
            <button type="button" class="btn-app btn-app--ghost" @click="searchFromMidnight">
              Cari mulai 00:00
            </button>
            <button
              v-if="searchView.nextServiceDateIso"
              type="button"
              class="btn-app btn-app--primary"
              @click="searchNextDate"
            >
              Cari {{ formatDateLabel(searchView.nextServiceDateIso) }}
            </button>
          </div>
        </EmptyState>

        <template v-else>
          <p class="krl-results__count" aria-live="polite">
            {{ searchView.itineraries.length }} pilihan keberangkatan terbaik
          </p>
          <ul class="krl-results__list">
            <li v-for="itinerary in visibleResults" :key="itinerary.departSec">
              <KrlItineraryCard :index="index" :itinerary="itinerary" />
            </li>
          </ul>
          <button
            v-if="hasHiddenResults"
            type="button"
            class="btn-app btn-app--ghost krl-results__more"
            @click="showAllResults = true"
          >
            Tampilkan semua ({{ searchView.itineraries.length }})
          </button>
          <p class="krl-results__hint">
            Tanda (+1) berarti jam setelah tengah malam hari berikutnya. Minimal waktu transit 5 menit.
          </p>
        </template>
      </section>

      <section class="krl-section" aria-labelledby="krl-favorites-title">
        <div class="krl-section__head">
          <h2 id="krl-favorites-title">Rute tersimpan</h2>
          <p>Pasangan stasiun yang sering dipakai keluarga.</p>
        </div>

        <LoadingState
          v-if="store.favoritesLoading && !store.favoritesLoaded"
          message="Memuat rute tersimpan..."
        />

        <ErrorState
          v-else-if="store.favoritesError"
          title="Rute tersimpan belum bisa dimuat"
          :message="store.favoritesError"
          retry-label="Coba lagi"
          @retry="retryFavorites"
        />

        <EmptyState
          v-else-if="favoriteViews.length === 0"
          title="Belum ada rute tersimpan"
          message="Cari jadwal di atas, lalu tekan Simpan rute supaya pasangan stasiun itu bisa dibuka lagi dengan satu ketukan."
          :icon="Bookmark"
        />

        <ul v-else class="fav-list">
          <li v-for="entry in favoriteViews" :key="entry.favorite.id" class="fav-card card-surface">
            <div class="fav-card__head">
              <div class="fav-card__title">
                <h3>{{ entry.label }}</h3>
                <p>{{ entry.routeLabel }}</p>
              </div>
              <div class="fav-card__actions">
                <button
                  type="button"
                  class="btn-app btn-app--ghost btn-app--sm"
                  @click="searchFavorite(entry.favorite)"
                >
                  Cari sekarang
                </button>
                <button
                  type="button"
                  class="btn-app btn-app--ghost btn-app--sm"
                  :aria-label="`Hapus rute ${entry.label}`"
                  @click="pendingDelete = entry.favorite"
                >
                  Hapus
                </button>
              </div>
            </div>

            <ul v-if="entry.previewItems.length > 0" class="fav-next" aria-label="Keberangkatan berikutnya">
              <li v-for="item in entry.previewItems" :key="item.key">
                <strong>{{ item.timeLabel }}</strong>
                <span>{{ item.detailLabel }}</span>
              </li>
            </ul>
            <p v-else-if="entry.preview.nextServiceDateIso" class="fav-empty">
              Tidak ada keberangkatan lagi hari ini. Jadwal layanan berikutnya
              {{ formatDateLabel(entry.preview.nextServiceDateIso) }}.
            </p>
            <p v-else class="fav-empty">Belum ada keberangkatan untuk rute ini.</p>
          </li>
        </ul>
      </section>

      <section class="krl-section" aria-labelledby="krl-lines-title">
        <div class="krl-section__head">
          <h2 id="krl-lines-title">Jalur Commuter Line</h2>
          <p>Pilih jalur untuk melihat urutan stasiun dan pola perjalanannya.</p>
        </div>

        <ul class="line-grid">
          <li v-for="entry in lineViews" :key="entry.line.id" class="line-card card-surface">
            <span
              class="line-card__mark"
              :style="{ backgroundColor: entry.line.color }"
              aria-hidden="true"
            ></span>
            <div class="line-card__body">
              <h3>{{ entry.line.name }}</h3>
              <p>{{ entry.endpointLabel }}</p>
              <p class="line-card__meta">{{ entry.stationCount }} stasiun · {{ entry.tripCount }} jadwal</p>
              <RouterLink
                :to="{ name: 'krl-line', params: { routeId: entry.line.id } }"
                class="text-link"
              >
                Lihat rute<span class="sr-only"> {{ entry.line.name }}</span>
                <ArrowRight :size="16" aria-hidden="true" />
              </RouterLink>
            </div>
          </li>
        </ul>
      </section>

      <footer v-if="meta" class="krl-source">
        <p>
          Sumber jadwal:
          <a :href="meta.sourceUrl" target="_blank" rel="noopener noreferrer">{{ meta.source }}</a>
          ({{ meta.license }}), data GAPEKA KAI Commuter hari kerja. Cocokkan dengan aplikasi resmi
          Access by KAI atau KAI Commuter sebelum berangkat.
        </p>
      </footer>
    </template>

    <ConfirmDialog
      :open="pendingDelete !== null"
      title="Hapus rute tersimpan?"
      :message="`Rute ${pendingDeleteLabel} akan dihapus dari daftar keluarga. Kamu bisa menyimpannya lagi kapan saja dari hasil pencarian.`"
      confirm-label="Hapus rute"
      cancel-label="Batal"
      danger
      :busy="deletingId !== null"
      @confirm="confirmDeleteFavorite"
      @cancel="pendingDelete = null"
    />
  </div>
</template>

<style scoped>
.krl-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}

.krl-hero h1 {
  font-size: var(--text-display);
  letter-spacing: -0.04em;
}

.krl-hero__lead {
  max-width: 38rem;
  margin-top: var(--space-2);
  color: var(--color-text-muted);
}

.krl-hero__meta {
  margin-top: var(--space-2);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.krl-results {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.krl-results__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.krl-results__head h2 {
  font-size: var(--text-xl);
  letter-spacing: -0.02em;
}

.krl-results__head p {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.krl-results__count {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.krl-results__list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.krl-results__more {
  align-self: flex-start;
}

.krl-results__hint {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.krl-notice {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-4);
  color: var(--color-heading);
  background: var(--tone-butter);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.krl-notice > svg {
  flex: none;
  margin-top: 2px;
  color: var(--color-warning-icon);
}

.krl-notice p {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.krl-notice h3 {
  font-size: var(--text-base);
  margin-bottom: var(--space-1);
}

.krl-notice--stacked > div {
  min-width: 0;
}

.krl-notice__action {
  margin-top: var(--space-3);
}

.krl-empty-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-2);
}

.krl-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.krl-section__head h2 {
  font-size: var(--text-xl);
  letter-spacing: -0.02em;
}

.krl-section__head p {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.fav-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.fav-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
}

.fav-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-2);
}

.fav-card__title {
  min-width: 0;
}

.fav-card__title h3 {
  font-size: var(--text-lg);
  letter-spacing: -0.02em;
}

.fav-card__title p {
  margin-top: 2px;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.fav-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.fav-next {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.fav-next li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-border);
}

.fav-next strong {
  font-size: var(--text-base);
  color: var(--color-heading);
}

.fav-next span {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.fav-empty {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.line-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.line-card {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-4);
}

.line-card__mark {
  flex: 0 0 0.4rem;
  width: 0.4rem;
  align-self: stretch;
  min-height: 2.5rem;
  border-radius: var(--radius-pill);
}

.line-card__body {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.line-card__body h3 {
  font-size: var(--text-lg);
  letter-spacing: -0.02em;
}

.line-card__body p {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.line-card__meta {
  font-size: var(--text-xs) !important;
}

.krl-source {
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-border);
}

.krl-source p {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.krl-source a {
  font-weight: 700;
  color: var(--color-primary-strong);
  text-decoration: underline;
  text-underline-offset: 3px;
}

@media (min-width: 640px) {
  .line-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-4);
  }

  .fav-card,
  .line-card {
    padding: var(--space-5);
  }
}

@media (min-width: 960px) {
  .krl-page {
    gap: var(--space-8);
  }
}
</style>
