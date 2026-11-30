<script setup lang="ts">
import {
  Boxes, ChevronRight, ClipboardList, FileBarChart2,
  History, MapPin, PackagePlus,
  RotateCcw, Settings2, ShieldCheck, Tags, TriangleAlert, Undo2, Users, Warehouse
} from '@lucide/vue'
import type { Component } from 'vue'

const auth = useAuth()
const shell = useShell()
const ruta = useRoute()

interface Enlace {
  etiqueta: string
  to: string
  permiso?: string
  Icono: Component
  hijos?: Enlace[]
}
interface Seccion { titulo: string; enlaces: Enlace[] }

const secciones: Seccion[] = [
  {
    titulo: 'General',
    enlaces: [
      {
        etiqueta: 'Inventario', to: '/inventario', permiso: 'inventario.ver', Icono: Boxes,
        hijos: [
          { etiqueta: 'Listado de bienes', to: '/inventario', Icono: Boxes },
          { etiqueta: 'Registrar artículo', to: '/inventario/nuevo', permiso: 'inventario.crear', Icono: PackagePlus }
        ]
      }
    ]
  },
  {
    titulo: 'Operaciones',
    enlaces: [
      {
        etiqueta: 'Apartados', to: '/apartados', permiso: 'apartados.ver', Icono: PackagePlus,
        hijos: [
          { etiqueta: 'Listado de apartados', to: '/apartados', Icono: PackagePlus },
          { etiqueta: 'Nuevo apartado', to: '/apartados/nuevo', permiso: 'apartados.crear', Icono: PackagePlus }
        ]
      },
      {
        etiqueta: 'Préstamos', to: '/prestamos', permiso: 'prestamos.ver', Icono: ClipboardList,
        hijos: [
          { etiqueta: 'Listado de préstamos', to: '/prestamos', Icono: ClipboardList },
          { etiqueta: 'Nueva solicitud', to: '/prestamos/nuevo', permiso: 'prestamos.solicitar', Icono: ClipboardList }
        ]
      },
      {
        etiqueta: 'Devoluciones', to: '/devoluciones', permiso: 'devoluciones.ver', Icono: Undo2,
        hijos: [
          { etiqueta: 'Listado de devoluciones', to: '/devoluciones', Icono: Undo2 }
        ]
      },
      {
        etiqueta: 'Incidencias', to: '/incidencias', permiso: 'incidencias.ver', Icono: TriangleAlert,
        hijos: [
          { etiqueta: 'Listado de incidencias', to: '/incidencias', Icono: TriangleAlert },
          { etiqueta: 'Reportar incidencia', to: '/incidencias/nuevo', permiso: 'incidencias.registrar', Icono: TriangleAlert }
        ]
      }
    ]
  },
  {
    titulo: 'Información',
    enlaces: [
      {
        etiqueta: 'Informes', to: '/reportes', permiso: 'reportes.ver', Icono: FileBarChart2,
        hijos: [
          { etiqueta: 'Inventario', to: '/reportes/inventario', Icono: Boxes },
          { etiqueta: 'Movimientos', to: '/reportes/movimientos', Icono: RotateCcw },
          { etiqueta: 'Préstamos', to: '/reportes/prestamos', Icono: ClipboardList },
          { etiqueta: 'Devoluciones', to: '/reportes/devoluciones', Icono: Undo2 },
          { etiqueta: 'Incidencias', to: '/reportes/incidencias', Icono: TriangleAlert }
        ]
      },
      { etiqueta: 'Historial y auditoría', to: '/auditoria', permiso: 'auditoria.ver', Icono: History }
    ]
  },
  {
    titulo: 'Administración',
    enlaces: [
      { etiqueta: 'Usuarios y roles', to: '/configuracion/usuarios', permiso: 'usuarios.ver', Icono: Users },
      {
        etiqueta: 'Catálogos', to: '/configuracion/catalogos', permiso: 'configuracion.ver', Icono: Tags,
        hijos: [
          { etiqueta: 'Categorías', to: '/configuracion/catalogos/categorias', Icono: Tags },
          { etiqueta: 'Áreas', to: '/configuracion/catalogos/areas', Icono: Warehouse },
          { etiqueta: 'Ubicaciones', to: '/configuracion/catalogos/ubicaciones', Icono: MapPin },
          { etiqueta: 'Unidades de medida', to: '/configuracion/catalogos/unidades-medida', Icono: Boxes },
          { etiqueta: 'Proveedores', to: '/configuracion/catalogos/proveedores', Icono: Users }
        ]
      },
      { etiqueta: 'Términos', to: '/configuracion/terminos', permiso: 'terminos.editar', Icono: ShieldCheck },
      { etiqueta: 'Configuración', to: '/configuracion', permiso: 'configuracion.ver', Icono: Settings2 }
    ]
  }
]

function filtrar(enlaces: Enlace[]): Enlace[] {
  return enlaces
    .filter((enlace) => !enlace.permiso || auth.tienePermiso(enlace.permiso))
    .map((enlace) => enlace.hijos ? { ...enlace, hijos: filtrar(enlace.hijos) } : enlace)
}

const visibles = computed(() => secciones
  .map((seccion) => ({ ...seccion, enlaces: filtrar(seccion.enlaces) }))
  .filter((seccion) => seccion.enlaces.length > 0))

function esRuta(enlace: Enlace) {
  const base = enlace.to.split('?')[0]!
  return ruta.path === base || ruta.path.startsWith(`${base}/`)
}
function activo(enlace: Enlace) {
  if (enlace.to === '/') return ruta.path === '/'
  return esRuta(enlace) || !!enlace.hijos?.some(esRuta)
}

const abiertas = ref(new Set<string>())
const clave = (enlace: Enlace) => `${enlace.etiqueta}-${enlace.to}`
const navegacion = ref<HTMLElement | null>(null)

/** Acordeón: sólo un grupo abierto a la vez; el mismo grupo se cierra al volver a pulsarlo. */
function abrirGrupo(enlace: Enlace) {
  const id = clave(enlace)
  abiertas.value = abiertas.value.has(id) ? new Set() : new Set([id])
}
function cerrarGrupos() {
  abiertas.value = new Set()
}

let temporizadorGrupos: ReturnType<typeof setTimeout> | null = null
function cancelarCierreGrupos() {
  if (temporizadorGrupos) {
    clearTimeout(temporizadorGrupos)
    temporizadorGrupos = null
  }
}
function programarCierreGrupos() {
  cancelarCierreGrupos()
  temporizadorGrupos = setTimeout(() => {
    const conFocoTeclado = document.activeElement?.matches(':focus-visible')
    if (!conFocoTeclado || !navegacion.value?.contains(document.activeElement)) cerrarGrupos()
  }, 260)
}
onUnmounted(cancelarCierreGrupos)

watch(() => ruta.fullPath, () => {
  for (const seccion of visibles.value) {
    const grupo = seccion.enlaces.find((enlace) => enlace.hijos?.some(esRuta))
    if (grupo) {
      abiertas.value = new Set([clave(grupo)])
      return
    }
  }
  abiertas.value = new Set()
}, { immediate: true })
</script>

<template>
  <!-- Zona sensible al puntero: permite recuperar el menú sin ocupar ancho permanente. -->
  <div
    class="sigai-no-imprimir fixed inset-y-0 left-0 z-40 hidden w-3 lg:block"
    aria-hidden="true"
    @mouseenter="shell.mostrar()"
  />
  <div
    v-if="shell.oculta.value"
    class="sigai-no-imprimir pointer-events-none fixed left-0 top-1/2 z-40 hidden h-20 w-1 -translate-y-1/2 rounded-r-full bg-[var(--sigai-primary)] opacity-60 lg:block"
    aria-hidden="true"
  />

  <aside
    class="sigai-no-imprimir fixed inset-y-0 left-0 z-50 flex w-[276px] flex-col border-r border-[var(--sigai-border)] bg-[var(--sigai-bg-2)] transition-[transform,opacity] duration-500 ease-out"
    :class="shell.oculta.value ? '-translate-x-full opacity-0' : 'translate-x-0 opacity-100'"
    aria-label="Navegación principal"
    @mouseenter="shell.mostrar()"
    @mouseleave="shell.ocultar()"
    @focusin="shell.alEntrarFoco"
    @focusout="shell.alSalirFoco()"
  >
    <div class="flex items-center gap-3 border-b border-[var(--sigai-border)] px-5 py-6">
      <NuxtLink to="/" class="flex min-w-0 items-center gap-3">
        <span class="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--sigai-primary)] bg-[var(--sigai-primary-soft)] font-display text-xl font-bold text-[var(--sigai-primary)]">
          S
          <span class="absolute inset-0 rounded-xl border border-[var(--sigai-primary)] opacity-40 sigai-brillo" />
        </span>
        <span class="min-w-0">
          <span class="sigai-display block text-2xl leading-none">SIGAI</span>
        </span>
      </NuxtLink>
    </div>

    <nav
      ref="navegacion"
      class="flex-1 overflow-y-auto px-3 py-5"
      aria-label="Módulos del sistema"
      @mouseenter="cancelarCierreGrupos"
      @mouseleave="programarCierreGrupos"
      @focusin="cancelarCierreGrupos"
      @focusout="programarCierreGrupos"
      @keydown.esc="cerrarGrupos"
    >
      <div v-for="seccion in visibles" :key="seccion.titulo" class="mb-6">
        <p class="sigai-kicker mb-2 px-3">{{ seccion.titulo }}</p>
        <ul class="space-y-1">
          <li v-for="enlace in seccion.enlaces" :key="clave(enlace)">
            <NuxtLink
              v-if="!enlace.hijos?.length"
              :to="enlace.to"
              class="sigai-nav-item"
              :class="activo(enlace) ? 'sigai-nav-item--active' : ''"
            >
              <component :is="enlace.Icono" :size="18" :stroke-width="1.8" class="shrink-0" />
              <span class="truncate">{{ enlace.etiqueta }}</span>
              <ChevronRight v-if="activo(enlace)" :size="13" class="ml-auto opacity-70" />
            </NuxtLink>
            <template v-else>
              <button
                type="button"
                class="sigai-nav-item w-full text-left"
                :class="activo(enlace) ? 'sigai-nav-item--active' : ''"
                :aria-expanded="abiertas.has(clave(enlace))"
                :aria-controls="`submenu-${clave(enlace)}`"
                @click="abrirGrupo(enlace)"
              >
                <component :is="enlace.Icono" :size="18" :stroke-width="1.8" class="shrink-0" />
                <span class="truncate">{{ enlace.etiqueta }}</span>
                <ChevronRight
                  :size="14"
                  class="ml-auto shrink-0 transition-transform duration-300"
                  :class="abiertas.has(clave(enlace)) ? 'rotate-90' : ''"
                />
              </button>
              <Transition name="sigai-submenu">
                <ul v-if="abiertas.has(clave(enlace))" :id="`submenu-${clave(enlace)}`" class="ml-4 mt-1 space-y-0.5 border-l border-[var(--sigai-border)] pl-3">
                  <li v-for="hijo in enlace.hijos" :key="clave(hijo)">
                    <NuxtLink
                      :to="hijo.to"
                      class="sigai-nav-item sigai-nav-item--hijo"
                      :class="activo(hijo) ? 'sigai-nav-item--active' : ''"
                    >
                      <span class="h-1 w-1 shrink-0 rounded-full bg-current opacity-60" />
                      <span class="truncate">{{ hijo.etiqueta }}</span>
                    </NuxtLink>
                  </li>
                </ul>
              </Transition>
            </template>
          </li>
        </ul>
      </div>
    </nav>

    <div class="border-t border-[var(--sigai-border)] p-3">
      <div class="sigai-panel px-3.5 py-3">
        <p class="truncate text-xs font-bold">{{ auth.usuario.value?.rol_nombre ?? 'Sesión institucional' }}</p>
        <p class="mt-1 flex items-center gap-1.5 text-[0.65rem] text-[var(--sigai-muted)]">
          <span class="h-1.5 w-1.5 rounded-full bg-[var(--sigai-success)]" />
          Sesión activa
        </p>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sigai-submenu-enter-active { transition: opacity 260ms ease, transform 260ms ease; }
.sigai-submenu-leave-active { transition: opacity 160ms ease, transform 160ms ease; }
.sigai-submenu-enter-from, .sigai-submenu-leave-to { opacity: 0; transform: translateY(-6px); }
</style>
