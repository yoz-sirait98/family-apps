<script setup lang="ts">
import { reactive, ref } from 'vue'
import FormField from '@/components/common/FormField.vue'
import type { CreateMemberInput, FamilyMember } from '@/modules/household/types/household'

const props = defineProps<{ member?: FamilyMember | null; busy?: boolean }>()
const emit = defineEmits<{ submit: [input: CreateMemberInput]; cancel: [] }>()

const form = reactive({
  displayName: props.member?.displayName ?? '',
  relationship: props.member?.relationship ?? '',
  birthDate: props.member?.birthDate ?? ''
})
const nameError = ref<string | undefined>()
const today = new Date().toISOString().slice(0, 10)

function submit(): void {
  nameError.value = form.displayName.trim() ? undefined : 'Nama anggota wajib diisi.'
  if (nameError.value) return
  emit('submit', {
    displayName: form.displayName.trim(),
    relationship: form.relationship.trim() || null,
    birthDate: form.birthDate || null
  })
}
</script>

<template>
  <form class="member-form" novalidate @submit.prevent="submit">
    <FormField v-slot="{ id, describedBy, invalid }" label="Nama anggota" :error="nameError" required>
      <input
        :id="id"
        v-model="form.displayName"
        class="field-input"
        type="text"
        maxlength="60"
        :aria-describedby="describedBy"
        :aria-invalid="invalid || undefined"
      />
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
    <FormField v-slot="{ id }" label="Tanggal lahir">
      <input :id="id" v-model="form.birthDate" class="field-input" type="date" :max="today" />
    </FormField>
    <div class="member-form__actions">
      <button type="button" class="btn-app btn-app--ghost" :disabled="busy" @click="emit('cancel')">Batal</button>
      <button type="submit" class="btn-app btn-app--primary" :disabled="busy">
        {{ busy ? 'Menyimpan' : member ? 'Simpan perubahan' : 'Tambah anggota' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.member-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.member-form__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
}
</style>
