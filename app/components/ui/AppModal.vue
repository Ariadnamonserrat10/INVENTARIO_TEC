<script setup lang="ts">
import { X } from '@lucide/vue'

const props = withDefaults(defineProps<{
  visible: boolean
  titulo?: string
  subtitulo?: string
  ancho?: string
  /** Si devuelve false, el modal permanece abierto. Útil para cambios sin guardar. */
  beforeClose?: () => boolean | Promise<boolean>
}>(), { titulo: '', subtitulo: '', ancho: 'max-w-2xl', beforeClose: undefined })

const emit = defineEmits<{ cerrar: [] }>()

async function cerrar() {
  if (props.beforeClose && !(await props.beforeClose())) return
  emit('cerrar')
}

function alTeclado(evento: KeyboardEvent) {
  if (evento.key === 'Escape') void cerrar()
}

watch(() => props.visible, (visible) => {
  if (visible) document.addEventListener('keydown', alTeclado)
  else document.removeEventListener('keydown', alTeclado)
}, { immediate: true })

onUnmounted(() => document.removeEventListener('keydown', alTeclado))
</script>

<template>
  <Teleport to="body">
    <Transition name="sigai-modal">
      <div v-if="visible" class="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-[var(--sigai-overlay)] px-4 py-8 backdrop-blur-sm sm:items-center" @click.self="cerrar()">
        <div class="sigai-panel-elevado sigai-popped w-full" :class="ancho" role="dialog" aria-modal="true" :aria-label="titulo">
          <header v-if="titulo || $slots.acciones" class="flex items-start justify-between gap-4 border-b border-[var(--sigai-border)] px-6 py-5">
            <div>
              <h2 class="font-display text-2xl font-semibold uppercase tracking-wide">{{ titulo }}</h2>
              <p v-if="subtitulo" class="mt-1 text-xs text-[var(--sigai-muted)]">{{ subtitulo }}</p>
            </div>
            <div class="flex items-center gap-2">
              <slot name="acciones" />
              <button type="button" class="sigai-icon-btn" aria-label="Cerrar ventana" @click="cerrar()">
                <component :is="X" :size="17" />
              </button>
            </div>
          </header>
          <div class="px-6 py-6"><slot /></div>
          <footer v-if="$slots.pie" class="border-t border-[var(--sigai-border)] px-6 py-4"><slot name="pie" /></footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sigai-modal-enter-active, .sigai-modal-leave-active { transition: opacity 220ms ease; }
.sigai-modal-enter-active > div { animation: sigai-popping 320ms cubic-bezier(.2,.9,.25,1.1) both; }
.sigai-modal-enter-from, .sigai-modal-leave-to { opacity: 0; }
</style>
