<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { LogOut, Pencil, Plus, UserCheck, UserMinus, Users } from 'lucide-vue-next'
import FormField from '@/components/common/FormField.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import MemberForm from '@/modules/household/components/MemberForm.vue'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { HOUSEHOLD_TIMEZONES, type CreateMemberInput, type FamilyMember } from '@/modules/household/types/household'

const household = useHouseholdStore()
const auth = useAuthStore()
const router = useRouter()
const toast = useToast()

const familyForm = reactive({ name: '', timezone: 'Asia/Jakarta' })
const familyError = ref<string | undefined>()
const savingFamily = ref(false)

watch(
  () => household.family,
  (family) => {
    familyForm.name = family?.name ?? ''
    familyForm.timezone = family?.timezone ?? 'Asia/Jakarta'
  },
  { immediate: true }
)

/** null = closed, 'new' = add form, otherwise the member being edited. */
const editing = ref<FamilyMember | 'new' | null>(null)
const savingMember = ref(false)
const pendingDeactivate = ref<FamilyMember | null>(null)
const togglingId = ref<string | null>(null)

function message(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

async function saveFamily(): Promise<void> {
  familyError.value = familyForm.name.trim() ? undefined : 'Nama keluarga wajib diisi.'
  if (familyError.value) return
  savingFamily.value = true
  try {
    await household.saveFamily({ name: familyForm.name.trim(), timezone: familyForm.timezone })
    toast.success('Profil keluarga disimpan.')
  } catch (err) {
    toast.error(message(err, 'Gagal menyimpan profil keluarga.'))
  } finally {
    savingFamily.value = false
  }
}

async function saveMember(input: CreateMemberInput): Promise<void> {
  const target = editing.value
  savingMember.value = true
  try {
    if (target === 'new') {
      await household.addMember(input)
      toast.success(`${input.displayName} ditambahkan.`)
    } else if (target) {
      await household.editMember(target.id, input)
      toast.success('Data anggota diperbarui.')
    }
    editing.value = null
  } catch (err) {
    toast.error(message(err, 'Gagal menyimpan anggota.'))
  } finally {
    savingMember.value = false
  }
}

async function setActive(member: FamilyMember, active: boolean): Promise<void> {
  togglingId.value = member.id
  try {
    await household.toggleMemberActive(member.id, active)
    toast.success(active ? `${member.displayName} diaktifkan lagi.` : `${member.displayName} dinonaktifkan.`)
    pendingDeactivate.value = null
  } catch (err) {
    toast.error(message(err, 'Gagal mengubah status anggota.'))
  } finally {
    togglingId.value = null
  }
}

async function signOut(): Promise<void> {
  try {
    await auth.signOut()
  } catch (err) {
    toast.error(message(err, 'Gagal keluar dengan bersih. Sesi lokal tetap dihapus.'))
  }
  await router.replace({ name: 'login' })
}
</script>

<template>
  <div class="settings">
    <h1>Pengaturan</h1>

    <LoadingState v-if="household.loading" message="Memuat data keluarga" />
    <ErrorState
      v-else-if="household.error"
      title="Data keluarga belum bisa dimuat"
      :message="household.error"
      retry-label="Coba lagi"
      @retry="household.loadHousehold()"
    />

    <template v-else-if="household.family">
      <section class="card-surface settings-section" aria-labelledby="family-heading">
        <h2 id="family-heading">Profil keluarga</h2>
        <form class="settings-form" novalidate @submit.prevent="saveFamily">
          <FormField v-slot="{ id, describedBy, invalid }" label="Nama keluarga" :error="familyError" required>
            <input
              :id="id"
              v-model="familyForm.name"
              class="field-input"
              type="text"
              maxlength="80"
              :aria-describedby="describedBy"
              :aria-invalid="invalid || undefined"
            />
          </FormField>
          <FormField v-slot="{ id }" label="Zona waktu">
            <select :id="id" v-model="familyForm.timezone" class="field-input">
              <option v-for="tz in HOUSEHOLD_TIMEZONES" :key="tz.value" :value="tz.value">{{ tz.label }}</option>
            </select>
          </FormField>
          <div>
            <button type="submit" class="btn-app btn-app--primary" :disabled="savingFamily">
              {{ savingFamily ? 'Menyimpan' : 'Simpan profil' }}
            </button>
          </div>
        </form>
      </section>

      <section class="card-surface settings-section" aria-labelledby="members-heading">
        <div class="section-head">
          <h2 id="members-heading">Anggota keluarga</h2>
          <button v-if="editing === null" type="button" class="btn-app btn-app--ghost" @click="editing = 'new'">
            <Plus :size="18" aria-hidden="true" />
            Tambah anggota
          </button>
        </div>
        <p class="section-note">Anggota adalah profil, bukan akun login. Profil dipakai modul seperti Workout.</p>

        <MemberForm
          v-if="editing !== null"
          :key="editing === 'new' ? 'new' : editing.id"
          :member="editing === 'new' ? null : editing"
          :busy="savingMember"
          @submit="saveMember"
          @cancel="editing = null"
        />

        <EmptyState
          v-if="household.members.length === 0 && editing === null"
          title="Belum ada anggota"
          message="Tambahkan anggota keluarga agar bisa dipilih di jadwal latihan dan modul lain."
          :icon="Users"
        >
          <button type="button" class="btn-app btn-app--primary" @click="editing = 'new'">Tambah anggota pertama</button>
        </EmptyState>

        <ul v-if="household.activeMembers.length" class="member-list">
          <li v-for="member in household.activeMembers" :key="member.id" class="list-card">
            <span class="avatar-initial" aria-hidden="true">{{ initials(member.displayName) }}</span>
            <div class="member-info">
              <strong>{{ member.displayName }}</strong>
              <span v-if="member.relationship" class="member-meta">{{ member.relationship }}</span>
            </div>
            <div class="member-actions">
              <button
                type="button"
                class="btn-app btn-app--ghost"
                :aria-label="`Ubah ${member.displayName}`"
                @click="editing = member"
              >
                <Pencil :size="18" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="btn-app btn-app--ghost"
                :aria-label="`Nonaktifkan ${member.displayName}`"
                @click="pendingDeactivate = member"
              >
                <UserMinus :size="18" aria-hidden="true" />
              </button>
            </div>
          </li>
        </ul>

        <template v-if="household.inactiveMembers.length">
          <h3 class="inactive-heading">Nonaktif</h3>
          <ul class="member-list">
            <li v-for="member in household.inactiveMembers" :key="member.id" class="list-card">
              <span class="avatar-initial" aria-hidden="true">{{ initials(member.displayName) }}</span>
              <div class="member-info">
                <strong>{{ member.displayName }}</strong>
                <span class="status-pill status-pill--muted">Nonaktif</span>
              </div>
              <button
                type="button"
                class="btn-app btn-app--ghost"
                :disabled="togglingId === member.id"
                @click="setActive(member, true)"
              >
                <UserCheck :size="18" aria-hidden="true" />
                Aktifkan
              </button>
            </li>
          </ul>
        </template>
      </section>

      <section class="card-surface settings-section" aria-labelledby="account-heading">
        <h2 id="account-heading">Akun</h2>
        <p class="section-note">Masuk sebagai {{ auth.user?.email ?? 'pemilik' }}</p>
        <div>
          <button type="button" class="btn-app btn-app--ghost" :disabled="auth.loading" @click="signOut">
            <LogOut :size="18" aria-hidden="true" />
            Keluar
          </button>
        </div>
      </section>
    </template>

    <ConfirmDialog
      :open="pendingDeactivate !== null"
      title="Nonaktifkan anggota?"
      :message="`${pendingDeactivate?.displayName ?? ''} tidak akan muncul di pilihan baru. Riwayat tetap tersimpan dan profil bisa diaktifkan lagi.`"
      confirm-label="Nonaktifkan"
      danger
      :busy="togglingId !== null"
      @confirm="pendingDeactivate && setActive(pendingDeactivate, false)"
      @cancel="pendingDeactivate = null"
    />
  </div>
</template>

<style scoped>
.settings {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.settings h1 {
  font-size: var(--text-2xl);
}

.settings-section,
.settings-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.settings-section h2 {
  font-size: var(--text-lg);
}

.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.section-note,
.member-meta {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.member-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.member-info {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  overflow-wrap: anywhere;
}

.member-actions {
  display: flex;
  gap: var(--space-2);
}

.inactive-heading {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
</style>
