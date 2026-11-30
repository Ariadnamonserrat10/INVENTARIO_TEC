<script setup lang="ts">
useHead({ title: 'Términos y condiciones · SIGAI' })
const auth = useAuth()

interface Termino {
  id: number
  version: number
  contenido: string
  activo: boolean
  creado_en: string
  creado_por_nombre: string | null
}

const terminos = ref<Termino[]>([])
const mensaje = ref('')
const fallo = ref('')
const guardando = ref(false)
const contenido = ref('')
const activar = ref(false)

const cambios = useCambiosSinGuardar([contenido, activar], {
  mensaje: 'La nueva versión todavía no se guarda. ¿Quieres salir y perder el texto?'
})
cambios.protegerRuta()

async function cargar() {
  try {
    terminos.value = await $fetch<Termino[]>('/api/terminos', { credentials: 'include' })
  } catch {
    fallo.value = 'No se pudieron cargar las versiones de términos.'
  }
}
await useAsyncData('administracion-terminos', cargar)

async function crear() {
  mensaje.value = ''
  fallo.value = ''
  guardando.value = true
  try {
    await $fetch('/api/terminos', {
      method: 'POST', credentials: 'include',
      body: { contenido: contenido.value, activar: activar.value }
    })
    mensaje.value = activar.value
      ? 'Nueva versión creada y activada. Quedó registrada en auditoría.'
      : 'Nueva versión creada. Puedes activarla cuando lo decidas.'
    contenido.value = ''
    activar.value = false
    cambios.sincronizar()
    await cargar()
  } catch (e) {
    fallo.value = (e as { statusMessage?: string })?.statusMessage ?? 'No se pudo crear la versión.'
  } finally {
    guardando.value = false
  }
}

async function activarVersion(termino: Termino) {
  if (termino.activo) return
  const { pedir } = useConfirmacion()
  const acepta = await pedir({
    titulo: 'Activar versión',
    mensaje: `La versión ${termino.version} reemplazará a la vigente en los nuevos préstamos. ¿Continuar?`,
    aceptar: 'Activar versión'
  })
  if (!acepta) return
  mensaje.value = ''
  fallo.value = ''
  guardando.value = true
  try {
    await $fetch(`/api/terminos/${termino.id}/activar`, { method: 'POST', credentials: 'include' })
    mensaje.value = `Versión ${termino.version} activada.`
    await cargar()
  } catch (e) {
    fallo.value = (e as { statusMessage?: string })?.statusMessage ?? 'No se pudo activar la versión.'
  } finally {
    guardando.value = false
  }
}

function fecha(valor: string) {
  return new Date(valor).toLocaleString('es-MX')
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-ink)] pb-6">
      <div>
        <p class="sigai-kicker">Módulo 08 · Aceptación versionada</p>
        <h1 class="sigai-display mt-3 text-[clamp(2.6rem,6vw,4.8rem)]">Términos y condiciones</h1>
      </div>
      <NuxtLink to="/configuracion" class="sigai-btn sigai-btn--ghost">Volver a configuración</NuxtLink>
    </div>

    <AlertBanner v-if="mensaje" tono="exito" titulo="Operación completada" :texto="mensaje" class="mt-7" />
    <AlertBanner v-if="fallo" tono="error" titulo="Error" :texto="fallo" class="mt-7" />

    <div class="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <section class="space-y-4">
        <article v-for="termino in terminos" :key="termino.id" class="sigai-panel p-6">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] pb-3">
            <div>
              <p class="sigai-kicker">Versión {{ termino.version }}</p>
              <p class="mt-1 text-[0.65rem] text-[var(--color-muted)]">
                {{ fecha(termino.creado_en) }} · {{ termino.creado_por_nombre ?? 'Sistema' }}
              </p>
            </div>
            <span class="sigai-tag" :class="termino.activo ? 'text-[var(--sigai-success)]' : ''">
              {{ termino.activo ? 'Vigente' : 'Histórica' }}
            </span>
          </div>
          <p class="mt-4 whitespace-pre-wrap text-sm leading-relaxed">{{ termino.contenido }}</p>
          <div v-if="auth.tienePermiso('terminos.editar') && !termino.activo" class="mt-5 border-t border-[var(--color-line)] pt-4">
            <AppButton :loading="guardando" variant="secondary" @click="activarVersion(termino)">
              Activar esta versión
            </AppButton>
          </div>
        </article>
      </section>

      <section v-if="auth.tienePermiso('terminos.editar')" class="sigai-panel h-fit p-6">
        <h2 class="border-b border-[var(--color-ink)] pb-3 text-lg font-bold">Nueva versión</h2>
        <form class="mt-5 grid gap-4" @submit.prevent="crear">
          <label class="block">
            <span class="sigai-kicker mb-1 block">Contenido<span class="text-[var(--sigai-accent)]"> *</span></span>
            <textarea
              v-model="contenido"
              class="sigai-input min-h-40 resize-y"
              lang="es-MX"
              spellcheck="true"
              maxlength="4000"
              required
              placeholder="Escribe el texto completo de los términos y condiciones…"
            />
            <span class="mt-1 block text-[0.65rem] text-[var(--color-muted)]">Mínimo 20 caracteres. {{ contenido.length }}/4000</span>
          </label>
          <label class="flex items-center gap-2 text-sm">
            <input v-model="activar" type="checkbox" class="h-4 w-4"> Activar inmediatamente
          </label>
          <p class="text-xs leading-relaxed text-[var(--color-muted)]">
            Las versiones anteriores se conservan porque los préstamos ya aceptados las referencian.
          </p>
          <AppButton type="submit" :loading="guardando">Crear versión</AppButton>
        </form>
      </section>
    </div>
  </div>
</template>
