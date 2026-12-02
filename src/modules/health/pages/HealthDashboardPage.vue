<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Info, Stethoscope, Users } from 'lucide-vue-next'
import MemberSelect from '@/components/common/MemberSelect.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import HealthProfileForm from '@/modules/health/components/HealthProfileForm.vue'
import HealthSubNav from '@/modules/health/components/HealthSubNav.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { useHealthStore } from '@/modules/health/stores/health'
import { formatDueLabel, formatMeasurementSummary } from '@/modules/health/services/healthService'
import { BLOOD_TYPE_LABELS, type HealthProfileInput } from '@/modules/health/types/health'
import { formatMediumDate } from '@/utils/date'

const householdStore = useHouseholdStore()
const healthStore = useHealthStore()
const toast = useToast()

const profileFormOpen = ref(false)
const profileSaving = ref(false)

const alerts = computed(() => healthStore.alerts)
const activeMedications = computed(() => healthStore.activeMedications)
const upcomingVaccinations = computed(() => healthStore.upcomingVaccinations)
const upcomingFollowUps = computed(() => healthStore.upcomingFollowUps)
const latestMeasurement = computed(() => healthStore.latestMeasurement)
const recentVisits = computed(() => healthStore.visitsSorted.slice(0, 3))

const hasAnyRecord = computed(
  () =>
    healthStore.hasProfile ||
    healthStore.vaccinations.length > 0 ||
    healthStore.medications.length > 0 ||
    healthStore.measurements.length > 0 ||
    healthStore.visits.length > 0
)

const bloodLabel = computed(() =>
  BLOOD_TYPE_LABELS[healthStore.profile?.bloodType ?? 'unknown']
)

onMounted(() => {
  void healthStore.ensureLoaded()
})

function retryLoad(): void {
  const target = healthStore.memberId
  if (target) void healthStore.loadForMember(target)
}

async function handleMemberChange(memberId: string): Promise<void> {
  profileFormOpen.value = false
  try {
    await healthStore.setMember(memberId)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal memuat data anggota tersebut.')
  }
}

function openProfileForm(): void {
  profileFormOpen.value = true
}

async function handleSaveProfile(payload: HealthProfileInput): Promise<void> {
  profileSaving.value = true
  try {
    await healthStore.saveProfile(payload)
    toast.success('Profil kesehatan tersimpan.')
    profileFormOpen.value = false
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan profil kesehatan.')
  } finally {
    profileSaving.value = false
  }
}

function medicationSummary(medicationId: string): string {
  const medication = healthStore.medications.find((item) => item.id === medicationId)
  if (!medication) return ''
  return [medication.dose, medication.frequency, medication.purpose]
    .filter((part): part is string => Boolean(part))
    .join(' · ')
}
</script>

<template>
  <div class="health-page">
    <HealthSubNav />

    <header class="health-hero">
      <div>
        <h1>Kesehatan Keluarga</h1>
        <p>
          Catatan imunisasi, obat, pengukuran, dan kunjungan per anggota keluarga.
          <template v-if="healthStore.memberName">
            Untuk {{ healthStore.memberName }}<template v-if="healthStore.memberAgeLabel"> ({{ healthStore.memberAgeLabel }})</template>.
          </template>
        </p>
      </div>

      <MemberSelect
        :members="householdStore.activeMembers"
        :model-value="healthStore.memberId"
        @update:model-value="handleMemberChange"
      />
    </header>

    <LoadingState v-if="healthStore.loading && !healthStore.loaded" message="Memuat catatan kesehatan..." />

    <ErrorState
      v-else-if="healthStore.error"
      title="Catatan kesehatan belum bisa dimuat"
      :message="healthStore.error"
      retry-label="Coba lagi"
      @retry="retryLoad"
    />

    <EmptyState
      v-else-if="householdStore.activeMembers.length === 0"
      title="Belum ada anggota keluarga"
      message="Tambahkan profil anggota keluarga di Pengaturan agar catatan kesehatan tersimpan untuk orang yang tepat."
      :icon="Users"
    >
      <RouterLink to="/settings" class="btn-app btn-app--primary">Buka Pengaturan Keluarga</RouterLink>
    </EmptyState>

    <template v-else-if="healthStore.loaded">
      <EmptyState
        v-if="!hasAnyRecord"
        title="Belum ada catatan kesehatan"
        message="Mulai dari profil singkat (golongan darah, alergi), lalu tambahkan imunisasi atau obat bila ada."
        :icon="Stethoscope"
      >
        <button type="button" class="btn-app btn-app--primary" @click="openProfileForm">
          Isi profil kesehatan
        </button>
      </EmptyState>

      <HealthProfileForm
        v-if="profileFormOpen"
        :initial="healthStore.profile"
        :saving="profileSaving"
        @submit="handleSaveProfile"
        @cancel="profileFormOpen = false"
      />

      <template v-if="hasAnyRecord">
        <section class="profile-card" aria-labelledby="health-profile-title">
          <div class="profile-head">
            <div>
              <p class="profile-eyebrow">Profil kesehatan</p>
              <h2 id="health-profile-title">{{ healthStore.memberName }}</h2>
              <p class="profile-meta">Golongan darah {{ bloodLabel }}</p>
            </div>
            <button type="button" class="btn-app btn-app--ghost btn-app--sm" @click="openProfileForm">
              Ubah profil
            </button>
          </div>

          <dl class="profile-grid">
            <div class="profile-item">
              <dt>Alergi</dt>
              <dd>{{ healthStore.profile?.allergies || 'Belum dicatat' }}</dd>
            </div>
            <div class="profile-item">
              <dt>Kondisi / riwayat</dt>
              <dd>{{ healthStore.profile?.conditions || 'Belum dicatat' }}</dd>
            </div>
          </dl>

          <p v-if="healthStore.profile?.notes" class="profile-notes">{{ healthStore.profile.notes }}</p>
        </section>

        <section v-if="alerts.length > 0" class="alerts-card" aria-labelledby="health-alerts-title">
          <h2 id="health-alerts-title" class="section-title">Perlu perhatian</h2>
          <ul class="alert-list">
            <li v-for="alert in alerts" :key="alert.id" class="alert-item">
              <span
                class="status-pill"
                :class="alert.severity === 'overdue' ? 'status-pill--danger' : 'status-pill--muted'"
              >
                {{ alert.severity === 'overdue' ? 'Terlambat' : 'Segera' }}
              </span>
              <div class="alert-body">
                <strong>{{ alert.title }}</strong>
                <p>{{ alert.detail }} · {{ formatDueLabel(alert.date) }}</p>
              </div>
              <RouterLink :to="alert.route" class="text-link alert-link">Lihat</RouterLink>
            </li>
          </ul>
        </section>

        <section v-if="activeMedications.length > 0" class="section-block" aria-labelledby="health-meds-title">
          <div class="section-head">
            <h2 id="health-meds-title" class="section-title">Sedang diminum</h2>
            <RouterLink :to="{ name: 'health-medications' }" class="text-link">Semua obat</RouterLink>
          </div>
          <ul class="mini-list">
            <li v-for="medication in activeMedications.slice(0, 4)" :key="medication.id" class="mini-item">
              <strong>{{ medication.name }}</strong>
              <p>{{ medicationSummary(medication.id) || 'Tanpa keterangan dosis' }}</p>
            </li>
          </ul>
        </section>

        <section
          v-if="upcomingVaccinations.length > 0"
          class="section-block"
          aria-labelledby="health-vaccines-title"
        >
          <div class="section-head">
            <h2 id="health-vaccines-title" class="section-title">Imunisasi terdekat</h2>
            <RouterLink :to="{ name: 'health-vaccinations' }" class="text-link">Semua imunisasi</RouterLink>
          </div>
          <ul class="mini-list">
            <li v-for="vaccination in upcomingVaccinations.slice(0, 3)" :key="vaccination.id" class="mini-item">
              <strong>{{ vaccination.vaccineName }}<template v-if="vaccination.doseLabel"> ({{ vaccination.doseLabel }})</template></strong>
              <p>{{ formatMediumDate(vaccination.nextDueOn ?? '') }} · {{ formatDueLabel(vaccination.nextDueOn) }}</p>
            </li>
          </ul>
        </section>

        <section
          v-if="upcomingFollowUps.length > 0"
          class="section-block"
          aria-labelledby="health-followups-title"
        >
          <div class="section-head">
            <h2 id="health-followups-title" class="section-title">Kontrol lanjutan</h2>
            <RouterLink :to="{ name: 'health-visits' }" class="text-link">Semua kunjungan</RouterLink>
          </div>
          <ul class="mini-list">
            <li v-for="visit in upcomingFollowUps.slice(0, 3)" :key="visit.id" class="mini-item">
              <strong>{{ visit.place || 'Kontrol lanjutan' }}</strong>
              <p>{{ formatMediumDate(visit.followUpOn ?? '') }} · {{ formatDueLabel(visit.followUpOn) }}</p>
            </li>
          </ul>
        </section>

        <section v-if="latestMeasurement" class="latest-card" aria-labelledby="health-latest-title">
          <h2 id="health-latest-title" class="section-title">Pengukuran terakhir</h2>
          <p class="latest-value">{{ formatMeasurementSummary(latestMeasurement) }}</p>
          <p class="latest-date">{{ formatMediumDate(latestMeasurement.measuredOn) }}</p>
          <RouterLink :to="{ name: 'health-measurements' }" class="text-link">Lihat semua pengukuran</RouterLink>
        </section>

        <section v-if="recentVisits.length > 0" class="section-block" aria-labelledby="health-visits-title">
          <div class="section-head">
            <h2 id="health-visits-title" class="section-title">Kunjungan terakhir</h2>
            <RouterLink :to="{ name: 'health-visits' }" class="text-link">Semua kunjungan</RouterLink>
          </div>
          <ul class="mini-list">
            <li v-for="visit in recentVisits" :key="visit.id" class="mini-item">
              <strong>{{ formatMediumDate(visit.visitedOn) }} · {{ visit.place || 'Tanpa tempat' }}</strong>
              <p>{{ visit.reason || visit.diagnosis || 'Tanpa keluhan tercatat' }}</p>
            </li>
          </ul>
        </section>

        <aside class="health-note" aria-label="Catatan privasi dan batasan">
          <span class="health-note__icon" aria-hidden="true"><Info :size="18" aria-hidden="true" /></span>
          <p>
            Catatan ini untuk mengingat riwayat, bukan pengganti pemeriksaan. Data tersimpan privat per keluarga dan
            hanya bisa dibuka oleh akun pemilik keluarga.
          </p>
        </aside>
      </template>
    </template>
  </div>
</template>

<style scoped>
.health-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.health-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-3);
}

.health-hero h1 {
  font-size: var(--text-2xl);
}

.health-hero p {
  max-width: 36rem;
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.profile-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--tone-lavender);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.profile-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-2);
}

.profile-eyebrow {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-primary-strong);
}

.profile-head h2 {
  margin-top: 2px;
  font-size: var(--text-xl);
}

.profile-meta {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.profile-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
  margin: 0;
}

.profile-item dt {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.profile-item dd {
  margin: var(--space-1) 0 0;
  font-size: var(--text-sm);
  color: var(--color-heading);
}

.profile-notes {
  padding-top: var(--space-2);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
  border-top: 1px solid var(--color-border);
}

.section-title {
  font-size: var(--text-lg);
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.section-block {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.alerts-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-left: 4px solid var(--color-danger);
  border-radius: var(--radius-lg);
}

.alert-list,
.mini-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.alert-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) 0;
  border-top: 1px solid var(--color-border);
}

.alert-body {
  flex: 1 1 12rem;
  min-width: 0;
}

.alert-body strong {
  font-size: var(--text-sm);
  color: var(--color-heading);
}

.alert-body p {
  margin-top: 2px;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

/* Tautan "Lihat" diberi lebar minimum agar target sentuh tetap 44px. */
.alert-link {
  justify-content: center;
  min-width: var(--touch-target);
  padding-inline: var(--space-2);
}

.mini-item {
  padding: var(--space-2) 0;
  border-top: 1px solid var(--color-border);
}

.mini-item strong {
  font-size: var(--text-sm);
  color: var(--color-heading);
}

.mini-item p {
  margin-top: 2px;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.latest-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.latest-value {
  font-family: var(--font-heading);
  font-size: var(--text-lg);
  font-weight: 700;
  color: var(--color-heading);
}

.latest-date {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.health-note {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  padding: var(--space-3);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  background: var(--color-surface-muted);
  border-radius: var(--radius-md);
}

.health-note__icon {
  flex: none;
  margin-top: 1px;
  color: var(--color-primary-strong);
}

@media (min-width: 640px) {
  .profile-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
