<script setup lang="ts">
useHead({ title: 'Préstamos · SIGAI' })
const auth = useAuth()

interface Prestamo {
  id: number
  folio: string
  estado: string
  motivo: string
  fecha_solicitud: string
  fecha_limite: string
  vencido: boolean
  solicitante_nombre: string
  solicitante_apellidos: string | null
  numero_control: string | null
  area_nombre: string
  apartado_folio: string | null
  articulos: number
  unidades: number
}

interface Respuesta {
  items: Prestamo[]
  total: number
  pagina: number
  paginas: number
  resumen: Record<string, number>
}

const filtros = reactive({ q: '', estado: '', pagina: 1 })
const consulta = computed(() => {
  const resultado: Record<string, string | number> = { pagina: filtros.pagina, limite: 20 }
  if (filtros.q) resultado.q = filtros.q
  if (filtros.estado) resultado.estado = filtros.estado
  return resultado
})

const { data, pending, error, refresh } = await useAsyncData<Respuesta>('prestamos-listado', () =>
  $fetch('/api/prestamos', { query: consulta.value, credentials: 'include' }),
  { watch: [consulta] }
)

const mensaje = ref('')
const fallo = ref('')
const procesando = ref(false)
const estados = [
  { value: '', label: 'Todos' },
  { value: 'pendiente_autorizacion', label: 'Pendiente de autorización' },
  { value: 'autorizado', label: 'Autorizado' },
  { value: 'entregado', label: 'Entregado' },
  { value: 'en_prestamo', label: 'En préstamo' },
  { value: 'devuelto_parcialmente', label: 'Devuelto parcialmente' },
  { value: 'devuelto', label: 'Devuelto' },
  { value: 'vencido', label: 'Vencido' },
  { value: 'cancelado', label: 'Cancelado' },
  { value: 'con_incidencia', label: 'Con incidencia' }
]

function etiquetaEstado(estado: string) {
  return estados.find((e) => e.value === estado)?.label ?? estado
}

function tonoEstado(prestamo: Prestamo) {
  if (['cancelado', 'vencido'].includes(prestamo.estado) || (prestamo.vencido && prestamo.estado === 'en_prestamo')) return 'vencido'
  if (['autorizado', 'entregado', 'en_prestamo', 'devuelto_parcialmente'].includes(prestamo.estado)) return 'vigente'
  return 'alerta'
}

async function ejecutar(id: number, accion: 'autorizar' | 'entregar') {
  fallo.value = ''
  mensaje.value = ''
  procesando.value = true
  try {
    await $fetch(`/api/prestamos/${id}/${accion}`, { method: 'POST', credentials: 'include' })
    mensaje.value = accion === 'autorizar' ? 'Préstamo autorizado.' : 'Préstamo entregado y existencias Actualizadas.'
    await refresh()
  } catch (e) {
    fallo.value = (e as { statusMessage?: string })?.statusMessage ?? 'No se pudo completar la operación.'
  } finally {
    procesando.value = false
  }
}

async function vencer() {
  const { pedir } = useConfirmacion()
  const acepta = await pedir({
    titulo: 'Procesar vencimientos',
    mensaje: 'Se marcarán como vencidos los préstamos con fecha límite pasada. Esta acción queda en auditoría. ¿Continuar?',
    aceptar: 'Procesar vencidos'
  })
  if (!acepta) return
  fallo.value = ''
  mensaje.value = ''
  procesando.value = true
  try {
    const r = await $fetch<{ procesados: number }>('/api/prestamos/vencer', { method: 'POST', credentials: 'include' })
    mensaje.value = r.procesados ? `${r.procesados} préstamo(s) marcado(s) como vencidos.` : 'No hay préstamos vencidos pendientes de proceso.'
    await refresh()
  } catch {
    fallo.value = 'No se pudieron procesar los vencimientos.'
  } finally {
    procesando.value = false
  }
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
        <p class="sigai-kicker">Módulo 04 · Salida controlada de bienes</p>
        <h1 class="sigai-display mt-3 text-[clamp(3rem,7vw,6rem)]">Préstamos</h1>
      </div>
      <div class="flex flex-wrap gap-3">
        <AppButton
          v-if="auth.tienePermiso('prestamos.autorizar')"
          variant="secondary"
          :loading="procesando"
          @click="vencer"
        >
          Procesar vencidos
        </AppButton>
        <NuxtLink v-if="auth.tienePermiso('prestamos.solicitar')" to="/prestamos/nuevo" class="sigai-btn sigai-btn--primary">
          Nueva solicitud
        </NuxtLink>
      </div>
    </div>

    <AlertBanner v-if="error" tono="error" titulo="No se pudieron cargar los préstamos" class="mt-6">
      <button class="mt-2 underline" @click="refresh()">Reintentar</button>
    </AlertBanner>
    <AlertBanner v-if="fallo" tono="error" titulo="Error" :texto="fallo" class="mt-6" />
    <AlertBanner v-if="mensaje" tono="exito" titulo="Operación completada" :texto="mensaje" class="mt-6" />

    <div v-if="data" class="mt-6 grid grid-cols-2 gap-3 md:grid-cols-6">
      <StatBlock etiqueta="Solicitudes" :valor="data.resumen.pendiente_autorizacion ?? 0" tono="alerta" />
      <StatBlock etiqueta="Autorizados" :valor="data.resumen.autorizado ?? 0" tono="vigente" />
      <StatBlock etiqueta="Por entregar" :valor="data.resumen.entregado ?? 0" />
      <StatBlock etiqueta="En préstamo" :valor="data.resumen.en_prestamo ?? 0" />
      <StatBlock etiqueta="Vencidos" :valor="data.resumen.vencido ?? 0" tono="vencido" />
      <StatBlock etiqueta="Devueltos" :valor="(data.resumen.devuelto ?? 0) + (data.resumen.devuelto_parcialmente ?? 0)" />
    </div>

    <form class="sigai-panel mt-8 grid gap-4 p-5 md:grid-cols-[2fr_1fr_auto]" @submit.prevent="aplicarFiltros">
      <AppInput v-model="filtros.q" label="Buscar" placeholder="Folio, solicitante, control o motivo" />
      <AppSelect v-model="filtros.estado" label="Estado" :opciones="estados" placeholder="Todos" />
      <AppButton type="submit" variant="secondary" class="self-end">Filtrar</AppButton>
    </form>

    <div v-if="pending" class="sigai-panel mt-6 space-y-3 p-6">
      <AppSkeleton :lineas="5" altura="h-5" />
    </div>

    <div v-else-if="data" class="sigai-panel mt-6 overflow-x-auto" data-tutorial="devoluciones-entrada">
      <table class="sigai-table min-w-[1180px]">
        <thead>
          <tr>
            <th>Folio</th>
            <th>Solicitante</th>
            <th>Motivo</th>
            <th>Área</th>
            <th class="text-right">Artículos</th>
            <th>Fecha límite</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="prestamo in data.items" :key="prestamo.id">
            <td class="font-mono text-xs font-bold">
              {{ prestamo.folio }}
              <span v-if="prestamo.apartado_folio" class="block text-[0.65rem] font-normal text-[var(--color-muted)]">{{ prestamo.apartado_folio }}</span>
            </td>
            <td>
              {{ prestamo.solicitante_nombre }} {{ prestamo.solicitante_apellidos ?? '' }}
              <span v-if="prestamo.numero_control" class="block text-[0.65rem] text-[var(--color-muted)]">{{ prestamo.numero_control }}</span>
            </td>
            <td class="max-w-[220px] truncate" :title="prestamo.motivo">{{ prestamo.motivo }}</td>
            <td>{{ prestamo.area_nombre }}</td>
            <td class="text-right tabular-nums">{{ prestamo.unidades }} uds. / {{ prestamo.articulos }} art.</td>
            <td class="text-xs tabular-nums">{{ new Date(prestamo.fecha_limite).toLocaleDateString('es-MX') }}</td>
            <td>
              <span
                class="sigai-tag"
                :class="{
                  'text-[var(--sigai-danger)]': tonoEstado(prestamo) === 'vencido',
                  'text-[var(--sigai-accent)]': tonoEstado(prestamo) === 'vigente',
                  'text-[var(--sigai-warning)]': tonoEstado(prestamo) === 'alerta'
                }"
              >
                {{ etiquetaEstado(prestamo.estado) }}
              </span>
            </td>
            <td>
              <div class="flex flex-wrap gap-3 text-xs font-bold uppercase tracking-wider">
                <NuxtLink :to="`/prestamos/${prestamo.id}`" class="underline decoration-1 underline-offset-4">Ver</NuxtLink>
                <button
                  v-if="auth.tienePermiso('prestamos.autorizar') && prestamo.estado === 'pendiente_autorizacion'"
                  :disabled="procesando"
                  class="underline decoration-1 underline-offset-4"
                  @click="ejecutar(prestamo.id, 'autorizar')"
                >
                  Autorizar
                </button>
                <button
                  v-if="auth.tienePermiso('prestamos.entregar') && prestamo.estado === 'autorizado'"
                  :disabled="procesando"
                  class="underline decoration-1 underline-offset-4"
                  @click="ejecutar(prestamo.id, 'entregar')"
                >
                  Entregar
                </button>
              </div>
            </td>
          </tr>
          <tr v-if="!data.items.length">
            <td colspan="8" class="py-10 text-center text-sm text-[var(--color-muted)]">
              No hay préstamos con estos filtros. Registra una solicitud para iniciar el control de salidas.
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
