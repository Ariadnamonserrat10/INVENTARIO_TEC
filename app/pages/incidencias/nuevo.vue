<script setup lang="ts">
import { ArrowLeft, Check, ClipboardList, FileWarning, TriangleAlert } from '@lucide/vue'

useHead({ title: 'Reportar incidencia · SIGAI' })
const { notificar } = useToasts()
const ruta = useRoute()

interface Articulo { id: number; codigo_inventario: string; nombre_articulo: string; tipo_control: string; cantidad_disponible: number }
interface Unidad { id: number; codigo_individual: string; numero_serie: string | null; estado: string }
interface Prestamo { id: number; folio: string; estado: string }
interface Devolucion { id: number; folio: string; estado: string }

const articulos = ref<Articulo[]>([])
const unidades = ref<Unidad[]>([])
const prestamos = ref<Prestamo[]>([])
const devoluciones = ref<Devolucion[]>([])
const error = ref('')
const enviando = ref(false)
const evidencia = ref('')
const paso = ref(0)

const form = reactive({
  inventario_id: '', unidad_id: '', prestamo_id: '', devolucion_id: '',
  tipo: 'danado', gravedad: 'media', cantidad: '1', descripcion: ''
})

const cambios = useCambiosSinGuardar([form, evidencia], {
  mensaje: 'El reporte todavía no se guarda. ¿Quieres salir y perder los datos capturados?'
})
cambios.protegerRuta()

const tipos = [
  { value: 'danado', label: 'Daño' }, { value: 'extraviado', label: 'Extravío' },
  { value: 'incompleto', label: 'Incompleto' }, { value: 'mantenimiento', label: 'Mantenimiento' }, { value: 'otro', label: 'Otro' }
]
const gravedades = [
  { value: 'baja', label: 'Baja' }, { value: 'media', label: 'Media' }, { value: 'alta', label: 'Alta' }
]
const pasos = [
  { titulo: 'Bien afectado', descripcion: 'Artículo y contexto', Icono: ClipboardList },
  { titulo: 'Naturaleza', descripcion: 'Tipo y gravedad', Icono: TriangleAlert },
  { titulo: 'Confirmación', descripcion: 'Revisión final', Icono: FileWarning }
]

onMounted(async () => {
  try {
    const [inv, pre, dev] = await Promise.all([
      $fetch<{ items: Articulo[] }>('/api/inventario?limite=100&estado=activo', { credentials: 'include' }),
      $fetch<{ items: Prestamo[] }>('/api/prestamos?limite=100', { credentials: 'include' }),
      $fetch<{ items: Devolucion[] }>('/api/devoluciones?limite=100', { credentials: 'include' })
    ])
    articulos.value = inv.items
    prestamos.value = pre.items.filter((p) => ['en_prestamo', 'devuelto_parcialmente', 'vencido', 'con_incidencia'].includes(p.estado))
    devoluciones.value = dev.items
    const desdePrestamo = Number(ruta.query.prestamo)
    if (desdePrestamo > 0) form.prestamo_id = String(desdePrestamo)
    if (articulos.value.length) form.inventario_id = String(articulos.value[0]!.id)
    cambios.sincronizar()
  } catch {
    error.value = 'No se pudieron cargar el inventario o los expedientes relacionados.'
  }
})

const articulo = computed(() => articulos.value.find((a) => String(a.id) === form.inventario_id) ?? null)
const esUnidad = computed(() => articulo.value?.tipo_control === 'unidad')

const iconoConfirmacion = FileWarning
const descripcionResumen = computed(() => form.descripcion || 'Sin descripción')
const resumenIncidencia = computed(() => [
  ['Artículo', articulo.value?.nombre_articulo ?? '—'],
  ['Cantidad', `${form.cantidad} unidad(es)`],
  ['Tipo', tipos.find((t) => t.value === form.tipo)?.label ?? form.tipo],
  ['Gravedad', gravedades.find((g) => g.value === form.gravedad)?.label ?? form.gravedad]
])

const validos = computed(() => [
  Boolean(form.inventario_id) && Number(form.cantidad) > 0 && (!esUnidad.value || Boolean(form.unidad_id)),
  Boolean(form.tipo) && Boolean(form.gravedad) && Boolean(form.descripcion.trim()),
  true
])

watch(() => form.inventario_id, async (valor) => {
  form.unidad_id = ''
  unidades.value = []
  if (!valor) return
  try {
    const detalle = await $fetch<{ unidades: Unidad[] }>(`/api/inventario/${valor}`, { credentials: 'include' })
    unidades.value = detalle.unidades
    form.cantidad = '1'
  } catch {
    error.value = 'No se pudieron cargar las unidades del artículo.'
  }
}, { immediate: true })

async function guardar() {
  if (enviando.value || validos.value.some((valor) => !valor)) {
    error.value = 'Completa los campos obligatorios antes de registrar la incidencia.'
    return
  }
  error.value = ''
  enviando.value = true
  try {
    const cuerpo: Record<string, unknown> = {
      tipo: form.tipo, gravedad: form.gravedad, cantidad: Number(form.cantidad),
      inventario_id: Number(form.inventario_id), descripcion: form.descripcion,
      evidencia_url: evidencia.value || null,
      prestamo_id: form.prestamo_id ? Number(form.prestamo_id) : null,
      devolucion_id: form.devolucion_id ? Number(form.devolucion_id) : null,
      unidad_id: esUnidad.value && form.unidad_id ? Number(form.unidad_id) : null
    }
    const creado = await $fetch<{ id: number; folio: string }>('/api/incidencias', {
      method: 'POST', credentials: 'include', body: cuerpo
    })
    notificar(`Incidencia ${creado.folio} registrada.`, 'exito')
    cambios.sincronizar()
    await navigateTo(`/incidencias/${creado.id}`)
  } catch (e) {
    error.value = (e as { statusMessage?: string })?.statusMessage ?? 'No se pudo registrar la incidencia.'
    notificar('No se pudo registrar la incidencia.', 'error')
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <section class="sigai-risen flex flex-wrap items-end justify-between gap-5">
      <div class="flex items-center gap-3">
        <span class="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--sigai-warning)] bg-[var(--sigai-warning-soft)] text-[var(--sigai-warning)]">
          <component :is="TriangleAlert" :size="20" />
        </span>
        <div>
          <p class="sigai-kicker">Módulo 06 · Reporte de novedades</p>
          <h1 class="sigai-display mt-1 text-[clamp(2.8rem,6vw,4.5rem)]">Reportar incidencia</h1>
        </div>
      </div>
      <NuxtLink to="/incidencias" class="sigai-btn sigai-btn--ghost"><component :is="ArrowLeft" :size="15" /> Volver al listado</NuxtLink>
    </section>

    <AlertBanner v-if="error" tono="error" titulo="Revisa el reporte" :texto="error" cerrable @cerrar="error = ''" />

    <form novalidate data-tutorial="wizard-incidencia" @submit.prevent="guardar">
      <AppWizard v-model="paso" :pasos="pasos" :validos="validos" :finalizando="enviando" texto-finalizar="Registrar incidencia">
        <template #paso-1>
          <AppCard titulo="Bien afectado" kicker="Paso 01" :Icono="pasos[0]!.Icono">
            <div class="grid gap-5 md:grid-cols-2">
              <AppSelect v-model="form.inventario_id" label="Artículo" required :opciones="articulos.map(a => ({ value: a.id, label: `${a.codigo_inventario} · ${a.nombre_articulo}` }))" />
              <AppInput v-model="form.cantidad" label="Cantidad afectada" type="number" min="1" required :hint="esUnidad ? 'Una unidad individualizada por reporte' : ''" />
              <AppSelect v-if="esUnidad" v-model="form.unidad_id" label="Unidad individualizada" required :opciones="unidades.map(u => ({ value: u.id, label: `${u.codigo_individual}${u.numero_serie ? ` · ${u.numero_serie}` : ''} (${u.estado})` }))" placeholder="Selecciona la unidad afectada" />
              <AppSelect v-model="form.prestamo_id" label="Préstamo relacionado" :opciones="prestamos.map(p => ({ value: p.id, label: `${p.folio} · ${p.estado.replace(/_/g, ' ')}` }))" placeholder="Sin préstamo asociado" />
              <AppSelect v-model="form.devolucion_id" label="Devolución relacionada" :opciones="devoluciones.map(d => ({ value: d.id, label: d.folio }))" placeholder="Sin devolución asociada" />
            </div>
            <div class="mt-5 flex items-center gap-2 rounded-xl border border-[var(--sigai-primary)] bg-[var(--sigai-primary-soft)] px-4 py-3 text-xs text-[var(--sigai-primary)]">
              <component :is="Check" :size="16" /> El bien no se elimina: la resolución puede enviarlo a dañados, extraviados o mantenimiento.
            </div>
          </AppCard>
        </template>

        <template #paso-2>
          <AppCard titulo="Naturaleza de la incidencia" kicker="Paso 02" :Icono="pasos[1]!.Icono">
            <div class="grid gap-5 md:grid-cols-2">
              <AppSelect v-model="form.tipo" label="Tipo" required :opciones="tipos" />
              <AppSelect v-model="form.gravedad" label="Gravedad" required :opciones="gravedades" />
              <div class="md:col-span-2"><AppInput v-model="form.descripcion" label="Descripción" required placeholder="Describe qué ocurrió y cómo se detectó" /></div>
              <AppInput v-model="evidencia" label="Evidencia (URL)" placeholder="https://…" />
            </div>
          </AppCard>
        </template>

        <template #paso-3>
          <AppCard titulo="Confirmación del reporte" kicker="Paso 03" :Icono="iconoConfirmacion">
            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div v-for="dato in resumenIncidencia" :key="String(dato[0])">
                <p class="sigai-kicker">{{ dato[0] }}</p>
                <p class="mt-1 truncate text-sm font-semibold">{{ dato[1] }}</p>
              </div>
            </div>
            <p class="mt-5 rounded-xl border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] p-4 text-sm leading-relaxed">{{ descripcionResumen }}</p>
          </AppCard>
        </template>
      </AppWizard>
    </form>

    <AppProgreso :visible="enviando" titulo="Registrando incidencia" :mensajes="['Validando bien afectado…', 'Registrando novedad…', 'Generando folio…']" />
  </div>
</template>
