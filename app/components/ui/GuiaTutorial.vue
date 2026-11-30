<script setup lang="ts">
const tutorial = useTutorial()
const ruta = useRoute()
const objetivo = ref<HTMLElement | null>(null)
const tarjeta = ref<HTMLElement | null>(null)
const rectangulo = ref<{ top: number; left: number; width: number; height: number; bottom: number } | null>(null)
const alturaTarjeta = ref(210)

const dosFrames = () => new Promise<void>((resolver) => {
  requestAnimationFrame(() => requestAnimationFrame(() => resolver()))
})

async function ubicar() {
  if (!tutorial.activo.value || !tutorial.paso.value || typeof window === 'undefined') {
    objetivo.value = null
    rectangulo.value = null
    return
  }
  await nextTick()
  await dosFrames()

  if (tarjeta.value) {
    alturaTarjeta.value = Math.max(180, Math.min(tarjeta.value.offsetHeight, window.innerHeight - 24))
  }

  const destino = document.querySelector(tutorial.paso.value.selector)
  objetivo.value = destino instanceof HTMLElement ? destino : null
  if (!objetivo.value) {
    rectangulo.value = null
    return
  }
  objetivo.value.scrollIntoView({ block: 'center', behavior: 'smooth' })
  await dosFrames()
  const r = objetivo.value.getBoundingClientRect()
  rectangulo.value = { top: r.top, left: r.left, width: r.width, height: r.height, bottom: r.bottom }
}

watch([() => tutorial.activo.value, () => tutorial.indice.value, () => ruta.path], ubicar, { immediate: true })
onMounted(() => window.addEventListener('resize', ubicar))
onUnmounted(() => window.removeEventListener('resize', ubicar))

const estiloFoco = computed(() => {
  const r = rectangulo.value
  if (!r) return { display: 'none' }
  return {
    top: `${Math.max(4, r.top - 6)}px`,
    left: `${Math.max(4, r.left - 6)}px`,
    width: `${Math.min(window.innerWidth - 8, r.width + 12)}px`,
    height: `${Math.min(window.innerHeight - 8, r.height + 12)}px`
  }
})

const estiloTarjeta = computed(() => {
  const r = rectangulo.value
  if (!r || typeof window === 'undefined') {
    return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)', maxHeight: 'calc(100vh - 24px)' }
  }
  const ancho = Math.min(420, window.innerWidth - 24)
  const izquierda = Math.min(Math.max(12, r.left), window.innerWidth - ancho - 12)
  const abajo = r.bottom + 14
  const alto = Math.max(180, Math.min(alturaTarjeta.value, window.innerHeight - 24))
  const arriba = abajo + alto + 12 < window.innerHeight ? abajo : Math.max(12, r.top - alto - 14)
  return { top: `${arriba}px`, left: `${izquierda}px`, width: `${ancho}px`, maxHeight: `${window.innerHeight - 24}px` }
})
</script>

<template>
  <div v-if="tutorial.activo.value && tutorial.paso.value" class="pointer-events-none fixed inset-0 z-[95]">
    <div
      class="absolute rounded-xl border-2 border-[var(--sigai-primary)] transition-all duration-300"
      :style="estiloFoco"
      aria-hidden="true"
    />
    <section
      ref="tarjeta"
      class="sigai-panel-elevado pointer-events-auto absolute flex flex-col overflow-hidden p-5"
      :style="estiloTarjeta"
      role="dialog"
      aria-label="Guía rápida"
    >
      <div class="min-h-0 flex-1 overflow-y-auto pr-1">
        <p class="sigai-kicker">Guía · {{ tutorial.indice.value + 1 }}/{{ tutorial.pasos.value.length }}</p>
        <h2 class="sigai-display mt-2 text-2xl">{{ tutorial.paso.value.titulo }}</h2>
        <p class="mt-2 text-sm leading-relaxed text-[var(--sigai-muted)]">{{ tutorial.paso.value.texto }}</p>

        <div v-if="tutorial.paso.value.campos?.length" class="mt-4 space-y-2">
          <p class="sigai-kicker">Campo por campo</p>
          <div
            v-for="(campo, indiceCampo) in tutorial.paso.value.campos"
            :key="indiceCampo"
            class="rounded-lg border border-[var(--sigai-border)] bg-[var(--sigai-surface)] p-3"
          >
            <p class="text-[11px] font-bold uppercase tracking-wider text-[var(--sigai-primary)]">
              {{ campo.etiqueta }}
            </p>
            <p class="mt-1 text-xs leading-relaxed">{{ campo.como }}</p>
            <p v-if="campo.ejemplo" class="mt-1 text-[11px] leading-relaxed text-[var(--sigai-muted)]">
              <span class="font-semibold">Ejemplo:</span> {{ campo.ejemplo }}
            </p>
            <p v-if="campo.evitar" class="mt-1 text-[11px] leading-relaxed text-[var(--sigai-danger, #b42318)]">
              <span class="font-semibold">No pongas:</span> {{ campo.evitar }}
            </p>
          </div>
        </div>

        <div v-if="tutorial.paso.value.automatico?.length" class="mt-4">
          <p class="sigai-kicker">Lo completa el sistema</p>
          <ul class="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[var(--sigai-muted)]">
            <li v-for="(dato, indiceDato) in tutorial.paso.value.automatico" :key="indiceDato">{{ dato }}</li>
          </ul>
        </div>

        <div v-if="tutorial.paso.value.acciones?.length" class="mt-4">
          <p class="sigai-kicker">Antes de continuar</p>
          <ul class="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[var(--sigai-muted)]">
            <li v-for="(accion, indiceAccion) in tutorial.paso.value.acciones" :key="indiceAccion">{{ accion }}</li>
          </ul>
        </div>
      </div>

      <div class="mt-4 flex shrink-0 items-center justify-between gap-2 border-t border-[var(--sigai-border)] pt-3">
        <button
          type="button"
          class="text-xs font-bold uppercase tracking-wider text-[var(--sigai-muted)] hover:underline"
          @click="tutorial.retroceder"
        >
          Atrás
        </button>
        <div class="flex gap-2">
          <button type="button" class="sigai-btn sigai-btn--ghost" @click="tutorial.finalizar">Saltar</button>
          <button type="button" class="sigai-btn sigai-btn--primary" @click="tutorial.siguiente">
            {{ tutorial.esUltimo.value ? 'Finalizar' : 'Siguiente' }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>
