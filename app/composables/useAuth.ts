export interface AuthUser {
  id: number
  nombre: string
  apellidos: string
  nombre_usuario: string
  correo: string
  rol_codigo: string
  rol_nombre: string
  debe_cambiar_password: boolean
  tutorial_visto: boolean
}

interface AuthRespuesta {
  usuario: AuthUser
  permisos: string[]
  configuracion: Record<string, unknown>
}

interface MensajeApi {
  statusMessage?: string
  data?: { message?: string }
}

function mensajeDe(error: unknown, respaldo: string): string {
  const e = error as MensajeApi
  return e?.statusMessage ?? e?.data?.message ?? respaldo
}

export const useAuth = () => {
  const usuario = useState<AuthUser | null>('sigai:usuario', () => null)
  const permisos = useState<string[]>('sigai:permisos', () => [])
  const configuracion = useState<Record<string, unknown>>('sigai:configuracion', () => ({}))
  const cargando = useState<boolean>('sigai:cargando', () => false)

  function aplicar(respuesta: AuthRespuesta) {
    usuario.value = respuesta.usuario
    permisos.value = respuesta.permisos ?? []
    configuracion.value = respuesta.configuracion ?? {}
  }

  async function fetchMe(): Promise<AuthUser | null> {
    if (usuario.value) return usuario.value
    cargando.value = true
    try {
      const respuesta = await $fetch<AuthRespuesta>('/api/auth/me', { credentials: 'include' })
      aplicar(respuesta)
      return usuario.value
    } catch {
      usuario.value = null
      permisos.value = []
      return null
    } finally {
      cargando.value = false
    }
  }

  async function login(nombreUsuario: string, password: string): Promise<AuthUser> {
    const respuesta = await $fetch<AuthRespuesta>('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      body: { nombre_usuario: nombreUsuario, password }
    })
    aplicar(respuesta)
    return respuesta.usuario
  }

  async function cambiarPassword(passwordActual: string, nuevaPassword: string): Promise<void> {
    await $fetch('/api/auth/cambiar-password', {
      method: 'POST',
      credentials: 'include',
      body: { password_actual: passwordActual, nueva_password: nuevaPassword }
    })
    usuario.value = null
    permisos.value = []
  }

  async function logout(): Promise<void> {
    try {
      await $fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
    } finally {
      usuario.value = null
      permisos.value = []
      configuracion.value = {}
      await navigateTo('/login')
    }
  }

  const tienePermiso = (codigo: string) => permisos.value.includes(codigo)
  const nombreInstitucion = computed(() => String(configuracion.value.nombre_institucion ?? ''))
  const nombreSistema = computed(() => String(configuracion.value.nombre_sistema ?? 'SIGAI'))
  const colorAcento = computed(() => String(configuracion.value.color_acento ?? '#173A5E'))

  async function marcarTutorial(visto: boolean): Promise<void> {
    await $fetch('/api/auth/tutorial', {
      method: 'POST', credentials: 'include', body: { visto }
    })
    if (usuario.value) usuario.value.tutorial_visto = visto
  }

  return {
    usuario, permisos, configuracion, cargando,
    fetchMe, login, logout, cambiarPassword, tienePermiso,
    nombreInstitucion, nombreSistema, colorAcento,
    marcarTutorial, mensajeDe
  }
}
