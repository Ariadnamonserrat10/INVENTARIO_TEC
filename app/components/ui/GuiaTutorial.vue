<script setup lang="ts">
const tutorial = useTutorial()
const ruta = useRoute()
const objetivo = ref<HTMLElement | null>(null)
const tarjeta = ref<HTMLElement | null>(null)
const rectangulo = ref<{ top: number; left: number; width: number; height: number; bottom: number; right: number } | null>(null)
const alturaTarjeta = ref(210)

const dosFrames = () => new Promise<void>((resolver) => {
  requestAnimationFrame(() => requestAnimationFrame(() => resolver()))
})

function normalizar(texto: string) {
  return texto.replace(/\s+/g, ' ').replace(/ \*/g, '').trim().toLowerCase()
}

function resolverSelector(selector: string): HTMLElement | null {
  if (!selector) return null
  if (selector.startsWith('boton:')) {
    const buscado = normalizar(selector.slice(6))
    const boton = [...document.querySelectorAll('button')].find((candidato) =>
      candidato.getClientRects().length > 0 && normalizar(candidato.textContent ?? '').includes(buscado)
    )
    return boton instanceof HTMLElement ? boton : null
  }
  if (selector.startsWith('label:')) {
    const alternativas = selector.slice(6)
      .split(/\s*\/\s*|\s*,\s*/)
      .map(normalizar)
      .filter(Boolean)
    const visibles = [...document.querySelectorAll('label')].filter((etiqueta) => etiqueta.getClientRects().length > 0)
    for (const buscado of alternativas) {
      const texto = (etiqueta: HTMLElement) => normalizar(etiqueta.textContent ?? '')
      const exacta = visibles.find((etiqueta) => texto(etiqueta) === buscado)
      const prefijo = visibles.find((etiqueta) => texto(etiqueta).startsWith(`${buscado} `))
      const parcial = visibles.find((etiqueta) => texto(etiqueta).includes(buscado))
      const encontrada = exacta ?? prefijo ?? parcial
      if (encontrada instanceof HTMLElement) return encontrada
    }
    return null
  }
  const encontrado = document.querySelector(selector)
  return encontrado instanceof HTMLElement && encontrado.getClientRects().length > 0 ? encontrado : null
}

async function ubicar() {
  if (!tutorial.activo.value || !tutorial.paso.value || typeof window === 'undefined') {
    objetivo.value = null
    rectangulo.value = null
    return
  }
  await nextTick()
  await dosFrames()

  const pasoFormulario = tutorial.paso.value.pasosFormulario?.[tutorial.campoIndice.value] ?? 0
  if (pasoFormulario > 0 && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sigai:tutorial-paso', { detail: { indice: pasoFormulario - 1 } }))
    await nextTick()
    await dosFrames()
  }

  if (tarjeta.value) {
    alturaTarjeta.value = Math.max(180, Math.min(tarjeta.value.offsetHeight, window.innerHeight - 24))
  }

  const selectorCampo = tutorial.campoActual.value ? tutorial.selector.value : ''
  const selectorPaso = tutorial.paso.value.selector
  let destino: HTMLElement | null = null

  if (selectorCampo) {
    for (let intento = 0; intento < 12; intento += 1) {
      destino = resolverSelector(selectorCampo)
      if (destino) break
      await dosFrames()
    }
  }
  if (!destino && selectorPaso) {
    for (let intento = 0; intento < 6; intento += 1) {
      destino = resolverSelector(selectorPaso)
      if (destino) break
      await dosFrames()
    }
  }

  objetivo.value = destino
  if (!objetivo.value) {
    rectangulo.value = null
    return
  }
  objetivo.value.scrollIntoView({ block: 'center', behavior: 'auto' })
  await dosFrames()
  const r = objetivo.value.getBoundingClientRect()
  rectangulo.value = { top: r.top, left: r.left, width: r.width, height: r.height, bottom: r.bottom, right: r.right }
}

watch(
  [() => tutorial.activo.value, () => tutorial.indice.value, () => tutorial.campoIndice.value, () => ruta.path],
  ubicar,
  { immediate: true }
)
onMounted(() => window.addEventListener('resize', ubicar))
onUnmounted(() => window.removeEventListener('resize', ubicar))

const estiloFoco = computed(() => {
  const r = rectangulo.value
  if (!r) return { display: 'none' }
  return {
    top: `${Math.max(4, r.top - 6)}px`,
    left: `${Math.max(4, r.left - 6)}px`,
    width: `${Math.min(window.innerWidth - 8, r.width + 12)}px`,
    height: `${Math.min(window.innerHeight - 8, r.height + 12)}px`,
    boxShadow: '0 0 0 9999px rgba(5, 16, 30, 0.62)',
    background: 'rgba(255, 255, 255, 0.05)'
  }
})

const estiloTarjeta = computed(() => {
  const r = rectangulo.value
  if (!r || typeof window === 'undefined') {
    return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)', maxHeight: 'calc(100vh - 24px)' }
  }
  const ancho = Math.min(420, window.innerWidth - 24)
  const alto = Math.max(180, Math.min(alturaTarjeta.value, window.innerHeight - 24))
  const topeArriba = Math.max(12, window.innerHeight - alto - 12)
  const arribaAlineado = Math.min(Math.max(12, r.top), topeArriba)
  let izquierda: number
  let arriba: number

  if (r.right + 14 + ancho + 12 <= window.innerWidth) {
    izquierda = r.right + 14
    arriba = arribaAlineado
  } else if (r.left - 14 - ancho >= 12) {
    izquierda = r.left - ancho - 14
    arriba = arribaAlineado
  } else {
    izquierda = Math.min(Math.max(12, r.left), window.innerWidth - ancho - 12)
    const abajo = r.bottom + 14
    arriba = abajo + alto + 12 < window.innerHeight ? abajo : Math.max(12, r.top - alto - 18)
  }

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
        <p class="sigai-kicker">
          Guía · {{ tutorial.indice.value + 1 }}/{{ tutorial.pasos.value.length }}
          <template v-if="tutorial.campoActual.value && tutorial.totalCampos.value">
            · Campo {{ tutorial.campoIndice.value + 1 }}/{{ tutorial.totalCampos.value }}
          </template>
        </p>

        <template v-if="tutorial.campoActual.value">
          <p class="mt-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--sigai-muted)]">
            {{ tutorial.paso.value.titulo }}
          </p>
          <h2 class="sigai-display mt-1 text-2xl">{{ tutorial.campoActual.value.etiqueta }}</h2>
          <div class="mt-3 rounded-lg border border-[var(--sigai-border)] bg-[var(--sigai-surface)] p-3">
            <p class="sigai-kicker">Cómo rellenarlo</p>
            <p class="mt-1 text-xs leading-relaxed">{{ tutorial.campoActual.value.como }}</p>
            <p v-if="tutorial.campoActual.value.ejemplo" class="mt-2 text-[11px] leading-relaxed text-[var(--sigai-muted)]">
              <span class="font-semibold">Ejemplo:</span> {{ tutorial.campoActual.value.ejemplo }}
            </p>
            <p v-if="tutorial.campoActual.value.evitar" class="mt-2 text-[11px] leading-relaxed text-[var(--sigai-danger, #b42318)]">
              <span class="font-semibold">No pongas:</span> {{ tutorial.campoActual.value.evitar }}
            </p>
          </div>
        </template>

        <template v-else>
          <h2 class="sigai-display mt-2 text-2xl">{{ tutorial.paso.value.titulo }}</h2>
          <p class="mt-2 text-sm leading-relaxed text-[var(--sigai-muted)]">{{ tutorial.paso.value.texto }}</p>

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
        </template>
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
