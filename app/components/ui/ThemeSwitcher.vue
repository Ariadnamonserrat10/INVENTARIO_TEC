<script setup lang="ts">
import { Monitor, Moon, Sun } from '@lucide/vue'
import { useTheme, type ModoTema } from '~/composables/useTheme'

const { modo, efectivo, establecer } = useTheme()
const abierto = ref(false)
const contenedor = ref<HTMLElement | null>(null)

const opciones: Array<{ valor: ModoTema; etiqueta: string; detalle: string; Icono: unknown }> = [
  { valor: 'light', etiqueta: 'Claro', detalle: 'Superficies luminosas', Icono: Sun },
  { valor: 'dark', etiqueta: 'Oscuro', detalle: 'Carbón y grafito', Icono: Moon },
  { valor: 'system', etiqueta: 'Automático', detalle: 'Según el sistema', Icono: Monitor }
]

const actual = computed(() => opciones.find((opcion) => opcion.valor === modo.value) ?? opciones[2]!)
const iconoActual = computed(() => efectivo.value === 'dark' ? Moon : Sun)

function elegir(valor: ModoTema) {
  establecer(valor)
  abierto.value = false
}

function alDocumento(evento: MouseEvent) {
  if (contenedor.value && !contenedor.value.contains(evento.target as Node)) abierto.value = false
}
function alTeclado(evento: KeyboardEvent) {
  if (evento.key === 'Escape') abierto.value = false
}

onMounted(() => {
  document.addEventListener('click', alDocumento)
  document.addEventListener('keydown', alTeclado)
})
onUnmounted(() => {
  document.removeEventListener('click', alDocumento)
  document.removeEventListener('keydown', alTeclado)
})
</script>

<template>
  <div ref="contenedor" class="relative">
    <button
      type="button"
      class="sigai-icon-btn"
      :aria-label="`Tema: ${actual.etiqueta}. Cambiar tema`"
      :aria-expanded="abierto"
      aria-haspopup="menu"
      :title="`Tema: ${actual.etiqueta}`"
      @click="abierto = !abierto"
    >
      <component :is="iconoActual" :size="17" :stroke-width="1.9" />
    </button>

    <Transition name="sigai-pop">
      <div
        v-if="abierto"
        class="sigai-panel-elevado sigai-popped absolute right-0 top-[calc(100%+10px)] z-50 w-60 p-2"
        role="menu"
        aria-label="Seleccionar tema"
      >
        <p class="sigai-kicker px-3 py-2">Apariencia</p>
        <button
          v-for="opcion in opciones"
          :key="opcion.valor"
          type="button"
          role="menuitemradio"
          :aria-checked="modo === opcion.valor"
          class="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-[var(--sigai-surface)]"
          :class="modo === opcion.valor ? 'text-[var(--sigai-primary)]' : 'text-[var(--sigai-text)]'"
          @click="elegir(opcion.valor)"
        >
          <span
            class="flex h-8 w-8 items-center justify-center rounded-lg border"
            :class="modo === opcion.valor ? 'border-[var(--sigai-primary)] bg-[var(--sigai-primary-soft)]' : 'border-[var(--sigai-border)]'"
          >
            <component :is="opcion.Icono" :size="16" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-semibold">{{ opcion.etiqueta }}</span>
            <span class="block text-[0.68rem] text-[var(--sigai-faint)]">{{ opcion.detalle }}</span>
          </span>
          <span v-if="modo === opcion.valor" class="h-2 w-2 rounded-full bg-[var(--sigai-primary)]" />
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.sigai-pop-enter-active { transition: opacity 180ms ease, transform 180ms ease; }
.sigai-pop-leave-active { transition: opacity 120ms ease; }
.sigai-pop-enter-from, .sigai-pop-leave-to { opacity: 0; transform: translateY(-6px) scale(.97); }
</style>
