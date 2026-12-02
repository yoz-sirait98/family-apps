<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { CheckCircle2, Pencil, Pill, Plus, Trash2 } from 'lucide-vue-next'
import MemberSelect from '@/components/common/MemberSelect.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import HealthSubNav from '@/modules/health/components/HealthSubNav.vue'
import MedicationForm from '@/modules/health/components/MedicationForm.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { useHealthStore } from '@/modules/health/stores/health'
import {
  getMedicationStatus,
  MEDICATION_STATUS_LABELS
} from '@/modules/health/services/healthService'
import type { HealthMedication, HealthMedicationInput } from '@/modules/health/types/health'
import { formatMediumDate } from '@/utils/date'

const householdStore = useHouseholdStore()
const healthStore = useHealthStore()
const toast = useToast()

const formOpen = ref(false)
const editingId = ref<string | null>(null)
const deleteTarget = ref<HealthMedication | null>(null)
const deleting = ref(false)
const stoppingId = ref<string | null>(null)

const medications = computed(() => healthStore.medicationsSorted)
const editingMedication = computed(
  () => healthStore.medications.find((item) => item.id === editingId.value) ?? null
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

function beginEdit(medication: HealthMedication): void {
  editingId.value = medication.id
  formOpen.value = false
}

function closeForm(): void {
  formOpen.value = false
  editingId.value = null
}

async function handleSubmit(payload: HealthMedicationInput): Promise<void> {
  try {
    if (editingId.value) {
      await healthStore.updateMedication(editingId.value, payload)
      toast.success('Catatan obat diperbarui.')
    } else {
      await healthStore.addMedication(payload)
      toast.success('Catatan obat ditambahkan.')
    }
    closeForm()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan catatan obat.')
  }
}

async function handleStop(medication: HealthMedication): Promise<void> {
  stoppingId.value = medication.id
  try {
    await healthStore.stopMedication(medication.id)
    toast.success(`"${medication.name}" ditandai dihentikan.`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghentikan catatan obat.')
  } finally {
    stoppingId.value = null
  }
}

function requestDelete(medication: HealthMedication): void {
  deleteTarget.value = medication
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value
  if (!target) return
  deleting.value = true
  try {
    await healthStore.deleteMedication(target.id)
    toast.success('Catatan obat dihapus.')
    deleteTarget.value = null
    if (editingId.value === target.id) closeForm()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghapus catatan obat.')
  } finally {
    deleting.value = false
  }
}

function statusLabel(medication: HealthMedication): string {
  return MEDICATION_STATUS_LABELS[getMedicationStatus(medication)]
}

function statusClass(medication: HealthMedication): string {
  return getMedicationStatus(medication) === 'active' ? 'status-pill--success' : 'status-pill--muted'
}

function periodLabel(medication: HealthMedication): string {
  if (medication.startedOn && medication.endedOn) {
    return `${formatMediumDate(medication.startedOn)} - ${formatMediumDate(medication.endedOn)}`
  }
  if (medication.startedOn) return `Sejak ${formatMediumDate(medication.startedOn)}`
  if (medication.endedOn) return `Sampai ${formatMediumDate(medication.endedOn)}`
  return 'Tanggal tidak dicatat'
}
</script>

<template>
  <div class="health-page">
    <HealthSubNav />

    <header class="health-hero">
      <div>
        <h1>Obat</h1>
        <p>
          Catat obat yang sedang diminum, dosis, dan kapan berhenti.
          <template v-if="healthStore.memberName">Untuk {{ healthStore.memberName }}.</template>
        </p>
      </div>

      <MemberSelect
        :members="householdStore.activeMembers"
        :model-value="healthStore.memberId"
        @update:model-value="handleMemberChange"
      />
    </header>

    <LoadingState v-if="healthStore.loading && !healthStore.loaded" message="Memuat catatan obat..." />

    <ErrorState
      v-else-if="healthStore.error"
      title="Catatan obat belum bisa dimuat"
      :message="healthStore.error"
      retry-label="Coba lagi"
      @retry="retryLoad"
    />

    <template v-else-if="healthStore.loaded">
      <div class="page-actions">
        <button type="button" class="btn-app btn-app--primary" @click="openCreate">
          <Plus :size="18" aria-hidden="true" />
          <span>Tambah obat</span>
        </button>
      </div>

      <MedicationForm
        v-if="formOpen || editingId"
        :key="editingId ?? 'new'"
        :initial="editingMedication"
        :saving="healthStore.saving"
        @submit="handleSubmit"
        @cancel="closeForm"
      />

      <EmptyState
        v-if="medications.length === 0"
        title="Belum ada catatan obat"
        message="Tambahkan obat yang sedang diminum atau yang baru diresepkan agar dosis dan jadwalnya tidak terlupa."
        :icon="Pill"
      >
        <button type="button" class="btn-app btn-app--primary" @click="openCreate">Tambah obat pertama</button>
      </EmptyState>

      <ul v-else class="med-list">
        <li v-for="medication in medications" :key="medication.id" class="med-card">
          <div class="med-main">
            <div class="med-head">
              <h2 class="med-name">{{ medication.name }}</h2>
              <span class="status-pill" :class="statusClass(medication)">{{ statusLabel(medication) }}</span>
            </div>

            <p class="med-meta">
              <template v-if="medication.dose">{{ medication.dose }}</template>
              <template v-if="medication.frequency"> · {{ medication.frequency }}</template>
              <template v-if="medication.purpose"> · untuk {{ medication.purpose }}</template>
            </p>
            <p class="med-period">{{ periodLabel(medication) }}</p>
            <p v-if="medication.notes" class="med-notes">{{ medication.notes }}</p>
          </div>

          <div class="med-actions">
            <button
              v-if="getMedicationStatus(medication) === 'active'"
              type="button"
              class="btn-app btn-app--ghost btn-app--sm med-stop"
              :disabled="stoppingId === medication.id"
              @click="handleStop(medication)"
            >
              <CheckCircle2 :size="16" aria-hidden="true" />
              <span>{{ stoppingId === medication.id ? 'Menyimpan...' : 'Hentikan' }}</span>
            </button>
            <button type="button" class="btn-app btn-app--ghost btn-app--sm" @click="beginEdit(medication)">
              <Pencil :size="16" aria-hidden="true" />
              <span>Ubah<span class="sr-only"> {{ medication.name }}</span></span>
            </button>
            <button type="button" class="btn-app btn-app--ghost btn-app--sm med-delete" @click="requestDelete(medication)">
              <Trash2 :size="16" aria-hidden="true" />
              <span>Hapus<span class="sr-only"> {{ medication.name }}</span></span>
            </button>
          </div>
        </li>
      </ul>
    </template>

    <ConfirmDialog
      :open="deleteTarget !== null"
      title="Hapus catatan obat?"
      message="Catatan obat ini akan dihapus permanen dari riwayat anggota tersebut."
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

.med-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.med-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-left-width: 4px;
  border-left-color: var(--color-primary-soft);
  border-radius: var(--radius-lg);
}

.med-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.med-name {
  font-size: var(--text-base);
  letter-spacing: -0.01em;
}

.med-meta {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.med-period {
  margin-top: 2px;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.med-notes {
  margin-top: var(--space-1);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.med-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.med-stop {
  color: var(--color-success);
}

.med-delete {
  color: var(--color-danger-strong);
}

@media (min-width: 640px) {
  .med-card {
    flex-direction: row;
    align-items: flex-start;
    justify-content: space-between;
  }

  .med-main {
    flex: 1;
    min-width: 0;
  }

  .med-actions {
    flex-wrap: nowrap;
    flex-shrink: 0;
  }
}
</style>
