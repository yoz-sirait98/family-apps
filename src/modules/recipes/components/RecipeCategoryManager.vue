<script setup lang="ts">
import { ref } from 'vue'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-vue-next'
import FormField from '@/components/common/FormField.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import { useToast } from '@/composables/useToast'
import { useRecipesStore } from '@/modules/recipes/stores/recipes'
import type { RecipeCategory } from '@/modules/recipes/types/recipe'

defineProps<{
  categories: RecipeCategory[]
  recipeCountByCategory: Record<string, number>
}>()

const emit = defineEmits<{
  close: []
}>()

const recipesStore = useRecipesStore()
const toast = useToast()

const newCategoryName = ref('')
const newCategoryError = ref<string | undefined>()
const adding = ref(false)

const editingId = ref<string | null>(null)
const editingName = ref('')
const editingError = ref<string | undefined>()
const savingEdit = ref(false)

const pendingDelete = ref<RecipeCategory | null>(null)
const deleting = ref(false)

function toMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

async function handleCreateCategory(): Promise<void> {
  const trimmed = newCategoryName.value.trim()
  if (!trimmed) {
    newCategoryError.value = 'Nama kategori wajib diisi.'
    return
  }

  newCategoryError.value = undefined
  adding.value = true
  try {
    await recipesStore.addCategory({ name: trimmed })
    newCategoryName.value = ''
    toast.success(`Kategori "${trimmed}" ditambahkan.`)
  } catch (err) {
    newCategoryError.value = toMessage(err, 'Gagal menambahkan kategori.')
  } finally {
    adding.value = false
  }
}

function startEdit(category: RecipeCategory): void {
  editingId.value = category.id
  editingName.value = category.name
  editingError.value = undefined
}

function cancelEdit(): void {
  editingId.value = null
  editingName.value = ''
  editingError.value = undefined
}

async function handleSaveEdit(categoryId: string): Promise<void> {
  const trimmed = editingName.value.trim()
  if (!trimmed) {
    editingError.value = 'Nama kategori wajib diisi.'
    return
  }

  editingError.value = undefined
  savingEdit.value = true
  try {
    await recipesStore.renameCategory(categoryId, { name: trimmed })
    editingId.value = null
    toast.success('Nama kategori diperbarui.')
  } catch (err) {
    editingError.value = toMessage(err, 'Gagal memperbarui kategori.')
  } finally {
    savingEdit.value = false
  }
}

async function handleConfirmDelete(): Promise<void> {
  const target = pendingDelete.value
  if (!target) return

  deleting.value = true
  try {
    await recipesStore.removeCategory(target.id)
    toast.success(`Kategori "${target.name}" dihapus.`)
    pendingDelete.value = null
  } catch (err) {
    toast.error(toMessage(err, 'Gagal menghapus kategori.'))
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <section class="card-surface category-manager" aria-labelledby="category-manager-heading">
    <div class="category-manager__head">
      <div>
        <h2 id="category-manager-heading">Kelola kategori resep</h2>
        <p class="category-manager__sub">Kelompokkan masakan seperti Lauk Harian, Sayur, Kue, atau Bekal Anak.</p>
      </div>
      <button type="button" class="btn-app btn-app--ghost" aria-label="Tutup panel kategori" @click="emit('close')">
        <X :size="18" aria-hidden="true" />
        <span>Tutup</span>
      </button>
    </div>

    <form class="category-manager__add-form" novalidate @submit.prevent="handleCreateCategory">
      <div class="category-manager__add-input">
        <FormField v-slot="{ id, describedBy, invalid }" label="Kategori baru" :error="newCategoryError">
          <input
            :id="id"
            v-model="newCategoryName"
            type="text"
            class="field-input"
            maxlength="60"
            placeholder="Contoh: Masakan Rumahan"
            :aria-describedby="describedBy"
            :aria-invalid="invalid || undefined"
            :disabled="adding"
          />
        </FormField>
      </div>
      <button type="submit" class="btn-app btn-app--primary category-manager__add-btn" :disabled="adding">
        <Plus :size="18" aria-hidden="true" />
        <span>{{ adding ? 'Menambah' : 'Tambah' }}</span>
      </button>
    </form>

    <p v-if="categories.length === 0" class="category-manager__empty">
      Belum ada kategori. Tambahkan kategori di atas bila ingin mengelompokkan resep.
    </p>

    <ul v-else class="category-manager__list">
      <li v-for="category in categories" :key="category.id" class="list-card category-manager__row">
        <template v-if="editingId === category.id">
          <form class="category-manager__edit-form" novalidate @submit.prevent="handleSaveEdit(category.id)">
            <div class="category-manager__edit-field">
              <FormField
                v-slot="{ id, describedBy, invalid }"
                :label="`Ubah nama kategori ${category.name}`"
                :error="editingError"
              >
                <input
                  :id="id"
                  v-model="editingName"
                  type="text"
                  class="field-input"
                  maxlength="60"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid || undefined"
                  :disabled="savingEdit"
                />
              </FormField>
            </div>
            <div class="category-manager__row-actions">
              <button type="submit" class="btn-app btn-app--primary" :disabled="savingEdit">
                <Check :size="18" aria-hidden="true" />
                <span>Simpan</span>
              </button>
              <button type="button" class="btn-app btn-app--ghost" :disabled="savingEdit" @click="cancelEdit">
                Batal
              </button>
            </div>
          </form>
        </template>

        <template v-else>
          <div class="category-manager__info">
            <strong>{{ category.name }}</strong>
            <span class="category-manager__count">
              {{ recipeCountByCategory[category.id] ?? 0 }} resep
            </span>
          </div>
          <div class="category-manager__row-actions">
            <button
              type="button"
              class="btn-app btn-app--ghost category-manager__icon-btn"
              :aria-label="`Ubah kategori ${category.name}`"
              @click="startEdit(category)"
            >
              <Pencil :size="18" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="btn-app btn-app--ghost category-manager__icon-btn category-manager__delete-btn"
              :aria-label="`Hapus kategori ${category.name}`"
              @click="pendingDelete = category"
            >
              <Trash2 :size="18" aria-hidden="true" />
            </button>
          </div>
        </template>
      </li>
    </ul>

    <ConfirmDialog
      :open="pendingDelete !== null"
      title="Hapus kategori resep?"
      :message="`Kategori &quot;${pendingDelete?.name ?? ''}&quot; akan dihapus. Resep di dalamnya tetap aman dan berpindah menjadi Tanpa kategori.`"
      confirm-label="Hapus kategori"
      danger
      :busy="deleting"
      @confirm="handleConfirmDelete"
      @cancel="pendingDelete = null"
    />
  </section>
</template>

<style scoped>
.category-manager {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.category-manager__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
}

.category-manager__head h2 {
  font-size: var(--text-lg);
}

.category-manager__sub,
.category-manager__empty,
.category-manager__count {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.category-manager__add-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.category-manager__add-input {
  flex: 1;
  min-width: 0;
}

.category-manager__list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.category-manager__info {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  overflow-wrap: anywhere;
}

.category-manager__row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.category-manager__icon-btn {
  min-width: var(--touch-target);
  padding-inline: var(--space-3);
}

.category-manager__delete-btn {
  color: var(--color-danger-strong);
}

.category-manager__edit-form {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-3);
  width: 100%;
}

.category-manager__edit-field {
  flex: 1;
  min-width: 0;
}

@media (min-width: 640px) {
  .category-manager__add-form {
    flex-direction: row;
    align-items: flex-end;
  }

  .category-manager__add-btn {
    flex: none;
  }

  .category-manager__edit-form {
    flex-direction: row;
    align-items: flex-end;
  }
}
</style>
