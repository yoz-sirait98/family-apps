<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { House } from 'lucide-vue-next'
import FormField from '@/components/common/FormField.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { HOUSEHOLD_TIMEZONES } from '@/modules/household/types/household'
import { safeRedirect } from '@/router/guard'

const household = useHouseholdStore()
const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const toast = useToast()

const form = reactive({ name: '', timezone: 'Asia/Jakarta', memberName: '', relationship: '' })
const nameError = ref<string | undefined>()
const submitError = ref<string | null>(null)
const submitting = ref(false)

async function goNext(): Promise<void> {
  await router.replace(safeRedirect(route.query.redirect) ?? '/')
}

async function retry(): Promise<void> {
  await household.loadHousehold()
  if (household.hasFamily) await goNext()
}

async function submit(): Promise<void> {
  submitError.value = null
  nameError.value = form.name.trim() ? undefined : 'Nama keluarga wajib diisi.'
  if (nameError.value) return

  submitting.value = true
  try {
    await household.setupFamily({
      name: form.name,
      timezone: form.timezone,
      firstMember: form.memberName.trim()
        ? { displayName: form.memberName, relationship: form.relationship.trim() || null }
        : null
    })
    toast.success('Keluarga siap digunakan.')
    await goNext()
  } catch (err) {
    submitError.value = err instanceof Error ? err.message : 'Gagal menyimpan. Coba lagi.'
  } finally {
    submitting.value = false
  }
}

async function signOut(): Promise<void> {
  await auth.signOut()
  await router.replace({ name: 'login' })
}

onMounted(async () => {
  if (household.hasFamily) await goNext()
})
</script>

<template>
  <section class="card-surface setup-card">
    <LoadingState v-if="household.loading" message="Memeriksa data keluarga" />

    <template v-else-if="household.error">
      <h1 class="sr-only">Siapkan keluarga</h1>
      <ErrorState
        title="Data keluarga belum bisa dimuat"
        :message="household.error"
        retry-label="Coba lagi"
        @retry="retry"
      />
    </template>

    <template v-else>
      <h1>Siapkan keluarga</h1>
      <p class="setup-lead">Satu langkah lagi. Profil ini menjadi wadah semua data modul keluarga Anda.</p>

      <form class="setup-form" novalidate @submit.prevent="submit">
        <FormField v-slot="{ id, describedBy, invalid }" label="Nama keluarga" :error="nameError" required>
          <input
            :id="id"
            v-model="form.name"
            class="field-input"
            type="text"
            maxlength="80"
            placeholder="Contoh: Keluarga Budi"
            :aria-describedby="describedBy"
            :aria-invalid="invalid || undefined"
          />
        </FormField>

        <FormField v-slot="{ id }" label="Zona waktu">
          <select :id="id" v-model="form.timezone" class="field-input">
            <option v-for="tz in HOUSEHOLD_TIMEZONES" :key="tz.value" :value="tz.value">{{ tz.label }}</option>
          </select>
        </FormField>

        <fieldset class="setup-member">
          <legend>Anggota pertama (opsional)</legend>
          <FormField v-slot="{ id }" label="Nama anggota">
            <input :id="id" v-model="form.memberName" class="field-input" type="text" maxlength="60" />
          </FormField>
          <FormField v-slot="{ id }" label="Hubungan">
            <input
              :id="id"
              v-model="form.relationship"
              class="field-input"
              type="text"
              maxlength="40"
              placeholder="Contoh: Ayah, Ibu, Anak"
            />
          </FormField>
        </fieldset>

        <p v-if="submitError" class="setup-alert" role="alert">{{ submitError }}</p>

        <button type="submit" class="btn-app btn-app--primary" :disabled="submitting">
          <House :size="18" aria-hidden="true" />
          {{ submitting ? 'Menyimpan' : 'Buat keluarga' }}
        </button>
      </form>
    </template>

    <button type="button" class="btn-app btn-app--ghost" @click="signOut">Keluar</button>
  </section>
</template>

<style scoped>
.setup-card,
.setup-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.setup-card h1 {
  font-size: var(--text-2xl);
}

.setup-lead {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.setup-member {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.setup-member legend {
  padding: 0 var(--space-1);
  font-size: var(--text-sm);
  font-weight: 700;
}

.setup-alert {
  padding: var(--space-3) var(--space-4);
  font-size: var(--text-sm);
  color: var(--color-danger);
  background: var(--color-danger-soft);
  border-radius: var(--radius-md);
}
</style>
