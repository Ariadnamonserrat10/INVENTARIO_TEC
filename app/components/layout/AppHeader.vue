<script setup lang="ts">
import {
  ArrowRight, Bell, BookOpen, ChevronDown, ClipboardList, FileBarChart2,
  LogOut, PackagePlus, Search, Settings2, ShieldCheck,
  Undo2, TriangleAlert, UserRound, Boxes
} from '@lucide/vue'
import type { Component } from 'vue'

const auth = useAuth()
const ruta = useRoute()

const etiquetas: Record<string, string> = {
  inventario: 'Inventario', apartados: 'Apartados', prestamos: 'Préstamos',
  devoluciones: 'Devoluciones', incidencias: 'Incidencias', reportes: 'Reportes',
  movimientos: 'Movimientos', auditoria: 'Historial y auditoría',
  configuracion: 'Configuración', catalogos: 'Catálogos',
  categorias: 'Categorías', areas: 'Áreas', ubicaciones: 'Ubicaciones',
  'unidades-medida': 'Unidades de medida', proveedores: 'Proveedores',
  usuarios: 'Usuarios y roles', roles: 'Roles y permisos', terminos: 'Términos',
  nuevo: 'Nuevo registro', acceso_denegado: 'Acceso denegado', cambiar_password: 'Contraseña'
}

/** Migas de contexto: sólo la sección actual, sin enlaces que dupliquen el menú lateral. */
const migaActual = computed(() => {
  const partes = ruta.path.split('/').filter(Boolean)
  if (!partes.length) return 'Panel general'
  const ultima = partes[partes.length - 1]!
  if (/^\d+$/.test(ultima)) {
    const anterior = partes[partes.length - 2] ?? ''
    return `${etiquetas[anterior] ?? 'Ficha'} · Ficha`
  }
  return etiquetas[ultima] ?? ultima.replace(/-/g, ' ')
})

/* ─── Paleta de comandos ──────────────────────────────────────────────── */
interface Destino { etiqueta: string; to: string; descripcion: string; Icono: Component; permiso?: string }
const destinos: Destino[] = [
  { etiqueta: 'Inventario', to: '/inventario', descripcion: 'Bienes y existencias', Icono: Boxes, permiso: 'inventario.ver' },
  { etiqueta: 'Apartados', to: '/apartados', descripcion: 'Reservas de bienes', Icono: PackagePlus, permiso: 'apartados.ver' },
  { etiqueta: 'Préstamos', to: '/prestamos', descripcion: 'Salidas controladas', Icono: ClipboardList, permiso: 'prestamos.ver' },
  { etiqueta: 'Devoluciones', to: '/devoluciones', descripcion: 'Recepción de bienes', Icono: Undo2, permiso: 'devoluciones.ver' },
  { etiqueta: 'Incidencias', to: '/incidencias', descripcion: 'Daños y novedades', Icono: TriangleAlert, permiso: 'incidencias.ver' },
  { etiqueta: 'Informes', to: '/reportes', descripcion: 'Consultas y exportación', Icono: FileBarChart2, permiso: 'reportes.ver' },
  { etiqueta: 'Historial y auditoría', to: '/auditoria', descripcion: 'Trazabilidad de operaciones', Icono: ShieldCheck, permiso: 'auditoria.ver' },
  { etiqueta: 'Usuarios y roles', to: '/configuracion/usuarios', descripcion: 'Cuentas y permisos', Icono: UserRound, permiso: 'usuarios.ver' },
  { etiqueta: 'Configuración', to: '/configuracion', descripcion: 'Parámetros del sistema', Icono: Settings2, permiso: 'configuracion.ver' }
]

const paletaAbierta = ref(false)
const busqueda = ref('')
const entradaBusqueda = ref<HTMLInputElement | null>(null)
const seleccion = ref(0)
const accesibles = computed(() => destinos.filter((destino) => !destino.permiso || auth.tienePermiso(destino.permiso)))
const resultados = computed(() => {
  const texto = busqueda.value.trim().toLocaleLowerCase('es-MX')
  if (!texto) return accesibles.value
  return accesibles.value.filter((destino) =>
    `${destino.etiqueta} ${destino.descripcion}`.toLocaleLowerCase('es-MX').includes(texto)
  )
})

watch(resultados, () => { seleccion.value = 0 })
watch(paletaAbierta, async (abierta) => {
  if (abierta) {
    busqueda.value = ''
    seleccion.value = 0
    await nextTick()
    entradaBusqueda.value?.focus()
  }
})

function abrirDestino(destino: Destino) {
  paletaAbierta.value = false
  navigateTo(destino.to)
}
function buscar(evento: KeyboardEvent) {
  if (evento.key === 'ArrowDown') { evento.preventDefault(); seleccion.value = Math.min(seleccion.value + 1, resultados.value.length - 1) }
  if (evento.key === 'ArrowUp') { evento.preventDefault(); seleccion.value = Math.max(seleccion.value - 1, 0) }
  if (evento.key === 'Enter' && resultados.value[seleccion.value]) abrirDestino(resultados.value[seleccion.value]!)
}

/* ─── Notificaciones ──────────────────────────────────────────────────── */
interface Aviso { texto: string; detalle: string; to: string; tono: 'danger' | 'warning' | 'info' }
const notificacionesAbiertas = ref(false)
const avisos = ref<Aviso[]>([])
const cargandoAvisos = ref(false)
const contenedorAvisos = ref<HTMLElement | null>(null)

async function cargarAvisos() {
  cargandoAvisos.value = true
  try {
    const resumen = await $fetch<{
      indicadores_prestamos: Record<string, number>
      indicadores_incidencias?: Record<string, number>
      indicadores_inventario: Record<string, number>
      indicadores_apartados: Record<string, number>
    }>('/api/dashboard/resumen', { credentials: 'include' })
    const lista: Aviso[] = []
    const vencidos = Number(resumen.indicadores_prestamos?.vencidos ?? 0)
    if (vencidos) lista.push({ texto: `${vencidos} préstamo(s) vencidos`, detalle: 'Requieren seguimiento inmediato', to: '/prestamos', tono: 'danger' })
    const altas = Number(resumen.indicadores_incidencias?.altas ?? 0)
    if (altas) lista.push({ texto: `${altas} incidencia(s) de gravedad alta`, detalle: 'Revisa el estado de los bienes', to: '/incidencias', tono: 'danger' })
    const pendientes = Number(resumen.indicadores_apartados?.pendientes ?? 0)
    if (pendientes) lista.push({ texto: `${pendientes} apartado(s) pendientes`, detalle: 'Pendientes de autorización', to: '/apartados', tono: 'warning' })
    const danados = Number(resumen.indicadores_inventario?.danados ?? 0)
    if (danados) lista.push({ texto: `${danados} bien(es) dañados`, detalle: 'Disponibles para resolución', to: '/inventario', tono: 'warning' })
    if (!lista.length) lista.push({ texto: 'Todo al día', detalle: 'No hay alertas pendientes', to: '/', tono: 'info' })
    avisos.value = lista
  } catch {
    avisos.value = [{ texto: 'No se pudieron cargar las alertas', detalle: 'Reintentá en unos segundos', to: '/', tono: 'warning' }]
  } finally {
    cargandoAvisos.value = false
  }
}

function alternarAvisos() {
  notificacionesAbiertas.value = !notificacionesAbiertas.value
  if (notificacionesAbiertas.value && !avisos.value.length) cargarAvisos()
}

/* ─── Menú de cuenta ──────────────────────────────────────────────────── */
const cuentaAbierta = ref(false)
const contenedorCuenta = ref<HTMLElement | null>(null)

function cerrarFuera(evento: MouseEvent) {
  const destino = evento.target as Node
  if (contenedorAvisos.value && !contenedorAvisos.value.contains(destino)) notificacionesAbiertas.value = false
  if (contenedorCuenta.value && !contenedorCuenta.value.contains(destino)) cuentaAbierta.value = false
}
function cerrarEsc(evento: KeyboardEvent) {
  if ((evento.metaKey || evento.ctrlKey) && evento.key.toLowerCase() === 'k') {
    evento.preventDefault()
    paletaAbierta.value = !paletaAbierta.value
    return
  }
  if (evento.key !== 'Escape') return
  paletaAbierta.value = false
  notificacionesAbiertas.value = false
  cuentaAbierta.value = false
}
onMounted(() => {
  document.addEventListener('click', cerrarFuera)
  document.addEventListener('keydown', cerrarEsc)
})
onUnmounted(() => {
  document.removeEventListener('click', cerrarFuera)
  document.removeEventListener('keydown', cerrarEsc)
})

const iniciales = computed(() => `${auth.usuario.value?.nombre?.[0] ?? 'S'}${auth.usuario.value?.apellidos?.[0] ?? 'A'}`.toUpperCase())

async function cerrarSesion() {
  cuentaAbierta.value = false
  const { pedir } = useConfirmacion()
  const acepta = await pedir({
    titulo: 'Cerrar sesión',
    mensaje: 'Se cerrará tu sesión y se perderán los cambios que no hayas guardado. ¿Continuar?',
    aceptar: 'Cerrar sesión',
    tono: 'danger'
  })
  if (acepta) await auth.logout()
}

function abrirGuia() {
  cuentaAbierta.value = false
  useTutorial().abrir()
}
</script>

<template>
  <header class="sigai-no-imprimir sticky top-0 z-30 border-b border-[var(--sigai-border)] bg-[color-mix(in_srgb,var(--sigai-bg)_86%,transparent)] backdrop-blur-xl">
    <div class="flex min-h-[74px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
      <div class="flex min-w-0 items-center gap-3">
        <nav class="flex min-w-0 items-center text-xs font-semibold uppercase tracking-[0.08em] text-[var(--sigai-text)]" aria-label="Sección actual">
          <span class="truncate">{{ migaActual }}</span>
        </nav>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          class="hidden h-10 items-center gap-2.5 rounded-lg border border-[var(--sigai-border)] bg-[var(--sigai-surface)] px-3 text-xs text-[var(--sigai-faint)] transition-colors hover:border-[var(--sigai-primary)] hover:text-[var(--sigai-text)] sm:flex md:w-56 lg:w-64"
          aria-label="Buscar módulos"
          @click="paletaAbierta = true"
        >
          <component :is="Search" :size="15" />
          <span class="flex-1 text-left">Buscar módulos…</span>
          <kbd class="rounded border border-[var(--sigai-border)] px-1 font-mono text-[0.6rem]">⌘K</kbd>
        </button>
        <button type="button" class="sigai-icon-btn sm:hidden" aria-label="Buscar módulos" @click="paletaAbierta = true">
          <component :is="Search" :size="17" />
        </button>

        <div ref="contenedorAvisos" class="relative">
          <button
            type="button"
            class="sigai-icon-btn relative"
            :aria-expanded="notificacionesAbiertas"
            aria-label="Notificaciones"
            @click="alternarAvisos"
          >
            <component :is="Bell" :size="17" />
            <span v-if="avisos.some(a => a.tono === 'danger')" class="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border border-[var(--sigai-bg)] bg-[var(--sigai-danger)] sigai-brillo" />
          </button>
          <Transition name="sigai-pop">
            <div v-if="notificacionesAbiertas" class="sigai-panel-elevado absolute right-0 top-[calc(100%+10px)] z-50 w-[min(340px,calc(100vw-2rem))] p-2" role="dialog" aria-label="Notificaciones">
              <div class="flex items-center justify-between px-3 py-2">
                <p class="sigai-kicker">Alertas del sistema</p>
                <button v-if="avisos.length" type="button" class="text-[0.65rem] font-bold uppercase tracking-wider text-[var(--sigai-primary)]" @click="cargarAvisos()">Actualizar</button>
              </div>
              <div v-if="cargandoAvisos" class="space-y-2 px-2 pb-2">
                <AppSkeleton :lineas="3" altura="h-12" />
              </div>
              <NuxtLink
                v-for="(aviso, indice) in avisos"
                v-else
                :key="indice"
                :to="aviso.to"
                class="flex gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-[var(--sigai-surface)]"
                @click="notificacionesAbiertas = false"
              >
                <span
                  class="mt-1 h-2 w-2 shrink-0 rounded-full"
                  :class="aviso.tono === 'danger' ? 'bg-[var(--sigai-danger)]' : aviso.tono === 'warning' ? 'bg-[var(--sigai-warning)]' : 'bg-[var(--sigai-success)]'"
                />
                <span class="min-w-0">
                  <span class="block text-sm font-semibold">{{ aviso.texto }}</span>
                  <span class="block text-[0.68rem] text-[var(--sigai-faint)]">{{ aviso.detalle }}</span>
                </span>
              </NuxtLink>
            </div>
          </Transition>
        </div>

        <ThemeSwitcher />

        <div ref="contenedorCuenta" class="relative ml-1">
          <button
            type="button"
            class="flex items-center gap-2 rounded-lg border border-transparent p-1 pr-2 transition-colors hover:border-[var(--sigai-border)] hover:bg-[var(--sigai-surface)]"
            :aria-expanded="cuentaAbierta"
            aria-label="Menú de cuenta"
            data-tutorial="cuenta-trigger"
            @click="cuentaAbierta = !cuentaAbierta"
          >
            <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--sigai-primary)] font-display text-sm font-bold text-[var(--sigai-primary-text)]">{{ iniciales }}</span>
            <span class="hidden text-left xl:block">
              <span class="block text-xs font-bold leading-tight">{{ auth.usuario.value?.nombre }} {{ auth.usuario.value?.apellidos }}</span>
              <span class="block text-[0.63rem] text-[var(--sigai-faint)]">{{ auth.usuario.value?.rol_nombre }}</span>
            </span>
            <component :is="ChevronDown" :size="14" class="hidden text-[var(--sigai-faint)] xl:block" />
          </button>
          <Transition name="sigai-pop">
            <div v-if="cuentaAbierta" class="sigai-panel-elevado absolute right-0 top-[calc(100%+10px)] z-50 w-64 p-2" role="menu" aria-label="Menú de cuenta" data-tutorial="cuenta-menu">
              <div class="border-b border-[var(--sigai-border)] px-3 py-3">
                <p class="text-sm font-bold">@{{ auth.usuario.value?.nombre_usuario }}</p>
                <p class="mt-0.5 truncate text-[0.68rem] text-[var(--sigai-faint)]">{{ auth.usuario.value?.correo }}</p>
              </div>
              <NuxtLink to="/cambiar-password" class="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-[var(--sigai-surface)]" role="menuitem" @click="cuentaAbierta = false">
                <component :is="UserRound" :size="16" /> Cambiar contraseña
              </NuxtLink>
              <NuxtLink v-if="auth.tienePermiso('configuracion.ver')" to="/configuracion" class="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-[var(--sigai-surface)]" role="menuitem" @click="cuentaAbierta = false">
                <component :is="Settings2" :size="16" /> Configuración
              </NuxtLink>
              <button type="button" class="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-[var(--sigai-surface)]" role="menuitem" @click="abrirGuia">
                <component :is="BookOpen" :size="16" /> Guía rápida
              </button>
              <button type="button" class="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-[var(--sigai-danger)] hover:bg-[var(--sigai-danger-soft)]" role="menuitem" data-tutorial="cuenta-logout" @click="cerrarSesion">
                <component :is="LogOut" :size="16" /> Cerrar sesión
              </button>
            </div>
          </Transition>
        </div>
      </div>
    </div>
  </header>

  <!-- Buscador global -->
  <AppModal :visible="paletaAbierta" titulo="Buscar en SIGAI" subtitulo="Escribe para filtrar módulos y pulsa Enter" ancho="max-w-xl" data-tutorial="paleta" @cerrar="paletaAbierta = false">
    <div class="relative">
      <component :is="Search" :size="18" class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--sigai-faint)]" />
      <input
        ref="entradaBusqueda"
        v-model="busqueda"
        type="text"
        class="sigai-input pl-10"
        placeholder="Ej. préstamos, auditoría, inventario…"
        aria-label="Buscar módulos"
        @keydown="buscar"
      >
    </div>
    <ul class="mt-4 max-h-[50vh] space-y-1 overflow-y-auto">
      <li v-for="(destino, indice) in resultados" :key="destino.to">
        <button
          type="button"
          class="flex w-full items-center gap-3 rounded-lg border px-3 py-3 text-left transition-all"
          :class="indice === seleccion ? 'border-[var(--sigai-primary)] bg-[var(--sigai-primary-soft)]' : 'border-transparent hover:bg-[var(--sigai-surface-2)]'"
          @mouseenter="seleccion = indice"
          @click="abrirDestino(destino)"
        >
          <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--sigai-surface-2)] text-[var(--sigai-primary)]">
            <component :is="destino.Icono" :size="17" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-bold">{{ destino.etiqueta }}</span>
            <span class="block text-[0.7rem] text-[var(--sigai-faint)]">{{ destino.descripcion }}</span>
          </span>
          <component :is="ArrowRight" :size="16" class="text-[var(--sigai-faint)]" />
        </button>
      </li>
      <li v-if="!resultados.length" class="py-8 text-center text-sm text-[var(--sigai-muted)]">No hay módulos que coincidan con la búsqueda.</li>
    </ul>
  </AppModal>
</template>

<style scoped>
.sigai-pop-enter-active { transition: opacity 180ms ease, transform 180ms ease; }
.sigai-pop-leave-active { transition: opacity 120ms ease; }
.sigai-pop-enter-from, .sigai-pop-leave-to { opacity: 0; transform: translateY(-6px) scale(.98); }
</style>
