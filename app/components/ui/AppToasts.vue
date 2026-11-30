<script setup lang="ts">
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from '@lucide/vue'
import { useToasts, type TipoToast } from '~/composables/useToasts'

const { toasts, descartar } = useToasts()

const iconos: Record<TipoToast, unknown> = {
  exito: CircleCheck,
  error: CircleAlert,
  info: Info,
  advertencia: TriangleAlert
}
const colores: Record<TipoToast, string> = {
  exito: 'var(--sigai-success)',
  error: 'var(--sigai-danger)',
  info: 'var(--sigai-primary)',
  advertencia: 'var(--sigai-warning)'
}
</script>

<template>
  <Teleport to="body">
    <div class="pointer-events-none fixed bottom-5 right-5 z-[95] flex w-[min(360px,calc(100vw-2.5rem))] flex-col gap-2" aria-live="polite">
      <TransitionGroup name="sigai-lista">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          class="sigai-panel-elevado sigai-slid pointer-events-auto flex items-start gap-3 px-4 py-3.5"
          role="status"
        >
          <component :is="iconos[toast.tipo]" :size="18" class="mt-0.5 shrink-0" :style="{ color: colores[toast.tipo] }" />
          <p class="min-w-0 flex-1 text-sm font-medium leading-snug">{{ toast.mensaje }}</p>
          <button type="button" class="text-[var(--sigai-faint)] hover:text-[var(--sigai-text)]" aria-label="Cerrar notificación" @click="descartar(toast.id)">
            <component :is="X" :size="15" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>
