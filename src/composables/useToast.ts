import { readonly, ref } from 'vue'

export type ToastVariant = 'success' | 'error'

export interface ToastItem {
  id: string
  variant: ToastVariant
  message: string
}

const SUCCESS_DURATION_MS = 3500
const ERROR_DURATION_MS = 6000

const state = ref<ToastItem[]>([])
const timers = new Map<string, ReturnType<typeof setTimeout>>()
let nextSequence = 0

function dismiss(id: string): void {
  const timer = timers.get(id)
  if (timer !== undefined) {
    clearTimeout(timer)
    timers.delete(id)
  }
  state.value = state.value.filter((item) => item.id !== id)
}

function push(variant: ToastVariant, message: string, durationMs: number): string {
  nextSequence += 1
  const id = `toast-${nextSequence}`
  state.value = [...state.value, { id, variant, message }]

  const timer = setTimeout(() => {
    timers.delete(id)
    state.value = state.value.filter((item) => item.id !== id)
  }, durationMs)
  timers.set(id, timer)

  return id
}

function success(message: string): string {
  return push('success', message, SUCCESS_DURATION_MS)
}

function error(message: string): string {
  return push('error', message, ERROR_DURATION_MS)
}

const toasts = readonly(state)

export function useToast() {
  return {
    toasts,
    success,
    error,
    dismiss
  }
}
