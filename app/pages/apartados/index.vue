<script setup lang="ts">
useHead({ title: 'Apartados · SIGAI' })
const auth = useAuth()

interface Apartado {
  id: number
  folio: string
  cantidad: number
  fecha_solicitud: string
  fecha_limite: string
  estado: string
  vencido: boolean
  codigo_inventario: string
  nombre_articulo: string
  solicitante_nombre: string
  solicitante_apellidos: string | null
  numero_control: string | null
  area_nombre: string
  motivo_cancelacion: string | null
}

interface Respuesta {
  items: Apartado[]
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

const { data, pending, error, refresh } = await useAsyncData<Respuesta>('apartados-listado', () =>
  $fetch('/api/apartados', { query: consulta.value, credentials: 'include' }),
  { watch: [consulta] }
)

const mensaje = ref('')
const fallo = ref('')
const procesando = ref(false)
const estados = [
  { value: '', label: 'Todos' },
  { value: 'pendiente_autorizacion', label: 'Pendiente de autorización' },
  { value: 'autorizado', label: 'Autorizado' },
  { value: 'apartado', label: 'Apartado' },
  { value: 'entregado_prestamo', label: 'Entregado a préstamo' },
  { value: 'cancelado', label: 'Cancelado' },
  { value: 'vencido', label: 'Vencido' }
]

function etiquetaEstado(estado: string) {
  return estados.find((e) => e.value === estado)?.label ?? estado
}

function tonoEstado(apartado: Apartado) {
  if (apartado.estado === 'cancelado') return 'vencido'
  if (apartado.estado === 'vencido' || apartado.vencido) return 'vencido'
  if (apartado.estado === 'autorizado' || apartado.estado === 'apartado') return 'vigente'
  return 'alerta'
}

async function ejecutar(id: number, accion: 'autorizar' | 'confirmar') {
  fallo.value = ''
  mensaje.value = ''
  procesando.value = true
  try {
    await $fetch(`/api/apartados/${id}/${accion}`, { method: 'POST', credentials: 'include' })
    mensaje.value = accion === 'autorizar' ? 'Apartado autorizado.' : 'Apartado confirmado.'
    await refresh()
  } catch {
    fallo.value = 'No se pudo completar la operación. Revisa el estado del apartado.'
  } finally {
    procesando.value = false
  }
}

async function vencer() {
  const { pedir } = useConfirmacion()
  const acepta = await pedir({
    titulo: 'Procesar vencimientos',
    mensaje: 'Se marcarán como vencidos los apartados con fecha límite pasada y se liberarán sus existencias. ¿Continuar?',
    aceptar: 'Procesar vencidos'
  })
  if (!acepta) return
  fallo.value = ''
  mensaje.value = ''
  procesando.value = true
  try {
    const r = await $fetch<{ procesados: number }>('/api/apartados/vencer', { method: 'POST', credentials: 'include' })
    mensaje.value = r.procesados ? `${r.procesados} apartado(s) vencido(s) y existencias liberadas.` : 'No hay apartados vencidos pendientes de proceso.'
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
        <p class="sigai-kicker">Módulo 03 · Reserva de bienes</p>
        <h1 class="sigai-display mt-3 text-[clamp(3rem,7vw,6rem)]">Apartados</h1>
      </div>
      <div class="flex flex-wrap gap-3">
        <AppButton
          v-if="auth.tienePermiso('apartados.autorizar')"
          variant="secondary"
          :loading="procesando"
          @click="vencer"
        >
          Procesar vencidos
        </AppButton>
        <NuxtLink v-if="auth.tienePermiso('apartados.crear')" to="/apartados/nuevo" class="sigai-btn sigai-btn--primary">
          Nuevo apartado
        </NuxtLink>
      </div>
    </div>

    <AlertBanner v-if="error" tono="error" titulo="No se pudieron cargar los apartados" class="mt-6">
      <button class="mt-2 underline" @click="refresh()">Reintentar</button>
    </AlertBanner>
    <AlertBanner v-if="fallo" tono="error" titulo="Error" :texto="fallo" class="mt-6" />
    <AlertBanner v-if="mensaje" tono="exito" titulo="Operación completada" :texto="mensaje" class="mt-6" />

    <div v-if="data" class="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">
      <StatBlock etiqueta="Pendientes" :valor="data.resumen.pendiente_autorizacion ?? 0" tono="alerta" />
      <StatBlock etiqueta="Autorizados" :valor="data.resumen.autorizado ?? 0" tono="vigente" />
      <StatBlock etiqueta="Apartados" :valor="data.resumen.apartado ?? 0" />
      <StatBlock etiqueta="Vencidos" :valor="data.resumen.vencido ?? 0" tono="vencido" />
      <StatBlock etiqueta="Cancelados" :valor="data.resumen.cancelado ?? 0" />
    </div>

    <form class="sigai-panel mt-8 grid gap-4 p-5 md:grid-cols-[2fr_1fr_auto]" @submit.prevent="aplicarFiltros">
      <AppInput v-model="filtros.q" label="Buscar" placeholder="Folio, artículo, solicitante o control" />
      <AppSelect v-model="filtros.estado" label="Estado" :opciones="estados" placeholder="Todos" />
      <AppButton type="submit" variant="secondary" class="self-end">Filtrar</AppButton>
    </form>

    <div v-if="pending" class="sigai-panel mt-6 space-y-3 p-6">
      <AppSkeleton :lineas="5" altura="h-5" />
    </div>

    <div v-else-if="data" class="sigai-panel mt-6 overflow-x-auto">
      <table class="sigai-table min-w-[1080px]">
        <thead>
          <tr>
            <th>Folio</th>
            <th>Artículo</th>
            <th>Solicitante</th>
            <th>Área</th>
            <th class="text-right">Cantidad</th>
            <th>Fecha límite</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="apartado in data.items" :key="apartado.id">
            <td class="font-mono text-xs font-bold">{{ apartado.folio }}</td>
            <td class="font-semibold">
              {{ apartado.nombre_articulo }}
              <span class="block text-[0.65rem] font-normal text-[var(--color-muted)]">{{ apartado.codigo_inventario }}</span>
            </td>
            <td>
              {{ apartado.solicitante_nombre }} {{ apartado.solicitante_apellidos ?? '' }}
              <span v-if="apartado.numero_control" class="block text-[0.65rem] text-[var(--color-muted)]">{{ apartado.numero_control }}</span>
            </td>
            <td>{{ apartado.area_nombre }}</td>
            <td class="text-right tabular-nums">{{ apartado.cantidad }}</td>
            <td class="text-xs tabular-nums">{{ new Date(apartado.fecha_limite).toLocaleDateString('es-MX') }}</td>
            <td>
              <span
                class="sigai-tag"
                :class="{
                  'text-[var(--sigai-danger)]': tonoEstado(apartado) === 'vencido',
                  'text-[var(--sigai-accent)]': tonoEstado(apartado) === 'vigente',
                  'text-[var(--sigai-warning)]': tonoEstado(apartado) === 'alerta'
                }"
              >
                {{ apartado.vencido && !['cancelado', 'entregado_prestamo'].includes(apartado.estado) ? 'Vencido' : etiquetaEstado(apartado.estado) }}
              </span>
            </td>
            <td>
              <div class="flex flex-wrap gap-3 text-xs font-bold uppercase tracking-wider">
                <NuxtLink :to="`/apartados/${apartado.id}`" class="underline decoration-1 underline-offset-4">Ver</NuxtLink>
                <button
                  v-if="auth.tienePermiso('apartados.autorizar') && apartado.estado === 'pendiente_autorizacion'"
                  :disabled="procesando"
                  class="underline decoration-1 underline-offset-4"
                  @click="ejecutar(apartado.id, 'autorizar')"
                >
                  Autorizar
                </button>
                <button
                  v-if="auth.tienePermiso('apartados.autorizar') && apartado.estado === 'autorizado'"
                  :disabled="procesando"
                  class="underline decoration-1 underline-offset-4"
                  @click="ejecutar(apartado.id, 'confirmar')"
                >
                  Confirmar
                </button>
              </div>
            </td>
          </tr>
          <tr v-if="!data.items.length">
            <td colspan="8" class="py-10 text-center text-sm text-[var(--color-muted)]">
              No hay apartados con estos filtros. Registra uno nuevo para reservar existencias.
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
