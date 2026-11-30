<script setup lang="ts">
const tutorial = useTutorial()
const ruta = useRoute()
const objetivo = ref<HTMLElement | null>(null)
const rectangulo = ref<{ top: number; left: number; width: number; height: number; bottom: number } | null>(null)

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
    return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }
  }
  const ancho = Math.min(370, window.innerWidth - 24)
  const izquierda = Math.min(Math.max(12, r.left), window.innerWidth - ancho - 12)
  const abajo = r.bottom + 18
  const arriba = abajo + 210 < window.innerHeight ? abajo : Math.max(12, r.top - 220)
  return { top: `${arriba}px`, left: `${izquierda}px`, width: `${ancho}px` }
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
      class="sigai-panel-elevado pointer-events-auto absolute p-5"
      :style="estiloTarjeta"
      role="dialog"
      aria-label="Guía rápida"
    >
      <p class="sigai-kicker">Guía · {{ tutorial.indice.value + 1 }}/{{ tutorial.pasos.value.length }}</p>
      <h2 class="sigai-display mt-2 text-2xl">{{ tutorial.paso.value.titulo }}</h2>
      <p class="mt-2 text-sm leading-relaxed text-[var(--sigai-muted)]">{{ tutorial.paso.value.texto }}</p>
      <div class="mt-5 flex items-center justify-between gap-2">
        <button type="button" class="text-xs font-bold uppercase tracking-wider text-[var(--sigai-muted)] hover:underline" @click="tutorial.retroceder">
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
