import { reactive } from 'vue'

export type ToastType = 'success' | 'error' | 'info'

export interface ToastAction {
  label: string
  handler: () => void
}

export interface ToastItem {
  id: number
  message: string
  type: ToastType
  action?: ToastAction
}

let nextId = 1

const state = reactive<{ items: ToastItem[] }>({ items: [] })

function showToast(
  message: string,
  type: ToastType = 'info',
  opts?: { action?: ToastAction; duration?: number },
) {
  const id = nextId++
  const item: ToastItem = { id, message, type, action: opts?.action }
  state.items.push(item)

  const duration = opts?.duration ?? 4000
  if (duration > 0) {
    setTimeout(() => removeToast(id), duration)
  }
}

function removeToast(id: number) {
  const idx = state.items.findIndex(t => t.id === id)
  if (idx !== -1) state.items.splice(idx, 1)
}

export function useToast() {
  const success = (message: string, opts?: { action?: ToastAction; duration?: number }) =>
    showToast(message, 'success', opts)
  const error = (message: string, opts?: { action?: ToastAction; duration?: number }) =>
    showToast(message, 'error', opts)
  const info = (message: string, opts?: { action?: ToastAction; duration?: number }) =>
    showToast(message, 'info', opts)

  return { items: state.items, showToast, removeToast, success, error, info }
}
