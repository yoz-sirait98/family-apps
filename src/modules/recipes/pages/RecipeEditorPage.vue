<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, ChefHat } from 'lucide-vue-next'
import AiDraftBanner from '@/components/common/AiDraftBanner.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import RecipeForm from '@/modules/recipes/components/RecipeForm.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { consumePendingAiRecipeDraft } from '@/modules/recipes/services/recipeAiService'
import { useRecipesStore } from '@/modules/recipes/stores/recipes'
import type { RecipeDetail, SaveRecipeWithMediaInput } from '@/modules/recipes/types/recipe'

const route = useRoute()
const router = useRouter()
const householdStore = useHouseholdStore()
const recipesStore = useRecipesStore()
const toast = useToast()

const editingRecipeId = computed(() => {
  const raw = route.params.id
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : null
})

const isEditMode = computed(() => editingRecipeId.value !== null)

const initialRecipe = ref<RecipeDetail | null>(null)
const isAiDraft = ref(false)
const aiRemainingToday = ref<number | null>(null)
const loading = ref(false)
const loadError = ref<string | null>(null)
const saving = ref(false)

async function loadEditorData(): Promise<void> {
  loading.value = true
  loadError.value = null
  try {
    if (householdStore.family?.id && !recipesStore.loaded) {
      await recipesStore.loadOverview()
    }

    if (editingRecipeId.value) {
      isAiDraft.value = false
      aiRemainingToday.value = null
      initialRecipe.value = await recipesStore.fetchRecipeDetail(editingRecipeId.value)
    } else {
      const pending = consumePendingAiRecipeDraft()
      if (pending) {
        isAiDraft.value = true
        aiRemainingToday.value = pending.remainingToday
        initialRecipe.value = pending.recipe
      } else {
        isAiDraft.value = false
        aiRemainingToday.value = null
        initialRecipe.value = null
      }
    }
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : 'Gagal menyiapkan formulir resep.'
  } finally {
    loading.value = false
  }
}

watch(
  editingRecipeId,
  () => {
    void loadEditorData()
  },
  { immediate: true }
)

const existingCoverUrl = computed(() =>
  initialRecipe.value ? recipesStore.getCoverUrl(initialRecipe.value.coverImagePath) : null
)

async function handleCreateCategory(
  name: string,
  done: (createdId: string | null) => void
): Promise<void> {
  try {
    const created = await recipesStore.addCategory({ name })
    toast.success(`Kategori "${created.name}" ditambahkan.`)
    done(created.id)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal membuat kategori.')
    done(null)
  }
}

async function handleSubmit(payload: SaveRecipeWithMediaInput): Promise<void> {
  saving.value = true
  try {
    const result = await recipesStore.saveRecipe(payload)

    if (result.coverUploadError) {
      toast.error(result.coverUploadError)
      await router.replace({ name: 'recipe-edit', params: { id: result.recipeId } })
      return
    }

    toast.success(isEditMode.value ? 'Perubahan resep disimpan.' : 'Resep baru berhasil disimpan.')
    await router.push({ name: 'recipe-detail', params: { id: result.recipeId } })
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan resep.')
  } finally {
    saving.value = false
  }
}

function handleCancel(): void {
  if (editingRecipeId.value) {
    void router.push({ name: 'recipe-detail', params: { id: editingRecipeId.value } })
  } else {
    void router.push({ name: 'recipes' })
  }
}
</script>

<template>
  <div class="recipe-editor">
    <nav aria-label="Navigasi kembali">
      <RouterLink
        :to="editingRecipeId ? { name: 'recipe-detail', params: { id: editingRecipeId } } : { name: 'recipes' }"
        class="text-link"
      >
        <ArrowLeft :size="18" aria-hidden="true" />
        <span>{{ editingRecipeId ? 'Kembali ke detail resep' : 'Koleksi Resep' }}</span>
      </RouterLink>
    </nav>

    <header class="recipe-editor__head">
      <h1>{{ isEditMode ? 'Ubah Resep' : 'Tambah Resep Baru' }}</h1>
      <p>
        {{
          isEditMode
            ? 'Perbarui takaran bahan, urutan langkah, atau foto sampul masakan.'
            : 'Catat resep masakan keluarga dengan bahan dan tahapan yang terstruktur.'
        }}
      </p>
    </header>

    <AiDraftBanner
      v-if="isAiDraft && !loading && !loadError"
      title="Draf resep dari AI siap ditinjau"
      message="Periksa nama bahan, takaran, dan langkah memasak terlebih dahulu sebelum menyimpan ke koleksi resep."
      :remaining-today="aiRemainingToday"
    />

    <LoadingState v-if="loading" message="Menyiapkan formulir resep" />

    <ErrorState
      v-else-if="loadError"
      title="Formulir resep belum bisa dimuat"
      :message="loadError"
      retry-label="Coba lagi"
      @retry="loadEditorData"
    />

    <EmptyState
      v-else-if="isEditMode && !initialRecipe"
      title="Resep tidak ditemukan"
      message="Resep yang ingin diubah tidak tersedia atau sudah dihapus."
      :icon="ChefHat"
    >
      <RouterLink :to="{ name: 'recipes' }" class="btn-app btn-app--primary">
        Kembali ke Koleksi Resep
      </RouterLink>
    </EmptyState>

    <RecipeForm
      v-else
      :key="editingRecipeId ?? (isAiDraft ? 'create-ai' : 'create')"
      :initial-recipe="initialRecipe"
      :categories="recipesStore.categories"
      :existing-cover-url="existingCoverUrl"
      :busy="saving"
      :submit-label="isEditMode ? 'Simpan perubahan' : 'Simpan resep'"
      @submit="handleSubmit"
      @cancel="handleCancel"
      @create-category="handleCreateCategory"
    />
  </div>
</template>

<style scoped>
.recipe-editor {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.recipe-editor__head h1 {
  font-size: var(--text-2xl);
  font-weight: 800;
  letter-spacing: -0.03em;
}

.recipe-editor__head p {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
</style>
