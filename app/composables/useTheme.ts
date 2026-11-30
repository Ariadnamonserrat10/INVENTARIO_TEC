export type ModoTema = 'light' | 'dark' | 'system'

const CLAVE_ALMACENAMIENTO = 'sigai-tema'
const modo = ref<ModoTema>('system')
let suscrito = false

/**
 * Tema centralizado. La preferencia se persiste en localStorage y el modo
 * "system" sigue al sistema operativo en tiempo real.
 */
export function useTheme() {
  const consulta = typeof window === 'undefined' ? null : window.matchMedia('(prefers-color-scheme: dark)')

  const oscuroSistema = ref(consulta?.matches ?? true)
  const efectivo = computed<'light' | 'dark'>(() =>
    modo.value === 'system' ? (oscuroSistema.value ? 'dark' : 'light') : modo.value
  )

  function aplicar() {
    if (typeof document === 'undefined') return
    document.documentElement.setAttribute('data-theme', efectivo.value)
    document.documentElement.style.colorScheme = efectivo.value
    document.body.style.opacity = '1'
  }

  function establecer(nuevo: ModoTema) {
    modo.value = nuevo
    if (typeof localStorage !== 'undefined') localStorage.setItem(CLAVE_ALMACENAMIENTO, nuevo)
    aplicar()
  }

  if (!suscrito && consulta) {
    suscrito = true
    modo.value = (localStorage.getItem(CLAVE_ALMACENAMIENTO) as ModoTema | null) ?? 'system'
    if (!['light', 'dark', 'system'].includes(modo.value)) modo.value = 'system'
    consulta.addEventListener('change', (evento) => {
      oscuroSistema.value = evento.matches
      if (modo.value === 'system') aplicar()
    })
  }

  aplicar()

  useHead({
    meta: [{ name: 'theme-color', content: computed(() => efectivo.value === 'dark' ? '#15171B' : '#F3F2EF') }]
  })

  return { modo, efectivo, establecer, oscuroSistema }
}
