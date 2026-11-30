<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Clock,
  Dumbbell,
  Pencil,
  Power,
  Trash2,
  User,
  Users
} from 'lucide-vue-next'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import {
  formatPlanItemTarget,
  getExerciseTypeShortLabel
} from '@/modules/workouts/services/workoutService'
import { useWorkoutsStore } from '@/modules/workouts/stores/workouts'
import type { WorkoutPlanDetail } from '@/modules/workouts/types/workout'

const route = useRoute()
const router = useRouter()
const householdStore = useHouseholdStore()
const workoutsStore = useWorkoutsStore()
const toast = useToast()

const planId = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))

const plan = ref<WorkoutPlanDetail | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)
const toggling = ref(false)
const showDeleteConfirm = ref(false)
const deleting = ref(false)

const memberLabel = computed(() => {
  if (!plan.value?.memberId) return 'Seluruh Keluarga'
  const member = householdStore.members.find((m) => m.id === plan.value?.memberId)
  return member?.displayName ?? 'Anggota Keluarga'
})

async function loadPlan(): Promise<void> {
  if (!householdStore.family?.id || !planId.value) return
  loading.value = true
  error.value = null
  try {
    const detail = await workoutsStore.getPlanDetail(planId.value)
    if (!detail) {
      error.value = 'Program latihan tidak ditemukan atau sudah dihapus.'
      plan.value = null
      return
    }
    plan.value = detail
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Gagal memuat detail program latihan.'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadPlan()
})

watch(
  () => [householdStore.family?.id, planId.value] as const,
  ([familyId, id]) => {
    if (familyId && id) {
      void loadPlan()
    }
  }
)

async function handleToggleActive(): Promise<void> {
  if (!plan.value || toggling.value) return
  const nextActive = !plan.value.isActive
  toggling.value = true
  try {
    await workoutsStore.togglePlanActive(plan.value.id, nextActive)
    plan.value = { ...plan.value, isActive: nextActive }
    toast.success(nextActive ? 'Program latihan diaktifkan.' : 'Program latihan dinonaktifkan.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal mengubah status program.')
  } finally {
    toggling.value = false
  }
}

async function handleDelete(): Promise<void> {
  if (!plan.value || deleting.value) return
  deleting.value = true
  try {
    await workoutsStore.deletePlan(plan.value.id)
    toast.success('Program latihan dihapus.')
    await router.push('/workout')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghapus program latihan.')
  } finally {
    deleting.value = false
    showDeleteConfirm.value = false
  }
}
</script>

<template>
  <section class="detail-page">
    <div class="back-row">
      <RouterLink to="/workout" class="back-link">
        <ArrowLeft :size="18" aria-hidden="true" />
        <span>Kembali ke Program Latihan</span>
      </RouterLink>
    </div>

    <LoadingState v-if="loading" message="Memuat detail program..." />

    <ErrorState
      v-else-if="error"
      title="Program tidak dapat dimuat"
      :message="error"
      retry-label="Muat ulang"
      @retry="loadPlan"
    />

    <template v-else-if="plan">
      <header class="detail-card">
        <div class="detail-card__badges">
          <span class="member-badge">
            <Users v-if="!plan.memberId" :size="14" aria-hidden="true" />
            <User v-else :size="14" aria-hidden="true" />
            <span>{{ memberLabel }}</span>
          </span>
          <span class="status-pill" :class="plan.isActive ? 'status-pill--active' : 'status-pill--muted'">
            {{ plan.isActive ? 'Aktif' : 'Nonaktif' }}
          </span>
        </div>

        <h1 class="detail-title">{{ plan.name }}</h1>
        <p v-if="plan.goal" class="detail-goal">{{ plan.goal }}</p>
        <p v-if="plan.description" class="detail-desc">{{ plan.description }}</p>

        <div class="detail-meta">
          <span>
            <Dumbbell :size="16" aria-hidden="true" />
            {{ plan.items.length }} gerakan
          </span>
          <span v-if="plan.estimatedDurationMinutes">
            <Clock :size="16" aria-hidden="true" />
            Estimasi {{ plan.estimatedDurationMinutes }} menit
          </span>
        </div>

        <div class="detail-actions">
          <RouterLink :to="`/workout/plans/${plan.id}/edit`" class="btn-app btn-app--primary">
            <Pencil :size="17" aria-hidden="true" />
            <span>Ubah Program</span>
          </RouterLink>
          <button
            type="button"
            class="btn-app btn-app--ghost"
            :disabled="toggling"
            @click="handleToggleActive"
          >
            <Power :size="17" aria-hidden="true" />
            <span>{{ plan.isActive ? 'Nonaktifkan' : 'Aktifkan' }}</span>
          </button>
          <button
            type="button"
            class="btn-app btn-app--ghost btn-delete"
            @click="showDeleteConfirm = true"
          >
            <Trash2 :size="17" aria-hidden="true" />
            <span>Hapus</span>
          </button>
        </div>
      </header>

      <section class="items-section">
        <h2 class="section-title">Urutan Gerakan</h2>

        <ol class="plan-items">
          <li v-for="(item, index) in plan.items" :key="item.id" class="plan-item">
            <span class="plan-item__order">{{ index + 1 }}</span>
            <div class="plan-item__body">
              <div class="plan-item__head">
                <h3 class="plan-item__name">{{ item.exerciseName }}</h3>
                <span class="type-badge">{{ getExerciseTypeShortLabel(item.exerciseType) }}</span>
              </div>
              <p class="plan-item__target">{{ formatPlanItemTarget(item) }}</p>
              <p v-if="item.muscleGroup || item.equipment" class="plan-item__sub">
                {{ [item.muscleGroup, item.equipment].filter(Boolean).join(' · ') }}
              </p>
              <p v-if="item.notes" class="plan-item__notes">{{ item.notes }}</p>
            </div>
          </li>
        </ol>
      </section>
    </template>

    <ConfirmDialog
      :open="showDeleteConfirm"
      title="Hapus program latihan?"
      :message="
        plan
          ? `Program '${plan.name}' akan dihapus. Riwayat sesi workout yang pernah dicatat tetap tersimpan.`
          : ''
      "
      confirm-label="Ya, hapus"
      danger
      :busy="deleting"
      @cancel="showDeleteConfirm = false"
      @confirm="handleDelete"
    />
  </section>
</template>

<style scoped>
.detail-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--touch-target);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-primary-strong);
}

.detail-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-5);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.detail-card__badges {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.member-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: 2px var(--space-3);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
  border-radius: var(--radius-pill);
}

.status-pill {
  padding: 2px var(--space-3);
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

.detail-title {
  font-size: var(--text-2xl);
}

.detail-goal {
  font-size: var(--text-base);
  font-weight: 600;
  color: var(--color-heading);
}

.detail-desc {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.detail-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-text-muted);
}

.detail-meta span {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
}

.detail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-border);
}

.btn-delete {
  color: var(--color-danger);
  border-color: var(--color-danger);
}

.btn-delete:hover:not(:disabled) {
  color: var(--color-danger-strong);
  background: var(--color-danger-soft);
  border-color: var(--color-danger-strong);
}

.items-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.section-title {
  font-size: var(--text-lg);
}

.plan-items {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.plan-item {
  display: flex;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.plan-item__order {
  display: inline-grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  flex: 0 0 2rem;
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-on-primary);
  background: var(--color-primary);
  border-radius: var(--radius-pill);
}

.plan-item__body {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.plan-item__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.plan-item__name {
  font-size: var(--text-base);
}

.type-badge {
  padding: 2px var(--space-2);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
  border-radius: var(--radius-pill);
}

.plan-item__target {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-primary-strong);
}

.plan-item__sub,
.plan-item__notes {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.plan-item__notes {
  font-style: italic;
}
</style>
