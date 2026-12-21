<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { ArrowRight, Lock, Refrigerator, Sparkles } from 'lucide-vue-next'
import { modules } from '@/config/modules'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { usePantryStore } from '@/modules/pantry/stores/pantry'

const householdStore = useHouseholdStore()
const pantryStore = usePantryStore()

onMounted(() => {
  if (householdStore.family?.id && !pantryStore.loaded && !pantryStore.loading) {
    void pantryStore.loadAvailable()
  }
})

const urgentPreviewNames = computed(() =>
  pantryStore.urgentItems
    .slice(0, 3)
    .map((item) => item.name)
    .join(', ')
)
</script>

<template>
  <div class="home-header">
    <section class="welcome">
      <h1>Urusan rumah,<br /><span>jadi lebih tenang.</span></h1>
      <p class="welcome-copy">Catat resep, atur latihan, dan simpan hal penting keluarga di satu tempat.</p>
    </section>

    <aside class="note-card" aria-label="Privasi keluarga">
      <!-- Ikon gembok mewakili ruang privat satu akun keluarga -->
      <span class="note-icon" aria-hidden="true">
        <Lock :size="22" aria-hidden="true" />
      </span>
      <div>
        <h2 class="note-title">Dibuat untuk keluarga sendiri</h2>
        <p class="note-copy">Data tersimpan privat per keluarga dan siap dibuka dari ponsel kapan saja.</p>
      </div>
    </aside>
  </div>

  <aside
    v-if="pantryStore.urgentItems.length > 0"
    class="pantry-alert"
    aria-label="Pengingat stok kulkas"
  >
    <span class="pantry-alert__icon" aria-hidden="true">
      <Refrigerator :size="20" aria-hidden="true" />
    </span>
    <div class="pantry-alert__body">
      <strong>{{ pantryStore.urgentItems.length }} bahan di kulkas perlu segera dipakai</strong>
      <p>
        {{ urgentPreviewNames }}<template v-if="pantryStore.urgentItems.length > 3"> dan lainnya</template>.
      </p>
    </div>
    <div class="pantry-alert__actions">
      <RouterLink :to="{ name: 'recipes-pantry' }" class="btn-app btn-app--ghost">
        Cek Kulkas
      </RouterLink>
      <RouterLink :to="{ name: 'recipes-ai' }" class="btn-app btn-app--primary">
        <Sparkles :size="16" aria-hidden="true" />
        <span>Ide Resep AI</span>
      </RouterLink>
    </div>
  </aside>

  <section class="modules" aria-labelledby="modules-heading">
    <div class="section-heading">
      <h2 id="modules-heading">Pilih modul</h2>
    </div>

    <!-- Modul aktif tampil dengan warna permukaan dan tautan penuh; modul mendatang tampil tenang dengan penanda status -->
    <ul class="module-grid">
      <li
        v-for="item in modules"
        :key="item.key"
        class="module-card"
        :class="[item.enabled ? `tone-${item.tone}` : 'is-soon']"
      >
        <span class="module-icon" aria-hidden="true">
          <component :is="item.icon" :size="24" aria-hidden="true" />
        </span>
        <div class="module-content">
          <h3>{{ item.title }}</h3>
          <p>{{ item.description }}</p>
          <!-- Panah kanan menandakan perpindahan halaman ke dalam modul -->
          <RouterLink v-if="item.enabled" :to="item.route" class="text-link module-link">
            Buka<span class="sr-only"> {{ item.title }}</span>
            <ArrowRight :size="16" aria-hidden="true" />
          </RouterLink>
          <span v-else class="status-pill status-pill--muted">Segera hadir</span>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.home-header {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  padding-bottom: var(--space-8);
}

.welcome h1 {
  margin-bottom: var(--space-3);
  font-size: var(--text-display);
  font-weight: 800;
  letter-spacing: -0.04em;
}

.welcome h1 span {
  color: var(--color-primary);
}

.welcome-copy {
  max-width: 34rem;
  color: var(--color-text-muted);
}

.note-card {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.note-icon {
  display: inline-grid;
  flex: 0 0 2.5rem;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
  border-radius: var(--radius-md);
}

.note-title {
  font-size: var(--text-base);
}

.note-copy {
  margin-top: 2px;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.pantry-alert {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
  margin-bottom: var(--space-6);
  padding: var(--space-4);
  background: var(--tone-butter);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.pantry-alert__icon {
  display: inline-grid;
  place-items: center;
  flex: 0 0 2.5rem;
  width: 2.5rem;
  height: 2.5rem;
  color: var(--color-warning-icon);
  background: var(--color-surface);
  border-radius: var(--radius-md);
}

.pantry-alert__body {
  flex: 1 1 14rem;
  min-width: 0;
}

.pantry-alert__body p {
  margin-top: 2px;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.pantry-alert__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.section-heading {
  margin-bottom: var(--space-4);
}

.section-heading h2 {
  font-size: var(--text-xl);
  letter-spacing: -0.025em;
}

.module-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.module-card {
  position: relative;
  display: flex;
  gap: var(--space-4);
  padding: var(--space-5);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  transition: box-shadow var(--duration-fast), border-color var(--duration-fast), transform var(--duration-fast);
}

.tone-peach {
  background: var(--tone-peach);
}

.tone-mint {
  background: var(--tone-mint);
}

.tone-lavender {
  background: var(--tone-lavender);
}

.tone-butter {
  background: var(--tone-butter);
}

.tone-rose {
  background: var(--tone-rose);
}

.tone-sky {
  background: var(--tone-sky);
}

.module-card.is-soon {
  background: var(--color-surface);
  border-style: dashed;
}

.module-icon {
  display: grid;
  flex: 0 0 3rem;
  place-items: center;
  width: 3rem;
  height: 3rem;
  color: var(--color-primary-strong);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.module-card.is-soon .module-icon {
  color: var(--color-text-muted);
  background: var(--color-surface-muted);
}

.module-content {
  min-width: 0;
}

.module-content h3 {
  font-size: var(--text-lg);
  letter-spacing: -0.02em;
}

.module-content p {
  margin: var(--space-1) 0 var(--space-2);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

/* Seluruh kartu aktif dapat diklik lewat tautan di dalamnya */
.module-link::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
}

/* Bayangan diaktifkan saat kartu modul aktif disorot untuk menandakan keterklikan */
.module-card:has(.module-link:hover) {
  border-color: var(--color-primary);
  box-shadow: var(--shadow-md);
  transform: translateY(-1px);
}

.module-card:has(.module-link:active) {
  box-shadow: none;
  transform: translateY(1px);
}

.module-link:focus-visible {
  outline: none;
}

.module-link:focus-visible::after {
  outline: 3px solid var(--color-focus);
  outline-offset: 2px;
  border-radius: var(--radius-lg);
}

/* Tahap 2: Tablet */
@media (min-width: 640px) {
  .home-header {
    gap: var(--space-6);
    padding-bottom: var(--space-10);
  }

  .module-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-4);
  }

  .module-card {
    min-height: 10.5rem;
    padding: var(--space-6);
  }
}

/* Tahap 3: Desktop */
@media (min-width: 960px) {
  .home-header {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) minmax(18rem, 0.9fr);
    align-items: end;
    gap: var(--space-8);
    padding-bottom: var(--space-12);
  }

  .note-card {
    padding: var(--space-5);
  }
}
</style>
