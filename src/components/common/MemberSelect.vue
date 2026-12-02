<script setup lang="ts">
import { computed, useId } from 'vue'
import type { FamilyMember } from '@/modules/household/types/household'

const props = withDefaults(
  defineProps<{
    members: FamilyMember[]
    modelValue: string | null
    label?: string
  }>(),
  { label: 'Untuk' }
)

const emit = defineEmits<{ 'update:modelValue': [memberId: string] }>()

const selectId = useId()
const activeMembers = computed(() => props.members.filter((member) => member.isActive))
const singleMember = computed(() => (activeMembers.value.length === 1 ? activeMembers.value[0]! : null))

function onChange(event: Event): void {
  emit('update:modelValue', (event.target as HTMLSelectElement).value)
}
</script>

<template>
  <div class="member-picker">
    <template v-if="singleMember">
      <span class="member-picker__label">{{ label }}</span>
      <span class="member-picker__single">{{ singleMember.displayName }}</span>
    </template>

    <template v-else>
      <label class="member-picker__label" :for="selectId">{{ label }}</label>
      <select :id="selectId" class="member-picker__select" :value="modelValue ?? ''" @change="onChange">
        <option v-for="member in activeMembers" :key="member.id" :value="member.id">
          {{ member.displayName }}
        </option>
      </select>
    </template>
  </div>
</template>

<style scoped>
.member-picker {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.member-picker__label {
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-text-muted);
}

.member-picker__single {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.member-picker__select {
  min-height: var(--touch-target);
  padding: var(--space-1) var(--space-3);
  font-family: var(--font-body);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-heading);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
}
</style>
