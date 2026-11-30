<script setup lang="ts">
import { ref } from 'vue'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-vue-next'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import { useToast } from '@/composables/useToast'
import { useWorkoutsStore } from '@/modules/workouts/stores/workouts'
import type { ExerciseCategory } from '@/modules/workouts/types/workout'

const props = defineProps<{
  exerciseCountByCategory: Record<string, number>
}>()

const workoutsStore = useWorkoutsStore()
const toast = useToast()

const newCategoryName = ref('')
const creating = ref(false)
const editingId = ref<string | null>(null)
const editingName = ref('')
const savingEdit = ref(false)
const deletingCategory = ref<ExerciseCategory | null>(null)
const deleting = ref(false)

async function handleCreate(): Promise<void> {
  const name = newCategoryName.value.trim()
  if (!name || creating.value) return

  creating.value = true
  try {
    await workoutsStore.createCategory(name)
    newCategoryName.value = ''
    toast.success('Kategori latihan ditambahkan.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menambahkan kategori.')
  } finally {
    creating.value = false
  }
}

function startEdit(category: ExerciseCategory): void {
  editingId.value = category.id
  editingName.value = category.name
}

function cancelEdit(): void {
  editingId.value = null
  editingName.value = ''
}

async function handleRename(categoryId: string): Promise<void> {
  const name = editingName.value.trim()
  if (!name || savingEdit.value) return

  savingEdit.value = true
  try {
    await workoutsStore.renameCategory(categoryId, name)
    cancelEdit()
    toast.success('Nama kategori diperbarui.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal mengubah nama kategori.')
  } finally {
    savingEdit.value = false
  }
}

async function confirmDelete(): Promise<void> {
  if (!deletingCategory.value || deleting.value) return

  deleting.value = true
  try {
    await workoutsStore.deleteCategory(deletingCategory.value.id)
    deletingCategory.value = null
    toast.success('Kategori latihan dihapus.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghapus kategori.')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <section class="category-panel" aria-label="Kelola kategori latihan">
    <h2 class="category-panel__title">Kategori Gerakan</h2>
    <p class="category-panel__hint">
      Kelompokkan gerakan, misalnya Kekuatan, Kardio, Mobilitas, atau Core.
    </p>

    <form class="category-panel__form" @submit.prevent="handleCreate">
      <label class="sr-only" for="new-exercise-category">Nama kategori baru</label>
      <input
        id="new-exercise-category"
        v-model="newCategoryName"
        type="text"
        class="form-control"
        placeholder="Tambah kategori baru..."
        maxlength="60"
        :disabled="creating"
      />
      <button
        type="submit"
        class="btn-app btn-app--primary"
        :disabled="creating || !newCategoryName.trim()"
      >
        <Plus :size="18" aria-hidden="true" />
        <span>Tambah</span>
      </button>
    </form>

    <ul v-if="workoutsStore.categories.length > 0" class="category-list">
      <li v-for="category in workoutsStore.categories" :key="category.id" class="category-row">
        <template v-if="editingId === category.id">
          <input
            v-model="editingName"
            type="text"
            class="form-control category-row__input"
            aria-label="Ubah nama kategori"
            maxlength="60"
            :disabled="savingEdit"
            @keydown.enter.prevent="handleRename(category.id)"
            @keydown.escape.prevent="cancelEdit"
          />
          <div class="category-row__actions">
            <button
              type="button"
              class="btn-icon"
              aria-label="Simpan nama kategori"
              :disabled="savingEdit || !editingName.trim()"
              @click="handleRename(category.id)"
            >
              <Check :size="18" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="btn-icon"
              aria-label="Batal ubah kategori"
              :disabled="savingEdit"
              @click="cancelEdit"
            >
              <X :size="18" aria-hidden="true" />
            </button>
          </div>
        </template>

        <template v-else>
          <div class="category-row__info">
            <span class="category-row__name">{{ category.name }}</span>
            <span class="category-row__count">
              {{ props.exerciseCountByCategory[category.id] ?? 0 }} gerakan
            </span>
          </div>
          <div class="category-row__actions">
            <button
              type="button"
              class="btn-icon"
              :aria-label="`Ubah kategori ${category.name}`"
              @click="startEdit(category)"
            >
              <Pencil :size="16" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="btn-icon btn-icon--danger"
              :aria-label="`Hapus kategori ${category.name}`"
              @click="deletingCategory = category"
            >
              <Trash2 :size="16" aria-hidden="true" />
            </button>
          </div>
        </template>
      </li>
    </ul>

    <p v-else class="category-panel__empty">Belum ada kategori. Tambahkan kategori pertama di atas.</p>

    <ConfirmDialog
      :open="deletingCategory !== null"
      title="Hapus kategori latihan?"
      :message="
        deletingCategory
          ? `Kategori '${deletingCategory.name}' akan dihapus. Gerakan di dalamnya tetap tersimpan tanpa kategori.`
          : ''
      "
      confirm-label="Ya, hapus"
      danger
      :busy="deleting"
      @cancel="deletingCategory = null"
      @confirm="confirmDelete"
    />
  </section>
</template>

<style scoped>
.category-panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  margin-bottom: var(--space-5);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.category-panel__title {
  font-size: var(--text-lg);
}

.category-panel__hint,
.category-panel__empty {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.category-panel__form {
  display: flex;
  gap: var(--space-2);
}

.category-panel__form .form-control {
  flex: 1;
  min-height: var(--touch-target);
  border-radius: var(--radius-md);
  border-color: var(--color-border-strong);
}

.category-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.category-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  background: var(--color-surface-muted);
  border-radius: var(--radius-md);
}

.category-row__info {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-2);
  min-width: 0;
}

.category-row__name {
  font-weight: 700;
  color: var(--color-heading);
}

.category-row__count {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.category-row__input {
  flex: 1;
  min-height: 2.5rem;
}

.category-row__actions {
  display: flex;
  gap: var(--space-1);
}

.btn-icon {
  display: inline-grid;
  place-items: center;
  width: var(--touch-target);
  height: var(--touch-target);
  color: var(--color-text-muted);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.btn-icon:hover:not(:disabled) {
  color: var(--color-primary-strong);
  border-color: var(--color-primary-strong);
}

.btn-icon--danger:hover:not(:disabled) {
  color: var(--color-danger);
  border-color: var(--color-danger);
  background: var(--color-danger-soft);
}
</style>
