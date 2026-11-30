<script setup lang="ts">
import {
  Activity, ArrowRight, Boxes, CalendarClock, ClipboardList, FileBarChart2,
  PackagePlus, RefreshCw, ShieldCheck, Sparkles, TriangleAlert, Undo2
} from '@lucide/vue'

useHead({ title: 'Panel general · SIGAI' })
const auth = useAuth()

interface Resumen {
  etapa_actual: number
  sesiones_activas: number
  indicadores_inventario: Record<string, string | number | null>
  indicadores_apartados: Record<string, number>
  indicadores_prestamos: Record<string, number>
  indicadores_devoluciones?: Record<string, number>
  indicadores_incidencias?: Record<string, number>
  actividad_reciente: Array<{
    folio: string
    tipo_movimiento: string
    cantidad: number
    nombre_articulo: string
    usuario_nombre: string | null
    creado_en: string
  }>
  modulos: Array<{ codigo: string; nombre: string; estado: string }>
}

const { data, pending, error, refresh } = await useAsyncData<Resumen>('dashboard-resumen', () =>
  $fetch<Resumen>('/api/dashboard/resumen', { credentials: 'include' })
)

const numero = (valor: unknown) => Number(valor ?? 0)

const principales = computed(() => [
  { etiqueta: 'Bienes registrados', clave: 'total_bienes', Icono: Boxes, tono: 'neutro' as const, to: '/inventario', permiso: 'inventario.ver' },
  { etiqueta: 'Unidades totales', clave: 'total_unidades', Icono: Activity, tono: 'neutro' as const, to: '/inventario', permiso: 'inventario.ver' },
  { etiqueta: 'Disponibles', clave: 'disponibles', Icono: ShieldCheck, tono: 'vigente' as const, to: '/inventario', permiso: 'inventario.ver' },
  { etiqueta: 'Apartados', clave: 'apartados', Icono: PackagePlus, tono: 'alerta' as const, to: '/apartados', permiso: 'apartados.ver' },
  { etiqueta: 'Prestados', clave: 'prestados', Icono: ClipboardList, tono: 'vigente' as const, to: '/prestamos', permiso: 'prestamos.ver' },
  { etiqueta: 'Préstamos vencidos', clave: 'vencidos', Icono: CalendarClock, tono: 'vencido' as const, to: '/prestamos', permiso: 'prestamos.ver' }
])

const distribucion = computed(() => {
  const ind = data.value?.indicadores_inventario ?? {}
  const total = Math.max(numero(ind.total_unidades), 1)
  const partes = [
    { etiqueta: 'Disponibles', valor: numero(ind.disponibles), color: 'var(--sigai-success)' },
    { etiqueta: 'Apartadas', valor: numero(ind.apartados), color: 'var(--sigai-warning)' },
    { etiqueta: 'Prestadas', valor: numero(ind.prestados), color: 'var(--sigai-primary)' },
    { etiqueta: 'Dañadas', valor: numero(ind.danados), color: 'var(--sigai-danger)' },
    { etiqueta: 'Extraviadas', valor: numero(ind.extraviados), color: 'var(--sigai-faint)' },
    { etiqueta: 'Mantenimiento', valor: numero(ind.mantenimiento), color: 'var(--sigai-info)' }
  ]
  return partes.map((parte) => ({ ...parte, porcentaje: Math.round((parte.valor / total) * 100) }))
})

const alertas = computed(() => {
  const ind = data.value
  if (!ind) return []
  const lista: Array<{ titulo: string; detalle: string; to: string; tono: 'danger' | 'warning' | 'info'; Icono: unknown }> = []
  const vencidos = numero(ind.indicadores_prestamos.vencidos)
  if (vencidos) lista.push({ titulo: `${vencidos} préstamo(s) vencido(s)`, detalle: 'Gestiona las devoluciones pendientes', to: '/prestamos', tono: 'danger', Icono: CalendarClock })
  const altas = numero(ind.indicadores_incidencias?.altas)
  if (altas) lista.push({ titulo: `${altas} incidencia(s) alta(s)`, detalle: 'Requieren atención prioritaria', to: '/incidencias', tono: 'danger', Icono: TriangleAlert })
  const pendientes = numero(ind.indicadores_apartados.pendientes)
  if (pendientes) lista.push({ titulo: `${pendientes} apartado(s) pendiente(s)`, detalle: 'Pendientes de autorización', to: '/apartados', tono: 'warning', Icono: PackagePlus })
  const danados = numero(ind.indicadores_inventario.danados)
  if (danados) lista.push({ titulo: `${danados} bien(es) dañado(s)`, detalle: 'Registra la resolución correspondiente', to: '/inventario', tono: 'warning', Icono: TriangleAlert })
  if (!lista.length) lista.push({ titulo: 'Sin alertas activas', detalle: 'El inventario se encuentra al corriente', to: '/', tono: 'info', Icono: ShieldCheck })
  return lista.slice(0, 4)
})

const accesos = [
  { etiqueta: 'Apartados', to: '/apartados', Icono: PackagePlus, permiso: 'apartados.ver' },
  { etiqueta: 'Préstamos', to: '/prestamos', Icono: ClipboardList, permiso: 'prestamos.ver' },
  { etiqueta: 'Devoluciones', to: '/devoluciones', Icono: Undo2, permiso: 'devoluciones.ver' },
  { etiqueta: 'Reportes', to: '/reportes', Icono: FileBarChart2, permiso: 'reportes.ver' }
].filter((acceso) => !acceso.permiso || auth.tienePermiso(acceso.permiso))

function nombreTipo(tipo: string) {
  return ({ entrada: 'Entrada', ajuste: 'Ajuste', transferencia: 'Transferencia', prestamo: 'Préstamo', devolucion: 'Devolucion', incidencia: 'Incidencia' } as Record<string, string>)[tipo]
    ?? tipo.replace(/_/g, ' ')
}
</script>

<template>
  <div class="space-y-9">
    <section class="sigai-risen relative overflow-hidden rounded-2xl border border-[var(--sigai-border)] bg-[var(--sigai-surface)] px-6 py-8 sm:px-9 sm:py-10">
      <div class="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[var(--sigai-primary-soft)] blur-[90px] sigai-brillo" aria-hidden="true" />
      <div class="absolute bottom-0 left-1/2 h-px w-2/3 -translate-x-1/2 bg-gradient-to-r from-transparent via-[var(--sigai-primary)] to-transparent opacity-40" aria-hidden="true" />
      <div class="relative flex flex-wrap items-end justify-between gap-8">
        <div class="max-w-3xl">
          <div class="flex items-center gap-3">
            <span class="flex items-center gap-1.5 rounded-full border border-[var(--sigai-primary)] bg-[var(--sigai-primary-soft)] px-3 py-1 text-[0.62rem] font-bold uppercase tracking-[0.16em] text-[var(--sigai-primary)]">
              <component :is="Sparkles" :size="12" /> Panel en vivo
            </span>
            <p class="sigai-kicker">{{ auth.nombreInstitucion.value }}</p>
          </div>
          <h1 class="sigai-display mt-5 text-[clamp(3.4rem,9vw,7.5rem)]">Inventory<br><span class="text-[var(--sigai-primary)]">Overview</span></h1>
          <p class="mt-5 max-w-xl text-sm leading-relaxed text-[var(--sigai-muted)] sm:text-base">
            Visión completa del patrimonio institucional: existencias, reservas, circulación y novedades, actualizadas directamente desde la base de datos.
          </p>
        </div>
        <div class="flex flex-wrap gap-2.5">
          <NuxtLink v-if="auth.tienePermiso('inventario.crear')" to="/inventario/nuevo" class="sigai-btn sigai-btn--primary">
            <component :is="PackagePlus" :size="16" /> Registrar bien
          </NuxtLink>
          <NuxtLink v-if="auth.tienePermiso('prestamos.solicitar')" to="/prestamos/nuevo" class="sigai-btn sigai-btn--secondary">
            <component :is="ClipboardList" :size="16" /> Nueva solicitud
          </NuxtLink>
          <button type="button" class="sigai-icon-btn" aria-label="Actualizar datos" title="Actualizar datos" @click="refresh()">
            <component :is="RefreshCw" :size="17" :class="pending ? 'animate-spin' : ''" />
          </button>
        </div>
      </div>
    </section>

    <AlertBanner v-if="error" tono="error" titulo="No se pudo cargar el resumen" class="sigai-risen">
      <button class="mt-2 text-xs font-bold uppercase tracking-wider underline" @click="refresh()">Reintentar</button>
    </AlertBanner>

    <div v-if="pending && !data" class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      <AppSkeleton v-for="n in 6" :key="n" altura="h-36" />
    </div>

    <template v-else-if="data">
      <section class="sigai-risen" style="--retraso:80ms">
        <div class="mb-4 flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <p class="sigai-kicker">Indicadores clave</p>
            <h2 class="mt-1 font-display text-2xl font-semibold uppercase tracking-wide">Estado del inventario</h2>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <template v-for="(indicador, indice) in principales" :key="indicador.clave">
            <NuxtLink
              v-if="!indicador.permiso || auth.tienePermiso(indicador.permiso)"
              :to="indicador.to"
              class="block"
            >
              <StatBlock
                :etiqueta="indicador.etiqueta"
                :valor="data.indicadores_inventario[indicador.clave] ?? null"
                :tono="indicador.tono"
                :Icono="indicador.Icono"
                :indice="indice"
                :nota="indicador.clave === 'vencidos' && numero(data.indicadores_prestamos.vencidos) ? `${data.indicadores_prestamos.vencidos} en préstamos` : ''"
              />
            </NuxtLink>
          </template>
        </div>
      </section>

      <div class="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <section class="sigai-risen" style="--retraso:140ms">
          <AppCard titulo="Distribución de bienes" kicker="Estado de las unidades" :Icono="Boxes">
            <template #acciones>
              <NuxtLink to="/inventario" class="flex items-center gap-1 text-[0.68rem] font-bold uppercase tracking-wider text-[var(--sigai-primary)] hover:underline">
                Ver detalle <component :is="ArrowRight" :size="13" />
              </NuxtLink>
            </template>
            <div class="flex h-3 w-full overflow-hidden rounded-full bg-[var(--sigai-bg-2)]" role="img" aria-label="Distribución de unidades por estado">
              <div
                v-for="parte in distribucion"
                :key="parte.etiqueta"
                class="h-full transition-[width] duration-700 ease-out"
                :style="{ width: `${parte.porcentaje}%`, background: parte.color }"
                :title="`${parte.etiqueta}: ${parte.valor} (${parte.porcentaje}%)`"
              />
            </div>
            <div class="mt-6 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              <div v-for="parte in distribucion" :key="parte.etiqueta" class="flex items-center justify-between gap-3">
                <span class="flex items-center gap-2 text-xs text-[var(--sigai-muted)]">
                  <span class="h-2 w-2 rounded-full" :style="{ background: parte.color }" />
                  {{ parte.etiqueta }}
                </span>
                <span class="font-mono text-xs font-semibold tabular-nums">{{ parte.valor }} <span class="text-[var(--sigai-faint)]">· {{ parte.porcentaje }}%</span></span>
              </div>
            </div>
            <div class="sigai-rule mt-6 grid grid-cols-2 gap-4 pt-5 sm:grid-cols-4">
              <div v-for="dato in [
                { etiqueta: 'Apartados', valor: data.indicadores_apartados.pendientes ?? 0 },
                { etiqueta: 'En préstamo', valor: data.indicadores_prestamos.en_prestamo ?? 0 },
                { etiqueta: 'Devoluciones', valor: data.indicadores_devoluciones?.registradas ?? 0 },
                { etiqueta: 'Incidencias', valor: data.indicadores_incidencias?.registradas ?? 0 }
              ]" :key="dato.etiqueta">
                <p class="sigai-kicker">{{ dato.etiqueta }}</p>
                <p class="sigai-numero mt-1 text-3xl">{{ dato.valor }}</p>
              </div>
            </div>
          </AppCard>
        </section>

        <section class="sigai-risen" style="--retraso:200ms">
          <AppCard titulo="Alertas" kicker="Atención requerida" :Icono="TriangleAlert" acento>
            <ul class="space-y-2.5">
              <li v-for="(alerta, indice) in alertas" :key="indice" class="sigai-risen" :style="{ '--retraso': `${260 + indice * 70}ms` }">
                <NuxtLink
                  :to="alerta.to"
                  class="group flex items-start gap-3 rounded-xl border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] px-3.5 py-3 transition-all hover:-translate-y-0.5 hover:border-[var(--sigai-primary)]"
                >
                  <span
                    class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    :class="alerta.tono === 'danger' ? 'bg-[var(--sigai-danger-soft)] text-[var(--sigai-danger)]' : alerta.tono === 'warning' ? 'bg-[var(--sigai-warning-soft)] text-[var(--sigai-warning)]' : 'bg-[var(--sigai-success-soft)] text-[var(--sigai-success)]'"
                  >
                    <component :is="alerta.Icono" :size="16" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-sm font-semibold">{{ alerta.titulo }}</span>
                    <span class="block text-[0.7rem] text-[var(--sigai-faint)]">{{ alerta.detalle }}</span>
                  </span>
                  <component :is="ArrowRight" :size="14" class="mt-2 shrink-0 text-[var(--sigai-faint)] transition-transform group-hover:translate-x-1 group-hover:text-[var(--sigai-primary)]" />
                </NuxtLink>
              </li>
            </ul>
          </AppCard>
        </section>
      </div>

      <div class="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <section class="sigai-risen" style="--retraso:260ms">
          <AppCard titulo="Actividad reciente" kicker="Últimos movimientos de inventario" :Icono="Activity">
            <template #acciones>
              <NuxtLink v-if="auth.tienePermiso('reportes.ver')" to="/reportes/movimientos" class="flex items-center gap-1 text-[0.68rem] font-bold uppercase tracking-wider text-[var(--sigai-primary)] hover:underline">
                Ver reporte <component :is="ArrowRight" :size="13" />
              </NuxtLink>
            </template>
            <ol v-if="data.actividad_reciente.length" class="relative space-y-5 before:absolute before:bottom-3 before:left-[15px] before:top-3 before:w-px before:bg-[var(--sigai-border)]">
              <li v-for="(mov, indice) in data.actividad_reciente.slice(0, 6)" :key="`${mov.folio}-${indice}`" class="relative flex gap-4 pl-0 sigai-risen" :style="{ '--retraso': `${300 + indice * 55}ms` }">
                <span class="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--sigai-border)] bg-[var(--sigai-surface)] text-[var(--sigai-primary)]">
                  <component :is="mov.tipo_movimiento.includes('salida') || mov.tipo_movimiento.includes('prestamo') ? Undo2 : Boxes" :size="14" />
                </span>
                <div class="min-w-0 flex-1 pb-1">
                  <div class="flex flex-wrap items-baseline justify-between gap-2">
                    <p class="text-sm font-semibold">{{ mov.nombre_articulo }}</p>
                    <span class="font-mono text-[0.65rem] text-[var(--sigai-faint)]">{{ mov.folio }}</span>
                  </div>
                  <p class="mt-0.5 text-xs text-[var(--sigai-muted)]">
                    {{ nombreTipo(mov.tipo_movimiento) }} · {{ mov.cantidad }} uds. · {{ mov.usuario_nombre ?? 'Sistema' }}
                  </p>
                  <p class="mt-0.5 text-[0.65rem] text-[var(--sigai-faint)]">{{ new Date(mov.creado_en).toLocaleString('es-MX') }}</p>
                </div>
              </li>
            </ol>
            <AppEmptyState v-else titulo="Sin movimientos" descripcion="Aún no hay entradas, ajustes ni transferencias registradas." :Icono="Boxes" />
          </AppCard>
        </section>

        <section class="sigai-risen space-y-5" style="--retraso:320ms">
          <AppCard titulo="Accesos rápidos" kicker="Operaciones frecuentes" :Icono="Sparkles">
            <div class="grid gap-2 sm:grid-cols-2">
              <NuxtLink v-for="acceso in accesos" :key="acceso.etiqueta" :to="acceso.to"
                class="sigai-panel sigai-panel-interactivo group flex items-center gap-3 px-3.5 py-3">
                <component :is="acceso.Icono" :size="17" class="text-[var(--sigai-primary)]" />
                <span class="flex-1 text-xs font-bold uppercase tracking-wide">{{ acceso.etiqueta }}</span>
                <component :is="ArrowRight" :size="14" class="text-[var(--sigai-faint)] transition-transform group-hover:translate-x-1" />
              </NuxtLink>
            </div>
          </AppCard>

          <AppCard titulo="Módulos activos" kicker="Cobertura del sistema" :Icono="ShieldCheck">
            <div class="grid grid-cols-2 gap-2">
              <div v-for="modulo in data.modulos" :key="modulo.codigo" class="flex items-center gap-2 rounded-lg border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] px-2.5 py-2">
                <span class="font-mono text-[0.6rem] text-[var(--sigai-faint)]">{{ modulo.codigo }}</span>
                <span class="min-w-0 flex-1 truncate text-[0.7rem] font-semibold capitalize">{{ modulo.nombre.replace(/_/g, ' ') }}</span>
                <span class="h-1.5 w-1.5 rounded-full bg-[var(--sigai-success)]" />
              </div>
            </div>
            <template #pie>
              <div class="flex items-center justify-between text-xs text-[var(--sigai-muted)]">
                <span>Sesiones activas</span>
                <span class="font-mono font-bold text-[var(--sigai-primary)]">{{ data.sesiones_activas }}</span>
              </div>
            </template>
          </AppCard>
        </section>
      </div>
    </template>
  </div>
</template>
