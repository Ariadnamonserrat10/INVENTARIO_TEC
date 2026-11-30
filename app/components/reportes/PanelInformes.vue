<script setup lang="ts">
/** Panel de un informe concreto. Cada tipo vive en su propia ruta y comparte esta vista. */
const props = defineProps<{ tipo: string }>()

const auth = useAuth()

interface Columna { clave: string; etiqueta: string }
interface Reporte {
  nombre: string
  tipo: string
  columnas: Columna[]
  filas: Record<string, unknown>[]
  resumen: Record<string, number>
  agrupaciones: Record<string, Array<{ etiqueta: string; total: number }>>
  generado_en: string
  filtros: Record<string, unknown>
}
interface Catalogos {
  areas: Array<{ id: number; nombre: string }>
  categorias: Array<{ id: number; nombre: string }>
}

const TITULO: Record<string, string> = {
  inventario: 'Inventario',
  movimientos: 'Movimientos',
  prestamos: 'Préstamos',
  devoluciones: 'Devoluciones',
  incidencias: 'Incidencias'
}
const ESTADOS: Record<string, Array<{ value: string; label: string }>> = {
  inventario: [
    { value: 'activo', label: 'Activo' }, { value: 'mantenimiento', label: 'Mantenimiento' },
    { value: 'baja', label: 'Baja' }, { value: 'inactivo', label: 'Inactivo' }
  ],
  prestamos: [
    { value: 'pendiente_autorizacion', label: 'Pendiente' }, { value: 'autorizado', label: 'Autorizado' },
    { value: 'entregado', label: 'Entregado' }, { value: 'en_prestamo', label: 'En préstamo' },
    { value: 'devuelto_parcialmente', label: 'Parcial' }, { value: 'devuelto', label: 'Devuelto' },
    { value: 'vencido', label: 'Vencido' }, { value: 'con_incidencia', label: 'Con incidencia' },
    { value: 'cancelado', label: 'Cancelado' }
  ],
  devoluciones: [
    { value: 'registrada', label: 'Registrada' }, { value: 'cerrada', label: 'Cerrada' }
  ],
  incidencias: [
    { value: 'registrada', label: 'Registrada' }, { value: 'en_atencion', label: 'En atención' },
    { value: 'resuelta', label: 'Resuelta' }
  ]
}
const MOVIMIENTOS = [
  'entrada', 'salida', 'ajuste', 'apartado', 'liberacion_apartado', 'prestamo', 'devolucion',
  'dano', 'extravio', 'recuperacion', 'baja', 'transferencia', 'reparacion', 'reposicion'
].map((valor) => ({ value: valor, label: valor.replace(/_/g, ' ') }))
const CONDICIONES = ['bueno', 'desgaste', 'danado', 'incompleto', 'extraviado', 'revision']
  .map((valor) => ({ value: valor, label: valor }))
const TIPOS_INCIDENCIA = ['danado', 'extraviado', 'incompleto', 'mantenimiento', 'otro']
  .map((valor) => ({ value: valor, label: valor }))
const GRAVEDADES = [
  { value: 'baja', label: 'Baja' }, { value: 'media', label: 'Media' }, { value: 'alta', label: 'Alta' }
]

const form = reactive({
  q: '', desde: '', hasta: '', area_id: '', categoria_id: '', estado: '',
  condicion: '', tipo_movimiento: '', tipo_incidencia: '', gravedad: ''
})
const catalogos = ref<Catalogos>({ areas: [], categorias: [] })
const error = ref('')
const exportando = ref(false)
const masFiltros = ref(false)
const verAnalisis = ref(false)

onMounted(async () => {
  try {
    catalogos.value = await $fetch<Catalogos>('/api/catalogos', { credentials: 'include' })
  } catch {
    // Los filtros quedan vacíos; el informe sigue siendo consultable.
  }
})

const consulta = computed(() => {
  const resultado: Record<string, string> = { tipo: props.tipo }
  const campos = ['q', 'desde', 'hasta', 'area_id', 'categoria_id', 'estado', 'condicion',
    'tipo_movimiento', 'tipo_incidencia', 'gravedad'] as const
  for (const clave of campos) {
    if (form[clave]) resultado[clave] = form[clave]
  }
  return resultado
})

const { data, pending, error: errorCarga, refresh } = await useAsyncData<Reporte>(
  `reporte-${props.tipo}`,
  () => $fetch('/api/reportes', { query: consulta.value, credentials: 'include' }),
  { watch: [consulta] }
)

const estadosDisponibles = computed(() => ESTADOS[props.tipo] ?? [])
const maximosGrafica = computed(() => {
  const resultado: Record<string, number> = {}
  for (const [clave, filas] of Object.entries(data.value?.agrupaciones ?? {})) {
    resultado[clave] = Math.max(1, ...filas.map((fila) => fila.total))
  }
  return resultado
})

function formatoValor(valor: unknown) {
  if (valor === null || valor === undefined || valor === '') return '—'
  if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(valor)) {
    return new Date(valor).toLocaleString('es-MX')
  }
  return String(valor)
}

function etiquetaClave(clave: string) {
  return clave.replace(/_/g, ' ').replace(/\b\w/g, (letra) => letra.toUpperCase())
}

async function exportarCsv() {
  if (!auth.tienePermiso('reportes.exportar')) return
  error.value = ''
  exportando.value = true
  try {
    const archivo = await $fetch<Blob>('/api/reportes', {
      query: { ...consulta.value, formato: 'csv' },
      responseType: 'blob',
      credentials: 'include'
    })
    const url = URL.createObjectURL(archivo)
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = `sigai-${props.tipo}-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(enlace)
    enlace.click()
    enlace.remove()
    URL.revokeObjectURL(url)
  } catch {
    error.value = 'No se pudo generar el archivo CSV. Verifica tu permiso de exportación.'
  } finally {
    exportando.value = false
  }
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--sigai-border)] pb-5">
      <div>
        <p class="sigai-kicker">Informes · {{ TITULO[tipo] ?? tipo }}</p>
        <h1 class="sigai-display mt-2 text-[clamp(2.2rem,4.5vw,3.4rem)]">{{ TITULO[tipo] ?? tipo }}</h1>
        <p v-if="data" class="mt-1 text-xs text-[var(--sigai-muted)]">
          {{ data.filas.length }} registro(s) · {{ new Date(data.generado_en).toLocaleString('es-MX') }}
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <NuxtLink to="/reportes" class="sigai-btn sigai-btn--ghost">Todos los informes</NuxtLink>
        <AppButton
          v-if="auth.tienePermiso('reportes.exportar')"
          variant="secondary"
          :loading="exportando"
          @click="exportarCsv"
        >Exportar CSV</AppButton>
      </div>
    </div>

    <AlertBanner v-if="errorCarga || error" tono="error" titulo="No se pudo completar la consulta"
      :texto="error || 'Revisa los filtros o intenta nuevamente.'" class="mt-6">
      <button class="mt-2 underline" @click="refresh()">Reintentar</button>
    </AlertBanner>

    <form class="sigai-panel mt-5 p-4" data-tutorial="reportes-filtros" @submit.prevent="refresh()">
      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <AppInput v-model="form.q" label="Buscar" placeholder="Folio, artículo, solicitante…" />
        <AppInput v-model="form.desde" label="Desde" type="date" />
        <AppInput v-model="form.hasta" label="Hasta" type="date" />
        <AppSelect v-model="form.area_id" label="Área" :opciones="catalogos.areas.map(a => ({ value: a.id, label: a.nombre }))" placeholder="Todas" />
        <AppSelect v-model="form.categoria_id" label="Categoría" :opciones="catalogos.categorias.map(c => ({ value: c.id, label: c.nombre }))" placeholder="Todas" />
      </div>
      <div class="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          class="text-xs font-bold uppercase tracking-wider text-[var(--sigai-primary)] hover:underline"
          :aria-expanded="masFiltros"
          @click="masFiltros = !masFiltros"
        >{{ masFiltros ? 'Ocultar filtros adicionales' : 'Más filtros' }}</button>
        <AppButton type="submit" variant="secondary" class="ml-auto self-end">Consultar</AppButton>
      </div>
      <div v-if="masFiltros" class="mt-4 grid gap-3 border-t border-[var(--sigai-border)] pt-4 sm:grid-cols-2 xl:grid-cols-4">
        <AppSelect v-if="estadosDisponibles.length" v-model="form.estado" label="Estado" :opciones="estadosDisponibles" placeholder="Todos" />
        <AppSelect v-if="tipo === 'movimientos'" v-model="form.tipo_movimiento" label="Tipo de movimiento" :opciones="MOVIMIENTOS" placeholder="Todos" />
        <AppSelect v-if="tipo === 'devoluciones'" v-model="form.condicion" label="Condición" :opciones="CONDICIONES" placeholder="Todas" />
        <AppSelect v-if="tipo === 'incidencias'" v-model="form.tipo_incidencia" label="Tipo de incidencia" :opciones="TIPOS_INCIDENCIA" placeholder="Todos" />
        <AppSelect v-if="tipo === 'incidencias'" v-model="form.gravedad" label="Gravedad" :opciones="GRAVEDADES" placeholder="Todas" />
      </div>
    </form>

    <div v-if="pending" class="sigai-panel mt-6 h-64 p-5"><AppSkeleton :lineas="4" altura="h-9" /></div>

    <template v-else-if="data">
      <div v-if="Object.keys(data.resumen).length" class="mt-4 flex flex-wrap gap-2">
        <span v-for="(valor, clave) in data.resumen" :key="clave" class="sigai-tag">
          {{ etiquetaClave(clave) }}: <strong class="ml-1 font-mono">{{ valor }}</strong>
        </span>
      </div>

      <section v-if="Object.keys(data.agrupaciones).length" class="sigai-panel mt-4 p-4">
        <button
          type="button"
          class="flex w-full items-center justify-between text-left"
          :aria-expanded="verAnalisis"
          @click="verAnalisis = !verAnalisis"
        >
          <span class="sigai-kicker">Análisis por categoría ({{ Object.keys(data.agrupaciones).length }})</span>
          <span class="text-xs font-bold uppercase text-[var(--sigai-primary)]">{{ verAnalisis ? 'Ocultar' : 'Mostrar' }}</span>
        </button>
        <div v-if="verAnalisis" class="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <div v-for="(filas, clave) in data.agrupaciones" :key="clave">
            <p class="sigai-kicker border-b border-[var(--sigai-border)] pb-1">Por {{ etiquetaClave(clave) }}</p>
            <div v-for="fila in filas.slice(0, 8)" :key="fila.etiqueta" class="mt-2">
              <div class="flex items-baseline justify-between gap-3 text-[0.7rem]">
                <span class="truncate font-semibold">{{ etiquetaClave(fila.etiqueta) }}</span>
                <span class="tabular-nums">{{ fila.total }}</span>
              </div>
              <div class="mt-1 h-1 bg-[var(--sigai-surface-2)]">
                <div class="h-1 bg-[var(--sigai-primary)]" :style="{ width: `${Math.round(fila.total / (maximosGrafica[clave] ?? 1) * 100)}%` }" />
              </div>
            </div>
            <p v-if="!filas.length" class="mt-2 text-xs text-[var(--sigai-muted)]">Sin datos para este criterio.</p>
          </div>
        </div>
      </section>

      <section class="sigai-panel mt-4 overflow-hidden">
        <div class="flex items-center justify-between border-b border-[var(--sigai-border)] px-4 py-3">
          <p class="sigai-kicker">{{ data.nombre }}</p>
          <span class="text-[0.65rem] text-[var(--sigai-muted)]">Máximo 500 filas · consulta en vivo</span>
        </div>
        <div class="max-h-[58vh] overflow-auto">
          <table class="sigai-table min-w-[900px]">
            <thead>
              <tr><th v-for="columna in data.columnas" :key="columna.clave">{{ columna.etiqueta }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="(fila, indice) in data.filas" :key="indice" class="text-[0.7rem]">
                <td v-for="columna in data.columnas" :key="columna.clave" class="max-w-xs truncate" :title="formatoValor(fila[columna.clave])">
                  {{ formatoValor(fila[columna.clave]) }}
                </td>
              </tr>
              <tr v-if="!data.filas.length">
                <td :colspan="data.columnas.length" class="py-10 text-center text-sm text-[var(--sigai-muted)]">
                  No hay registros con los filtros seleccionados.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
