interface PasoGuia {
  titulo: string
  texto: string
  selector: string
  ruta: string
  permiso?: string
}

const PASOS: PasoGuia[] = [
  {
    titulo: 'Menú de módulos',
    texto: 'El menú se abre al pasar el puntero. No hace falta botón ni desplazamiento largo.',
    selector: 'nav[aria-label="Módulos del sistema"]',
    ruta: '/'
  },
  {
    titulo: 'Alta de bienes',
    texto: 'No escribas códigos: se asignan al guardar. La fecha límite se elige en el calendario.',
    selector: '[data-tutorial="wizard-inventario"]',
    ruta: '/inventario/nuevo'
  },
  {
    titulo: 'Apartados',
    texto: 'Reserva existencias con fecha límite. No inventes folios ni cambies el área del artículo.',
    selector: '[data-tutorial="wizard-apartado"]',
    ruta: '/apartados/nuevo'
  },
  {
    titulo: 'Préstamos',
    texto: 'No capturen el área ni a quien acepta: vienen del artículo y de tu sesión.',
    selector: '[data-tutorial="wizard-prestamo"]',
    ruta: '/prestamos/nuevo'
  },
  {
    titulo: 'Devoluciones',
    texto: 'Registra desde la ficha del préstamo. Revisa cantidades y condición antes de confirmar.',
    selector: '[data-tutorial="devoluciones-entrada"]',
    ruta: '/prestamos'
  },
  {
    titulo: 'Incidencias',
    texto: 'Reporta daños o extravíos. El artículo no se borra: su historial se conserva.',
    selector: '[data-tutorial="wizard-incidencia"]',
    ruta: '/incidencias/nuevo'
  },
  {
    titulo: 'Catálogos',
    texto: 'Primero crea áreas y categorías. El código CAT-0001 se asigna solo; no lo edites.',
    selector: '[data-tutorial="catalogo-form"]',
    ruta: '/configuracion/catalogos/areas',
    permiso: 'configuracion.ver'
  },
  {
    titulo: 'Roles',
    texto: 'Aquí se define quién ve o edita. El rol Consulta sólo lee inventario, préstamos y devoluciones.',
    selector: '[data-tutorial="roles-editar"]',
    ruta: '/configuracion/roles',
    permiso: 'roles.ver'
  },
  {
    titulo: 'Informes',
    texto: 'Filtra por fechas y exporta. Si no aparecen filas, revisa primero los movimientos.',
    selector: '[data-tutorial="reportes-filtros"]',
    ruta: '/reportes/inventario',
    permiso: 'reportes.ver'
  },
  {
    titulo: 'Tu cuenta',
    texto: 'Desde aquí cambias tu contraseña o vuelves a abrir esta guía cuando lo necesites.',
    selector: '[data-tutorial="cuenta-trigger"]',
    ruta: '/'
  }
]

const activo = ref(false)
const indice = ref(0)
let vigilandoRuta = false
let vigilandoAuto = false
let ultimoUsuarioAuto: number | null = null

export function useTutorial() {
  const auth = useAuth()
  const ruta = useRoute()
  const shell = useShell()
  const pasos = computed(() => PASOS.filter((paso) => !paso.permiso || auth.tienePermiso(paso.permiso)))
  const paso = computed(() => pasos.value[indice.value] ?? null)
  const esUltimo = computed(() => indice.value >= pasos.value.length - 1)

  function abrir() {
    indice.value = 0
    activo.value = true
  }

  async function finalizar() {
    activo.value = false
    try {
      await auth.marcarTutorial(true)
    } catch {
      // Si falla el registro, la guía no bloquea el trabajo del usuario.
    }
  }

  function retroceder() {
    if (indice.value > 0) indice.value -= 1
  }

  async function siguiente() {
    if (esUltimo.value) {
      await finalizar()
      return
    }
    indice.value += 1
  }

  if (import.meta.client && !vigilandoRuta) {
    vigilandoRuta = true
    watch([activo, indice], async () => {
      if (!activo.value || !paso.value) return
      shell.mostrar()
      if (ruta.path !== paso.value.ruta) await navigateTo(paso.value.ruta)
    }, { flush: 'post' })
  }

  function observarPrimerAcceso() {
    if (!import.meta.client || vigilandoAuto) return
    vigilandoAuto = true
    watch([() => auth.usuario.value?.id, () => ruta.path], ([id]) => {
      const usuario = auth.usuario.value
      if (!id || !usuario) {
        ultimoUsuarioAuto = null
        return
      }
      if (usuario.debe_cambiar_password || usuario.tutorial_visto) return
      if (['/login', '/cambiar-password'].includes(ruta.path)) return
      if (ultimoUsuarioAuto === id) return
      ultimoUsuarioAuto = id
      setTimeout(() => abrir(), 650)
    }, { immediate: true })
  }

  return { activo, indice, pasos, paso, esUltimo, abrir, siguiente, retroceder, finalizar, observarPrimerAcceso }
}
