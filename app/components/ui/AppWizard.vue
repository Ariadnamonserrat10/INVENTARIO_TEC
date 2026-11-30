<script setup lang="ts">
import { ArrowLeft, ArrowRight, Check, Sparkles } from '@lucide/vue'

interface Paso { titulo: string; descripcion?: string }

const props = withDefaults(defineProps<{
  pasos: Paso[]
  modelValue: number
  validos?: boolean[]
  finalizando?: boolean
  textoFinalizar?: string
}>(), {
  validos: () => [],
  finalizando: false,
  textoFinalizar: 'Guardar'
})

const emit = defineEmits<{
  'update:modelValue': [valor: number]
  finalizar: []
}>()

const actual = computed(() => Math.max(0, Math.min(props.modelValue, props.pasos.length - 1)))
const avance = computed(() => ((actual.value + 1) / props.pasos.length) * 100)
const puedeAvanzar = computed(() => props.validos.length === 0 || props.validos[actual.value] !== false)
const esUltimo = computed(() => actual.value === props.pasos.length - 1)

function siguiente() {
  if (!puedeAvanzar.value || esUltimo.value) return
  emit('update:modelValue', actual.value + 1)
}

function anterior() {
  if (actual.value > 0) emit('update:modelValue', actual.value - 1)
}

function irA(indice: number) {
  if (indice <= actual.value) emit('update:modelValue', indice)
}

const tutorial = useTutorial()
function atenderTutorial(evento: Event) {
  const indice = (evento as CustomEvent<{ indice?: number }>).detail?.indice
  if (!tutorial.activo.value || typeof indice !== 'number') return
  const destino = Math.max(0, Math.min(indice, props.pasos.length - 1))
  if (destino !== actual.value) emit('update:modelValue', destino)
}
onMounted(() => window.addEventListener('sigai:tutorial-paso', atenderTutorial))
onUnmounted(() => window.removeEventListener('sigai:tutorial-paso', atenderTutorial))
</script>

<template>
  <div class="space-y-6">
    <nav class="sigai-panel p-4 sm:p-5" aria-label="Progreso del formulario">
      <div class="mb-4 flex items-center justify-between gap-4">
        <p class="sigai-kicker">
          Paso {{ actual + 1 }} de {{ pasos.length }} · {{ pasos[actual]?.titulo }}
        </p>
        <p class="font-mono text-xs tabular-nums text-[var(--sigai-primary)]">{{ Math.round(avance) }}%</p>
      </div>

      <div class="h-1.5 w-full overflow-hidden rounded-full bg-[var(--sigai-bg-2)]" role="progressbar" :aria-valuenow="Math.round(avance)" aria-valuemin="0" aria-valuemax="100">
        <div class="h-full rounded-full bg-[var(--sigai-primary)] transition-[width] duration-500 ease-out" :style="{ width: `${avance}%` }" />
      </div>

      <ol class="mt-5 grid gap-2" :style="{ gridTemplateColumns: `repeat(${pasos.length}, minmax(0, 1fr))` }">
        <li v-for="(paso, indice) in pasos" :key="paso.titulo">
          <button
            type="button"
            class="group flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left transition-opacity"
            :class="indice > actual ? 'cursor-default opacity-55' : 'hover:bg-[var(--sigai-surface-2)]'"
            :aria-current="indice === actual ? 'step' : undefined"
            :disabled="indice > actual"
            @click="irA(indice)"
          >
            <span
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-semibold transition-all duration-300"
              :class="indice < actual
                ? 'border-[var(--sigai-success)] bg-[var(--sigai-success-soft)] text-[var(--sigai-success)]'
                : indice === actual
                  ? 'border-[var(--sigai-primary)] bg-[var(--sigai-primary)] text-[var(--sigai-primary-text)] shadow-[var(--sigai-glow)]'
                  : 'border-[var(--sigai-border)] text-[var(--sigai-faint)]'"
            >
              <component :is="Check" v-if="indice < actual" :size="15" :stroke-width="2.5" />
              <template v-else>{{ String(indice + 1).padStart(2, '0') }}</template>
            </span>
            <span class="hidden min-w-0 sm:block">
              <span class="block truncate text-xs font-bold uppercase tracking-wide" :class="indice === actual ? 'text-[var(--sigai-primary)]' : ''">{{ paso.titulo }}</span>
              <span class="block truncate text-[0.65rem] text-[var(--sigai-faint)]">{{ paso.descripcion ?? `Paso ${indice + 1}` }}</span>
            </span>
          </button>
        </li>
      </ol>
    </nav>

    <div class="relative">
      <Transition name="sigai-paso" mode="out-in">
        <div :key="actual">
          <template v-if="actual === 0"><slot name="paso-1" /></template>
          <template v-else-if="actual === 1"><slot name="paso-2" /></template>
          <template v-else-if="actual === 2"><slot name="paso-3" /></template>
          <template v-else-if="actual === 3"><slot name="paso-4" /></template>
          <template v-else-if="actual === 4"><slot name="paso-5" /></template>
          <template v-else><slot name="paso-6" /></template>
        </div>
      </Transition>
    </div>

    <div class="sigai-panel flex flex-wrap items-center justify-between gap-3 p-4">
      <button
        v-if="actual > 0"
        type="button"
        class="sigai-btn sigai-btn--ghost"
        :disabled="finalizando"
        @click="anterior"
      >
        <component :is="ArrowLeft" :size="16" /> Anterior
      </button>
      <span v-else class="hidden text-xs text-[var(--sigai-faint)] sm:block">Completa cada etapa para continuar</span>

      <div class="ml-auto flex items-center gap-3">
        <p v-if="!puedeAvanzar && !esUltimo" class="hidden text-xs text-[var(--sigai-warning)] sm:block">Revisa los campos obligatorios</p>
        <button v-if="!esUltimo" type="button" class="sigai-btn sigai-btn--primary" :disabled="!puedeAvanzar" @click="siguiente">
          Continuar <component :is="ArrowRight" :size="16" />
        </button>
        <button v-else type="submit" class="sigai-btn sigai-btn--primary" :disabled="finalizando || !puedeAvanzar">
          <component :is="finalizando ? undefined : Sparkles" v-if="!finalizando" :size="16" />
          <span v-if="finalizando" class="sigai-btn-spinner" aria-hidden="true" />
          {{ finalizando ? 'Procesando…' : textoFinalizar }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sigai-btn-spinner {
  width: 15px; height: 15px; border: 2px solid currentColor; border-right-color: transparent;
  border-radius: 50%; animation: sigai-orbit 700ms linear infinite;
}
</style>
