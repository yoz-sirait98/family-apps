<script setup lang="ts">
import { computed, useId } from 'vue'
import { CircleAlert } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    label: string
    id?: string
    error?: string
    hint?: string
    required?: boolean
  }>(),
  {
    id: undefined,
    error: undefined,
    hint: undefined,
    required: false
  }
)

defineSlots<{
  default(props: { id: string; describedBy: string | undefined; invalid: boolean }): unknown
}>()

const generatedId = useId()
const resolvedId = computed(() => props.id || generatedId)
const hintId = computed(() => `${resolvedId.value}-hint`)
const errorId = computed(() => `${resolvedId.value}-error`)
const invalid = computed(() => Boolean(props.error))

const describedBy = computed<string | undefined>(() => {
  const ids: string[] = []
  if (props.hint) ids.push(hintId.value)
  if (props.error) ids.push(errorId.value)
  return ids.length > 0 ? ids.join(' ') : undefined
})
</script>

<template>
  <div class="form-field" :class="{ 'form-field--invalid': invalid }">
    <label :for="resolvedId" class="form-field__label">
      <span>{{ label }}</span>
      <span v-if="required" class="form-field__required" aria-hidden="true">*</span>
      <span v-if="required" class="sr-only"> (wajib diisi)</span>
    </label>

    <slot v-bind="{ id: resolvedId, describedBy, invalid }" />

    <p v-if="hint" :id="hintId" class="form-field__hint">{{ hint }}</p>
    <p v-if="error" :id="errorId" class="form-field__error" role="alert">
      <CircleAlert class="form-field__error-icon" :size="16" aria-hidden="true" />
      <span>{{ error }}</span>
    </p>
  </div>
</template>

<style scoped>
.form-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.form-field__label {
  display: inline-flex;
  align-items: baseline;
  gap: var(--space-1);
  align-self: flex-start;
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.form-field__required {
  font-weight: 700;
  color: var(--color-danger);
}

.form-field__hint {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.form-field__error {
  display: flex;
  align-items: flex-start;
  gap: var(--space-1);
  margin-top: 2px;
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-danger);
}

.form-field__error-icon {
  flex: none;
  margin-top: 2px;
}
</style>
