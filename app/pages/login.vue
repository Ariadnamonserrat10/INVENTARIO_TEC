<script setup lang="ts">
import { ArrowRight, LockKeyhole, ShieldCheck } from '@lucide/vue'

definePageMeta({ layout: 'auth' })
useHead({ title: 'Acceso · SIGAI' })

const auth = useAuth()
const ruta = useRoute()
const nombreUsuario = ref('')
const password = ref('')
const error = ref('')
const enviando = ref(false)

const cambioExitoso = computed(() => ruta.query.cambio === 'ok')

async function enviar() {
  if (enviando.value) return
  error.value = ''
  enviando.value = true
  try {
    const usuario = await auth.login(nombreUsuario.value, password.value)
    await navigateTo(usuario.debe_cambiar_password ? '/cambiar-password' : '/')
  } catch (e) {
    error.value = auth.mensajeDe(e, 'No se pudo iniciar sesión.')
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="sigai-formal">
    <div class="sigai-entrada flex items-center gap-3" style="--retraso: 40ms">
      <span class="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--sigai-primary)] bg-[var(--sigai-primary-soft)] text-[var(--sigai-primary)]">
        <component :is="LockKeyhole" :size="19" />
      </span>
      <div>
        <h2 class="sigai-display mt-1 text-5xl sm:text-6xl">Iniciar sesión</h2>
      </div>
    </div>
    <p class="sigai-entrada mt-6 text-sm leading-relaxed text-[var(--sigai-muted)]" style="--retraso: 120ms">
      Ingresa con tus credenciales institucionales. Cada acceso queda registrado en el sistema.
    </p>

    <AlertBanner
      v-if="cambioExitoso"
      tono="exito"
      titulo="Contraseña actualizada"
      texto="Inicia sesión con tu nueva contraseña."
      class="mt-7"
    />
    <AlertBanner v-if="error" tono="error" titulo="No se pudo ingresar" :texto="error" class="mt-7" />

    <form class="mt-9 space-y-6" novalidate @submit.prevent="enviar">
      <AppInput
        v-model="nombreUsuario"
        class="sigai-entrada"
        style="--retraso: 200ms"
        label="Usuario o correo"
        name="nombre_usuario"
        autocomplete="username"
        placeholder="superadmin"
        required
      />
      <AppInput
        v-model="password"
        class="sigai-entrada"
        style="--retraso: 290ms"
        label="Contraseña"
        name="password"
        type="password"
        autocomplete="current-password"
        placeholder="••••••••••"
        toggle
        required
      />
      <AppButton type="submit" block :loading="enviando" class="sigai-entrada mt-2" style="--retraso: 380ms">
        {{ enviando ? 'Verificando credenciales…' : 'Entrar al sistema' }}
        <component :is="ArrowRight" v-if="!enviando" :size="16" />
      </AppButton>
    </form>

    <div class="sigai-panel sigai-entrada mt-9 flex items-start gap-3 px-4 py-3.5" style="--retraso: 470ms">
      <component :is="ShieldCheck" :size="17" class="mt-0.5 shrink-0 text-[var(--sigai-success)]" />
      <p class="text-xs leading-relaxed text-[var(--sigai-muted)]">
        Uso restringido al personal autorizado. No compartas tus credenciales.
      </p>
    </div>

    <div class="sigai-rule sigai-entrada mt-10 pt-5 text-[0.66rem] leading-relaxed text-[var(--sigai-faint)]" style="--retraso: 550ms">
      <p>¿Problemas de acceso? Contacta al administrador del sistema.</p>
    </div>
  </div>
</template>

<style scoped>
@keyframes sigai-entrada-formulario {
  from { opacity: 0; transform: translateY(22px); }
  to { opacity: 1; transform: translateY(0); }
}

.sigai-entrada {
  animation: sigai-entrada-formulario 760ms cubic-bezier(.16,.84,.28,1) both;
  animation-delay: var(--retraso, 0ms);
}

@media (prefers-reduced-motion: reduce) {
  .sigai-entrada { animation: none; }
}
</style>
