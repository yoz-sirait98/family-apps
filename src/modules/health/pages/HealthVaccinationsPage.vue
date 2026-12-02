<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Pencil, Plus, Syringe, Trash2 } from 'lucide-vue-next'
import MemberSelect from '@/components/common/MemberSelect.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import HealthSubNav from '@/modules/health/components/HealthSubNav.vue'
import VaccinationForm from '@/modules/health/components/VaccinationForm.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { useHealthStore } from '@/modules/health/stores/health'
import { formatDueLabel, getDueStatus } from '@/modules/health/services/healthService'
import type {
  HealthVaccination,
  HealthVaccinationInput
} from '@/modules/health/types/health'
import { formatMediumDate } from '@/utils/date'

const householdStore = useHouseholdStore()
const healthStore = useHealthStore()
const toast = useToast()

const formOpen = ref(false)
const editingId = ref<string | null>(null)
const deleteTarget = ref<HealthVaccination | null>(null)
const deleting = ref(false)

const vaccinations = computed(() => healthStore.vaccinationsSorted)
const editingVaccination = computed(
  () => healthStore.vaccinations.find((item) => item.id === editingId.value) ?? null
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

function beginEdit(vaccination: HealthVaccination): void {
  editingId.value = vaccination.id
  formOpen.value = false
}

function closeForm(): void {
  formOpen.value = false
  editingId.value = null
}

async function handleSubmit(payload: HealthVaccinationInput): Promise<void> {
  try {
    if (editingId.value) {
      await healthStore.updateVaccination(editingId.value, payload)
      toast.success('Catatan imunisasi diperbarui.')
    } else {
      await healthStore.addVaccination(payload)
      toast.success('Catatan imunisasi ditambahkan.')
    }
    closeForm()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan catatan imunisasi.')
  }
}

function requestDelete(vaccination: HealthVaccination): void {
  deleteTarget.value = vaccination
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value
  if (!target) return
  deleting.value = true
  try {
    await healthStore.deleteVaccination(target.id)
    toast.success('Catatan imunisasi dihapus.')
    deleteTarget.value = null
    if (editingId.value === target.id) closeForm()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghapus catatan imunisasi.')
  } finally {
    deleting.value = false
  }
}

function dueBadgeClass(vaccination: HealthVaccination): string {
  const status = getDueStatus(vaccination.nextDueOn)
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
        <h1>Imunisasi</h1>
        <p>
          Catat vaksin yang sudah diberikan dan jadwal berikutnya.
          <template v-if="healthStore.memberName">Untuk {{ healthStore.memberName }}.</template>
        </p>
      </div>

      <MemberSelect
        :members="householdStore.activeMembers"
        :model-value="healthStore.memberId"
        @update:model-value="handleMemberChange"
      />
    </header>

    <LoadingState v-if="healthStore.loading && !healthStore.loaded" message="Memuat catatan imunisasi..." />

    <ErrorState
      v-else-if="healthStore.error"
      title="Catatan imunisasi belum bisa dimuat"
      :message="healthStore.error"
      retry-label="Coba lagi"
      @retry="retryLoad"
    />

    <template v-else-if="healthStore.loaded">
      <div class="page-actions">
        <button type="button" class="btn-app btn-app--primary" @click="openCreate">
          <Plus :size="18" aria-hidden="true" />
          <span>Tambah imunisasi</span>
        </button>
      </div>

      <VaccinationForm
        v-if="formOpen || editingId"
        :key="editingId ?? 'new'"
        :initial="editingVaccination"
        :saving="healthStore.saving"
        @submit="handleSubmit"
        @cancel="closeForm"
      />

      <EmptyState
        v-if="vaccinations.length === 0"
        title="Belum ada catatan imunisasi"
        message="Tambahkan vaksin yang sudah diberikan atau jadwal berikutnya agar tanggalnya tidak terlupa."
        :icon="Syringe"
      >
        <button type="button" class="btn-app btn-app--primary" @click="openCreate">Tambah imunisasi pertama</button>
      </EmptyState>

      <ul v-else class="vaccine-list">
        <li v-for="vaccination in vaccinations" :key="vaccination.id" class="vaccine-card">
          <div class="vaccine-main">
            <div class="vaccine-head">
              <h2 class="vaccine-name">
                {{ vaccination.vaccineName }}
                <span v-if="vaccination.doseLabel" class="vaccine-dose">({{ vaccination.doseLabel }})</span>
              </h2>
              <span v-if="vaccination.nextDueOn" class="status-pill" :class="dueBadgeClass(vaccination)">
                {{ formatDueLabel(vaccination.nextDueOn) }}
              </span>
              <span v-else-if="vaccination.administeredOn" class="status-pill status-pill--success">
                Sudah diberikan
              </span>
            </div>

            <p class="vaccine-meta">
              <template v-if="vaccination.administeredOn">
                Diberikan {{ formatMediumDate(vaccination.administeredOn) }}
              </template>
              <template v-else>Belum tercatat diberikan</template>
              <template v-if="vaccination.nextDueOn">
                · Jadwal berikutnya {{ formatMediumDate(vaccination.nextDueOn) }}
              </template>
            </p>

            <p v-if="vaccination.place" class="vaccine-place">{{ vaccination.place }}</p>
            <p v-if="vaccination.notes" class="vaccine-notes">{{ vaccination.notes }}</p>
          </div>

          <div class="vaccine-actions">
            <button type="button" class="btn-app btn-app--ghost btn-app--sm" @click="beginEdit(vaccination)">
              <Pencil :size="16" aria-hidden="true" />
              <span>Ubah<span class="sr-only"> {{ vaccination.vaccineName }}</span></span>
            </button>
            <button type="button" class="btn-app btn-app--ghost btn-app--sm vaccine-delete" @click="requestDelete(vaccination)">
              <Trash2 :size="16" aria-hidden="true" />
              <span>Hapus<span class="sr-only"> {{ vaccination.vaccineName }}</span></span>
            </button>
          </div>
        </li>
      </ul>
    </template>

    <ConfirmDialog
      :open="deleteTarget !== null"
      title="Hapus catatan imunisasi?"
      message="Catatan vaksin ini akan dihapus permanen dari riwayat anggota tersebut."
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

.vaccine-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.vaccine-card {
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

.vaccine-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.vaccine-name {
  font-size: var(--text-base);
  letter-spacing: -0.01em;
}

.vaccine-dose {
  font-family: var(--font-body);
  font-size: var(--text-sm);
  font-weight: 500;
  color: var(--color-text-muted);
}

.vaccine-meta {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.vaccine-place {
  margin-top: 2px;
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-heading);
}

.vaccine-notes {
  margin-top: var(--space-1);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.vaccine-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.vaccine-delete {
  color: var(--color-danger-strong);
}

.status-pill--soon {
  color: var(--color-warning-icon);
  background: var(--tone-butter);
  border-color: var(--color-warning-icon);
}

@media (min-width: 640px) {
  .vaccine-card {
    flex-direction: row;
    align-items: flex-start;
    justify-content: space-between;
  }

  .vaccine-main {
    flex: 1;
    min-width: 0;
  }

  .vaccine-actions {
    flex-wrap: nowrap;
    flex-shrink: 0;
  }
}
</style>
