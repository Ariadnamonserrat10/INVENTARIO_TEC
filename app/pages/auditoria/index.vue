<script setup lang="ts">
useHead({ title: 'Historial y auditoría · SIGAI' })

interface Entrada {
  id: number
  usuario_id: number | null
  accion: string
  modulo: string
  entidad: string | null
  entidad_id: string | null
  descripcion: string
  valores_anteriores: unknown
  valores_nuevos: unknown
  ip: string | null
  creado_en: string
  usuario_nombre: string | null
  nombre_usuario: string | null
}
interface Respuesta {
  items: Entrada[]
  total: number
  pagina: number
  paginas: number
  modulos: Array<{ modulo: string; total: number }>
}

const filtros = reactive({
  q: '', modulo: '', accion: '', entidad: '', desde: '', hasta: '', pagina: 1
})
const consulta = computed(() => {
  const resultado: Record<string, string | number> = { pagina: filtros.pagina, limite: 25 }
  for (const clave of ['q', 'modulo', 'accion', 'entidad', 'desde', 'hasta'] as const) {
    if (filtros[clave]) resultado[clave] = filtros[clave]
  }
  return resultado
})
const { data, pending, error, refresh } = await useAsyncData<Respuesta>('auditoria-listado', () =>
  $fetch('/api/auditoria', { query: consulta.value, credentials: 'include' }),
  { watch: [consulta] }
)
const seleccionada = ref<Entrada | null>(null)

function aplicarFiltros() {
  filtros.pagina = 1
  refresh()
}
function cambiarPagina(delta: number) {
  if (!data.value) return
  const destino = filtros.pagina + delta
  if (destino >= 1 && destino <= data.value.paginas) filtros.pagina = destino
}
function json(valor: unknown) {
  return valor == null ? '—' : JSON.stringify(valor, null, 2)
}
function fecha(valor: string) {
  return new Date(valor).toLocaleString('es-MX', {
    year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
  })
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--sigai-border)] pb-5">
      <div>
        <p class="sigai-kicker">Módulo 08 · Historial del sistema</p>
        <h1 class="sigai-display mt-2 text-[clamp(2.2rem,4.5vw,3.4rem)]">Historial y auditoría</h1>
        <p class="mt-2 text-xs text-[var(--sigai-muted)]">Cada acción relevante queda registrada; los eventos no se editan ni eliminan.</p>
      </div>
      <span v-if="data" class="sigai-tag">{{ data.total }} evento(s)</span>
    </div>

    <AlertBanner v-if="error" tono="error" titulo="No se pudo cargar la auditoría" class="mt-5">
      <button class="mt-2 underline" @click="refresh()">Reintentar</button>
    </AlertBanner>

    <div v-if="data" class="mt-5 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filtrar por módulo">
      <button
        class="shrink-0 sigai-btn" :class="!filtros.modulo ? 'sigai-btn--primary' : 'sigai-btn--ghost'"
        @click="filtros.modulo = ''; aplicarFiltros()"
      >Todos ({{ data.total }})</button>
      <button
        v-for="item in data.modulos" :key="item.modulo"
        class="shrink-0 sigai-btn" :class="filtros.modulo === item.modulo ? 'sigai-btn--primary' : 'sigai-btn--ghost'"
        @click="filtros.modulo = item.modulo; aplicarFiltros()"
      >{{ item.modulo }} ({{ item.total }})</button>
    </div>

    <form class="sigai-panel mt-4 grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-5" @submit.prevent="aplicarFiltros">
      <AppInput v-model="filtros.q" label="Buscar" placeholder="Descripción, acción o entidad" />
      <AppInput v-model="filtros.desde" label="Desde" type="date" />
      <AppInput v-model="filtros.hasta" label="Hasta" type="date" />
      <AppInput v-model="filtros.accion" label="Acción" placeholder="Ej. prestamo_entregado" />
      <AppButton type="submit" variant="secondary" class="self-end">Filtrar</AppButton>
    </form>

    <div v-if="pending" class="sigai-panel mt-5 h-56 p-5"><AppSkeleton :lineas="4" altura="h-8" /></div>

    <section v-else-if="data" class="sigai-panel mt-5 overflow-hidden">
      <div class="max-h-[56vh] overflow-auto">
        <table class="sigai-table min-w-[720px]">
          <thead>
            <tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Módulo</th><th>Descripción</th></tr>
          </thead>
          <tbody>
            <tr
              v-for="entrada in data.items" :key="entrada.id"
              class="cursor-pointer text-[0.72rem]"
              :class="seleccionada?.id === entrada.id ? 'bg-[var(--sigai-primary-soft)]' : ''"
              @click="seleccionada = entrada"
            >
              <td class="whitespace-nowrap tabular-nums">{{ fecha(entrada.creado_en) }}</td>
              <td class="whitespace-nowrap">{{ entrada.usuario_nombre ?? 'Sistema' }}</td>
              <td class="font-mono text-[0.68rem] font-bold">{{ entrada.accion }}</td>
              <td class="uppercase">{{ entrada.modulo }}</td>
              <td class="max-w-md truncate" :title="entrada.descripcion">{{ entrada.descripcion }}</td>
            </tr>
            <tr v-if="!data.items.length">
              <td colspan="5" class="py-10 text-center text-sm text-[var(--sigai-muted)]">No hay registros con estos filtros.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="sigai-rule flex items-center justify-between px-4 py-3 text-xs text-[var(--sigai-muted)]">
        <span>Página {{ data.pagina }} de {{ data.paginas }} · {{ data.total }} evento(s)</span>
        <div class="flex gap-2">
          <AppButton variant="ghost" :disabled="filtros.pagina <= 1" @click="cambiarPagina(-1)">Anterior</AppButton>
          <AppButton variant="ghost" :disabled="filtros.pagina >= data.paginas" @click="cambiarPagina(1)">Siguiente</AppButton>
        </div>
      </div>
    </section>

    <AppModal
      :visible="!!seleccionada"
      :titulo="seleccionada ? `Evento #${seleccionada.id}` : ''"
      :subtitulo="seleccionada?.accion"
      ancho="max-w-2xl"
      @cerrar="seleccionada = null"
    >
      <template v-if="seleccionada">
        <p class="text-sm">{{ seleccionada.descripcion }}</p>
        <dl class="mt-4 grid gap-3 text-xs sm:grid-cols-2">
          <div v-for="campo in [
            ['Módulo', seleccionada.modulo],
            ['Entidad', `${seleccionada.entidad ?? '—'} ${seleccionada.entidad_id ? `#${seleccionada.entidad_id}` : ''}`],
            ['Usuario', seleccionada.usuario_nombre ?? 'Sistema'],
            ['Dirección IP', seleccionada.ip ?? '—'],
            ['Fecha', fecha(seleccionada.creado_en)]
          ]" :key="String(campo[0])" class="border-t border-[var(--sigai-border)] pt-2">
            <dt class="sigai-kicker">{{ campo[0] }}</dt>
            <dd class="mt-1 font-semibold">{{ campo[1] }}</dd>
          </div>
        </dl>
        <div class="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <p class="sigai-kicker">Valores anteriores</p>
            <pre class="mt-2 max-h-40 overflow-auto rounded-lg bg-[var(--sigai-surface-2)] p-3 text-[0.68rem]">{{ json(seleccionada.valores_anteriores) }}</pre>
          </div>
          <div>
            <p class="sigai-kicker">Valores nuevos</p>
            <pre class="mt-2 max-h-40 overflow-auto rounded-lg bg-[var(--sigai-surface-2)] p-3 text-[0.68rem]">{{ json(seleccionada.valores_nuevos) }}</pre>
          </div>
        </div>
      </template>
    </AppModal>
  </div>
</template>
