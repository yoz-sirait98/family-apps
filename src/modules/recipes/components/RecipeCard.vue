<script setup lang="ts">
import { computed } from 'vue'
import { ChefHat, Clock, Heart, Users } from 'lucide-vue-next'
import { formatKitchenNumber } from '@/modules/recipes/services/recipeKitchenService'
import { totalMinutesOf } from '@/modules/recipes/services/recipeService'
import { RECIPE_DIFFICULTY_LABELS, type RecipeSummary } from '@/modules/recipes/types/recipe'

const props = withDefaults(
  defineProps<{
    recipe: RecipeSummary
    categoryName: string | null
    coverUrl: string | null
    featured?: boolean
    togglingFavorite?: boolean
  }>(),
  {
    featured: false,
    togglingFavorite: false
  }
)

const emit = defineEmits<{
  toggleFavorite: [recipe: RecipeSummary]
}>()

const totalMinutes = computed(() => totalMinutesOf(props.recipe))
const difficultyLabel = computed(() => RECIPE_DIFFICULTY_LABELS[props.recipe.difficulty])

const ingredientPreviewText = computed<string | null>(() => {
  const names = props.recipe.ingredientNames
  if (names.length === 0) return null
  const limit = props.featured ? 4 : 3
  const shown = names.slice(0, limit).join(', ')
  const remaining = names.length - limit
  return remaining > 0 ? `${shown}, +${remaining} lainnya` : shown
})

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} mnt`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest > 0 ? `${hours} jam ${rest} mnt` : `${hours} jam`
}
</script>

<template>
  <article class="recipe-card" :class="{ 'recipe-card--featured': featured }">
    <div class="recipe-card__media">
      <img
        v-if="coverUrl"
        :src="coverUrl"
        :alt="`Foto ${recipe.title}`"
        width="640"
        height="400"
        loading="lazy"
        decoding="async"
        class="recipe-card__img"
      />
      <div v-else class="recipe-card__placeholder" aria-hidden="true">
        <!-- Topi koki menjadi penanda identitas modul resep saat foto masakan belum diunggah -->
        <ChefHat :size="featured ? 34 : 26" aria-hidden="true" />
        <span>Belum ada foto</span>
      </div>

      <button
        type="button"
        class="recipe-card__fav-btn"
        :class="{ 'is-active': recipe.isFavorite }"
        :aria-pressed="recipe.isFavorite"
        :aria-label="recipe.isFavorite ? `Hapus ${recipe.title} dari favorit` : `Tandai ${recipe.title} sebagai favorit`"
        :disabled="togglingFavorite"
        @click="emit('toggleFavorite', recipe)"
      >
        <!-- Ikon hati menandakan status resep favorit keluarga -->
        <Heart :size="18" :fill="recipe.isFavorite ? 'currentColor' : 'none'" aria-hidden="true" />
      </button>
    </div>

    <div class="recipe-card__body">
      <div class="recipe-card__badges">
        <span v-if="featured" class="status-pill">Pilihan dapur</span>
        <span v-if="categoryName" class="status-pill status-pill--muted">{{ categoryName }}</span>
        <span class="recipe-card__difficulty">{{ difficultyLabel }}</span>
      </div>

      <h3 class="recipe-card__title">
        <RouterLink :to="{ name: 'recipe-detail', params: { id: recipe.id } }" class="recipe-card__link">
          {{ recipe.title }}
        </RouterLink>
      </h3>

      <p v-if="recipe.description" class="recipe-card__desc">
        {{ recipe.description }}
      </p>

      <p v-if="ingredientPreviewText" class="recipe-card__ingredients">
        <span class="recipe-card__ingredients-label">Bahan:</span>
        {{ ingredientPreviewText }}
      </p>

      <dl class="recipe-card__meta">
        <div v-if="totalMinutes !== null" class="recipe-card__meta-item">
          <dt class="sr-only">Total waktu</dt>
          <dd>
            <Clock :size="15" aria-hidden="true" />
            <span>{{ formatDuration(totalMinutes) }}</span>
          </dd>
        </div>

        <div v-if="recipe.servings !== null" class="recipe-card__meta-item">
          <dt class="sr-only">Porsi</dt>
          <dd>
            <Users :size="15" aria-hidden="true" />
            <span>{{ formatKitchenNumber(recipe.servings) }} porsi</span>
          </dd>
        </div>

        <div v-if="recipe.ingredientNames.length > 0" class="recipe-card__meta-item">
          <dt class="sr-only">Jumlah bahan</dt>
          <dd>{{ recipe.ingredientNames.length }} bahan</dd>
        </div>
      </dl>
    </div>
  </article>
</template>

<style scoped>
/* Kartu resep memakai sudut lg dan permukaan putih/peach untuk memisahkan tiap masakan secara utuh */
.recipe-card {
  position: relative;
  display: flex;
  flex-direction: column;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
  transition:
    border-color var(--duration-fast),
    box-shadow var(--duration-fast),
    transform var(--duration-fast);
}

/* Kartu pilihan dapur memakai permukaan peach lembut dan tata letak melebar agar ritme halaman tidak seragam */
.recipe-card--featured {
  background: var(--tone-peach);
  border-color: var(--color-border-strong);
}

.recipe-card:has(.recipe-card__link:hover) {
  border-color: var(--color-primary);
  box-shadow: var(--shadow-md);
  transform: translateY(-1px);
}

.recipe-card:has(.recipe-card__link:active) {
  box-shadow: none;
  transform: translateY(1px);
}

.recipe-card__media {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  background: var(--tone-peach);
  border-bottom: 1px solid var(--color-border);
}

.recipe-card__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.recipe-card__placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  width: 100%;
  height: 100%;
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-text-muted);
}

/* Tombol favorit berada di atas permukaan padat agar rasio kontras tetap >= 4.5:1 di atas foto apa pun */
.recipe-card__fav-btn {
  position: absolute;
  top: var(--space-3);
  right: var(--space-3);
  z-index: 2;
  display: inline-grid;
  place-items: center;
  min-width: var(--touch-target);
  min-height: var(--touch-target);
  padding: 0;
  color: var(--color-heading);
  background: var(--color-surface);
  border: 1.5px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
  box-shadow: var(--shadow-sm);
  transition:
    background-color var(--duration-fast),
    border-color var(--duration-fast),
    transform var(--duration-fast);
}

.recipe-card__fav-btn:hover:not(:disabled) {
  background: var(--color-primary-soft);
  border-color: var(--color-primary-strong);
  transform: scale(1.04);
}

.recipe-card__fav-btn:active:not(:disabled) {
  transform: scale(0.96);
}

.recipe-card__fav-btn.is-active {
  color: var(--color-danger-strong);
  background: var(--color-danger-soft);
  border-color: var(--color-danger-strong);
}

.recipe-card__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-4);
  min-width: 0;
}

.recipe-card__badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.recipe-card__difficulty {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-text-muted);
}

.recipe-card__title {
  font-size: var(--text-lg);
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

.recipe-card--featured .recipe-card__title {
  font-size: var(--text-xl);
}

.recipe-card__link::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
}

.recipe-card__link:focus-visible {
  outline: none;
}

.recipe-card__link:focus-visible::after {
  outline: 3px solid var(--color-focus);
  outline-offset: -3px;
  border-radius: var(--radius-lg);
}

.recipe-card__desc {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}

.recipe-card__ingredients {
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}

.recipe-card__ingredients-label {
  font-weight: 700;
  color: var(--color-heading);
}

.recipe-card__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
  margin: auto 0 0;
  padding-top: var(--space-2);
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-text-muted);
}

.recipe-card__meta-item dd {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  margin: 0;
}

@media (min-width: 640px) {
  .recipe-card--featured {
    flex-direction: row;
    align-items: stretch;
  }

  .recipe-card--featured .recipe-card__media {
    flex: 0 0 44%;
    max-width: 24rem;
    aspect-ratio: auto;
    min-height: 14rem;
    border-right: 1px solid var(--color-border);
    border-bottom: 0;
  }

  .recipe-card--featured .recipe-card__body {
    padding: var(--space-6);
    justify-content: center;
  }
}
</style>
