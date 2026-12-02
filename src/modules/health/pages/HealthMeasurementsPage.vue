<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Pencil, Plus, Ruler, Trash2 } from 'lucide-vue-next'
import MemberSelect from '@/components/common/MemberSelect.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import HealthSubNav from '@/modules/health/components/HealthSubNav.vue'
import MeasurementForm from '@/modules/health/components/MeasurementForm.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { useHealthStore } from '@/modules/health/stores/health'
import { formatMeasurementSummary } from '@/modules/health/services/healthService'
import type {
  HealthMeasurement,
  HealthMeasurementInput
} from '@/modules/health/types/health'
import { formatMediumDate } from '@/utils/date'

const householdStore = useHouseholdStore()
const healthStore = useHealthStore()
const toast = useToast()

const formOpen = ref(false)
const editingId = ref<string | null>(null)
const deleteTarget = ref<HealthMeasurement | null>(null)
const deleting = ref(false)

const measurements = computed(() => healthStore.measurementsSorted)
const editingMeasurement = computed(
  () => healthStore.measurements.find((item) => item.id === editingId.value) ?? null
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

function beginEdit(measurement: HealthMeasurement): void {
  editingId.value = measurement.id
  formOpen.value = false
}

function closeForm(): void {
  formOpen.value = false
  editingId.value = null
}

async function handleSubmit(payload: HealthMeasurementInput): Promise<void> {
  try {
    if (editingId.value) {
      await healthStore.updateMeasurement(editingId.value, payload)
      toast.success('Pengukuran diperbarui.')
    } else {
      await healthStore.addMeasurement(payload)
      toast.success('Pengukuran ditambahkan.')
    }
    closeForm()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan pengukuran.')
  }
}

function requestDelete(measurement: HealthMeasurement): void {
  deleteTarget.value = measurement
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value
  if (!target) return
  deleting.value = true
  try {
    await healthStore.deleteMeasurement(target.id)
    toast.success('Pengukuran dihapus.')
    deleteTarget.value = null
    if (editingId.value === target.id) closeForm()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghapus pengukuran.')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="health-page">
    <HealthSubNav />

    <header class="health-hero">
      <div>
        <h1>Pengukuran</h1>
        <p>
          Catat berat, tinggi, tekanan darah, dan suhu dari waktu ke waktu.
          <template v-if="healthStore.memberName">Untuk {{ healthStore.memberName }}.</template>
        </p>
      </div>

      <MemberSelect
        :members="householdStore.activeMembers"
        :model-value="healthStore.memberId"
        @update:model-value="handleMemberChange"
      />
    </header>

    <LoadingState v-if="healthStore.loading && !healthStore.loaded" message="Memuat pengukuran..." />

    <ErrorState
      v-else-if="healthStore.error"
      title="Pengukuran belum bisa dimuat"
      :message="healthStore.error"
      retry-label="Coba lagi"
      @retry="retryLoad"
    />

    <template v-else-if="healthStore.loaded">
      <div class="page-actions">
        <button type="button" class="btn-app btn-app--primary" @click="openCreate">
          <Plus :size="18" aria-hidden="true" />
          <span>Tambah pengukuran</span>
        </button>
      </div>

      <MeasurementForm
        v-if="formOpen || editingId"
        :key="editingId ?? 'new'"
        :initial="editingMeasurement"
        :saving="healthStore.saving"
        @submit="handleSubmit"
        @cancel="closeForm"
      />

      <EmptyState
        v-if="measurements.length === 0"
        title="Belum ada pengukuran"
        message="Tambahkan satu pengukuran (misalnya berat badan atau tekanan darah) untuk mulai melihat riwayatnya."
        :icon="Ruler"
      >
        <button type="button" class="btn-app btn-app--primary" @click="openCreate">Tambah pengukuran pertama</button>
      </EmptyState>

      <ul v-else class="measure-list">
        <li v-for="measurement in measurements" :key="measurement.id" class="measure-card">
          <div class="measure-main">
            <p class="measure-date">{{ formatMediumDate(measurement.measuredOn) }}</p>
            <p class="measure-values">{{ formatMeasurementSummary(measurement) }}</p>
            <p v-if="measurement.notes" class="measure-notes">{{ measurement.notes }}</p>
          </div>

          <div class="measure-actions">
            <button type="button" class="btn-app btn-app--ghost btn-app--sm" @click="beginEdit(measurement)">
              <Pencil :size="16" aria-hidden="true" />
              <span>Ubah<span class="sr-only"> pengukuran {{ formatMediumDate(measurement.measuredOn) }}</span></span>
            </button>
            <button type="button" class="btn-app btn-app--ghost btn-app--sm measure-delete" @click="requestDelete(measurement)">
              <Trash2 :size="16" aria-hidden="true" />
              <span>Hapus<span class="sr-only"> pengukuran {{ formatMediumDate(measurement.measuredOn) }}</span></span>
            </button>
          </div>
        </li>
      </ul>
    </template>

    <ConfirmDialog
      :open="deleteTarget !== null"
      title="Hapus pengukuran?"
      message="Satu catatan pengukuran akan dihapus permanen dari riwayat anggota tersebut."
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

.measure-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.measure-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.measure-date {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-primary-strong);
}

.measure-values {
  margin-top: 2px;
  font-family: var(--font-heading);
  font-size: var(--text-lg);
  font-weight: 700;
  color: var(--color-heading);
}

.measure-notes {
  margin-top: var(--space-1);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.measure-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.measure-delete {
  color: var(--color-danger-strong);
}

@media (min-width: 640px) {
  .measure-card {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }

  .measure-main {
    flex: 1;
    min-width: 0;
  }

  .measure-actions {
    flex-wrap: nowrap;
    flex-shrink: 0;
  }
}
</style>
