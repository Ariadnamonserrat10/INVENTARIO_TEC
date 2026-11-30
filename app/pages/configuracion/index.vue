<script setup lang="ts">
useHead({ title: 'Configuración · SIGAI' })
const auth = useAuth()

interface Entrada {
  clave: string
  valor: unknown
  actualizado_en: string
  actualizado_por_nombre: string | null
}
interface Campo {
  clave: string
  etiqueta: string
  tipo: 'texto' | 'numero' | 'color'
  hint?: string
}

const CAMPOS: Campo[] = [
  { clave: 'nombre_institucion', etiqueta: 'Nombre de la institución', tipo: 'texto' },
  { clave: 'nombre_sistema', etiqueta: 'Nombre del sistema', tipo: 'texto' },
  { clave: 'nombre_departamento', etiqueta: 'Departamento responsable', tipo: 'texto' },
  { clave: 'color_acento', etiqueta: 'Color institucional', tipo: 'color' },
  { clave: 'horas_sesion', etiqueta: 'Duración de sesión (horas)', tipo: 'numero', hint: 'Se aplica en el próximo inicio de sesión' },
  { clave: 'alerta_vencimiento_horas', etiqueta: 'Alerta de vencimiento (horas)', tipo: 'numero' },
  { clave: 'intentos_login_maximos', etiqueta: 'Intentos fallidos permitidos', tipo: 'numero', hint: 'Se aplica en el próximo inicio de sesión' },
  { clave: 'minutos_bloqueo_login', etiqueta: 'Bloqueo temporal (minutos)', tipo: 'numero', hint: 'Se aplica en el próximo inicio de sesión' }
]
const NUMERICAS = new Set(CAMPOS.filter((c) => c.tipo === 'numero').map((c) => c.clave))

const registros = ref<Entrada[]>([])
const formulario = reactive<Record<string, string>>({})
const mensaje = ref('')
const fallo = ref('')
const guardando = ref(false)

const cambios = useCambiosSinGuardar([formulario], {
  mensaje: 'La configuración tiene cambios sin guardar. ¿Quieres salir y perderlos?'
})
cambios.protegerRuta()

async function cargar() {
  try {
    registros.value = await $fetch<Entrada[]>('/api/configuracion', { credentials: 'include' })
    for (const campo of CAMPOS) {
      const valor = registros.value.find((r) => r.clave === campo.clave)?.valor
      formulario[campo.clave] = valor === undefined || valor === null ? '' : String(valor)
    }
    cambios.sincronizar()
  } catch {
    fallo.value = 'No se pudo cargar la configuración institucional.'
  }
}
await useAsyncData('configuracion-general', cargar)

async function guardar() {
  mensaje.value = ''
  fallo.value = ''
  guardando.value = true
  try {
    const cuerpo: Record<string, string | number> = {}
    for (const campo of CAMPOS) {
      const valor = formulario[campo.clave]?.trim() ?? ''
      if (valor) cuerpo[campo.clave] = NUMERICAS.has(campo.clave) ? Number(valor) : valor
    }
    await $fetch('/api/configuracion', {
      method: 'PATCH', credentials: 'include', body: cuerpo
    })
    const perfil = await $fetch<{ configuracion: Record<string, unknown> }>('/api/auth/me', { credentials: 'include' })
    auth.configuracion.value = perfil.configuracion
    mensaje.value = 'Configuración actualizada y registrada en auditoría.'
    await cargar()
  } catch (e) {
    fallo.value = (e as { statusMessage?: string })?.statusMessage ?? 'No se pudo guardar la configuración.'
  } finally {
    guardando.value = false
  }
}

const enlaces = [
  { to: '/configuracion/catalogos', etiqueta: 'Catálogos', descripcion: 'Áreas, categorías, proveedores y ubicaciones' },
  { to: '/configuracion/usuarios', etiqueta: 'Usuarios', descripcion: 'Cuentas, roles, bloqueos y contraseñas' },
  { to: '/configuracion/roles', etiqueta: 'Roles y permisos', descripcion: 'Matriz de accesos verificada en servidor' },
  { to: '/configuracion/terminos', etiqueta: 'Términos y condiciones', descripcion: 'Versiones vigentes para préstamos' }
]
</script>

<template>
  <div>
    <div class="border-b border-[var(--color-ink)] pb-6">
      <p class="sigai-kicker">Módulo 08 · Parámetros institucionales</p>
      <h1 class="sigai-display mt-3 text-[clamp(2.8rem,6vw,5rem)]">Configuración</h1>
    </div>

    <AlertBanner v-if="mensaje" tono="exito" titulo="Cambios guardados" :texto="mensaje" class="mt-7" />
    <AlertBanner v-if="fallo" tono="error" titulo="Revisa la configuración" :texto="fallo" class="mt-7" />

    <form v-if="auth.tienePermiso('configuracion.ver')" class="mt-8 space-y-6" @submit.prevent="guardar">
      <section class="sigai-panel p-6">
        <h2 class="border-b border-[var(--color-ink)] pb-3 text-lg font-bold">Identidad institucional</h2>
        <div class="mt-5 grid gap-5 md:grid-cols-2">
          <AppInput v-for="campo in CAMPOS.slice(0, 4)" :key="campo.clave"
            v-model="formulario[campo.clave]" :label="campo.etiqueta" :hint="campo.hint"
            :type="campo.tipo === 'color' ? 'color' : 'text'" />
        </div>
      </section>

      <section class="sigai-panel p-6">
        <h2 class="border-b border-[var(--color-ink)] pb-3 text-lg font-bold">Seguridad y alertas</h2>
        <div class="mt-5 grid gap-5 md:grid-cols-2">
          <AppInput v-for="campo in CAMPOS.slice(4)" :key="campo.clave"
            v-model="formulario[campo.clave]" :label="campo.etiqueta" type="number"
            min="1" :hint="campo.hint" />
        </div>
        <p class="mt-4 text-xs text-[var(--color-muted)]">
          Los cambios de sesión, intentos y bloqueo se aplican a partir del siguiente inicio de sesión.
        </p>
      </section>

      <AppButton v-if="auth.tienePermiso('configuracion.editar')" type="submit" :loading="guardando">
        Guardar configuración
      </AppButton>
    </form>

    <section class="mt-10">
      <p class="sigai-kicker">Administración</p>
      <div class="mt-4 grid gap-3 md:grid-cols-2">
        <NuxtLink v-for="enlace in enlaces" :key="enlace.to" :to="enlace.to" class="sigai-panel p-5 hover:border-[var(--sigai-accent)]">
          <p class="font-bold">{{ enlace.etiqueta }}</p>
          <p class="mt-1 text-xs text-[var(--color-muted)]">{{ enlace.descripcion }}</p>
        </NuxtLink>
      </div>
    </section>
  </div>
</template>
