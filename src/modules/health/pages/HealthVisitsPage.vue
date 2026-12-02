<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Pencil, Plus, Stethoscope, Trash2 } from 'lucide-vue-next'
import MemberSelect from '@/components/common/MemberSelect.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import HealthSubNav from '@/modules/health/components/HealthSubNav.vue'
import VisitForm from '@/modules/health/components/VisitForm.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { useHealthStore } from '@/modules/health/stores/health'
import { formatDueLabel, getDueStatus } from '@/modules/health/services/healthService'
import type { HealthVisit, HealthVisitInput } from '@/modules/health/types/health'
import { formatMediumDate } from '@/utils/date'

const householdStore = useHouseholdStore()
const healthStore = useHealthStore()
const toast = useToast()

const formOpen = ref(false)
const editingId = ref<string | null>(null)
const deleteTarget = ref<HealthVisit | null>(null)
const deleting = ref(false)

const visits = computed(() => healthStore.visitsSorted)
const editingVisit = computed(
  () => healthStore.visits.find((item) => item.id === editingId.value) ?? null
)

onMounted(() => {
  void healthStore.ensureLoaded()
})

function retryLoad(): void {
  const target = healthStore.memberId
  if (target) void healthStore.loadForMember(target)
}

async function handleMemberChange(memberId: string): Promise<void> {
  closeForm()
  try {
    await healthStore.setMember(memberId)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal memuat data anggota tersebut.')
  }
}

function openCreate(): void {
  editingId.value = null
  formOpen.value = true
}

function beginEdit(visit: HealthVisit): void {
  editingId.value = visit.id
  formOpen.value = false
}

function closeForm(): void {
  formOpen.value = false
  editingId.value = null
}

async function handleSubmit(payload: HealthVisitInput): Promise<void> {
  try {
    if (editingId.value) {
      await healthStore.updateVisit(editingId.value, payload)
      toast.success('Catatan kunjungan diperbarui.')
    } else {
      await healthStore.addVisit(payload)
      toast.success('Catatan kunjungan ditambahkan.')
    }
    closeForm()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan catatan kunjungan.')
  }
}

function requestDelete(visit: HealthVisit): void {
  deleteTarget.value = visit
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value
  if (!target) return
  deleting.value = true
  try {
    await healthStore.deleteVisit(target.id)
    toast.success('Catatan kunjungan dihapus.')
    deleteTarget.value = null
    if (editingId.value === target.id) closeForm()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghapus catatan kunjungan.')
  } finally {
    deleting.value = false
  }
}

function followUpClass(visit: HealthVisit): string {
  const status = getDueStatus(visit.followUpOn)
  if (status === 'overdue') return 'status-pill--danger'
  if (status === 'soon') return 'status-pill--soon'
  return 'status-pill--muted'
}
</script>

<template>
  <div class="health-page">
    <HealthSubNav />

    <header class="health-hero">
      <div>
        <h1>Kunjungan</h1>
        <p>
          Catat kunjungan ke dokter atau puskesmas, hasilnya, dan jadwal kontrol berikutnya.
          <template v-if="healthStore.memberName">Untuk {{ healthStore.memberName }}.</template>
        </p>
      </div>

      <MemberSelect
        :members="householdStore.activeMembers"
        :model-value="healthStore.memberId"
        @update:model-value="handleMemberChange"
      />
    </header>

    <LoadingState v-if="healthStore.loading && !healthStore.loaded" message="Memuat catatan kunjungan..." />

    <ErrorState
      v-else-if="healthStore.error"
      title="Catatan kunjungan belum bisa dimuat"
      :message="healthStore.error"
      retry-label="Coba lagi"
      @retry="retryLoad"
    />

    <template v-else-if="healthStore.loaded">
      <div class="page-actions">
        <button type="button" class="btn-app btn-app--primary" @click="openCreate">
          <Plus :size="18" aria-hidden="true" />
          <span>Tambah kunjungan</span>
        </button>
      </div>

      <VisitForm
        v-if="formOpen || editingId"
        :key="editingId ?? 'new'"
        :initial="editingVisit"
        :saving="healthStore.saving"
        @submit="handleSubmit"
        @cancel="closeForm"
      />

      <EmptyState
        v-if="visits.length === 0"
        title="Belum ada catatan kunjungan"
        message="Tambahkan kunjungan terakhir agar keluhan, hasil, dan jadwal kontrol berikutnya tersimpan."
        :icon="Stethoscope"
      >
        <button type="button" class="btn-app btn-app--primary" @click="openCreate">Tambah kunjungan pertama</button>
      </EmptyState>

      <ul v-else class="visit-list">
        <li v-for="visit in visits" :key="visit.id" class="visit-card">
          <div class="visit-main">
            <div class="visit-head">
              <h2 class="visit-title">{{ formatMediumDate(visit.visitedOn) }} · {{ visit.place || 'Tanpa tempat' }}</h2>
              <span v-if="visit.followUpOn" class="status-pill" :class="followUpClass(visit)">
                Kontrol {{ formatDueLabel(visit.followUpOn) }}
              </span>
            </div>

            <p v-if="visit.doctorName" class="visit-doctor">{{ visit.doctorName }}</p>
            <p class="visit-reason">
              <template v-if="visit.reason">{{ visit.reason }}</template>
              <template v-else>Keluhan tidak dicatat</template>
            </p>
            <p v-if="visit.diagnosis" class="visit-diagnosis">Hasil: {{ visit.diagnosis }}</p>
            <p v-if="visit.followUpOn" class="visit-followup">
              Kontrol berikutnya {{ formatMediumDate(visit.followUpOn) }}
            </p>
            <p v-if="visit.notes" class="visit-notes">{{ visit.notes }}</p>
          </div>

          <div class="visit-actions">
            <button type="button" class="btn-app btn-app--ghost btn-app--sm" @click="beginEdit(visit)">
              <Pencil :size="16" aria-hidden="true" />
              <span>Ubah<span class="sr-only"> kunjungan {{ formatMediumDate(visit.visitedOn) }}</span></span>
            </button>
            <button type="button" class="btn-app btn-app--ghost btn-app--sm visit-delete" @click="requestDelete(visit)">
              <Trash2 :size="16" aria-hidden="true" />
              <span>Hapus<span class="sr-only"> kunjungan {{ formatMediumDate(visit.visitedOn) }}</span></span>
            </button>
          </div>
        </li>
      </ul>
    </template>

    <ConfirmDialog
      :open="deleteTarget !== null"
      title="Hapus catatan kunjungan?"
      message="Catatan kunjungan ini akan dihapus permanen dari riwayat anggota tersebut."
      confirm-label="Hapus catatan"
      cancel-label="Batal"
      danger
      :busy="deleting"
      @confirm="confirmDelete"
      @cancel="deleteTarget = null"
    />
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

.page-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.visit-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.visit-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-left-width: 4px;
  border-left-color: var(--color-primary);
  border-radius: var(--radius-lg);
}

.visit-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.visit-title {
  font-size: var(--text-base);
  letter-spacing: -0.01em;
}

.visit-doctor {
  margin-top: 2px;
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-primary-strong);
}

.visit-reason {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text);
}

.visit-diagnosis,
.visit-followup,
.visit-notes {
  margin-top: 2px;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.visit-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.visit-delete {
  color: var(--color-danger-strong);
}

.status-pill--soon {
  color: var(--color-warning-icon);
  background: var(--tone-butter);
  border-color: var(--color-warning-icon);
}

@media (min-width: 640px) {
  .visit-card {
    flex-direction: row;
    align-items: flex-start;
    justify-content: space-between;
  }

  .visit-main {
    flex: 1;
    min-width: 0;
  }

  .visit-actions {
    flex-wrap: nowrap;
    flex-shrink: 0;
  }
}
</style>
