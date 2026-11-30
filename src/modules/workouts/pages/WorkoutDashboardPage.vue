<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from 'vue'
import {
  ChevronRight,
  Clock,
  ClipboardList,
  Dumbbell,
  Plus,
  RotateCcw,
  Search,
  User,
  Users
} from 'lucide-vue-next'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import WorkoutSubNav from '@/modules/workouts/components/WorkoutSubNav.vue'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { filterWorkoutPlans } from '@/modules/workouts/services/workoutService'
import { useWorkoutsStore } from '@/modules/workouts/stores/workouts'
import type { PlanMemberFilter } from '@/modules/workouts/types/workout'

const householdStore = useHouseholdStore()
const workoutsStore = useWorkoutsStore()

const searchId = useId()
const memberSelectId = useId()

const searchQuery = ref('')
const memberFilter = ref<PlanMemberFilter>('all')
const activeOnly = ref(false)

onMounted(() => {
  if (householdStore.family?.id) {
    void workoutsStore.loadOverview()
  }
})

watch(
  () => householdStore.family?.id,
  (familyId) => {
    if (familyId && !workoutsStore.loaded && !workoutsStore.loading) {
      void workoutsStore.loadOverview()
    }
  }
)

const memberNameById = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {}
  for (const member of householdStore.members) {
    map[member.id] = member.displayName
  }
  return map
})

const hasActiveFilter = computed(
  () => searchQuery.value.trim().length > 0 || memberFilter.value !== 'all' || activeOnly.value
)

const filteredPlans = computed(() =>
  filterWorkoutPlans(workoutsStore.plans, {
    query: searchQuery.value,
    memberFilter: memberFilter.value,
    activeOnly: activeOnly.value
  })
)

function resolveMemberLabel(memberId: string | null): string {
  if (!memberId) return 'Seluruh Keluarga'
  return memberNameById.value[memberId] ?? 'Anggota Keluarga'
}

function resetFilters(): void {
  searchQuery.value = ''
  memberFilter.value = 'all'
  activeOnly.value = false
}
</script>

<template>
  <section class="workout-page">
    <WorkoutSubNav />

    <header class="page-head">
      <div>
        <p class="eyebrow">Workout Keluarga</p>
        <h1 class="page-title">Program Latihan</h1>
        <p class="page-subtitle">
          Susun program latihan per anggota keluarga dan kelola pustaka gerakan Anda.
        </p>
      </div>

      <div class="page-actions">
        <RouterLink to="/workout/exercises" class="btn-app btn-app--ghost">
          <Dumbbell :size="18" aria-hidden="true" />
          <span>Pustaka Gerakan</span>
        </RouterLink>
        <RouterLink to="/workout/plans/new" class="btn-app btn-app--primary">
          <Plus :size="18" aria-hidden="true" />
          <span>Buat Program</span>
        </RouterLink>
      </div>
    </header>

    <LoadingState v-if="workoutsStore.loading && !workoutsStore.loaded" message="Memuat data workout..." />

    <ErrorState
      v-else-if="workoutsStore.error"
      title="Gagal memuat modul workout"
      :message="workoutsStore.error"
      retry-label="Muat ulang"
      @retry="workoutsStore.loadOverview(true)"
    />

    <template v-else>
      <div class="stats-strip" aria-label="Ringkasan workout">
        <div class="stat-card">
          <span class="stat-card__label">Program aktif</span>
          <strong class="stat-card__value">{{ workoutsStore.activePlansCount }}</strong>
          <span class="stat-card__meta">dari {{ workoutsStore.plans.length }} total program</span>
        </div>
        <div class="stat-card">
          <span class="stat-card__label">Pustaka gerakan</span>
          <strong class="stat-card__value">{{ workoutsStore.exercises.length }}</strong>
          <span class="stat-card__meta">{{ workoutsStore.categories.length }} kategori</span>
        </div>
      </div>

      <div v-if="workoutsStore.plans.length > 0" class="filter-bar">
        <div class="search-wrap">
          <Search :size="18" class="search-icon" aria-hidden="true" />
          <label :for="searchId" class="sr-only">Cari program latihan</label>
          <input
            :id="searchId"
            v-model="searchQuery"
            type="search"
            class="form-control search-input"
            placeholder="Cari nama program atau tujuan..."
          />
        </div>

        <div class="filter-controls">
          <label :for="memberSelectId" class="sr-only">Filter anggota keluarga</label>
          <select :id="memberSelectId" v-model="memberFilter" class="form-select filter-select">
            <option value="all">Semua anggota</option>
            <option value="family">Seluruh Keluarga</option>
            <option v-for="member in householdStore.activeMembers" :key="member.id" :value="member.id">
              {{ member.displayName }}
            </option>
          </select>

          <button
            type="button"
            class="chip-toggle"
            :class="{ 'is-active': activeOnly }"
            :aria-pressed="activeOnly"
            @click="activeOnly = !activeOnly"
          >
            Hanya aktif
          </button>

          <button
            v-if="hasActiveFilter"
            type="button"
            class="btn-reset"
            @click="resetFilters"
          >
            <RotateCcw :size="16" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <EmptyState
        v-if="workoutsStore.plans.length === 0 && workoutsStore.exercises.length === 0"
        title="Mulai dengan menambahkan gerakan"
        message="Tambahkan beberapa gerakan ke Pustaka Gerakan terlebih dahulu, lalu susun menjadi Program Latihan keluarga."
        :icon="Dumbbell"
      >
        <RouterLink to="/workout/exercises" class="btn-app btn-app--primary">
          <Plus :size="18" aria-hidden="true" />
          <span>Buka Pustaka Gerakan</span>
        </RouterLink>
      </EmptyState>

      <EmptyState
        v-else-if="workoutsStore.plans.length === 0"
        title="Belum ada program latihan"
        message="Anda sudah memiliki gerakan di pustaka. Susun program latihan pertama untuk diri sendiri atau seluruh keluarga."
        :icon="ClipboardList"
      >
        <RouterLink to="/workout/plans/new" class="btn-app btn-app--primary">
          <Plus :size="18" aria-hidden="true" />
          <span>Buat Program Pertama</span>
        </RouterLink>
      </EmptyState>

      <EmptyState
        v-else-if="filteredPlans.length === 0"
        title="Program tidak ditemukan"
        message="Coba ubah kata kunci pencarian atau filter anggota keluarga."
        :icon="Search"
      >
        <button type="button" class="btn-app btn-app--ghost" @click="resetFilters">
          <RotateCcw :size="16" aria-hidden="true" />
          <span>Reset Filter</span>
        </button>
      </EmptyState>

      <div v-else class="plan-grid">
        <RouterLink
          v-for="plan in filteredPlans"
          :key="plan.id"
          :to="`/workout/plans/${plan.id}`"
          class="plan-card"
          :class="{ 'is-inactive': !plan.isActive }"
        >
          <div class="plan-card__top">
            <span class="member-badge">
              <Users v-if="!plan.memberId" :size="14" aria-hidden="true" />
              <User v-else :size="14" aria-hidden="true" />
              <span>{{ resolveMemberLabel(plan.memberId) }}</span>
            </span>

            <span class="status-pill" :class="plan.isActive ? 'status-pill--active' : 'status-pill--muted'">
              {{ plan.isActive ? 'Aktif' : 'Nonaktif' }}
            </span>
          </div>

          <h2 class="plan-card__title">{{ plan.name }}</h2>
          <p v-if="plan.goal" class="plan-card__goal">{{ plan.goal }}</p>
          <p v-else-if="plan.description" class="plan-card__goal">{{ plan.description }}</p>

          <div class="plan-card__footer">
            <div class="plan-card__meta">
              <span>
                <Dumbbell :size="15" aria-hidden="true" />
                {{ plan.itemCount }} gerakan
              </span>
              <span v-if="plan.estimatedDurationMinutes">
                <Clock :size="15" aria-hidden="true" />
                {{ plan.estimatedDurationMinutes }} mnt
              </span>
            </div>
            <ChevronRight :size="18" class="plan-card__arrow" aria-hidden="true" />
          </div>
        </RouterLink>
      </div>
    </template>
  </section>
</template>

<style scoped>
.workout-page {
  display: flex;
  flex-direction: column;
}

.page-head {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin-bottom: var(--space-6);
}

.page-title {
  font-size: var(--text-2xl);
  margin-top: var(--space-1);
}

.page-subtitle {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.page-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

@media (min-width: 720px) {
  .page-head {
    flex-direction: row;
    align-items: flex-end;
    justify-content: space-between;
  }
}

.stats-strip {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
  margin-bottom: var(--space-5);
}

.stat-card {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--space-4);
  background: var(--tone-mint);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.stat-card__label {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-primary-strong);
}

.stat-card__value {
  font-family: var(--font-heading);
  font-size: var(--text-2xl);
  color: var(--color-heading);
}

.stat-card__meta {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.filter-bar {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin-bottom: var(--space-5);
}

@media (min-width: 720px) {
  .filter-bar {
    flex-direction: row;
    align-items: center;
  }
}

.search-wrap {
  position: relative;
  flex: 1;
}

.search-icon {
  position: absolute;
  top: 50%;
  left: var(--space-3);
  transform: translateY(-50%);
  color: var(--color-text-muted);
  pointer-events: none;
}

.search-input {
  min-height: var(--touch-target);
  padding-left: 2.5rem;
  border-radius: var(--radius-md);
  border-color: var(--color-border-strong);
}

.filter-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.filter-select {
  min-height: var(--touch-target);
  width: auto;
  min-width: 11rem;
  border-radius: var(--radius-md);
  border-color: var(--color-border-strong);
}

.chip-toggle {
  min-height: var(--touch-target);
  padding: 0 var(--space-3);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-text-muted);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
}

.chip-toggle.is-active {
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
  border-color: var(--color-primary-strong);
}

.btn-reset {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-height: var(--touch-target);
  padding: 0 var(--space-3);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-text-muted);
  background: transparent;
  border: 0;
}

.plan-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
}

@media (min-width: 640px) {
  .plan-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.plan-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-5);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  transition:
    border-color var(--duration-fast),
    box-shadow var(--duration-fast),
    transform var(--duration-fast);
}

.plan-card:hover {
  border-color: var(--color-primary);
  box-shadow: var(--shadow-sm);
  transform: translateY(-1px);
}

.plan-card.is-inactive {
  opacity: 0.78;
}

.plan-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.member-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: 2px var(--space-2);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
  border-radius: var(--radius-pill);
}

.status-pill {
  padding: 2px var(--space-2);
  font-size: var(--text-xs);
  font-weight: 700;
  border-radius: var(--radius-pill);
}

.status-pill--active {
  color: var(--color-success);
  background: var(--color-success-soft);
}

.status-pill--muted {
  color: var(--color-text-muted);
  background: var(--color-surface-muted);
}

.plan-card__title {
  font-size: var(--text-lg);
  margin-top: var(--space-1);
}

.plan-card__goal {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.plan-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-top: auto;
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-border);
}

.plan-card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-text-muted);
}

.plan-card__meta span {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
}

.plan-card__arrow {
  color: var(--color-text-muted);
}
</style>
