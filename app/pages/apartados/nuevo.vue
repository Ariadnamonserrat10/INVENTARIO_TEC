<script setup lang="ts">
import { ArrowLeft, CalendarClock, Check, ClipboardCheck, PackagePlus, UserRound } from '@lucide/vue'

useHead({ title: 'Nuevo apartado · SIGAI' })
const { notificar } = useToasts()

interface Articulo {
  id: number
  codigo_inventario: string
  nombre_articulo: string
  cantidad_disponible: number
  area_id: number
}
interface Area { id: number; nombre: string }
interface Solicitante { id: number; nombre: string; apellidos: string | null; numero_control: string | null; tipo: string }

const articulos = ref<Articulo[]>([])
const areas = ref<Area[]>([])
const solicitantes = ref<Solicitante[]>([])
const error = ref('')
const enviando = ref(false)
const paso = ref(0)

const modoSolicitante = ref<'nuevo' | 'existente'>('nuevo')
const form = reactive({
  inventario_id: '', cantidad: '1',
  fecha_limite: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
  area_id: '', observaciones: '', solicitante_id: ''
})
const solicitante = reactive({
  tipo: 'estudiante', nombre: '', apellidos: '', telefono: '', correo: '',
  numero_control: '', carrera: '', semestre: '', area_id: ''
})

const cambios = useCambiosSinGuardar([form, solicitante, modoSolicitante], {
  mensaje: 'El apartado todavía no se guarda. ¿Quieres salir y perder los datos capturados?'
})
cambios.protegerRuta()

const pasos = [
  { titulo: 'Bien y vigencia', descripcion: 'Reserva y fechas', Icono: CalendarClock },
  { titulo: 'Solicitante', descripcion: 'Quién recibe', Icono: UserRound },
  { titulo: 'Confirmación', descripcion: 'Revisión final', Icono: ClipboardCheck }
]

onMounted(async () => {
  try {
    const [inv, cat, sol] = await Promise.all([
      $fetch<{ items: Articulo[] }>('/api/inventario?limite=100&estado=activo', { credentials: 'include' }),
      $fetch<{ areas: Area[] }>('/api/catalogos', { credentials: 'include' }),
      $fetch<Solicitante[]>('/api/solicitantes?limite=100', { credentials: 'include' })
    ])
    articulos.value = inv.items.filter((a) => a.cantidad_disponible > 0)
    areas.value = cat.areas
    solicitantes.value = sol
  } catch {
    error.value = 'No se pudieron cargar los datos necesarios. Verifica que exista inventario disponible y catálogos configurados.'
  }
})

const articuloSeleccionado = computed(() => articulos.value.find((a) => String(a.id) === form.inventario_id) ?? null)
const esEstudiante = computed(() => solicitante.tipo === 'estudiante')

const datosSolicitanteValidos = computed(() => {
  if (modoSolicitante.value === 'existente') return Boolean(form.solicitante_id)
  const obligatorios = esEstudiante.value
    ? [solicitante.nombre, solicitante.apellidos, solicitante.telefono, solicitante.correo,
        solicitante.numero_control, solicitante.carrera, solicitante.semestre]
    : [solicitante.nombre]
  return obligatorios.every((valor) => String(valor ?? '').trim().length > 0)
    && (!esEstudiante.value || /^(?:C\d{8}|\d{8})$/i.test(solicitante.numero_control.trim()))
})

const validos = computed(() => [
  Boolean(form.inventario_id) && Number(form.cantidad) > 0 && Boolean(form.fecha_limite)
    && Number(form.cantidad) <= Number(articuloSeleccionado.value?.cantidad_disponible ?? 0),
  datosSolicitanteValidos.value,
  true
])

watch(articuloSeleccionado, (articulo) => {
  if (articulo && !form.area_id) form.area_id = String(articulo.area_id)
})

async function guardar() {
  if (enviando.value || validos.value.some((valor) => !valor)) {
    error.value = 'Completa los campos obligatorios y verifica la disponibilidad antes de continuar.'
    return
  }
  error.value = ''
  enviando.value = true
  try {
    const cuerpo: Record<string, unknown> = {
      inventario_id: Number(form.inventario_id),
      cantidad: Number(form.cantidad),
      fecha_limite: form.fecha_limite,
      area_id: form.area_id ? Number(form.area_id) : null,
      observaciones: form.observaciones
    }
    if (modoSolicitante.value === 'existente') {
      cuerpo.solicitante_id = Number(form.solicitante_id)
    } else {
      cuerpo.solicitante = {
        tipo: solicitante.tipo,
        nombre: solicitante.nombre,
        apellidos: solicitante.apellidos,
        telefono: solicitante.telefono,
        correo: solicitante.correo,
        numero_control: esEstudiante.value ? solicitante.numero_control : null,
        carrera: esEstudiante.value ? solicitante.carrera : null,
        semestre: esEstudiante.value && solicitante.semestre ? Number(solicitante.semestre) : null,
        area_id: solicitante.area_id ? Number(solicitante.area_id) : null
      }
    }
    const creado = await $fetch<{ id: number; folio: string }>('/api/apartados', {
      method: 'POST', credentials: 'include', body: cuerpo
    })
    notificar(`Apartado ${creado.folio} registrado.`, 'exito')
    cambios.sincronizar()
    await navigateTo(`/apartados/${creado.id}`)
  } catch {
    error.value = 'No se pudo registrar el apartado. Revisa la disponibilidad, la fecha límite y los datos del solicitante.'
    notificar('No se pudo registrar el apartado.', 'error')
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <section class="sigai-risen flex flex-wrap items-end justify-between gap-5">
      <div class="flex items-center gap-3">
        <span class="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--sigai-primary)] bg-[var(--sigai-primary-soft)] text-[var(--sigai-primary)]">
          <component :is="PackagePlus" :size="20" />
        </span>
        <div>
          <p class="sigai-kicker">Módulo 03 · Reserva de existencias</p>
          <h1 class="sigai-display mt-1 text-[clamp(2.8rem,6vw,4.5rem)]">Nuevo apartado</h1>
        </div>
      </div>
      <NuxtLink to="/apartados" class="sigai-btn sigai-btn--ghost"><component :is="ArrowLeft" :size="15" /> Volver al listado</NuxtLink>
    </section>

    <AlertBanner v-if="error" tono="error" titulo="Revisa el formulario" :texto="error" cerrable @cerrar="error = ''" />
    <AlertBanner v-if="!articulos.length" titulo="Sin artículos disponibles" texto="Registra inventario con existencias antes de crear un apartado." tono="advertencia" />

    <form novalidate data-tutorial="wizard-apartado" @submit.prevent="guardar">
      <AppWizard v-model="paso" :pasos="pasos" :validos="validos" :finalizando="enviando" texto-finalizar="Reservar bienes">
        <template #paso-1>
          <AppCard titulo="Bien y vigencia" kicker="Paso 01" :Icono="pasos[0]!.Icono">
            <div class="grid gap-5 md:grid-cols-2">
              <AppSelect v-model="form.inventario_id" label="Artículo disponible" required :opciones="articulos.map(a => ({ value: a.id, label: `${a.codigo_inventario} · ${a.nombre_articulo} (${a.cantidad_disponible} uds.)` }))" />
              <AppInput v-model="form.cantidad" label="Cantidad a apartar" type="number" min="1" required />
              <AppInput v-model="form.fecha_limite" label="Fecha límite" type="date" required />
              <AppSelect v-model="form.area_id" label="Área responsable" :opciones="areas.map(a => ({ value: a.id, label: a.nombre }))" placeholder="Usar área del artículo" />
              <div class="md:col-span-2"><AppInput v-model="form.observaciones" label="Observaciones" /></div>
            </div>
            <div v-if="articuloSeleccionado" class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--sigai-primary)] bg-[var(--sigai-primary-soft)] px-4 py-3">
              <p class="text-sm text-[var(--sigai-primary)]">
                Disponibilidad actual: <strong class="font-mono">{{ articuloSeleccionado.cantidad_disponible }}</strong> unidad(es). La reserva se descuenta al guardar.
              </p>
              <span v-if="Number(form.cantidad) > articuloSeleccionado.cantidad_disponible" class="sigai-badge sigai-badge--danger">Cantidad excedida</span>
            </div>
          </AppCard>
        </template>

        <template #paso-2>
          <AppCard titulo="Solicitante" kicker="Paso 02" :Icono="pasos[1]!.Icono">
            <template #acciones>
              <div class="flex gap-1 rounded-lg border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] p-1">
                <button type="button" class="rounded-md px-3 py-1.5 text-[0.68rem] font-bold uppercase tracking-wider transition-colors" :class="modoSolicitante === 'nuevo' ? 'bg-[var(--sigai-primary)] text-[var(--sigai-primary-text)]' : 'text-[var(--sigai-muted)]'" @click="modoSolicitante = 'nuevo'">Nuevo</button>
                <button type="button" class="rounded-md px-3 py-1.5 text-[0.68rem] font-bold uppercase tracking-wider transition-colors" :class="modoSolicitante === 'existente' ? 'bg-[var(--sigai-primary)] text-[var(--sigai-primary-text)]' : 'text-[var(--sigai-muted)]'" @click="modoSolicitante = 'existente'">Registrado</button>
              </div>
            </template>
            <div v-if="modoSolicitante === 'existente'">
              <AppSelect v-model="form.solicitante_id" label="Selecciona un solicitante" required :opciones="solicitantes.map(s => ({ value: s.id, label: `${s.nombre} ${s.apellidos ?? ''}${s.numero_control ? ` · ${s.numero_control}` : ''}` }))" />
            </div>
            <div v-else class="grid gap-5 md:grid-cols-2">
              <AppSelect v-model="solicitante.tipo" label="Tipo de solicitante" :opciones="[{ value: 'estudiante', label: 'Estudiante' }, { value: 'personal', label: 'Personal' }, { value: 'externo', label: 'Externo' }]" />
              <AppInput v-model="solicitante.nombre" label="Nombre" name="nombre_solicitante" autocomplete="name" required />
              <AppInput v-model="solicitante.apellidos" label="Apellidos" name="apellidos_solicitante" autocomplete="family-name" :required="esEstudiante" />
              <AppInput v-model="solicitante.telefono" label="Teléfono" name="telefono_solicitante" autocomplete="tel" inputmode="tel" :required="esEstudiante" />
              <AppInput v-model="solicitante.correo" label="Correo electrónico" name="correo_solicitante" autocomplete="email" inputmode="email" placeholder="nombre@correo.com" :required="esEstudiante" />
              <template v-if="esEstudiante">
                <AppInput v-model="solicitante.numero_control" label="Número de control" name="numero_control" autocomplete="off" required :maxlength="9"
                  hint="8 dígitos, o una C seguida de 8 dígitos." />
                <AppInput v-model="solicitante.carrera" label="Carrera" name="carrera" autocomplete="off" required />
                <AppInput v-model="solicitante.semestre" label="Semestre" type="number" min="1" max="20" required />
              </template>
            </div>
          </AppCard>
        </template>

        <template #paso-3>
          <AppCard titulo="Confirmación de la reserva" kicker="Paso 03" :Icono="pasos[2]!.Icono">
            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div v-for="dato in [
                ['Artículo', articuloSeleccionado?.nombre_articulo ?? '—'],
                ['Cantidad', `${form.cantidad} unidad(es)`],
                ['Fecha límite', form.fecha_limite],
                ['Solicitante', modoSolicitante === 'existente' ? solicitantes.find(s => String(s.id) === form.solicitante_id)?.nombre ?? '—' : solicitante.nombre]
              ]" :key="String(dato[0])">
                <p class="sigai-kicker">{{ dato[0] }}</p>
                <p class="mt-1 truncate text-sm font-semibold">{{ dato[1] }}</p>
              </div>
            </div>
            <div class="mt-6 flex items-center gap-2 rounded-xl border border-[var(--sigai-success)] bg-[var(--sigai-success-soft)] px-4 py-3 text-sm text-[var(--sigai-success)]">
              <component :is="Check" :size="17" /> Al confirmar se descontarán las unidades apartadas del inventario disponible.
            </div>
          </AppCard>
        </template>
      </AppWizard>
    </form>

    <AppProgreso :visible="enviando" titulo="Registrando apartado" :mensajes="['Verificando disponibilidad…', 'Reservando existencias…', 'Generando folio…']" />
  </div>
</template>
