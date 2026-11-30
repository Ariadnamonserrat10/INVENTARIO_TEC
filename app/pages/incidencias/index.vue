<script setup lang="ts">
useHead({ title: 'Incidencias · SIGAI' })
const auth = useAuth()

interface Incidencia {
  id: number
  folio: string
  tipo: string
  estado: string
  gravedad: string
  cantidad: number
  descripcion: string
  creado_en: string
  codigo_inventario: string
  nombre_articulo: string
  prestamo_folio: string | null
  reportado_nombre: string | null
  resoluciones: number
}
interface Respuesta {
  items: Incidencia[]
  total: number
  pagina: number
  paginas: number
  resumen: Record<string, number>
}

const filtros = reactive({ q: '', estado: '', tipo: '', gravedad: '', pagina: 1 })
const consulta = computed(() => {
  const resultado: Record<string, string | number> = { pagina: filtros.pagina, limite: 20 }
  for (const clave of ['q', 'estado', 'tipo', 'gravedad'] as const) {
    if (filtros[clave]) resultado[clave] = filtros[clave]
  }
  return resultado
})
const { data, pending, error, refresh } = await useAsyncData<Respuesta>('incidencias-listado', () =>
  $fetch('/api/incidencias', { query: consulta.value, credentials: 'include' }),
  { watch: [consulta] }
)

const estados = [
  { value: '', label: 'Todas' },
  { value: 'registrada', label: 'Registrada' },
  { value: 'en_atencion', label: 'En atención' },
  { value: 'resuelta', label: 'Resuelta' }
]
const tipos = [
  { value: '', label: 'Todos los tipos' },
  { value: 'danado', label: 'Daño' },
  { value: 'extraviado', label: 'Extravío' },
  { value: 'incompleto', label: 'Incompleto' },
  { value: 'mantenimiento', label: 'Mantenimiento' },
  { value: 'otro', label: 'Otro' }
]
const gravedades = [
  { value: '', label: 'Todas' },
  { value: 'baja', label: 'Baja' },
  { value: 'media', label: 'Media' },
  { value: 'alta', label: 'Alta' }
]

function etiqueta(valor: string, opciones: Array<{ value: string; label: string }>) {
  return opciones.find((opcion) => opcion.value === valor)?.label ?? valor
}

function tono(incidencia: Incidencia) {
  if (incidencia.estado === 'resuelta') return ''
  if (incidencia.gravedad === 'alta') return 'text-[var(--sigai-danger)]'
  return 'text-[var(--sigai-warning)]'
}

function aplicarFiltros() {
  filtros.pagina = 1
  refresh()
}

function cambiarPagina(delta: number) {
  if (!data.value) return
  const destino = filtros.pagina + delta
  if (destino >= 1 && destino <= data.value.paginas) filtros.pagina = destino
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-end justify-between gap-6 border-b border-[var(--color-ink)] pb-6">
      <div>
        <p class="sigai-kicker">Módulo 06 · Daños, extravíos y atención</p>
        <h1 class="sigai-display mt-3 text-[clamp(3rem,7vw,6rem)]">Incidencias</h1>
      </div>
      <NuxtLink v-if="auth.tienePermiso('incidencias.registrar')" to="/incidencias/nuevo" class="sigai-btn sigai-btn--primary">
        Reportar incidencia
      </NuxtLink>
    </div>

    <AlertBanner v-if="error" tono="error" titulo="No se pudieron cargar las incidencias" class="mt-6">
      <button class="mt-2 underline" @click="refresh()">Reintentar</button>
    </AlertBanner>

    <div v-if="data" class="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
      <StatBlock etiqueta="Reportadas" :valor="data.resumen.registradas ?? 0" tono="alerta" />
      <StatBlock etiqueta="En atención" :valor="data.resumen.en_atencion ?? 0" tono="vigente" />
      <StatBlock etiqueta="Resueltas" :valor="data.resumen.resueltas ?? 0" />
      <StatBlock etiqueta="Total filtrado" :valor="data.total" />
    </div>

    <form class="sigai-panel mt-8 grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr_auto]" @submit.prevent="aplicarFiltros">
      <AppInput v-model="filtros.q" label="Buscar" placeholder="Folio, descripción, artículo o préstamo" />
      <AppSelect v-model="filtros.estado" label="Estado" :opciones="estados" placeholder="Todas" />
      <AppSelect v-model="filtros.tipo" label="Tipo" :opciones="tipos" placeholder="Todos" />
      <AppSelect v-model="filtros.gravedad" label="Gravedad" :opciones="gravedades" placeholder="Todas" />
      <AppButton type="submit" variant="secondary" class="self-end">Filtrar</AppButton>
    </form>

    <div v-if="pending" class="sigai-panel mt-6 space-y-3 p-6">
      <AppSkeleton :lineas="5" altura="h-5" />
    </div>

    <div v-else-if="data" class="sigai-panel mt-6 overflow-x-auto">
      <table class="sigai-table min-w-[1100px]">
        <thead>
          <tr>
            <th>Folio</th>
            <th>Artículo</th>
            <th>Tipo</th>
            <th>Gravedad</th>
            <th class="text-right">Cantidad</th>
            <th>Préstamo</th>
            <th>Reportó</th>
            <th>Fecha</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="incidencia in data.items" :key="incidencia.id">
            <td class="font-mono text-xs font-bold">{{ incidencia.folio }}</td>
            <td>
              <span class="block font-semibold">{{ incidencia.nombre_articulo }}</span>
              <span class="font-mono text-[0.65rem] text-[var(--color-muted)]">{{ incidencia.codigo_inventario }}</span>
            </td>
            <td>{{ etiqueta(incidencia.tipo, tipos) }}</td>
            <td>
              <span class="sigai-tag" :class="incidencia.gravedad === 'alta' ? 'text-[var(--sigai-danger)]' : ''">
                {{ etiqueta(incidencia.gravedad, gravedades) }}
              </span>
            </td>
            <td class="text-right tabular-nums">{{ incidencia.cantidad }}</td>
            <td class="font-mono text-xs">{{ incidencia.prestamo_folio ?? '—' }}</td>
            <td>{{ incidencia.reportado_nombre ?? '—' }}</td>
            <td class="text-xs tabular-nums">{{ new Date(incidencia.creado_en).toLocaleDateString('es-MX') }}</td>
            <td>
              <span class="sigai-tag" :class="tono(incidencia)">{{ etiqueta(incidencia.estado, estados) }}</span>
            </td>
            <td>
              <NuxtLink :to="`/incidencias/${incidencia.id}`" class="text-xs font-bold uppercase tracking-wider underline decoration-1 underline-offset-4">Ver</NuxtLink>
            </td>
          </tr>
          <tr v-if="!data.items.length">
            <td colspan="10" class="py-10 text-center text-sm text-[var(--color-muted)]">
              No hay incidencias con estos filtros. El inventario se mantiene sin novedades.
            </td>
          </tr>
        </tbody>
      </table>
      <div class="sigai-rule flex items-center justify-between px-5 py-4 text-xs text-[var(--color-muted)]">
        <span>{{ data.total }} resultado(s) · página {{ data.pagina }} de {{ data.paginas }}</span>
        <div class="flex gap-2">
          <AppButton variant="ghost" :disabled="filtros.pagina <= 1" @click="cambiarPagina(-1)">Anterior</AppButton>
          <AppButton variant="ghost" :disabled="filtros.pagina >= data.paginas" @click="cambiarPagina(1)">Siguiente</AppButton>
        </div>
      </div>
    </div>
  </div>
</template>
