<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from 'vue'
import { ChefHat, FolderOpen, Heart, Plus, RotateCcw, Search, X } from 'lucide-vue-next'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import RecipeCard from '@/modules/recipes/components/RecipeCard.vue'
import RecipeCategoryManager from '@/modules/recipes/components/RecipeCategoryManager.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { filterAndSortRecipes } from '@/modules/recipes/services/recipeService'
import { useRecipesStore } from '@/modules/recipes/stores/recipes'
import {
  RECIPE_DIFFICULTIES,
  RECIPE_SORT_OPTIONS,
  type RecipeCategoryFilter,
  type RecipeDifficulty,
  type RecipeSortKey,
  type RecipeSummary
} from '@/modules/recipes/types/recipe'

const householdStore = useHouseholdStore()
const recipesStore = useRecipesStore()
const toast = useToast()

const searchInputId = useId()
const difficultySelectId = useId()
const sortSelectId = useId()

const searchQuery = ref('')
const categoryFilter = ref<RecipeCategoryFilter>('all')
const favoritesOnly = ref(false)
const difficultyFilter = ref<RecipeDifficulty | 'all'>('all')
const sortBy = ref<RecipeSortKey>('newest')
const showCategoryManager = ref(false)
const togglingFavoriteId = ref<string | null>(null)

onMounted(() => {
  if (householdStore.family?.id) {
    void recipesStore.loadOverview()
  }
})

watch(
  () => householdStore.family?.id,
  (familyId) => {
    if (familyId && !recipesStore.loaded && !recipesStore.loading) {
      void recipesStore.loadOverview()
    }
  }
)

watch(
  () => recipesStore.categories,
  (cats) => {
    if (
      categoryFilter.value !== 'all' &&
      categoryFilter.value !== 'uncategorized' &&
      !cats.some((c) => c.id === categoryFilter.value)
    ) {
      categoryFilter.value = 'all'
    }
  }
)

const recipeCountByCategory = computed<Record<string, number>>(() => {
  const counts: Record<string, number> = {}
  for (const recipe of recipesStore.recipes) {
    if (recipe.categoryId) {
      counts[recipe.categoryId] = (counts[recipe.categoryId] ?? 0) + 1
    }
  }
  return counts
})

const uncategorizedCount = computed(
  () => recipesStore.recipes.filter((recipe) => recipe.categoryId === null).length
)

const hasActiveFilter = computed(
  () =>
    searchQuery.value.trim().length > 0 ||
    categoryFilter.value !== 'all' ||
    favoritesOnly.value ||
    difficultyFilter.value !== 'all' ||
    sortBy.value !== 'newest'
)

const filteredRecipes = computed(() =>
  filterAndSortRecipes(recipesStore.recipes, {
    query: searchQuery.value,
    categoryFilter: categoryFilter.value,
    favoritesOnly: favoritesOnly.value,
    difficultyFilter: difficultyFilter.value,
    sortBy: sortBy.value
  })
)

const featuredRecipe = computed<RecipeSummary | null>(() => {
  if (hasActiveFilter.value || recipesStore.recipes.length < 2) {
    return null
  }
  return recipesStore.recipes.find((item) => item.isFavorite) ?? recipesStore.recipes[0] ?? null
})

const collectionRecipes = computed<RecipeSummary[]>(() => {
  const spotlight = featuredRecipe.value
  if (!spotlight) return filteredRecipes.value
  return filteredRecipes.value.filter((item) => item.id !== spotlight.id)
})

function selectAllCategories(): void {
  categoryFilter.value = 'all'
  favoritesOnly.value = false
}

function toggleFavoritesChip(): void {
  favoritesOnly.value = !favoritesOnly.value
}

function selectCategory(id: RecipeCategoryFilter): void {
  categoryFilter.value = categoryFilter.value === id ? 'all' : id
}

function resetFilters(): void {
  searchQuery.value = ''
  categoryFilter.value = 'all'
  favoritesOnly.value = false
  difficultyFilter.value = 'all'
  sortBy.value = 'newest'
}

async function handleToggleFavorite(recipe: RecipeSummary): Promise<void> {
  togglingFavoriteId.value = recipe.id
  try {
    const nextState = await recipesStore.toggleFavorite(recipe.id)
    toast.success(
      nextState ? `"${recipe.title}" ditandai favorit.` : `"${recipe.title}" dihapus dari favorit.`
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memperbarui status favorit.'
    toast.error(message)
  } finally {
    togglingFavoriteId.value = null
  }
}
</script>

<template>
  <div class="recipes-page">
    <header class="recipes-hero">
      <div class="recipes-hero__text">
        <h1>Koleksi Resep</h1>
        <p v-if="recipesStore.recipes.length > 0" class="recipes-hero__summary">
          {{ recipesStore.recipes.length }} resep tersimpan
          <template v-if="recipesStore.favoriteCount > 0">
            · {{ recipesStore.favoriteCount }} favorit
          </template>
          <template v-if="recipesStore.categories.length > 0">
            · {{ recipesStore.categories.length }} kategori
          </template>
        </p>
        <p v-else class="recipes-hero__summary">
          Simpan takaran bahan dan langkah masakan keluarga di satu tempat.
        </p>
      </div>

      <div class="recipes-hero__actions">
        <button
          type="button"
          class="btn-app btn-app--ghost"
          :aria-expanded="showCategoryManager"
          @click="showCategoryManager = !showCategoryManager"
        >
          <FolderOpen :size="18" aria-hidden="true" />
          <span>Kategori ({{ recipesStore.categories.length }})</span>
        </button>

        <RouterLink :to="{ name: 'recipe-create' }" class="btn-app btn-app--primary">
          <Plus :size="18" aria-hidden="true" />
          <span>Tambah resep</span>
        </RouterLink>
      </div>
    </header>

    <RecipeCategoryManager
      v-if="showCategoryManager"
      :categories="recipesStore.categories"
      :recipe-count-by-category="recipeCountByCategory"
      @close="showCategoryManager = false"
    />

    <LoadingState
      v-if="recipesStore.loading && !recipesStore.loaded"
      message="Memuat koleksi resep keluarga"
    />

    <ErrorState
      v-else-if="recipesStore.error"
      title="Koleksi resep belum bisa dimuat"
      :message="recipesStore.error"
      retry-label="Coba lagi"
      @retry="recipesStore.loadOverview(true)"
    />

    <EmptyState
      v-else-if="recipesStore.loaded && recipesStore.recipes.length === 0"
      title="Belum ada resep keluarga"
      message="Catat masakan andalan rumah beserta bahan dan langkah memasaknya agar mudah dibuka saat di dapur."
      :icon="ChefHat"
    >
      <RouterLink :to="{ name: 'recipe-create' }" class="btn-app btn-app--primary">
        <Plus :size="18" aria-hidden="true" />
        <span>Tulis resep pertama</span>
      </RouterLink>
    </EmptyState>

    <template v-else-if="recipesStore.recipes.length > 0">
      <!-- Sorotan pilihan dapur memecah keseragaman daftar saat pengguna belum memfilter pencarian -->
      <section
        v-if="featuredRecipe"
        class="recipes-spotlight"
        aria-labelledby="featured-recipe-heading"
      >
        <h2 id="featured-recipe-heading" class="sr-only">Sorotan resep keluarga</h2>
        <RecipeCard
          :recipe="featuredRecipe"
          :category-name="recipesStore.categoryNameOf(featuredRecipe.categoryId)"
          :cover-url="recipesStore.getCoverUrl(featuredRecipe.coverImagePath)"
          featured
          :toggling-favorite="togglingFavoriteId === featuredRecipe.id"
          @toggle-favorite="handleToggleFavorite"
        />
      </section>

      <section class="recipes-browser" aria-labelledby="collection-heading">
        <div class="card-surface recipes-toolbar">
          <div class="recipes-toolbar__top">
            <div class="recipes-toolbar__search">
              <label :for="searchInputId" class="recipes-toolbar__label">Cari nama masakan, bahan, atau asal</label>
              <div class="recipes-toolbar__search-box">
                <Search class="recipes-toolbar__search-icon" :size="18" aria-hidden="true" />
                <input
                  :id="searchInputId"
                  v-model="searchQuery"
                  type="search"
                  class="field-input recipes-toolbar__search-input"
                  placeholder="Misalnya ayam, bawang putih, atau Resep Ibu"
                />
                <button
                  v-if="searchQuery"
                  type="button"
                  class="recipes-toolbar__clear-btn"
                  aria-label="Bersihkan kata pencarian"
                  @click="searchQuery = ''"
                >
                  <X :size="16" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div class="recipes-toolbar__selects">
              <div class="recipes-toolbar__select-group">
                <label :for="difficultySelectId" class="recipes-toolbar__label">Kesulitan</label>
                <select :id="difficultySelectId" v-model="difficultyFilter" class="field-input">
                  <option value="all">Semua tingkat</option>
                  <option v-for="diff in RECIPE_DIFFICULTIES" :key="diff.value" :value="diff.value">
                    {{ diff.label }}
                  </option>
                </select>
              </div>

              <div class="recipes-toolbar__select-group">
                <label :for="sortSelectId" class="recipes-toolbar__label">Urutkan</label>
                <select :id="sortSelectId" v-model="sortBy" class="field-input">
                  <option v-for="opt in RECIPE_SORT_OPTIONS" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </option>
                </select>
              </div>
            </div>
          </div>

          <div class="recipes-chips" role="group" aria-label="Filter kategori dan favorit">
            <button
              type="button"
              class="filter-chip"
              :class="{ 'is-selected': categoryFilter === 'all' && !favoritesOnly }"
              :aria-pressed="categoryFilter === 'all' && !favoritesOnly"
              @click="selectAllCategories"
            >
              Semua ({{ recipesStore.recipes.length }})
            </button>

            <button
              type="button"
              class="filter-chip"
              :class="{ 'is-selected': favoritesOnly }"
              :aria-pressed="favoritesOnly"
              @click="toggleFavoritesChip"
            >
              <Heart :size="15" :fill="favoritesOnly ? 'currentColor' : 'none'" aria-hidden="true" />
              <span>Favorit ({{ recipesStore.favoriteCount }})</span>
            </button>

            <button
              v-for="category in recipesStore.categories"
              :key="category.id"
              type="button"
              class="filter-chip"
              :class="{ 'is-selected': categoryFilter === category.id }"
              :aria-pressed="categoryFilter === category.id"
              @click="selectCategory(category.id)"
            >
              {{ category.name }} ({{ recipeCountByCategory[category.id] ?? 0 }})
            </button>

            <button
              v-if="uncategorizedCount > 0 && recipesStore.categories.length > 0"
              type="button"
              class="filter-chip"
              :class="{ 'is-selected': categoryFilter === 'uncategorized' }"
              :aria-pressed="categoryFilter === 'uncategorized'"
              @click="selectCategory('uncategorized')"
            >
              Tanpa kategori ({{ uncategorizedCount }})
            </button>
          </div>
        </div>

        <div class="recipes-collection-head">
          <h2 id="collection-heading">
            {{ hasActiveFilter ? `Hasil pencarian (${filteredRecipes.length})` : 'Daftar resep' }}
          </h2>
          <button
            v-if="hasActiveFilter"
            type="button"
            class="text-link"
            @click="resetFilters"
          >
            <RotateCcw :size="16" aria-hidden="true" />
            <span>Atur ulang filter</span>
          </button>
        </div>

        <EmptyState
          v-if="filteredRecipes.length === 0"
          title="Tidak ada resep yang cocok"
          message="Coba gunakan kata kunci bahan lain atau longgarkan filter kategori yang aktif."
          :icon="Search"
        >
          <button type="button" class="btn-app btn-app--ghost" @click="resetFilters">
            Tampilkan semua resep
          </button>
        </EmptyState>

        <ul v-else-if="collectionRecipes.length > 0" class="recipes-grid">
          <li v-for="recipe in collectionRecipes" :key="recipe.id" class="recipes-grid__cell">
            <RecipeCard
              :recipe="recipe"
              :category-name="recipesStore.categoryNameOf(recipe.categoryId)"
              :cover-url="recipesStore.getCoverUrl(recipe.coverImagePath)"
              :toggling-favorite="togglingFavoriteId === recipe.id"
              @toggle-favorite="handleToggleFavorite"
            />
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.recipes-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}

.recipes-hero {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.recipes-hero__text h1 {
  font-size: var(--text-2xl);
  font-weight: 800;
  letter-spacing: -0.03em;
}

.recipes-hero__summary {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.recipes-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.recipes-browser {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.recipes-toolbar {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.recipes-toolbar__top {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.recipes-toolbar__search {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.recipes-toolbar__label {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-heading);
}

.recipes-toolbar__search-box {
  position: relative;
  display: flex;
  align-items: center;
}

.recipes-toolbar__search-icon {
  position: absolute;
  left: var(--space-3);
  color: var(--color-text-muted);
  pointer-events: none;
}

.recipes-toolbar__search-input {
  padding-left: 2.5rem;
  padding-right: 2.75rem;
}

.recipes-toolbar__clear-btn {
  position: absolute;
  right: 2px;
  display: inline-grid;
  place-items: center;
  min-width: var(--touch-target);
  min-height: calc(var(--touch-target) - 4px);
  padding: 0;
  color: var(--color-text-muted);
  background: transparent;
  border: 0;
  border-radius: var(--radius-sm);
}

.recipes-toolbar__clear-btn:hover {
  color: var(--color-heading);
  background: var(--color-surface-muted);
}

.recipes-toolbar__selects {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

.recipes-toolbar__select-group {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.recipes-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

/* Status chip terpilih dibedakan dengan latar hijau sage penuh, border tebal, dan huruf tebal */
.filter-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-height: var(--touch-target);
  padding: var(--space-2) var(--space-4);
  font: 700 var(--text-xs) / 1.2 var(--font-body);
  color: var(--color-heading);
  background: var(--color-surface);
  border: 1.5px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
  transition:
    background-color var(--duration-fast),
    border-color var(--duration-fast),
    transform var(--duration-fast);
}

.filter-chip:hover {
  background: var(--color-primary-soft);
  border-color: var(--color-primary-strong);
}

.filter-chip:active {
  transform: translateY(1px);
}

.filter-chip.is-selected {
  color: var(--color-on-primary);
  background: var(--color-primary-strong);
  border-width: 2px;
  border-color: var(--color-primary-active);
}

.recipes-collection-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.recipes-collection-head h2 {
  font-size: var(--text-lg);
}

.recipes-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
}

.recipes-grid__cell {
  display: flex;
  min-width: 0;
}

.recipes-grid__cell > * {
  width: 100%;
}

/* Tahap 2: Tablet */
@media (min-width: 640px) {
  .recipes-hero {
    flex-direction: row;
    align-items: flex-end;
    justify-content: space-between;
  }

  .recipes-toolbar__selects {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .recipes-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* Tahap 3: Desktop */
@media (min-width: 960px) {
  .recipes-toolbar__top {
    flex-direction: row;
    align-items: flex-end;
  }

  .recipes-toolbar__selects {
    flex: 0 0 25rem;
  }

  .recipes-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-5);
  }
}
</style>
