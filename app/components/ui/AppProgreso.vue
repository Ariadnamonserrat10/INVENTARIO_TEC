<script setup lang="ts">
import { LoaderCircle } from '@lucide/vue'

const props = withDefaults(defineProps<{
  visible: boolean
  mensajes?: string[]
  titulo?: string
}>(), {
  mensajes: () => ['Validando información…', 'Registrando datos…', 'Finalizando…'],
  titulo: 'Procesando solicitud'
})

const indice = ref(0)
let temporizador: ReturnType<typeof setInterval> | null = null

watch(() => props.visible, (visible) => {
  if (temporizador) { clearInterval(temporizador); temporizador = null }
  if (!visible) return
  indice.value = 0
  temporizador = setInterval(() => {
    indice.value = Math.min(indice.value + 1, props.mensajes.length - 1)
  }, 850)
})

onUnmounted(() => { if (temporizador) clearInterval(temporizador) })

const avance = computed(() => Math.round(((indice.value + 1) / props.mensajes.length) * 100))
</script>

<template>
  <Teleport to="body">
    <Transition name="sigai-carga">
      <div v-if="visible" class="fixed inset-0 z-[90] flex items-center justify-center bg-[var(--sigai-overlay)] px-5 backdrop-blur-sm" role="alertdialog" aria-live="assertive" aria-label="Procesando">
        <div class="sigai-panel-elevado sigai-popped w-full max-w-sm p-8 text-center">
          <div class="relative mx-auto flex h-20 w-20 items-center justify-center">
            <span class="absolute inset-0 rounded-full border-2 border-[var(--sigai-primary-soft)]" />
            <span class="absolute inset-0 rounded-full border-2 border-transparent border-t-[var(--sigai-primary)]" style="animation: sigai-orbit 900ms linear infinite" />
            <component :is="LoaderCircle" :size="28" class="text-[var(--sigai-primary)] sigai-brillo" />
          </div>
          <p class="sigai-kicker mt-6">{{ titulo }}</p>
          <Transition name="sigai-paso" mode="out-in">
            <p :key="indice" class="mt-3 text-sm font-semibold text-[var(--sigai-text)]">{{ mensajes[indice] }}</p>
          </Transition>
          <div class="mt-6 h-1.5 overflow-hidden rounded-full bg-[var(--sigai-bg-2)]">
            <div class="h-full rounded-full bg-[var(--sigai-primary)] transition-[width] duration-700 ease-out" :style="{ width: `${avance}%` }" />
          </div>
          <p class="mt-2 font-mono text-[0.65rem] tabular-nums text-[var(--sigai-faint)]">{{ avance }}%</p>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sigai-carga-enter-active, .sigai-carga-leave-active { transition: opacity 260ms ease; }
.sigai-carga-enter-from, .sigai-carga-leave-to { opacity: 0; }
</style>
