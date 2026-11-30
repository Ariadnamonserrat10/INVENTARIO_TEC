<script setup lang="ts">
import { ArrowLeft, ArrowRight, Boxes, ClipboardList, Printer, ShieldCheck, Undo2 } from '@lucide/vue'

const auth = useAuth()
const ruta = useRoute()
const { imprimir } = useImpresion()

interface Devolucion {
  id: number
  folio: string
  prestamo_id: number
  prestamo_folio: string
  prestamo_estado: string
  estado: string
  fecha: string
  observaciones: string | null
  registrado_por_nombre: string | null
}
interface Detalle {
  id: number
  condicion: string
  cantidad: number
  cantidad_solicitada: number
  cantidad_devuelta: number
  evidencia_url: string | null
  observaciones: string | null
  codigo_inventario: string
  nombre_articulo: string
}
interface Unidad {
  id: number
  condicion: string
  codigo_individual: string
  numero_serie: string | null
}
interface Movimiento {
  folio: string
  tipo_movimiento: string
  cantidad: number
  condicion: string | null
  motivo: string
  creado_en: string
}
interface Respuesta {
  devolucion: Devolucion
  detalles: Detalle[]
  unidades: Unidad[]
  movimientos: Movimiento[]
}

const id = computed(() => Number(ruta.params.id))
const { data, pending, error, refresh } = await useAsyncData<Respuesta>(`devolucion-${id.value}`, () =>
  $fetch<Respuesta>(`/api/devoluciones/${id.value}`, { credentials: 'include' })
)

useHead({ title: computed(() => data.value ? `Devolución ${data.value.devolucion.folio}` : 'Devolución') })

function etiquetaCondicion(condicion: string) {
  return ({ bueno: 'Bueno', desgaste: 'Desgaste', danado: 'Dañado', incompleto: 'Incompleto', extraviado: 'Extraviado', revision: 'Revisión' } as Record<string, string>)[condicion] ?? condicion.replace(/_/g, ' ')
}

const campos = computed(() => data.value ? [
  { etiqueta: 'Préstamo de origen', valor: data.value!.devolucion.prestamo_folio },
  { etiqueta: 'Estado del préstamo', valor: data.value!.devolucion.prestamo_estado.replace(/_/g, ' ') },
  { etiqueta: 'Fecha de recepción', valor: new Date(data.value!.devolucion.fecha).toLocaleString('es-MX') },
  { etiqueta: 'Registrada por', valor: data.value!.devolucion.registrado_por_nombre },
  { etiqueta: 'Observaciones', valor: data.value!.devolucion.observaciones }
] : [])
</script>

<template>
  <div class="space-y-7">
    <section class="sigai-risen flex flex-wrap items-end justify-between gap-5">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-3">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--sigai-success)] bg-[var(--sigai-success-soft)] text-[var(--sigai-success)]">
            <component :is="Undo2" :size="19" />
          </span>
          <div>
            <p class="sigai-kicker">Módulo 05 · Ficha de recepción</p>
            <h1 v-if="data" class="sigai-display mt-1 text-[clamp(2.6rem,6vw,4.5rem)]">{{ data.devolucion.folio }}</h1>
            <AppSkeleton v-else class="mt-2" altura="h-12" ancho="w-72" />
          </div>
          <StatusBadge v-if="data" :estado="data.devolucion.estado" class="mb-1.5" />
        </div>
        <p v-if="data" class="mt-3 text-sm text-[var(--sigai-muted)]">
          Recepción de bienes del préstamo
          <NuxtLink :to="`/prestamos/${data.devolucion.prestamo_id}`" class="font-mono font-bold text-[var(--sigai-primary)] hover:underline">
            {{ data.devolucion.prestamo_folio }}
          </NuxtLink>
          · {{ new Date(data.devolucion.fecha).toLocaleString('es-MX') }}
        </p>
      </div>
      <div class="flex flex-wrap gap-2.5">
        <button v-if="data" type="button" class="sigai-btn sigai-btn--secondary sigai-no-imprimir" @click="imprimir()">
          <component :is="Printer" :size="16" /> Imprimir acta
        </button>
        <NuxtLink to="/devoluciones" class="sigai-btn sigai-btn--ghost sigai-no-imprimir">
          <component :is="ArrowLeft" :size="15" /> Volver al listado
        </NuxtLink>
      </div>
    </section>

    <AlertBanner v-if="error" tono="error" titulo="No se pudo cargar la devolución" class="sigai-risen">
      <button class="mt-2 text-xs font-bold uppercase tracking-wider underline" @click="refresh()">Reintentar</button>
    </AlertBanner>

    <div v-if="pending && !data" class="grid gap-5 lg:grid-cols-2">
      <AppSkeleton v-for="n in 4" :key="n" :lineas="4" altura="h-10" class="sigai-panel p-5" />
    </div>

    <template v-else-if="data">
      <div class="sigai-print-area space-y-7">
        <header class="sigai-print-only sigai-print-membrete">
          <div class="sigai-print-logo" aria-hidden="true"><span>S</span></div>
          <div>
            <p class="sigai-print-institucion">{{ auth.nombreInstitucion.value }}</p>
            <p class="sigai-print-sistema">{{ auth.nombreSistema.value }} · Acta de devolución</p>
          </div>
          <div class="ml-auto text-right">
            <p class="sigai-print-folio">{{ data.devolucion.folio }}</p>
          </div>
        </header>
        <h2 class="sigai-print-only sigai-print-titulo">Acta formal de recepción de bienes devueltos</h2>

        <AppCard titulo="Datos de la recepción" kicker="Expediente de devolución" :Icono="ShieldCheck" acento>
          <dl class="grid gap-x-7 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            <div v-for="campo in campos" :key="campo.etiqueta" class="sigai-rule pt-3">
              <dt class="sigai-kicker">{{ campo.etiqueta }}</dt>
              <dd class="mt-1 text-sm font-semibold break-words">{{ campo.valor || '—' }}</dd>
            </div>
          </dl>
          <template #pie>
            <NuxtLink :to="`/prestamos/${data.devolucion.prestamo_id}`" class="sigai-no-imprimir inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[var(--sigai-primary)] hover:underline">
              Ver ficha completa del préstamo <component :is="ArrowRight" :size="13" />
            </NuxtLink>
          </template>
        </AppCard>

        <AppCard titulo="Artículos recibidos" kicker="Condición y cantidades" :Icono="Boxes">
          <div class="overflow-x-auto">
            <table class="sigai-table min-w-[820px]">
              <thead><tr><th>Código</th><th>Artículo</th><th class="text-right">Recibido</th><th class="text-right">Acumulado</th><th>Condición</th><th>Evidencia</th><th>Observaciones</th></tr></thead>
              <tbody>
                <tr v-for="detalle in data.detalles" :key="detalle.id">
                  <td class="font-mono text-xs">{{ detalle.codigo_inventario }}</td>
                  <td class="font-semibold">{{ detalle.nombre_articulo }}</td>
                  <td class="text-right font-mono font-bold tabular-nums">{{ detalle.cantidad }}</td>
                  <td class="text-right tabular-nums">{{ detalle.cantidad_devuelta }} / {{ detalle.cantidad_solicitada }}</td>
                  <td><StatusBadge :estado="detalle.condicion" /></td>
                  <td class="text-xs">
                    <a v-if="detalle.evidencia_url" :href="detalle.evidencia_url" target="_blank" rel="noopener" class="sigai-no-imprimir font-bold text-[var(--sigai-primary)] underline">Abrir</a>
                    <span v-else class="text-[var(--sigai-faint)]">—</span>
                  </td>
                  <td class="text-xs">{{ detalle.observaciones ?? '—' }}</td>
                </tr>
                <tr v-if="!data.detalles.length"><td colspan="7" class="py-8 text-center text-sm text-[var(--sigai-muted)]">Sin artículos registrados.</td></tr>
              </tbody>
            </table>
          </div>
        </AppCard>

        <AppCard v-if="data.unidades.length" titulo="Unidades individualizadas" kicker="Control por ejemplar" :Icono="ClipboardList">
          <div class="overflow-x-auto">
            <table class="sigai-table min-w-[600px]">
              <thead><tr><th>Código individual</th><th>Serie</th><th>Condición</th></tr></thead>
              <tbody>
                <tr v-for="unidad in data.unidades" :key="unidad.id">
                  <td class="font-mono text-xs font-bold">{{ unidad.codigo_individual }}</td>
                  <td class="font-mono text-xs">{{ unidad.numero_serie ?? '—' }}</td>
                  <td><StatusBadge :estado="unidad.condicion" /></td>
                </tr>
              </tbody>
            </table>
          </div>
        </AppCard>

        <AppCard titulo="Movimientos generados" kicker="Trazabilidad de inventario" :Icono="ClipboardList">
          <div class="overflow-x-auto">
            <table class="sigai-table min-w-[760px]">
              <thead><tr><th>Folio</th><th>Tipo</th><th class="text-right">Cantidad</th><th>Destino</th><th>Motivo</th><th>Fecha</th></tr></thead>
              <tbody>
                <tr v-for="mov in data.movimientos" :key="mov.folio">
                  <td class="font-mono text-xs">{{ mov.folio }}</td>
                  <td class="text-xs font-bold uppercase">{{ mov.tipo_movimiento.replace(/_/g, ' ') }}</td>
                  <td class="text-right tabular-nums">{{ mov.cantidad }}</td>
                  <td>{{ mov.condicion?.split(' · ')[0] ?? '—' }}</td>
                  <td>{{ mov.motivo }}</td>
                  <td class="font-mono text-[0.68rem]">{{ new Date(mov.creado_en).toLocaleString('es-MX') }}</td>
                </tr>
                <tr v-if="!data.movimientos.length"><td colspan="6" class="py-8 text-center text-sm text-[var(--sigai-muted)]">Sin movimientos vinculados.</td></tr>
              </tbody>
            </table>
          </div>
        </AppCard>

        <div class="sigai-print-only sigai-print-firmas">
          <div><span>Recibió</span><strong>________________________</strong></div>
          <div><span>Verificó condición</span><strong>________________________</strong></div>
          <div><span>Responsable de almacén</span><strong>________________________</strong></div>
        </div>
      </div>
    </template>
  </div>
</template>
