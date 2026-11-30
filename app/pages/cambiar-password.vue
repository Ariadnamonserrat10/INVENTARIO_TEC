<script setup lang="ts">
useHead({ title: 'Cambiar contraseña · SIGAI' })

const auth = useAuth()
const actual = ref('')
const nueva = ref('')
const confirmacion = ref('')
const error = ref('')
const enviando = ref(false)

async function enviar() {
  error.value = ''
  if (nueva.value !== confirmacion.value) {
    error.value = 'Las contraseñas nuevas no coinciden.'
    return
  }
  enviando.value = true
  try {
    await auth.cambiarPassword(actual.value, nueva.value)
    await navigateTo('/login?cambio=ok')
  } catch (e) {
    error.value = auth.mensajeDe(e, 'No se pudo cambiar la contraseña.')
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div>
    <p class="sigai-kicker">Seguridad de la cuenta</p>
    <h2 class="sigai-display mt-3 text-5xl">Nueva contraseña</h2>
    <AlertBanner
      class="mt-7"
      titulo="Cambio obligatorio"
      texto="Por seguridad, debes establecer una contraseña propia antes de usar el sistema."
    />
    <AlertBanner v-if="error" tono="error" titulo="Revisa los datos" :texto="error" class="mt-6" />

    <form class="mt-9 space-y-7" novalidate @submit.prevent="enviar">
      <AppInput v-model="actual" label="Contraseña actual" type="password" autocomplete="current-password" toggle required />
      <AppInput
        v-model="nueva"
        label="Contraseña nueva"
        type="password"
        autocomplete="new-password"
        hint="Mínimo 10 caracteres, con letras y números."
        toggle
        required
      />
      <AppInput v-model="confirmacion" label="Confirmar contraseña" type="password" autocomplete="new-password" toggle required />
      <AppButton type="submit" block :loading="enviando">
        {{ enviando ? 'Guardando…' : 'Guardar y volver a ingresar' }}
      </AppButton>
    </form>
  </div>
</template>
