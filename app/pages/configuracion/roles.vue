<script setup lang="ts">
import { ShieldCheck } from '@lucide/vue'

useHead({ title: 'Roles del sistema · SIGAI' })
const auth = useAuth()

interface Permiso { id: number; codigo: string; nombre: string; modulo: string }
interface Rol {
  id: number
  codigo: string
  nombre: string
  descripcion: string | null
  activo: boolean
  usuarios: number
  permisos: string[]
}

const roles = ref<Rol[]>([])
const permisos = ref<Permiso[]>([])
const editando = ref<Rol | null>(null)
const marcados = reactive<Record<string, boolean>>({})
const mensaje = ref('')
const fallo = ref('')
const procesando = ref(false)

const cambios = useCambiosSinGuardar([marcados], {
  mensaje: 'Los permisos cambiaron pero no se guardaron. ¿Quieres salir y perderlos?'
})
cambios.protegerRuta()
const confirmarCierre = () => cambios.confirmarDescartar()

async function cancelarEdicion() {
  if (await cambios.confirmarDescartar()) editando.value = null
}

const { data, pending, error } = await useAsyncData<{ roles: Rol[]; permisos: Permiso[] }>(
  'roles-del-sistema',
  () => $fetch('/api/roles', { credentials: 'include' }),
  { default: () => ({ roles: [], permisos: [] }) }
)
watch(dataDe, actualizar, { immediate: true })

function dataDe() { return pending.value ? null : data.value }

function actualizar(datos: { roles: Rol[]; permisos: Permiso[] } | null) {
  if (!datos) return
  roles.value = datos.roles
  permisos.value = datos.permisos
}

const porModulo = computed(() => {
  const agrupados: Record<string, Permiso[]> = {}
  for (const permiso of permisos.value) (agrupados[permiso.modulo] ??= []).push(permiso)
  return agrupados
})

function modulosDelRol(rol: Rol) {
  return Object.entries(porModulo.value)
    .map(([modulo, items]) => ({ modulo, activos: items.filter((item) => rol.permisos.includes(item.codigo)).length, total: items.length }))
    .filter((item) => item.activos > 0)
}

function abrir(rol: Rol) {
  if (rol.codigo === 'superadministrador' || !auth.tienePermiso('roles.editar')) return
  editando.value = rol
  for (const permiso of permisos.value) marcados[permiso.codigo] = rol.permisos.includes(permiso.codigo)
  mensaje.value = ''
  fallo.value = ''
  cambios.sincronizar()
}

async function guardar() {
  if (!editando.value || procesando.value) return
  procesando.value = true
  mensaje.value = ''
  fallo.value = ''
  try {
    const codigos = Object.entries(marcados).filter(([, activo]) => activo).map(([codigo]) => codigo)
    const actualizado = await $fetch<Rol>(`/api/roles/${editando.value.id}`, {
      method: 'PATCH', credentials: 'include', body: { permisos: codigos }
    })
    roles.value = roles.value.map((item) => item.id === actualizado.id ? actualizado : item)
    mensaje.value = `Permisos de ${actualizado.nombre} actualizados.`
    cambios.sincronizar()
    editando.value = null
  } catch (e) {
    fallo.value = auth.mensajeDe(e, 'No se pudieron guardar los permisos.')
  } finally {
    procesando.value = false
  }
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--sigai-border)] pb-5">
      <div>
        <p class="sigai-kicker">Módulo 08 · Identidad y acceso</p>
        <h1 class="sigai-display mt-2 text-[clamp(2.2rem,4.5vw,3.4rem)]">Roles del sistema</h1>
        <p class="mt-2 max-w-2xl text-sm text-[var(--sigai-muted)]">
          Resume los accesos por rol y ajusta los permisos sin recorrer una matriz extensa.
        </p>
      </div>
      <NuxtLink to="/configuracion" class="sigai-btn sigai-btn--ghost">Volver a configuración</NuxtLink>
    </div>

    <AlertBanner v-if="error" tono="error" titulo="No se pudieron cargar los roles" texto="Revisa tu conexión e intenta nuevamente." class="mt-5" />
    <AlertBanner v-if="mensaje" tono="exito" titulo="Cambios guardados" :texto="mensaje" class="mt-5" />
    <AlertBanner v-if="fallo" tono="error" titulo="No se pudo completar la operación" :texto="fallo" class="mt-5" />

    <div v-if="pending" class="sigai-panel mt-6 h-48 p-5"><AppSkeleton :lineas="4" altura="h-8" /></div>

    <div v-else class="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <section v-for="rol in roles" :key="rol.id" class="sigai-panel sigai-risen p-5">
        <div class="flex items-start justify-between gap-3">
          <span class="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--sigai-primary-soft)] text-[var(--sigai-primary)]">
            <component :is="ShieldCheck" :size="19" />
          </span>
          <span class="sigai-tag">{{ rol.usuarios }} usuario(s)</span>
        </div>
        <h2 class="sigai-display mt-4 text-2xl">{{ rol.nombre }}</h2>
        <p class="mt-1 text-xs text-[var(--sigai-muted)]">{{ rol.descripcion ?? 'Sin descripción' }}</p>
        <div class="mt-4 space-y-1.5 border-t border-[var(--sigai-border)] pt-4">
          <div v-for="modulo in modulosDelRol(rol)" :key="modulo.modulo" class="flex items-center justify-between gap-3 text-xs">
            <span class="capitalize">{{ modulo.modulo }}</span>
            <span class="font-mono text-[var(--sigai-muted)]">{{ modulo.activos }}/{{ modulo.total }}</span>
          </div>
          <p v-if="!modulosDelRol(rol).length" class="text-xs text-[var(--sigai-muted)]">Sin permisos asignados.</p>
        </div>
        <AppButton v-if="rol.codigo !== 'superadministrador' && auth.tienePermiso('roles.editar')"
          variant="secondary" block class="mt-5" data-tutorial="roles-editar" @click="abrir(rol)">Editar permisos</AppButton>
        <p v-else-if="rol.codigo === 'superadministrador'" class="mt-5 text-[0.68rem] text-[var(--sigai-muted)]">
          Acceso completo por diseño; no editable desde esta vista.
        </p>
      </section>
    </div>

    <AppModal
      :visible="Boolean(editando)"
      :titulo="`Permisos · ${editando?.nombre ?? ''}`"
      subtitulo="Selecciona los accesos que tendrá el rol"
      ancho="max-w-3xl"
      data-tutorial="roles-modal"
      :before-close="confirmarCierre"
      @cerrar="editando = null"
    >
      <form @submit.prevent="guardar">
        <div class="max-h-[55vh] space-y-5 overflow-y-auto pr-1">
          <div v-for="(items, modulo) in porModulo" :key="modulo">
            <p class="sigai-kicker border-b border-[var(--sigai-border)] pb-2 capitalize">{{ modulo }}</p>
            <div class="mt-2 grid gap-2 sm:grid-cols-2">
              <label v-for="permiso in items" :key="permiso.codigo" class="flex items-start gap-2.5 text-sm">
                <input v-model="marcados[permiso.codigo]" type="checkbox" class="mt-0.5 h-4 w-4">
                <span>{{ permiso.nombre }}</span>
              </label>
            </div>
          </div>
        </div>
        <div class="mt-5 flex justify-end gap-2 border-t border-[var(--sigai-border)] pt-4">
          <AppButton type="button" variant="ghost" @click="cancelarEdicion">Cancelar</AppButton>
          <AppButton type="submit" :loading="procesando">Guardar permisos</AppButton>
        </div>
      </form>
    </AppModal>
  </div>
</template>
