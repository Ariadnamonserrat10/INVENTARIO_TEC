export type TipoToast = 'exito' | 'error' | 'info' | 'advertencia'

export interface Toast {
  id: number
  mensaje: string
  tipo: TipoToast
}

const toasts = ref<Toast[]>([])
let consecutivo = 0

export function useToasts() {
  function notificar(mensaje: string, tipo: TipoToast = 'info', duracion = 4200) {
    const id = ++consecutivo
    toasts.value.push({ id, mensaje, tipo })
    if (typeof setTimeout !== 'undefined') {
      setTimeout(() => descartar(id), duracion)
    }
    return id
  }

  function descartar(id: number) {
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }

  return { toasts, notificar, descartar }
}
