/** Activa el modo de impresión del documento, mostrando sólo el área marcada. */
export function useImpresion() {
  const imprimiendo = ref(false)

  async function imprimir() {
    if (imprimiendo.value || typeof document === 'undefined') return
    imprimiendo.value = true
    document.body.classList.add('sigai-modo-impresion')
    await nextTick()
    const finalizar = () => {
      document.body.classList.remove('sigai-modo-impresion')
      imprimiendo.value = false
      window.removeEventListener('afterprint', finalizar)
    }
    window.addEventListener('afterprint', finalizar)
    try {
      window.print()
    } catch {
      finalizar()
    }
    // Respaldo para navegadores que no disparan afterprint.
    setTimeout(() => {
      if (imprimiendo.value) finalizar()
    }, 2500)
  }

  return { imprimiendo, imprimir }
}
