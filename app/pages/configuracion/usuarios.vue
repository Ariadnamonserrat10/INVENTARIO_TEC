<script setup lang="ts">
import { ShieldCheck, UserRound, Users } from '@lucide/vue'

useHead({ title: 'Usuarios y roles · SIGAI' })
const auth = useAuth()
const ruta = useRoute()
const enrutador = useRouter()

interface Usuario {
  id: number
  nombre: string
  apellidos: string
  nombre_usuario: string
  correo: string
  rol_id: number
  rol_nombre: string
  imagen_url: string | null
  activo: boolean
  debe_cambiar_password: boolean
  intentos_fallidos: number
  bloqueado_hasta: string | null
  ultimo_acceso: string | null
  creado_en: string
}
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

const pestaña = ref<'usuarios' | 'roles'>(ruta.query.tab === 'roles' ? 'roles' : 'usuarios')
watch(pestaña, (valor) => {
  enrutador.replace({ query: { ...ruta.query, tab: valor === 'roles' ? 'roles' : undefined } })
})

const usuarios = ref<Usuario[]>([])
const roles = ref<Rol[]>([])
const permisos = ref<Permiso[]>([])
const seleccionId = ref<number | null>(null)
const marcados = reactive<Record<string, boolean>>({})
const mensaje = ref('')
const fallo = ref('')
const procesando = ref(false)
const editando = ref<Usuario | null>(null)
const modalNuevo = ref(false)
const paso = ref(0)
const edicion = reactive({
  nombre: '', apellidos: '', correo: '', rol_id: '', activo: true, imagen_url: '',
  desbloquear: false, nueva_password: ''
})

const nuevo = reactive({
  nombre: '', apellidos: '', nombre_usuario: '', rol_id: '', password: '', imagen_url: ''
})

const cambios = useCambiosSinGuardar([nuevo, edicion, marcados], {
  mensaje: 'Hay cambios sin guardar en esta pantalla. ¿Quieres salir y perderlos?'
})
cambios.protegerRuta()
const confirmarCierre = () => cambios.confirmarDescartar()

const rolesOpciones = computed(() => roles.value.map((rol) => ({ value: rol.id, label: rol.nombre })))
const pasos = [
  { titulo: 'Identidad', descripcion: 'Datos personales' },
  { titulo: 'Acceso', descripcion: 'Rol, credenciales e imagen opcional' },
  { titulo: 'Confirmación', descripcion: 'Revisa antes de crear la cuenta' }
]
const pasosValidos = computed(() => [
  nuevo.nombre.trim().length >= 2 && nuevo.apellidos.trim().length >= 2 && /^[a-zA-Z0-9._-]{3,60}$/.test(nuevo.nombre_usuario),
  !!nuevo.rol_id && nuevo.password.length >= 10,
  true
])
const rolElegido = computed(() => roles.value.find((rol) => String(rol.id) === String(nuevo.rol_id))?.nombre ?? '—')

const rol = computed(() => roles.value.find((item) => item.id === seleccionId.value) ?? null)
const soloLectura = computed(() => rol.value?.codigo === 'superadministrador' || !auth.tienePermiso('roles.editar'))
const porModulo = computed(() => {
  const agrupados: Record<string, Permiso[]> = {}
  for (const permiso of permisos.value) (agrupados[permiso.modulo] ??= []).push(permiso)
  return agrupados
})

async function cargar() {
  mensaje.value = ''
  fallo.value = ''
  try {
    const peticiones: Promise<unknown>[] = [$fetch<Usuario[]>('/api/usuarios', { credentials: 'include' })]
    if (auth.tienePermiso('roles.ver')) {
      peticiones.push($fetch<{ roles: Rol[]; permisos: Permiso[] }>('/api/roles', { credentials: 'include' }))
    }
    const [lista, acceso] = await Promise.all(peticiones)
    usuarios.value = lista as Usuario[]
    if (acceso) {
      const datos = acceso as { roles: Rol[]; permisos: Permiso[] }
      roles.value = datos.roles
      permisos.value = datos.permisos
      if (!seleccionId.value && roles.value.length) seleccionId.value = roles.value[0]!.id
      seleccionarRol()
      cambios.sincronizar()
    }
  } catch {
    fallo.value = 'No se pudieron cargar usuarios, roles o permisos.'
  }
}
await useAsyncData('administracion-usuarios-roles', cargar)

function seleccionarRol() {
  for (const clave of Object.keys(marcados)) delete marcados[clave]
  for (const permiso of permisos.value) marcados[permiso.codigo] = false
  for (const codigo of rol.value?.permisos ?? []) marcados[codigo] = true
}
watch(seleccionId, seleccionarRol)

function abrirNuevo() {
  Object.assign(nuevo, { nombre: '', apellidos: '', nombre_usuario: '', rol_id: '', password: '', imagen_url: '' })
  paso.value = 0
  mensaje.value = ''
  fallo.value = ''
  modalNuevo.value = true
  cambios.sincronizar()
}

async function crear() {
  if (paso.value < pasos.length - 1 || !pasosValidos.value.every(Boolean)) return
  procesando.value = true
  mensaje.value = ''
  fallo.value = ''
  try {
    await $fetch('/api/usuarios', {
      method: 'POST',
      credentials: 'include',
      body: {
        nombre: nuevo.nombre.trim(),
        apellidos: nuevo.apellidos.trim(),
        nombre_usuario: nuevo.nombre_usuario.trim(),
        correo: `${nuevo.nombre_usuario.trim().toLocaleLowerCase('es-MX')}@sigai.local`,
        rol_id: Number(nuevo.rol_id),
        password: nuevo.password,
        imagen_url: nuevo.imagen_url.trim() || null
      }
    })
    modalNuevo.value = false
    cambios.sincronizar()
    mensaje.value = 'Cuenta creada. Deberá cambiar la contraseña en su primer acceso.'
    await cargar()
  } catch (e) {
    fallo.value = auth.mensajeDe(e, 'No se pudo crear la cuenta.')
  } finally {
    procesando.value = false
  }
}

function seleccionar(usuario: Usuario) {
  editando.value = usuario
  Object.assign(edicion, {
    nombre: usuario.nombre, apellidos: usuario.apellidos, correo: usuario.correo,
    rol_id: String(usuario.rol_id), activo: usuario.activo, imagen_url: usuario.imagen_url ?? '',
    desbloquear: false, nueva_password: ''
  })
  mensaje.value = ''
  fallo.value = ''
  cambios.sincronizar()
}

async function guardarEdicion() {
  if (!editando.value) return
  if (editando.value.activo && !edicion.activo) {
    const { pedir } = useConfirmacion()
    const acepta = await pedir({
      titulo: 'Desactivar cuenta',
      mensaje: `${editando.value.nombre_usuario} perderá el acceso y sus sesiones activas se cerrarán. ¿Confirmar?`,
      aceptar: 'Desactivar cuenta',
      tono: 'danger'
    })
    if (!acepta) return
  }
  procesando.value = true
  mensaje.value = ''
  fallo.value = ''
  try {
    await $fetch(`/api/usuarios/${editando.value.id}`, {
      method: 'PATCH',
      credentials: 'include',
      body: {
        nombre: edicion.nombre.trim(),
        apellidos: edicion.apellidos.trim(),
        correo: edicion.correo.trim(),
        rol_id: Number(edicion.rol_id),
        activo: edicion.activo,
        imagen_url: edicion.imagen_url.trim() || null,
        desbloquear: edicion.desbloquear,
        ...(edicion.nueva_password ? { nueva_password: edicion.nueva_password } : {})
      }
    })
    editando.value = null
    cambios.sincronizar()
    mensaje.value = 'Cuenta actualizada y registrada en auditoría.'
    await cargar()
  } catch (e) {
    fallo.value = auth.mensajeDe(e, 'No se pudo actualizar la cuenta.')
  } finally {
    procesando.value = false
  }
}

async function guardarPermisos() {
  if (!rol.value || soloLectura.value) return
  procesando.value = true
  mensaje.value = ''
  fallo.value = ''
  try {
    const codigos = Object.entries(marcados).filter(([, activo]) => activo).map(([codigo]) => codigo)
    const actualizado = await $fetch<Rol>(`/api/roles/${rol.value.id}`, {
      method: 'PATCH', credentials: 'include', body: { permisos: codigos }
    })
    roles.value = roles.value.map((item) => item.id === actualizado.id ? { ...item, permisos: actualizado.permisos } : item)
    cambios.sincronizar()
    mensaje.value = `Permisos de ${rol.value.nombre} actualizados y auditados.`
  } catch (e) {
    fallo.value = auth.mensajeDe(e, 'No se pudieron guardar los permisos.')
  } finally {
    procesando.value = false
  }
}

function fecha(valor: string | null) {
  return valor ? new Date(valor).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : 'Nunca'
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--sigai-border)] pb-6">
      <div>
        <p class="sigai-kicker">Módulo 08 · Identidad y acceso</p>
        <h1 class="sigai-display mt-3 text-[clamp(2.4rem,5vw,3.8rem)]">Usuarios y roles</h1>
      </div>
      <NuxtLink to="/configuracion" class="sigai-btn sigai-btn--ghost">Volver a configuración</NuxtLink>
    </div>

    <div class="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Secciones de administración">
      <button
        type="button" role="tab" :aria-selected="pestaña === 'usuarios'"
        class="sigai-btn" :class="pestaña === 'usuarios' ? 'sigai-btn--primary' : 'sigai-btn--ghost'"
        @click="pestaña = 'usuarios'"
      >
        <component :is="Users" :size="16" /> Usuarios
      </button>
      <NuxtLink v-if="auth.tienePermiso('roles.ver')" to="/configuracion/roles" class="sigai-btn sigai-btn--ghost">
        <component :is="ShieldCheck" :size="16" /> Roles y permisos
      </NuxtLink>
    </div>

    <AlertBanner v-if="mensaje" tono="exito" titulo="Operación completada" :texto="mensaje" class="mt-5" />
    <AlertBanner v-if="fallo" tono="error" titulo="Error" :texto="fallo" class="mt-5" />

    <!-- Usuarios -->
    <section v-show="pestaña === 'usuarios'" class="mt-6">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p class="text-xs text-[var(--sigai-muted)]">{{ usuarios.length }} cuenta(s) registrada(s)</p>
        <AppButton v-if="auth.tienePermiso('usuarios.crear')" @click="abrirNuevo">
          <component :is="UserRound" :size="16" /> Nueva cuenta
        </AppButton>
      </div>
      <div class="sigai-panel overflow-x-auto">
        <table class="sigai-table min-w-[720px]">
          <thead>
            <tr><th>Usuario</th><th>Rol</th><th>Estado</th><th>Último acceso</th><th>Acción</th></tr>
          </thead>
          <tbody>
            <tr v-for="usuario in usuarios" :key="usuario.id">
              <td>
                <span class="flex items-center gap-2 font-semibold">
                  <img v-if="usuario.imagen_url" :src="usuario.imagen_url" :alt="`Imagen de ${usuario.nombre_usuario}`" class="h-7 w-7 rounded-full border border-[var(--sigai-border)] object-cover">
                  <span v-else class="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--sigai-primary-soft)] text-[0.65rem] font-bold text-[var(--sigai-primary)]">
                    {{ usuario.nombre[0] }}{{ usuario.apellidos[0] }}
                  </span>
                  {{ usuario.nombre }} {{ usuario.apellidos }}
                </span>
                <span class="font-mono text-[0.65rem] text-[var(--sigai-muted)]">{{ usuario.nombre_usuario }}</span>
              </td>
              <td class="text-xs">{{ usuario.rol_nombre }}</td>
              <td>
                <span class="sigai-tag" :class="!usuario.activo ? 'text-[var(--sigai-danger)]' : usuario.bloqueado_hasta ? 'text-[var(--sigai-warning)]' : ''">
                  {{ !usuario.activo ? 'Inactivo' : usuario.bloqueado_hasta ? 'Bloqueado' : 'Activo' }}
                </span>
              </td>
              <td class="text-xs">{{ fecha(usuario.ultimo_acceso) }}</td>
              <td>
                <button v-if="auth.tienePermiso('usuarios.editar')" class="text-xs font-bold uppercase underline" @click="seleccionar(usuario)">Editar</button>
                <span v-else class="text-xs text-[var(--sigai-faint)]">—</span>
              </td>
            </tr>
            <tr v-if="!usuarios.length"><td colspan="5" class="py-8 text-center text-sm text-[var(--sigai-muted)]">No hay cuentas registradas.</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Wizard: nueva cuenta -->
    <AppModal
      :visible="modalNuevo"
      titulo="Nueva cuenta"
      subtitulo="Registro por pasos · los datos quedan sujetos a auditoría"
      ancho="max-w-2xl"
      data-tutorial="usuario-nuevo"
      :before-close="confirmarCierre"
      @cerrar="modalNuevo = false"
    >
      <form novalidate @submit.prevent="crear">
        <AppWizard
          v-model="paso" :pasos="pasos" :validos="pasosValidos"
          :finalizando="procesando" texto-finalizar="Crear cuenta"
        >
          <template #paso-1>
            <div class="grid gap-4 sm:grid-cols-2">
              <AppInput v-model="nuevo.nombre" label="Nombre" required placeholder="Nombre" />
              <AppInput v-model="nuevo.apellidos" label="Apellidos" required placeholder="Apellidos" />
              <AppInput v-model="nuevo.nombre_usuario" label="Usuario" required placeholder="usuario.institucional"
                hint="Solo letras, números, puntos, guiones y guion bajo." />
            </div>
          </template>
          <template #paso-2>
            <div class="grid gap-4 sm:grid-cols-2">
              <AppSelect v-model="nuevo.rol_id" label="Rol" required :opciones="rolesOpciones" />
              <AppInput v-model="nuevo.password" label="Contraseña temporal" type="password" toggle required
                hint="Mínimo 10 caracteres; se exigirá cambio en el primer acceso." />
              <AppInput v-model="nuevo.imagen_url" label="Imagen (opcional)" placeholder="Enlace a la imagen"
                class="sm:col-span-2" hint="URL pública o interna de la foto de perfil." />
            </div>
          </template>
          <template #paso-3>
            <div class="sigai-panel divide-y divide-[var(--sigai-border)] px-4">
              <p class="py-3 text-sm"><span class="text-[var(--sigai-muted)]">Nombre:</span> <strong>{{ nuevo.nombre }} {{ nuevo.apellidos }}</strong></p>
              <p class="py-3 text-sm"><span class="text-[var(--sigai-muted)]">Usuario:</span> <strong class="font-mono">{{ nuevo.nombre_usuario }}</strong></p>
              <p class="py-3 text-sm"><span class="text-[var(--sigai-muted)]">Rol:</span> <strong>{{ rolElegido }}</strong></p>
              <p class="py-3 text-sm"><span class="text-[var(--sigai-muted)]">Correo institucional:</span> <strong>{{ nuevo.nombre_usuario.toLocaleLowerCase('es-MX') }}@sigai.local</strong></p>
              <p class="py-3 text-xs text-[var(--sigai-muted)]">El correo se genera automáticamente a partir del usuario; no es necesario capturarlo.</p>
            </div>
          </template>
        </AppWizard>
      </form>
    </AppModal>

    <!-- Edición de cuenta -->
    <AppModal
      :visible="!!editando"
      :titulo="editando ? `Editar ${editando.nombre_usuario}` : ''"
      subtitulo="Los cambios se registran en la auditoría"
      ancho="max-w-2xl"
      data-tutorial="usuario-editar"
      :before-close="confirmarCierre"
      @cerrar="editando = null"
    >
      <form v-if="editando && auth.tienePermiso('usuarios.editar')" class="grid gap-4 sm:grid-cols-2" @submit.prevent="guardarEdicion">
        <AppInput v-model="edicion.nombre" label="Nombre" required />
        <AppInput v-model="edicion.apellidos" label="Apellidos" required />
        <AppInput v-model="edicion.correo" label="Correo" type="email" required class="sm:col-span-2" />
        <AppInput v-model="edicion.imagen_url" label="Imagen (opcional)" placeholder="Enlace a la imagen"
          hint="URL de la foto de perfil; se muestra en la administración." class="sm:col-span-2" />
        <AppSelect v-model="edicion.rol_id" label="Rol" :opciones="rolesOpciones" />
        <AppInput v-model="edicion.nueva_password" label="Restablecer contraseña" type="password" toggle
          hint="Cierra las sesiones y exige cambio en el próximo acceso" />
        <label class="flex items-center gap-2 text-sm"><input v-model="edicion.activo" type="checkbox" class="h-4 w-4"> Cuenta activa</label>
        <label class="flex items-center gap-2 text-sm"><input v-model="edicion.desbloquear" type="checkbox" class="h-4 w-4"> Desbloquear y reiniciar intentos</label>
        <AppButton type="submit" :loading="procesando" class="sm:col-span-2">Guardar cambios</AppButton>
      </form>
    </AppModal>

    <AppProgreso
      :visible="procesando"
      titulo="Procesando cuenta"
      :mensajes="['Validando datos de acceso…', 'Registrando cuenta…', 'Actualizando auditoría…']"
    />
  </div>
</template>
