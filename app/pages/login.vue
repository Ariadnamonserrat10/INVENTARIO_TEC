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
const bloqMayus = ref(false)
const intento = ref(0)

const cambioExitoso = computed(() => ruta.query.cambio === 'ok')

function revisarBloqMayus(evento: KeyboardEvent) {
  bloqMayus.value = evento.getModifierState?.('CapsLock') ?? false
}

async function enviar() {
  if (enviando.value) return
  error.value = ''
  enviando.value = true
  try {
    const usuario = await auth.login(nombreUsuario.value.trim(), password.value)
    await navigateTo(usuario.debe_cambiar_password ? '/cambiar-password' : '/')
  } catch (e) {
    error.value = auth.mensajeDe(e, 'No se pudo iniciar sesión.')
    intento.value += 1
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="sigai-formal">
    <div class="sigai-entrada flex items-start gap-4" style="--retraso: 40ms">
      <span class="sigai-acceso-icono">
        <span class="sigai-acceso-icono-halo" aria-hidden="true" />
        <component :is="LockKeyhole" :size="20" />
      </span>
      <div>
        <p class="sigai-kicker">Identifícate para continuar</p>
        <h2 class="sigai-display mt-1 text-5xl leading-none sm:text-6xl">Iniciar sesión</h2>
      </div>
    </div>
    <p class="sigai-entrada mt-5 text-sm leading-relaxed text-[var(--sigai-muted)]" style="--retraso: 120ms">
      Ingresa con tus credenciales institucionales. Cada acceso queda registrado en el sistema.
    </p>

    <AlertBanner
      v-if="cambioExitoso"
      tono="exito"
      titulo="Contraseña actualizada"
      texto="Inicia sesión con tu nueva contraseña."
      class="sigai-aviso sigai-entrada mt-7"
      style="--retraso: 170ms"
    />
    <AlertBanner
      v-if="error"
      :key="intento"
      tono="error"
      titulo="No se pudo ingresar"
      :texto="error"
      class="sigai-aviso sigai-sacudida mt-7"
    />

    <form class="mt-8 space-y-5" novalidate @submit.prevent="enviar">
      <AppInput
        v-model="nombreUsuario"
        class="sigai-entrada sigai-campo"
        style="--retraso: 200ms"
        label="Usuario o correo"
        name="nombre_usuario"
        autocomplete="username"
        placeholder="superadmin"
        required
      />
      <AppInput
        v-model="password"
        class="sigai-entrada sigai-campo"
        style="--retraso: 285ms"
        label="Contraseña"
        name="password"
        type="password"
        autocomplete="current-password"
        placeholder="••••••••••"
        :hint="bloqMayus ? 'Bloq Mayús está activado.' : ''"
        toggle
        required
        @keyup="revisarBloqMayus"
      />
      <AppButton
        type="submit"
        block
        :loading="enviando"
        class="sigai-entrada sigai-enviar mt-1"
        style="--retraso: 370ms"
      >
        {{ enviando ? 'Verificando credenciales…' : 'Entrar al sistema' }}
        <component :is="ArrowRight" v-if="!enviando" :size="16" />
      </AppButton>
    </form>

    <div class="sigai-entrada mt-7 flex items-start gap-3 border-t border-[var(--sigai-border)] pt-5" style="--retraso: 450ms">
      <component :is="ShieldCheck" :size="16" class="mt-0.5 shrink-0 text-[var(--sigai-success)]" />
      <p class="text-xs leading-relaxed text-[var(--sigai-muted)]">
        Uso restringido al personal autorizado. No compartas tus credenciales.
      </p>
    </div>

    <p class="sigai-entrada mt-5 text-[0.66rem] leading-relaxed text-[var(--sigai-faint)]" style="--retraso: 520ms">
      ¿Problemas de acceso? Contacta al administrador del sistema.
    </p>
  </div>
</template>

<style scoped>
@keyframes sigai-entrada-formulario {
  from { opacity: 0; transform: translateY(22px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes sigai-icono-halo {
  0%, 100% { opacity: .35; transform: scale(1); }
  50% { opacity: .8; transform: scale(1.18); }
}
@keyframes sigai-sacudida {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-7px); }
  40% { transform: translateX(6px); }
  60% { transform: translateX(-4px); }
  80% { transform: translateX(3px); }
}
@keyframes sigai-destello {
  0% { transform: translateX(-140%) skewX(-18deg); }
  55%, 100% { transform: translateX(240%) skewX(-18deg); }
}

.sigai-entrada {
  animation: sigai-entrada-formulario 760ms cubic-bezier(.16,.84,.28,1) both;
  animation-delay: var(--retraso, 0ms);
}

.sigai-acceso-icono {
  position: relative;
  display: flex;
  height: 2.9rem;
  width: 2.9rem;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  border-radius: .9rem;
  border: 1px solid var(--sigai-primary);
  background: var(--sigai-primary-soft);
  color: var(--sigai-primary);
  box-shadow: 0 14px 34px -24px var(--sigai-primary);
}
.sigai-acceso-icono-halo {
  position: absolute;
  inset: -6px;
  border-radius: 1.1rem;
  border: 1px solid color-mix(in srgb, var(--sigai-primary) 28%, transparent);
  animation: sigai-icono-halo 3.6s ease-in-out infinite;
}

.sigai-campo {
  display: block;
  transition: transform 220ms ease;
}
.sigai-campo:focus-within { transform: translateY(-1px); }
.sigai-campo :deep(.sigai-input) {
  transition: border-color 200ms ease, box-shadow 220ms ease, background-color 200ms ease;
}
.sigai-campo:focus-within :deep(.sigai-input) {
  border-color: var(--sigai-primary);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--sigai-primary) 13%, transparent);
}

.sigai-aviso { animation: sigai-entrada-formulario 360ms ease both; }
.sigai-sacudida { animation: sigai-sacudida 420ms cubic-bezier(.36,.07,.19,.97) both; }

.sigai-enviar {
  position: relative;
  overflow: hidden;
}
.sigai-enviar::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 45%;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, #fff 26%, transparent), transparent);
  animation: sigai-destello 4.2s ease-in-out 1.1s infinite;
  pointer-events: none;
}
.sigai-enviar:disabled::after { animation: none; opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .sigai-entrada,
  .sigai-acceso-icono-halo,
  .sigai-aviso,
  .sigai-sacudida,
  .sigai-enviar::after { animation: none; }
  .sigai-campo:focus-within { transform: none; }
}
</style>
