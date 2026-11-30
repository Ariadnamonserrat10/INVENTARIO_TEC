export interface OpcionesConfirmacion {
  titulo: string
  mensaje: string
  aceptar?: string
  cancelar?: string
  tono?: 'normal' | 'danger'
}

interface ConfirmacionPendiente extends OpcionesConfirmacion {
  resolver: (valor: boolean) => void
}

const pendiente = ref<ConfirmacionPendiente | null>(null)

export function useConfirmacion() {
  function pedir(opciones: OpcionesConfirmacion): Promise<boolean> {
    if (pendiente.value) return Promise.resolve(false)
    return new Promise((resolver) => {
      pendiente.value = {
        ...opciones,
        aceptar: opciones.aceptar ?? 'Confirmar',
        cancelar: opciones.cancelar ?? 'Cancelar',
        tono: opciones.tono ?? 'normal',
        resolver
      }
    })
  }

  function responder(valor: boolean) {
    const actual = pendiente.value
    pendiente.value = null
    actual?.resolver(valor)
  }

  return { pendiente, pedir, responder }
}
