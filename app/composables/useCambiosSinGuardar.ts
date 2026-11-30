import { onMounted, onUnmounted, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'

interface Opciones {
  titulo?: string
  mensaje?: string
  etiquetaConfirmar?: string
}

/**
 * Vigía una o más fuentes reactivas. Si el usuario intenta salir, cerrar un
 * modal o descartar el formulario, se le pregunta antes de perder los cambios.
 */
export function useCambiosSinGuardar(fuentes: MaybeRefOrGetter<unknown>[], opciones: Opciones = {}) {
  const sucio = ref(false)
  const serializar = () => JSON.stringify(fuentes.map((fuente) => toValue(fuente) ?? null))
  let base = serializar()

  watch(
    fuentes.map((fuente) => () => toValue(fuente)),
    () => {
      sucio.value = serializar() !== base
    },
    { deep: true }
  )

  /** Llama al cargar los datos o después de guardar para tomar una nueva línea base. */
  function sincronizar() {
    base = serializar()
    sucio.value = false
  }

  async function confirmarDescartar(): Promise<boolean> {
    if (!sucio.value) return true
    const { pedir } = useConfirmacion()
    const acepta = await pedir({
      titulo: opciones.titulo ?? 'Cambios sin guardar',
      mensaje: opciones.mensaje ?? 'Tienes cambios que aún no se guardan. ¿Quieres salir y perderlos?',
      aceptar: opciones.etiquetaConfirmar ?? 'Descartar cambios',
      cancelar: 'Seguir editando',
      tono: 'danger'
    })
    if (acepta) sincronizar()
    return acepta
  }

  function protegerRuta() {
    onBeforeRouteLeave(async () => confirmarDescartar())
  }

  if (import.meta.client) {
    const avisar = (evento: BeforeUnloadEvent) => {
      if (!sucio.value) return
      evento.preventDefault()
      evento.returnValue = ''
    }
    onMounted(() => window.addEventListener('beforeunload', avisar))
    onUnmounted(() => window.removeEventListener('beforeunload', avisar))
  }

  return { sucio, sincronizar, confirmarDescartar, protegerRuta }
}
