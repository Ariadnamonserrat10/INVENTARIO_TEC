<script setup lang="ts">
useHead({ title: 'Devoluciones · SIGAI' })
const auth = useAuth()

interface Devolucion {
  id: number
  folio: string
  prestamo_id: number
  prestamo_folio: string
  prestamo_estado: string
  estado: string
  fecha: string
  solicitante_nombre: string
  solicitante_apellidos: string | null
  registrado_por_nombre: string | null
  articulos: number
  unidades: number
}

interface Respuesta {
  items: Devolucion[]
  total: number
  pagina: number
  paginas: number
  resumen: Record<string, number>
}

const filtros = reactive({ q: '', estado: '', condicion: '', pagina: 1 })
const consulta = computed(() => {
  const resultado: Record<string, string | number> = { pagina: filtros.pagina, limite: 20 }
  if (filtros.q) resultado.q = filtros.q
  if (filtros.estado) resultado.estado = filtros.estado
  if (filtros.condicion) resultado.condicion = filtros.condicion
  return resultado
})
const { data, pending, error, refresh } = await useAsyncData<Respuesta>('devoluciones-listado', () =>
  $fetch('/api/devoluciones', { query: consulta.value, credentials: 'include' }),
  { watch: [consulta] }
)

const condiciones = [
  { value: '', label: 'Todas las condiciones' },
  { value: 'bueno', label: 'Bueno' },
  { value: 'desgaste', label: 'Desgaste' },
  { value: 'danado', label: 'Dañado' },
  { value: 'incompleto', label: 'Incompleto' },
  { value: 'extraviado', label: 'Extraviado' },
  { value: 'revision', label: 'Revisión' }
]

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
        <p class="sigai-kicker">Módulo 05 · Recepción y verificación de bienes</p>
        <h1 class="sigai-display mt-3 text-[clamp(3rem,7vw,6rem)]">Devoluciones</h1>
      </div>
      <NuxtLink v-if="auth.tienePermiso('devoluciones.registrar')" to="/prestamos" class="sigai-btn sigai-btn--primary">
        Registrar devolución
      </NuxtLink>
    </div>

    <AlertBanner v-if="error" tono="error" titulo="No se pudieron cargar las devoluciones" class="mt-6">
      <button class="mt-2 underline" @click="refresh()">Reintentar</button>
    </AlertBanner>

    <div v-if="data" class="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
      <StatBlock etiqueta="Registradas" :valor="data.resumen.registradas ?? 0" tono="vigente" />
      <StatBlock etiqueta="Cerradas" :valor="data.resumen.cerradas ?? 0" />
      <StatBlock etiqueta="En recepción" :valor="data.resumen.registrada ?? 0" tono="alerta" />
      <StatBlock etiqueta="Total filtrado" :valor="data.total" />
    </div>

    <form class="sigai-panel mt-8 grid gap-4 p-5 md:grid-cols-[2fr_1fr_1fr_auto]" @submit.prevent="aplicarFiltros">
      <AppInput v-model="filtros.q" label="Buscar" placeholder="Folio, préstamo, solicitante o artículo" />
      <AppSelect v-model="filtros.estado" label="Estado" :opciones="[{ value: '', label: 'Todos' }, { value: 'registrada', label: 'Registrada' }, { value: 'cerrada', label: 'Cerrada' }]" placeholder="Todos" />
      <AppSelect v-model="filtros.condicion" label="Condición" :opciones="condiciones" placeholder="Todas" />
      <AppButton type="submit" variant="secondary" class="self-end">Filtrar</AppButton>
    </form>

    <div v-if="pending" class="sigai-panel mt-6 space-y-3 p-6">
      <AppSkeleton :lineas="5" altura="h-5" />
    </div>

    <div v-else-if="data" class="sigai-panel mt-6 overflow-x-auto">
      <table class="sigai-table min-w-[1000px]">
        <thead>
          <tr>
            <th>Folio</th>
            <th>Préstamo</th>
            <th>Solicitante</th>
            <th class="text-right">Artículos</th>
            <th class="text-right">Unidades</th>
            <th>Registrada</th>
            <th>Responsable</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="devolucion in data.items" :key="devolucion.id">
            <td class="font-mono text-xs font-bold">{{ devolucion.folio }}</td>
            <td class="font-mono text-xs">
              {{ devolucion.prestamo_folio }}
              <span class="block text-[0.65rem] text-[var(--color-muted)]">{{ devolucion.prestamo_estado.replace(/_/g, ' ') }}</span>
            </td>
            <td>{{ devolucion.solicitante_nombre }} {{ devolucion.solicitante_apellidos ?? '' }}</td>
            <td class="text-right tabular-nums">{{ devolucion.articulos }}</td>
            <td class="text-right tabular-nums">{{ devolucion.unidades }}</td>
            <td class="text-xs tabular-nums">{{ new Date(devolucion.fecha).toLocaleDateString('es-MX') }}</td>
            <td>{{ devolucion.registrado_por_nombre ?? '—' }}</td>
            <td><span class="sigai-tag" :class="devolucion.estado === 'cerrada' ? 'text-[var(--sigai-accent)]' : 'text-[var(--sigai-warning)]'">{{ devolucion.estado }}</span></td>
            <td>
              <NuxtLink :to="`/devoluciones/${devolucion.id}`" class="text-xs font-bold uppercase tracking-wider underline decoration-1 underline-offset-4">Ver</NuxtLink>
            </td>
          </tr>
          <tr v-if="!data.items.length">
            <td colspan="9" class="py-10 text-center text-sm text-[var(--color-muted)]">
              No hay devoluciones registradas. Las recepciones se crean desde la ficha de un préstamo.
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
