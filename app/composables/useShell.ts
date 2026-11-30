/** Estado del sidebar: se revela con el puntero, sin botones que compitan con él. */
const revelada = ref(false)
let temporizador: ReturnType<typeof setTimeout> | null = null
/** El foco de teclado mantiene el menú visible aunque el puntero se retire. */
let conFoco = false

export function useShell() {
  const oculta = computed(() => !revelada.value)

  function limpiarTemporizador() {
    if (temporizador) {
      clearTimeout(temporizador)
      temporizador = null
    }
  }

  function mostrar() {
    limpiarTemporizador()
    revelada.value = true
  }

  /** Retardo moderado para que el menú no parpadee al cruzar la franja. */
  function ocultar(demora = 900) {
    limpiarTemporizador()
    temporizador = setTimeout(() => {
      if (!conFoco) revelada.value = false
    }, demora)
  }

  function alEntrarFoco(evento: FocusEvent) {
    const objetivo = evento.target
    conFoco = objetivo instanceof Element && objetivo.matches(':focus-visible')
    mostrar()
  }

  function alSalirFoco() {
    conFoco = false
    ocultar(400)
  }

  return { oculta, mostrar, ocultar, alEntrarFoco, alSalirFoco }
}
