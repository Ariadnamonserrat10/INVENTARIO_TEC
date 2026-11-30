<script setup lang="ts">
import {
  ArrowLeft, ArrowRight, Boxes, CalendarClock, Check, ClipboardList, FileSignature, Printer,
  ShieldCheck, Undo2, UserRound, X
} from '@lucide/vue'

const auth = useAuth()
const ruta = useRoute()
const { notificar } = useToasts()
const { imprimir } = useImpresion()

interface Prestamo {
  id: number
  folio: string
  apartado_folio: string | null
  motivo: string
  actividad: string | null
  estado: string
  fecha_solicitud: string
  fecha_limite: string
  fecha_autorizacion: string | null
  fecha_entrega: string | null
  fecha_cierre: string | null
  observaciones: string | null
  motivo_cancelacion: string | null
  area_nombre: string
  solicitante_nombre: string
  solicitante_apellidos: string | null
  solicitante_tipo: string
  numero_control: string | null
  carrera: string | null
  semestre: number | null
  telefono: string | null
  correo: string | null
  autoriza_nombre: string | null
  entrega_nombre: string | null
  cancela_nombre: string | null
}

interface Detalle {
  id: number
  cantidad: number
  cantidad_devuelta: number
  pendiente: number
  estado: string
  codigo_inventario: string
  nombre_articulo: string
  tipo_control: string
}

interface Unidad {
  id: number
  unidad_id: number
  detalle_id: number
  codigo_individual: string
  numero_serie: string | null
  estado_reserva: string
  estado_unidad: string
  entregada: boolean
  codigo_inventario: string
}

interface DevolucionPrestamo {
  id: number
  folio: string
  estado: string
  unidades: number
  fecha: string
}

interface Movimiento {
  id: number
  folio: string
  tipo_movimiento: string
  cantidad: number
  motivo: string
  creado_en: string
  usuario_nombre: string | null
}

interface Aceptacion {
  id: number
  forma_aceptacion: string
  identidad_solicitante: string
  fecha: string
  version: number
  contenido: string
}

interface DetalleRespuesta {
  prestamo: Prestamo
  detalles: Detalle[]
  unidades: Unidad[]
  movimientos: Movimiento[]
  aceptaciones: Aceptacion[]
  devoluciones: DevolucionPrestamo[]
}

const id = computed(() => Number(ruta.params.id))
const { data, pending, error, refresh } = await useAsyncData<DetalleRespuesta>(`prestamo-${id.value}`, () =>
  $fetch<DetalleRespuesta>(`/api/prestamos/${id.value}`, { credentials: 'include' })
)

useHead({ title: computed(() => data.value ? `Préstamo ${data.value.prestamo.folio}` : 'Préstamo') })

const entregables = ref<Array<{ id: number; nombre: string; apellidos: string | null }>>([])
const entregadoPor = ref('')

onMounted(async () => {
  if (!auth.tienePermiso('prestamos.entregar')) return
  try {
    entregables.value = await $fetch<Array<{ id: number; nombre: string; apellidos: string | null }>>(
      '/api/usuarios/entrega', { credentials: 'include' }
    )
  } catch {
    entregables.value = []
  }
})

const mensaje = ref('')
const fallo = ref('')
const procesando = ref(false)
const cancelando = ref(false)
const motivo = ref('')

async function accion(nombre: 'autorizar' | 'entregar' | 'cancelar') {
  if (nombre === 'cancelar') {
    const { pedir } = useConfirmacion()
    const acepta = await pedir({
      titulo: 'Cancelar solicitud',
      mensaje: 'La solicitud pasará a cancelada y el motivo quedará en la auditoría. ¿Confirmas?',
      aceptar: 'Cancelar solicitud',
      tono: 'danger'
    })
    if (!acepta) return
  }
  fallo.value = ''
  mensaje.value = ''
  if (nombre === 'entregar' && !entregadoPor.value) {
    fallo.value = 'Selecciona quién entrega el préstamo.'
    return
  }
  procesando.value = true
  try {
    const cuerpo = nombre === 'cancelar' ? { motivo: motivo.value }
      : nombre === 'entregar' ? { entregado_por: Number(entregadoPor.value) }
        : undefined
    await $fetch(`/api/prestamos/${id.value}/${nombre}`, {
      method: 'POST', credentials: 'include', body: cuerpo
    })
    mensaje.value = 'Operación registrada correctamente.'
    cancelando.value = false
    cambios.sincronizar()
    notificar('Operación registrada correctamente.', 'exito')
    await refresh()
  } catch (e) {
    fallo.value = (e as { statusMessage?: string })?.statusMessage ?? 'No se pudo completar la operación.'
    notificar(fallo.value, 'error')
  } finally {
    procesando.value = false
  }
}

function etiquetaEstado(estado: string) {
  return ({
    pendiente_autorizacion: 'Pendiente de autorización',
    autorizado: 'Autorizado',
    entregado: 'Por entregar',
    en_prestamo: 'En préstamo',
    devuelto_parcialmente: 'Devuelto parcialmente',
    devuelto: 'Devuelto',
    vencido: 'Vencido',
    cancelado: 'Cancelado',
    con_incidencia: 'Con incidencia'
  } as Record<string, string>)[estado] ?? estado.replace(/_/g, ' ')
}

const campos = computed(() => data.value ? [
  { etiqueta: 'Solicitante', valor: `${data.value!.prestamo.solicitante_nombre} ${data.value!.prestamo.solicitante_apellidos ?? ''}`, Icono: UserRound },
  { etiqueta: 'Número de control', valor: data.value!.prestamo.numero_control, Icono: ClipboardList },
  { etiqueta: 'Área', valor: data.value!.prestamo.area_nombre, Icono: ShieldCheck },
  { etiqueta: 'Motivo', valor: data.value!.prestamo.motivo, Icono: ClipboardList },
  { etiqueta: 'Actividad', valor: data.value!.prestamo.actividad, Icono: ClipboardList },
  { etiqueta: 'Fecha límite', valor: new Date(data.value!.prestamo.fecha_limite).toLocaleDateString('es-MX'), Icono: CalendarClock },
  { etiqueta: 'Autorizado por', valor: data.value!.prestamo.autoriza_nombre, Icono: Check },
  { etiqueta: 'Entregado por', valor: data.value!.prestamo.entrega_nombre, Icono: Check },
  { etiqueta: 'Observaciones', valor: data.value!.prestamo.observaciones, Icono: ClipboardList }
] : [])

const nombreSolicitante = computed(() => data.value
  ? [data.value.prestamo.solicitante_nombre, data.value.prestamo.solicitante_apellidos].filter(Boolean).join(' ')
  : '—')
const aceptaNombre = computed(() => data.value?.aceptaciones[0]?.identidad_solicitante ?? '—')

/* ─── Registro de devolución (por pasos) ───────────────────────────────── */
const CONDICIONES = [
  { value: 'bueno', label: 'Bueno' },
  { value: 'desgaste', label: 'Desgaste' },
  { value: 'danado', label: 'Dañado' },
  { value: 'incompleto', label: 'Incompleto' },
  { value: 'extraviado', label: 'Extraviado' },
  { value: 'revision', label: 'En revisión' }
]

interface ItemDevolucion {
  prestamo_detalle_id: number
  codigo_inventario: string
  nombre_articulo: string
  pendiente: number
  tipo_control: string
  cantidad: string
  condicion: string
  evidencia_url: string
  observaciones: string
  unidades: Array<{ unidad_id: number; codigo_individual: string; nombre_articulo: string; condicion: string }>
}

const devolucionAbierta = ref(false)
const pasoDevolucion = ref(0)
const observacionesDevolucion = ref('')
const itemsDevolucion = ref<ItemDevolucion[]>([])
const articulosNoDevolubles = ref<string[]>([])

const cambios = useCambiosSinGuardar([motivo, entregadoPor, itemsDevolucion, observacionesDevolucion], {
  mensaje: 'Hay datos sin guardar en este expediente. ¿Quieres salir y perderlos?'
})
cambios.protegerRuta()
const confirmarCierreDevolucion = () => cambios.confirmarDescartar()

async function alternarCancelacion() {
  if (cancelando.value) {
    if (await cambios.confirmarDescartar()) cancelando.value = false
    return
  }
  cancelando.value = true
  cambios.sincronizar()
}

const puedeRegistrarDevolucion = computed(() => {
  if (!data.value) return false
  return data.value.detalles.some((detalle) => detalle.pendiente > 0 && (
    detalle.tipo_control !== 'unidad'
    || data.value!.unidades.some((unidad) => unidad.detalle_id === detalle.id && unidad.estado_reserva === 'activo')
  ))
})
const pasosDevolucion = [
  { titulo: 'Cantidades', descripcion: 'Qué se recibe', Icono: Boxes },
  { titulo: 'Condición', descripcion: 'Estado de los bienes', Icono: ShieldCheck },
  { titulo: 'Confirmación', descripcion: 'Revisión final', Icono: Check }
]

async function abrirDevolucion() {
  if (!data.value) return
  if (!(await cambios.confirmarDescartar())) return
  const items: ItemDevolucion[] = []
  const omitidos: string[] = []
  for (const detalle of data.value.detalles.filter((item) => item.pendiente > 0)) {
    const unidadesActivas = data.value!.unidades.filter((unidad) =>
      unidad.detalle_id === detalle.id && unidad.estado_reserva === 'activo'
    )
    if (detalle.tipo_control === 'unidad' && !unidadesActivas.length) {
      omitidos.push(detalle.codigo_inventario)
      continue
    }
    items.push({
      prestamo_detalle_id: detalle.id,
      codigo_inventario: detalle.codigo_inventario,
      nombre_articulo: detalle.nombre_articulo,
      pendiente: detalle.pendiente,
      tipo_control: detalle.tipo_control,
      cantidad: String(detalle.tipo_control === 'unidad'
        ? Math.min(detalle.pendiente, unidadesActivas.length)
        : detalle.pendiente),
      condicion: 'bueno',
      evidencia_url: '',
      observaciones: '',
      unidades: unidadesActivas.map((unidad) => ({
        unidad_id: unidad.unidad_id,
        codigo_individual: unidad.codigo_individual,
        nombre_articulo: detalle.nombre_articulo,
        condicion: 'bueno'
      }))
    })
  }
  itemsDevolucion.value = items
  articulosNoDevolubles.value = omitidos
  observacionesDevolucion.value = ''
  pasoDevolucion.value = 0
  devolucionAbierta.value = true
  cambios.sincronizar()
}

const unidadesCondicion = computed(() => itemsDevolucion.value.flatMap((item) => item.unidades.slice(0, Number(item.cantidad))))

const devolucionValida = computed(() => itemsDevolucion.value.length > 0 && itemsDevolucion.value.every((item) => {
  const cantidad = Number(item.cantidad)
  return cantidad > 0 && cantidad <= item.pendiente
    && (item.tipo_control !== 'unidad' || item.unidades.length >= cantidad)
}))

async function registrarDevolucion() {
  if (!data.value || procesando.value || !devolucionValida.value) return
  procesando.value = true
  fallo.value = ''
  try {
    const resultado = await $fetch<{ folio: string; estado_prestamo: string }>('/api/devoluciones', {
      method: 'POST',
      credentials: 'include',
      body: {
        prestamo_id: data.value.prestamo.id,
        observaciones: observacionesDevolucion.value || null,
        items: itemsDevolucion.value.map((item) => ({
          prestamo_detalle_id: item.prestamo_detalle_id,
          cantidad: Number(item.cantidad),
          condicion: item.condicion,
          evidencia_url: item.evidencia_url || null,
          observaciones: item.observaciones || null,
          unidades: item.tipo_control === 'unidad'
            ? item.unidades.slice(0, Number(item.cantidad)).map((unidad) => ({
                unidad_id: unidad.unidad_id,
                condicion: unidad.condicion
              }))
            : undefined
        }))
      }
    })
    devolucionAbierta.value = false
    cambios.sincronizar()
    notificar(`Devolución ${resultado.folio} registrada.`, 'exito')
    await refresh()
  } catch (e) {
    fallo.value = (e as { statusMessage?: string })?.statusMessage ?? 'No se pudo registrar la devolución.'
    notificar(fallo.value, 'error')
  } finally {
    procesando.value = false
  }
}
</script>

<template>
  <div class="sigai-prestamo space-y-7">
    <section class="sigai-risen flex flex-wrap items-end justify-between gap-5">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-3">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--sigai-primary)] bg-[var(--sigai-primary-soft)] text-[var(--sigai-primary)]">
            <component :is="ClipboardList" :size="19" />
          </span>
          <div>
            <p class="sigai-kicker">Módulo 04 · Ficha de préstamo</p>
            <h1 v-if="data" class="sigai-display mt-1 text-[clamp(2.6rem,6vw,4.5rem)]">{{ data.prestamo.folio }}</h1>
            <AppSkeleton v-else class="mt-2" altura="h-12" ancho="w-72" />
          </div>
          <StatusBadge v-if="data" :estado="data.prestamo.estado" :vencido="data.prestamo.estado === 'vencido'" class="mb-1.5" />
        </div>
        <p v-if="data" class="mt-3 text-sm text-[var(--sigai-muted)]">
          Solicitado el {{ new Date(data.prestamo.fecha_solicitud).toLocaleString('es-MX') }} ·
          Límite de devolución {{ new Date(data.prestamo.fecha_limite).toLocaleDateString('es-MX') }}
        </p>
      </div>
      <div class="flex flex-wrap gap-2.5">
        <button v-if="data" type="button" class="sigai-btn sigai-btn--secondary sigai-no-imprimir" @click="imprimir()">
          <component :is="Printer" :size="16" /> Imprimir ficha
        </button>
        <NuxtLink to="/prestamos" class="sigai-btn sigai-btn--ghost sigai-no-imprimir">
          <component :is="ArrowLeft" :size="15" /> Volver al listado
        </NuxtLink>
      </div>
    </section>

    <AlertBanner v-if="error" tono="error" titulo="No se pudo cargar el préstamo" class="sigai-risen">
      <button class="mt-2 text-xs font-bold uppercase tracking-wider underline" @click="refresh()">Reintentar</button>
    </AlertBanner>
    <AlertBanner v-if="fallo" tono="error" titulo="No se pudo completar la operación" :texto="fallo" cerrable @cerrar="fallo = ''" />
    <AlertBanner v-if="mensaje" tono="exito" titulo="Operación completada" :texto="mensaje" cerrable @cerrar="mensaje = ''" />

    <div v-if="pending && !data" class="grid gap-5 lg:grid-cols-2">
      <AppSkeleton v-for="n in 4" :key="n" :lineas="4" altura="h-10" class="sigai-panel p-5" />
    </div>

    <template v-else-if="data">
      <div class="sigai-print-area space-y-7">
        <!-- Membrete institucional con espacio para logo (sólo en impresión) -->
        <header class="sigai-print-only sigai-print-membrete">
          <div class="sigai-print-logo" aria-hidden="true"><span>S</span></div>
          <div>
            <p class="sigai-print-institucion">{{ auth.nombreInstitucion.value }}</p>
            <p class="sigai-print-sistema">{{ auth.nombreSistema.value }} · Ficha de préstamo</p>
          </div>
          <div class="ml-auto text-right">
            <p class="sigai-print-folio">{{ data.prestamo.folio }}</p>
          </div>
        </header>
        <div class="sigai-no-imprimir space-y-7">

        <AppCard
          titulo="Estado y operaciones"
          kicker="Expediente activo"
          :Icono="ShieldCheck"
          acento
          class="sigai-no-imprimir"
        >
          <template #acciones>
            <StatusBadge :estado="data.prestamo.estado" :vencido="data.prestamo.estado === 'vencido'" />
          </template>
          <div v-if="auth.tienePermiso('prestamos.entregar') && data.prestamo.estado === 'autorizado'" class="mb-5 max-w-md">
            <AppSelect v-model="entregadoPor" label="Entregado por" required
              :opciones="entregables.map(u => ({ value: u.id, label: [u.nombre, u.apellidos].filter(Boolean).join(' ') }))"
              placeholder="Selecciona quién entrega" />
          </div>
          <div class="flex flex-wrap gap-2.5">
            <button
              v-if="auth.tienePermiso('prestamos.autorizar') && data.prestamo.estado === 'pendiente_autorizacion'"
              type="button" class="sigai-btn sigai-btn--primary" :disabled="procesando" @click="accion('autorizar')"
            >
              <component :is="Check" :size="16" /> Autorizar solicitud
            </button>
            <button
              v-if="auth.tienePermiso('prestamos.entregar') && data.prestamo.estado === 'autorizado'"
              type="button" class="sigai-btn sigai-btn--primary" :disabled="procesando || !entregadoPor" @click="accion('entregar')"
            >
              <component :is="Check" :size="16" /> Registrar entrega
            </button>
            <button
              v-if="auth.tienePermiso('devoluciones.registrar') && ['entregado','en_prestamo','vencido','devuelto_parcialmente','con_incidencia'].includes(data.prestamo.estado) && puedeRegistrarDevolucion"
              type="button" class="sigai-btn sigai-btn--primary" data-tutorial="devolucion-abrir" @click="abrirDevolucion"
            >
              <component :is="Undo2" :size="16" /> Registrar devolución
            </button>
            <button
              v-if="auth.tienePermiso('incidencias.registrar') && ['entregado','en_prestamo','vencido','devuelto_parcialmente'].includes(data.prestamo.estado)"
              type="button" class="sigai-btn sigai-btn--secondary"
              @click="navigateTo(`/incidencias/nuevo?prestamo=${data.prestamo.id}`)"
            >
              <component :is="ClipboardList" :size="16" /> Registrar incidencia
            </button>
            <button
              v-if="auth.tienePermiso('prestamos.autorizar') && ['pendiente_autorizacion','autorizado'].includes(data.prestamo.estado)"
              type="button" class="sigai-btn sigai-btn--danger" :disabled="procesando" @click="alternarCancelacion"
            >
              <component :is="X" :size="16" /> Cancelar solicitud
            </button>
          </div>

          <form v-if="cancelando" class="sigai-rule mt-5 grid gap-4 pt-5 md:grid-cols-[2fr_auto]" @submit.prevent="accion('cancelar')">
            <AppInput v-model="motivo" label="Motivo de cancelación" required placeholder="Describe por qué se cancela la solicitud" />
            <AppButton type="submit" variant="danger" :loading="procesando" class="self-end">Confirmar cancelación</AppButton>
          </form>
          <p v-if="data.prestamo.motivo_cancelacion" class="mt-4 rounded-xl border border-[var(--sigai-danger)] bg-[var(--sigai-danger-soft)] px-4 py-3 text-sm text-[var(--sigai-danger)]">
            <strong>Motivo de cancelación:</strong> {{ data.prestamo.motivo_cancelacion }}
          </p>
        </AppCard>

        <AppCard titulo="Información general" kicker="Datos del expediente" :Icono="UserRound">
          <dl class="grid gap-x-7 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            <div v-for="campo in campos" :key="campo.etiqueta" class="sigai-rule pt-3">
              <dt class="sigai-kicker">{{ campo.etiqueta }}</dt>
              <dd class="mt-1 text-sm font-semibold break-words">{{ campo.valor || '—' }}</dd>
            </div>
          </dl>
        </AppCard>

        <AppCard titulo="Artículos solicitados" kicker="Detalle de existencias" :Icono="Boxes">
          <div class="overflow-x-auto">
            <table class="sigai-table min-w-[720px]">
              <thead><tr><th>Código</th><th>Artículo</th><th>Control</th><th class="text-right">Solicitado</th><th class="text-right">Devuelto</th><th class="text-right">Pendiente</th><th>Estado</th></tr></thead>
              <tbody>
                <tr v-for="detalle in data.detalles" :key="detalle.id">
                  <td class="font-mono text-xs">{{ detalle.codigo_inventario }}</td>
                  <td class="font-semibold">{{ detalle.nombre_articulo }}</td>
                  <td class="text-xs capitalize">{{ detalle.tipo_control.replace(/_/g, ' ') }}</td>
                  <td class="text-right tabular-nums">{{ detalle.cantidad }}</td>
                  <td class="text-right tabular-nums">{{ detalle.cantidad_devuelta }}</td>
                  <td class="text-right font-mono font-bold tabular-nums">{{ detalle.pendiente }}</td>
                  <td><StatusBadge :estado="detalle.estado" /></td>
                </tr>
                <tr v-if="!data.detalles.length"><td colspan="7" class="py-8 text-center text-sm text-[var(--sigai-muted)]">Sin artículos registrados.</td></tr>
              </tbody>
            </table>
          </div>
        </AppCard>

        <AppCard v-if="data.unidades.length" titulo="Unidades individualizadas" kicker="Control por ejemplar" :Icono="ClipboardList">
          <div class="overflow-x-auto">
            <table class="sigai-table min-w-[760px]">
              <thead><tr><th>Cód. inventario</th><th>Código individual</th><th>Serie</th><th>Reserva</th><th>Entregada</th><th>Estado</th></tr></thead>
              <tbody>
                <tr v-for="unidad in data.unidades" :key="unidad.id">
                  <td class="font-mono text-xs">{{ unidad.codigo_inventario }}</td>
                  <td class="font-mono text-xs font-bold">{{ unidad.codigo_individual }}</td>
                  <td class="font-mono text-xs">{{ unidad.numero_serie ?? '—' }}</td>
                  <td><StatusBadge :estado="unidad.estado_reserva" /></td>
                  <td>{{ unidad.entregada ? 'Sí' : 'No' }}</td>
                  <td><StatusBadge :estado="unidad.estado_unidad" /></td>
                </tr>
              </tbody>
            </table>
          </div>
        </AppCard>

        <AppCard titulo="Aceptación de términos" kicker="Registro de aceptación" :Icono="FileSignature">
          <div v-if="data.aceptaciones.length" class="space-y-4">
            <div v-for="aceptacion in data.aceptaciones" :key="aceptacion.id" class="rounded-xl border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] p-4">
              <div>
                <p class="sigai-kicker">Aceptada por</p>
                <p class="mt-1 text-sm font-bold">{{ aceptacion.identidad_solicitante }}</p>
              </div>
              <p class="sigai-rule mt-4 pt-3 text-sm leading-relaxed">{{ aceptacion.contenido }}</p>
            </div>
          </div>
          <AlertBanner v-else titulo="Sin constancia de aceptación" texto="No se puede autorizar un préstamo sin aceptación de términos." tono="error" />
        </AppCard>

        <AppCard titulo="Movimientos vinculados" kicker="Trazabilidad de inventario" :Icono="ArrowLeft">
          <div class="overflow-x-auto">
            <table class="sigai-table min-w-[760px]">
              <thead><tr><th>Folio</th><th>Tipo</th><th class="text-right">Cantidad</th><th>Motivo</th><th>Responsable</th><th>Fecha</th></tr></thead>
              <tbody>
                <tr v-for="mov in data.movimientos" :key="mov.id">
                  <td class="font-mono text-xs">{{ mov.folio }}</td>
                  <td class="text-xs font-bold uppercase">{{ mov.tipo_movimiento.replace(/_/g, ' ') }}</td>
                  <td class="text-right tabular-nums">{{ mov.cantidad }}</td>
                  <td>{{ mov.motivo }}</td>
                  <td>{{ mov.usuario_nombre ?? '—' }}</td>
                  <td class="font-mono text-[0.68rem]">{{ new Date(mov.creado_en).toLocaleString('es-MX') }}</td>
                </tr>
                <tr v-if="!data.movimientos.length"><td colspan="6" class="py-8 text-center text-sm text-[var(--sigai-muted)]">Sin movimientos vinculados.</td></tr>
              </tbody>
            </table>
          </div>
        </AppCard>

        <AppCard v-if="data.devoluciones?.length" titulo="Devoluciones registradas" kicker="Recepciones parciales y finales" :Icono="Undo2">
          <ul class="space-y-2">
            <li v-for="dev in data.devoluciones" :key="dev.id">
              <NuxtLink :to="`/devoluciones/${dev.id}`" class="group flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] px-4 py-3 transition-all hover:-translate-y-0.5 hover:border-[var(--sigai-primary)]">
                <span class="flex items-center gap-3">
                  <span class="font-mono text-xs font-bold text-[var(--sigai-primary)]">{{ dev.folio }}</span>
                  <span class="text-xs text-[var(--sigai-muted)]">{{ new Date(dev.fecha).toLocaleString('es-MX') }} · {{ dev.unidades }} unidad(es)</span>
                </span>
                <span class="flex items-center gap-2">
                  <StatusBadge :estado="dev.estado" />
                  <component :is="ArrowRight" :size="14" class="text-[var(--sigai-faint)] transition-transform group-hover:translate-x-1" />
                </span>
              </NuxtLink>
            </li>
          </ul>
        </AppCard>

        </div>

        <!-- Documento imprimible: únicamente los términos vigentes y las firmas. -->
        <section class="sigai-print-only sigai-documento-terminos">
          <h2 class="sigai-print-titulo">Términos y condiciones</h2>
          <div v-for="aceptacion in data.aceptaciones" :key="aceptacion.id" class="sigai-documento-clausula">
            <p class="sigai-print-nota">{{ aceptacion.contenido }}</p>
          </div>
          <p v-if="!data.aceptaciones.length" class="sigai-print-nota">No hay términos registrados para este préstamo.</p>
          <div class="sigai-print-firmas">
            <div><span>Solicitante</span><strong>{{ nombreSolicitante }}</strong></div>
            <div><span>Quien acepta</span><strong>{{ aceptaNombre }}</strong></div>
          </div>
        </section>
      </div>
    </template>

    <AppModal
      :visible="devolucionAbierta"
      titulo="Registrar devolución"
      subtitulo="Recepciona bienes y verifica su condición"
      ancho="max-w-4xl"
      data-tutorial="devolucion-modal"
      :before-close="confirmarCierreDevolucion"
      @cerrar="devolucionAbierta = false"
    >
      <form novalidate @submit.prevent="registrarDevolucion">
        <AppWizard
          v-model="pasoDevolucion"
          :pasos="pasosDevolucion"
          :validos="[devolucionValida, devolucionValida, true]"
          :finalizando="procesando"
          texto-finalizar="Confirmar devolución"
        >
          <template #paso-1>
            <div class="space-y-4">
              <AlertBanner
                v-if="articulosNoDevolubles.length"
                tono="advertencia"
                titulo="Artículos omitidos"
                :texto="` Cód. inventario ${articulosNoDevolubles.join(', ')}: sin unidades activas en este préstamo. Requieren resolución de incidencia.`"
              />
              <p class="rounded-xl border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] px-3 py-2 text-xs text-[var(--sigai-muted)]">
                <strong class="text-[var(--sigai-text)]">Cómo leer los códigos:</strong>
                el <span class="font-mono">código de inventario</span> identifica el artículo en el catálogo;
                el <span class="font-mono">código individual</span> identifica cada ejemplar físico.
                Un nombre como «Verificación incidencias INX2DRQ9N» o «Equipo de cómputo 2CBYS5» es la descripción del artículo, no un folio.
              </p>
              <div v-for="(item, indice) in itemsDevolucion" :key="item.prestamo_detalle_id" class="sigai-panel p-4">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p class="font-mono text-[0.65rem] text-[var(--sigai-faint)]">Cód. inventario: {{ item.codigo_inventario }}</p>
                    <p class="text-sm font-bold">Artículo: {{ item.nombre_articulo }}</p>
                  </div>
                  <span class="sigai-badge sigai-badge--info">Pendiente: {{ item.pendiente }}</span>
                </div>
                <div class="mt-4 grid gap-4 sm:grid-cols-2">
                  <AppInput v-model="item.cantidad" :label="`Cantidad a recibir (artículo ${indice + 1})`" type="number" min="1" :max="item.pendiente" required />
                  <div v-if="item.tipo_control === 'unidad'" class="rounded-lg border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] px-3 py-2 text-xs text-[var(--sigai-muted)]">
                    Códigos de unidad (ejemplares):
                    <span class="font-mono">{{ item.unidades.map(u => u.codigo_individual).join(', ') || '—' }}</span>
                  </div>
                </div>
              </div>
              <AppEmptyState
                v-if="!itemsDevolucion.length"
                titulo="Sin artículos devolubles"
                :descripcion="articulosNoDevolubles.length
                  ? 'Los artículos pendientes no tienen unidades activas; resuelve la incidencia correspondiente.'
                  : 'Todos los artículos de este préstamo ya fueron devueltos.'"
                :Icono="Check"
              />
            </div>
          </template>

          <template #paso-2>
            <div class="space-y-4">
              <div v-for="item in itemsDevolucion" :key="item.prestamo_detalle_id" class="sigai-panel p-4">
                <p class="text-sm font-bold">Artículo: {{ item.nombre_articulo }} <span class="font-mono text-xs text-[var(--sigai-faint)]">× {{ item.cantidad }}</span></p>
                <div class="mt-4 grid gap-4 md:grid-cols-2">
                  <AppSelect v-model="item.condicion" label="Condición" required :opciones="CONDICIONES" />
                  <AppInput v-model="item.evidencia_url" label="URL de evidencia" placeholder="Enlace a la evidencia" />
                  <div class="md:col-span-2"><AppInput v-model="item.observaciones" label="Observaciones del artículo" /></div>
                </div>
              </div>
              <div v-if="unidadesCondicion.length" class="sigai-panel p-4">
                <p class="sigai-kicker">Condición por ejemplar</p>
                <div class="mt-3 space-y-3">
                  <div v-for="unidad in unidadesCondicion" :key="unidad.unidad_id" class="grid items-end gap-3 sm:grid-cols-[2fr_1fr]">
                    <p class="font-mono text-xs">{{ unidad.nombre_articulo }} · Cód. unidad: {{ unidad.codigo_individual }}</p>
                    <AppSelect v-model="unidad.condicion" label="Condición" :opciones="CONDICIONES" />
                  </div>
                </div>
              </div>
              <AppInput v-model="observacionesDevolucion" label="Observaciones generales" placeholder="Notas sobre la recepción" />
            </div>
          </template>

          <template #paso-3>
            <div class="space-y-3">
              <div v-for="item in itemsDevolucion" :key="item.prestamo_detalle_id" class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] px-4 py-3">
                <span class="text-sm font-semibold">Artículo: {{ item.nombre_articulo }} <span class="font-mono text-[0.65rem] text-[var(--sigai-muted)]">· Cód. inv. {{ item.codigo_inventario }}</span></span>
                <span class="flex flex-wrap items-center gap-2">
                  <span class="font-mono text-xs">{{ item.cantidad }} uds.</span>
                  <StatusBadge :estado="item.condicion" />
                </span>
              </div>
              <p class="rounded-xl border border-[var(--sigai-primary)] bg-[var(--sigai-primary-soft)] px-4 py-3 text-sm text-[var(--sigai-primary)]">
                Al confirmar se actualizarán las existencias y se generará el folio de devolución. El préstamo se cerrará automáticamente si no quedan pendientes.
              </p>
            </div>
          </template>
        </AppWizard>
      </form>
    </AppModal>

    <AppProgreso
      :visible="procesando"
      titulo="Registrando devolución"
      :mensajes="['Verificando existencias…', 'Generando folio de devolución…', 'Actualizando préstamo…']"
    />
  </div>
</template>
