<script setup lang="ts">
import { ArrowLeft, ArrowRight, Boxes, FileDown, PackagePlus, Search } from '@lucide/vue'

useHead({ title: 'Inventario · SIGAI' })
const auth = useAuth()
const { notificar } = useToasts()
const exportando = ref(false)

interface Articulo {
  id: number
  codigo_inventario: string
  nombre_articulo: string
  categoria_nombre: string | null
  area_nombre: string | null
  ubicacion_especifica: string | null
  cantidad_total: number
  cantidad_disponible: number
  cantidad_apartada: number
  cantidad_prestada: number
  estado: string
  tipo_control: string
}

interface Respuesta {
  items: Articulo[]
  total: number
  pagina: number
  paginas: number
}

interface Indicadores {
  total_bienes: number
  total_unidades: number
  disponibles: number
  apartados: number
  prestados: number
  danados: number
  extraviados: number
  mantenimiento: number
}

const catalogos = ref<{
  categorias: Array<{ id: number; nombre: string }>
  areas: Array<{ id: number; nombre: string }>
}>({ categorias: [], areas: [] })

onMounted(async () => {
  try {
    catalogos.value = await $fetch('/api/catalogos', { credentials: 'include' })
  } catch { /* La tabla muestra un estado vacío si no hay catálogos. */ }
})

const filtros = reactive<{
  q: string
  categoria_id: number | null
  area_id: number | null
  estado: string | null
  pagina: number
}>({ q: '', categoria_id: null, area_id: null, estado: null, pagina: 1 })

const consulta = computed(() => {
  const resultado: Record<string, string | number> = { pagina: filtros.pagina, limite: 20 }
  if (filtros.q) resultado.q = filtros.q
  if (filtros.categoria_id) resultado.categoria_id = filtros.categoria_id
  if (filtros.area_id) resultado.area_id = filtros.area_id
  if (filtros.estado) resultado.estado = filtros.estado
  return resultado
})

const { data, pending, error, refresh } = await useAsyncData<Respuesta>('inventario-listado', () =>
  $fetch('/api/inventario', { query: consulta.value, credentials: 'include' }),
  { watch: [consulta] }
)

const resumen = ref<Indicadores | null>(null)
onMounted(async () => {
  try {
    const r = await $fetch<{ indicadores_inventario: Indicadores }>('/api/dashboard/resumen', { credentials: 'include' })
    resumen.value = r.indicadores_inventario
  } catch { /* Los indicadores permanecen ocultos. */ }
})

function aplicarFiltros() {
  filtros.pagina = 1
  refresh()
}

function cambiarPagina(delta: number) {
  if (!data.value) return
  const destino = filtros.pagina + delta
  if (destino >= 1 && destino <= data.value.paginas) filtros.pagina = destino
}

const indicadores = computed(() => [
  { etiqueta: 'Artículos', valor: resumen.value?.total_bienes ?? null },
  { etiqueta: 'Unidades', valor: resumen.value?.total_unidades ?? null },
  { etiqueta: 'Disponibles', valor: resumen.value?.disponibles ?? null },
  { etiqueta: 'Apartadas', valor: resumen.value?.apartados ?? null },
  { etiqueta: 'Prestadas', valor: resumen.value?.prestados ?? null },
  { etiqueta: 'Dañadas', valor: resumen.value?.danados ?? null },
  { etiqueta: 'Extraviadas', valor: resumen.value?.extraviados ?? null },
  { etiqueta: 'Mantenimiento', valor: resumen.value?.mantenimiento ?? null }
])

function etiquetaEstado(estado: string) {
  return ({ activo: 'Activo', mantenimiento: 'Mantenimiento', baja: 'Dado de baja', inactivo: 'Inactivo' } as Record<string, string>)[estado] ?? estado
}

async function exportarPdf() {
  if (exportando.value) return
  exportando.value = true
  try {
    const { pagina: _pagina, limite: _limite, ...filtrosExportacion } = consulta.value
    const nombre = await exportarInventarioPdf({
      filtros: filtrosExportacion,
      indicadores: resumen.value ?? {},
      institucion: auth.nombreInstitucion.value,
      sistema: auth.nombreSistema.value
    })
    notificar(`PDF generado: ${nombre}`, 'exito')
  } catch {
    notificar('No se pudo generar el PDF del inventario.', 'error')
  } finally {
    exportando.value = false
  }
}
</script>

<template>
  <div>
    <section class="sigai-risen flex flex-wrap items-end justify-between gap-6">
      <div>
        <div class="flex items-center gap-3">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--sigai-primary)] bg-[var(--sigai-primary-soft)] text-[var(--sigai-primary)]">
            <component :is="Boxes" :size="19" />
          </span>
          <div>
            <p class="sigai-kicker">Módulo 02 · Control de bienes</p>
            <h1 class="sigai-display mt-1 text-[clamp(3rem,7vw,5.5rem)]">Inventario</h1>
          </div>
        </div>
        <p class="mt-3 max-w-xl text-sm text-[var(--sigai-muted)]">Existencias, ubicación y estado de cada bien registrado en la institución.</p>
      </div>
      <div class="flex flex-wrap gap-2.5">
        <button type="button" class="sigai-btn sigai-btn--secondary" :disabled="exportando" @click="exportarPdf">
          <component :is="exportando ? undefined : FileDown" v-if="!exportando" :size="16" />
          <span v-if="exportando" class="sigai-btn-spinner" aria-hidden="true" />
          {{ exportando ? 'Generando PDF…' : 'Exportar PDF' }}
        </button>
        <NuxtLink v-if="auth.tienePermiso('inventario.crear')" to="/inventario/nuevo" class="sigai-btn sigai-btn--primary">
          <component :is="PackagePlus" :size="16" /> Registrar artículo
        </NuxtLink>
      </div>
    </section>

    <div class="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
      <StatBlock v-for="(ind, indice) in indicadores" :key="ind.etiqueta" :etiqueta="ind.etiqueta" :valor="ind.valor" :indice="indice" />
    </div>

    <form class="sigai-panel sigai-risen mt-7 grid gap-4 p-5 md:grid-cols-[2fr_1fr_1fr_1fr_auto]" style="--retraso:100ms" @submit.prevent="aplicarFiltros">
      <AppInput v-model="filtros.q" label="Buscar" placeholder="Código, nombre, marca, modelo o serie" />
      <AppSelect v-model="filtros.categoria_id" label="Categoría" :opciones="catalogos.categorias.map(c=>({value:c.id,label:c.nombre}))" placeholder="Todas" />
      <AppSelect v-model="filtros.area_id" label="Área" :opciones="catalogos.areas.map(a=>({value:a.id,label:a.nombre}))" placeholder="Todas" />
      <AppSelect
        v-model="filtros.estado"
        label="Estado"
        :opciones="['activo','mantenimiento','baja','inactivo'].map(e=>({value:e,label:etiquetaEstado(e)}))"
        placeholder="Todos"
      />
      <AppButton type="submit" variant="secondary" class="self-end"><component :is="Search" :size="15" /> Filtrar</AppButton>
    </form>

    <AlertBanner v-if="error" tono="error" titulo="No se pudo cargar el inventario" class="mt-6">
      <button class="mt-2 underline" @click="refresh()">Reintentar</button>
    </AlertBanner>

    <div v-if="pending" class="sigai-panel mt-6 space-y-3 p-6">
      <AppSkeleton :lineas="6" altura="h-5" />
    </div>

    <div v-else-if="data" class="sigai-panel sigai-risen mt-6 overflow-x-auto" style="--retraso:160ms">
      <div class="flex items-center justify-between gap-3 border-b border-[var(--sigai-border)] px-5 py-4">
        <div>
          <p class="sigai-kicker">Resultados</p>
          <p class="mt-0.5 text-sm font-semibold">{{ data.total }} artículo(s) registrado(s)</p>
        </div>
        <span class="sigai-badge sigai-badge--info">Página {{ data.pagina }} / {{ data.paginas }}</span>
      </div>
      <table class="sigai-table min-w-[980px]">
        <thead>
          <tr>
            <th>Código</th><th>Artículo</th><th>Categoría</th><th>Área</th>
            <th class="text-right">Existencias</th><th class="text-right">Disponibles</th>
            <th class="text-right">Apartadas</th><th class="text-right">Prestadas</th>
            <th>Estado</th><th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="articulo in data.items" :key="articulo.id">
            <td class="font-mono text-xs font-bold">{{ articulo.codigo_inventario }}</td>
            <td class="font-semibold">
              {{ articulo.nombre_articulo }}
              <span class="block text-[0.65rem] font-normal text-[var(--color-muted)]">{{ articulo.tipo_control === 'unidad' ? 'Control individual' : 'Por existencia' }}</span>
            </td>
            <td>{{ articulo.categoria_nombre ?? '—' }}</td>
            <td>{{ articulo.area_nombre ?? '—' }}</td>
            <td class="text-right tabular-nums">{{ articulo.cantidad_total }}</td>
            <td class="text-right tabular-nums font-bold text-[var(--sigai-accent)]">{{ articulo.cantidad_disponible }}</td>
            <td class="text-right tabular-nums">{{ articulo.cantidad_apartada }}</td>
            <td class="text-right tabular-nums">{{ articulo.cantidad_prestada }}</td>
            <td><StatusBadge :estado="articulo.estado" :texto="etiquetaEstado(articulo.estado)" /></td>
            <td>
              <NuxtLink :to="`/inventario/${articulo.id}`" class="inline-flex items-center gap-1 text-[0.7rem] font-bold uppercase tracking-wider text-[var(--sigai-primary)] hover:underline">
                Ver detalle <component :is="ArrowRight" :size="13" />
              </NuxtLink>
            </td>
          </tr>
          <tr v-if="!data.items.length">
            <td colspan="10">
              <AppEmptyState titulo="Sin resultados" descripcion="No hay artículos con estos filtros. Ajusta la búsqueda o registra un bien nuevo." />
            </td>
          </tr>
        </tbody>
      </table>
      <div class="sigai-rule flex items-center justify-between px-5 py-4 text-xs text-[var(--color-muted)]">
        <span>{{ data.total }} resultado(s) · página {{ data.pagina }} de {{ data.paginas }}</span>
        <div class="flex gap-2">
          <AppButton variant="ghost" :disabled="filtros.pagina <= 1" @click="cambiarPagina(-1)"><component :is="ArrowLeft" :size="15" /> Anterior</AppButton>
          <AppButton variant="ghost" :disabled="filtros.pagina >= data.paginas" @click="cambiarPagina(1)">Siguiente <component :is="ArrowRight" :size="15" /></AppButton>
        </div>
      </div>
    </div>
  </div>
</template>
