<script setup lang="ts">
import { AlertTriangle, CheckCircle2, Info, X } from '@lucide/vue'

withDefaults(defineProps<{
  titulo: string
  texto?: string
  tono?: 'info' | 'exito' | 'error' | 'advertencia'
  cerrable?: boolean
}>(), { texto: '', tono: 'info', cerrable: false })

const emit = defineEmits<{ cerrar: [] }>()

const estilos = {
  info: { borde: 'var(--sigai-primary)', fondo: 'var(--sigai-primary-soft)', texto: 'var(--sigai-primary)' },
  exito: { borde: 'var(--sigai-success)', fondo: 'var(--sigai-success-soft)', texto: 'var(--sigai-success)' },
  error: { borde: 'var(--sigai-danger)', fondo: 'var(--sigai-danger-soft)', texto: 'var(--sigai-danger)' },
  advertencia: { borde: 'var(--sigai-warning)', fondo: 'var(--sigai-warning-soft)', texto: 'var(--sigai-warning)' }
}
</script>

<template>
  <div
    class="sigai-popped relative flex items-start gap-3 rounded-xl border px-4 py-3.5 text-sm"
    :style="{ borderColor: estilos[tono].borde, background: estilos[tono].fondo }"
    role="status"
  >
    <component
      :is="tono === 'error' || tono === 'advertencia' ? AlertTriangle : tono === 'exito' ? CheckCircle2 : Info"
      :size="18"
      class="mt-0.5 shrink-0"
      :style="{ color: estilos[tono].texto }"
      aria-hidden="true"
    />
    <div class="min-w-0 flex-1">
      <p class="font-bold" :style="{ color: estilos[tono].texto }">{{ titulo }}</p>
      <p v-if="texto" class="mt-1 leading-relaxed text-[var(--sigai-muted)]">{{ texto }}</p>
      <div class="text-[var(--sigai-muted)]"><slot /></div>
    </div>
    <button
      v-if="cerrable"
      type="button"
      class="rounded-md p-1 text-[var(--sigai-faint)] hover:text-[var(--sigai-text)]"
      aria-label="Cerrar aviso"
      @click="emit('cerrar')"
    >
      <component :is="X" :size="15" />
    </button>
  </div>
</template>
