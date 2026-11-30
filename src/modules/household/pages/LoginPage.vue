<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { LogIn } from 'lucide-vue-next'
import FormField from '@/components/common/FormField.vue'
import { useAuthStore } from '@/stores/auth'
import { safeRedirect } from '@/router/guard'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const form = reactive({ email: '', password: '' })
const errors = reactive<{ email?: string; password?: string }>({})
const submitError = ref<string | null>(null)
const submitting = ref(false)

function validate(): boolean {
  errors.email = !form.email.trim()
    ? 'Email wajib diisi.'
    : /^\S+@\S+\.\S+$/.test(form.email.trim())
      ? undefined
      : 'Format email belum benar.'
  errors.password = form.password ? undefined : 'Kata sandi wajib diisi.'
  return !errors.email && !errors.password
}

async function submit(): Promise<void> {
  submitError.value = null
  if (!validate()) return

  submitting.value = true
  try {
    await auth.signIn(form.email, form.password)
    await router.replace(safeRedirect(route.query.redirect) ?? '/')
  } catch (err) {
    submitError.value = err instanceof Error ? err.message : 'Gagal masuk. Coba lagi.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="card-surface auth-card">
    <h1>Masuk</h1>
    <p class="auth-lead">Gunakan akun pemilik keluarga yang dibuat di Supabase.</p>

    <p v-if="!auth.isConfigured" class="auth-alert" role="alert">
      Supabase belum dikonfigurasi. Isi <code>VITE_SUPABASE_URL</code> dan
      <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> di <code>.env.local</code>, lalu jalankan ulang aplikasi.
    </p>

    <form class="auth-form" novalidate @submit.prevent="submit">
      <FormField v-slot="{ id, describedBy, invalid }" label="Email" :error="errors.email" required>
        <input
          :id="id"
          v-model="form.email"
          class="field-input"
          type="email"
          autocomplete="email"
          inputmode="email"
          placeholder="nama@contoh.com"
          :aria-describedby="describedBy"
          :aria-invalid="invalid || undefined"
        />
      </FormField>

      <FormField v-slot="{ id, describedBy, invalid }" label="Kata sandi" :error="errors.password" required>
        <input
          :id="id"
          v-model="form.password"
          class="field-input"
          type="password"
          autocomplete="current-password"
          :aria-describedby="describedBy"
          :aria-invalid="invalid || undefined"
        />
      </FormField>

      <p v-if="submitError" class="auth-alert" role="alert">{{ submitError }}</p>

      <button type="submit" class="btn-app btn-app--primary auth-submit" :disabled="submitting || !auth.isConfigured">
        <LogIn :size="18" aria-hidden="true" />
        {{ submitting ? 'Memproses' : 'Masuk' }}
      </button>
    </form>

    <p class="auth-note">
      Pendaftaran publik dimatikan. Akun baru dan reset kata sandi diatur pemilik lewat Supabase Dashboard.
    </p>
  </section>
</template>

<style scoped>
.auth-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.auth-card h1 {
  font-size: var(--text-2xl);
}

.auth-lead,
.auth-note {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.auth-alert {
  padding: var(--space-3) var(--space-4);
  font-size: var(--text-sm);
  color: var(--color-danger);
  background: var(--color-danger-soft);
  border-radius: var(--radius-md);
}

.auth-submit {
  width: 100%;
}
</style>
