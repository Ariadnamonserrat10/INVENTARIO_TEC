<script setup lang="ts">
import { ArrowLeft, ClipboardList, FileSignature, PackagePlus, UserRound } from '@lucide/vue'

useHead({ title: 'Nueva solicitud de préstamo · SIGAI' })
const { notificar } = useToasts()

interface Articulo {
  id: number; codigo_inventario: string; nombre_articulo: string; cantidad_disponible: number; area_id: number
}
interface Solicitante { id: number; nombre: string; apellidos: string | null; numero_control: string | null; tipo: string }
interface Apartado {
  id: number; folio: string; inventario_id: number; cantidad: number; solicitante_id: number; area_id: number
  nombre_articulo: string; codigo_inventario: string; solicitante_nombre: string
  solicitante_apellidos: string | null; numero_control: string | null
}
interface Termino { id: number; version: number; contenido: string; activo: boolean }

const auth = useAuth()
const articulos = ref<Articulo[]>([])
const solicitantes = ref<Solicitante[]>([])
const apartados = ref<Apartado[]>([])
const terminos = ref<Termino[]>([])
const error = ref('')
const enviando = ref(false)
const paso = ref(0)

const modoOrigen = ref<'directo' | 'apartado'>('directo')
const modoSolicitante = ref<'nuevo' | 'existente'>('existente')
const detalles = ref([{ inventario_id: '', cantidad: '1' }])
const hoy = new Date().toISOString().slice(0, 10)
const form = reactive({
  apartado_id: '', solicitante_id: '', motivo: '', actividad: '',
  fecha_limite: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
  observaciones: '', identidad: ''
})
const solicitante = reactive({
  tipo: 'estudiante', nombre: '', apellidos: '', telefono: '', correo: '',
  numero_control: '', carrera: '', semestre: ''
})
const acepto = ref(false)

/** Quien acepta los términos es el usuario autenticado; el nombre no se captura a mano. */
watch(() => auth.usuario.value, (usuario) => {
  if (!usuario) return
  form.identidad = [usuario.nombre, usuario.apellidos].filter(Boolean).join(' ').trim()
}, { immediate: true })

const cambios = useCambiosSinGuardar([form, solicitante, detalles, acepto, modoOrigen, modoSolicitante], {
  mensaje: 'La solicitud todavía no se guarda. ¿Quieres salir y perder los datos capturados?'
})
cambios.protegerRuta()

const pasos = computed(() => modoOrigen.value === 'directo'
  ? [
      { titulo: 'Origen', descripcion: 'Tipo de solicitud', Icono: PackagePlus },
      { titulo: 'Artículos', descripcion: 'Bienes solicitados', Icono: ClipboardList },
      { titulo: 'Solicitante', descripcion: 'Vigencia y motivo', Icono: UserRound },
      { titulo: 'Términos', descripcion: 'Aceptación', Icono: FileSignature }
    ]
  : [
      { titulo: 'Origen', descripcion: 'Apartado previo', Icono: PackagePlus },
      { titulo: 'Solicitante', descripcion: 'Vigencia y motivo', Icono: UserRound },
      { titulo: 'Términos', descripcion: 'Aceptación', Icono: FileSignature }
    ])

watch(modoOrigen, () => { paso.value = 0 })

onMounted(async () => {
  try {
    const [inv, sol, apa, ter] = await Promise.all([
      $fetch<{ items: Articulo[] }>('/api/inventario?limite=100&estado=activo', { credentials: 'include' }),
      $fetch<Solicitante[]>('/api/solicitantes?limite=100', { credentials: 'include' }),
      $fetch<{ items: Apartado[] }>('/api/apartados?estado=apartado&limite=100', { credentials: 'include' }),
      $fetch<Termino[]>('/api/terminos', { credentials: 'include' })
    ])
    articulos.value = inv.items.filter((a) => a.cantidad_disponible > 0)
    solicitantes.value = sol
    apartados.value = apa.items
    terminos.value = ter.filter((t) => t.activo)
    if (solicitantes.value.length) form.solicitante_id = String(solicitantes.value[0]!.id)
    if (articulos.value.length) detalles.value[0]!.inventario_id = String(articulos.value[0]!.id)
    cambios.sincronizar()
  } catch {
    error.value = 'No se pudieron cargar catálogos, inventario o términos. Verifica la configuración inicial.'
  }
})

const terminoActivo = computed(() => terminos.value.find((t) => t.activo) ?? null)
const apartadoSeleccionado = computed(() => apartados.value.find((a) => String(a.id) === form.apartado_id) ?? null)
const esEstudiante = computed(() => solicitante.tipo === 'estudiante')

watch(apartadoSeleccionado, (apartado) => {
  if (!apartado) return
  form.solicitante_id = String(apartado.solicitante_id)
  detalles.value = [{ inventario_id: String(apartado.inventario_id), cantidad: String(apartado.cantidad) }]
})

const datosSolicitanteValidos = computed(() => {
  if (modoSolicitante.value === 'existente') return Boolean(form.solicitante_id)
  const obligatorios = esEstudiante.value
    ? [solicitante.nombre, solicitante.apellidos, solicitante.telefono, solicitante.correo,
        solicitante.numero_control, solicitante.carrera, solicitante.semestre]
    : [solicitante.nombre]
  if (!obligatorios.every((valor) => String(valor ?? '').trim().length > 0)) return false
  return !esEstudiante.value || /^(?:C\d{8}|\d{8})$/i.test(solicitante.numero_control.trim())
})

const validos = computed(() => modoOrigen.value === 'directo'
  ? [
      true,
      detalles.value.every((detalle) => Boolean(detalle.inventario_id) && Number(detalle.cantidad) > 0),
      Boolean(form.motivo.trim()) && Boolean(form.fecha_limite) && datosSolicitanteValidos.value,
      Boolean(form.identidad.trim()) && acepto.value && Boolean(terminoActivo.value)
    ]
  : [
      Boolean(form.apartado_id),
      Boolean(form.motivo.trim()) && Boolean(form.fecha_limite),
      Boolean(form.identidad.trim()) && acepto.value && Boolean(terminoActivo.value)
    ])

function agregarDetalle() { detalles.value.push({ inventario_id: '', cantidad: '1' }) }
function quitarDetalle(indice: number) { if (detalles.value.length > 1) detalles.value.splice(indice, 1) }

async function guardar() {
  if (enviando.value || validos.value.some((valor) => !valor)) {
    error.value = 'Completa las etapas obligatorias antes de registrar la solicitud.'
    return
  }
  error.value = ''
  enviando.value = true
  try {
    const cuerpo: Record<string, unknown> = {
      motivo: form.motivo, actividad: form.actividad, fecha_limite: form.fecha_limite,
      observaciones: form.observaciones,
      detalles: detalles.value.map((d) => ({ inventario_id: Number(d.inventario_id), cantidad: Number(d.cantidad) })),
      aceptacion: { forma_aceptacion: 'click', identidad_solicitante: form.identidad }
    }
    if (modoOrigen.value === 'apartado') {
      cuerpo.apartado_id = Number(form.apartado_id)
      cuerpo.solicitante_id = Number(form.solicitante_id)
    } else if (modoSolicitante.value === 'existente') {
      cuerpo.solicitante_id = Number(form.solicitante_id)
    } else {
      cuerpo.solicitante = {
        tipo: solicitante.tipo, nombre: solicitante.nombre, apellidos: solicitante.apellidos,
        telefono: solicitante.telefono, correo: solicitante.correo,
        numero_control: esEstudiante.value ? solicitante.numero_control : null,
        carrera: esEstudiante.value ? solicitante.carrera : null,
        semestre: esEstudiante.value && solicitante.semestre ? Number(solicitante.semestre) : null
      }
    }
    const creado = await $fetch<{ id: number; folio: string }>('/api/prestamos', {
      method: 'POST', credentials: 'include', body: cuerpo
    })
    notificar(`Solicitud ${creado.folio} registrada.`, 'exito')
    cambios.sincronizar()
    await navigateTo(`/prestamos/${creado.id}`)
  } catch (e) {
    error.value = (e as { statusMessage?: string })?.statusMessage ?? 'No se pudo registrar la solicitud. Revisa disponibilidad, solicitante y términos.'
    notificar('No se pudo registrar la solicitud.', 'error')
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
          <component :is="ClipboardList" :size="20" />
        </span>
        <div>
          <p class="sigai-kicker">Módulo 04 · Control de salidas</p>
          <h1 class="sigai-display mt-1 text-[clamp(2.8rem,6vw,4.5rem)]">Nueva solicitud</h1>
        </div>
      </div>
      <NuxtLink to="/prestamos" class="sigai-btn sigai-btn--ghost"><component :is="ArrowLeft" :size="15" /> Volver al listado</NuxtLink>
    </section>

    <AlertBanner v-if="error" tono="error" titulo="Revisa la solicitud" :texto="error" cerrable @cerrar="error = ''" />

    <form novalidate data-tutorial="wizard-prestamo" @submit.prevent="guardar">
      <AppWizard v-model="paso" :pasos="pasos" :validos="validos" :finalizando="enviando" texto-finalizar="Registrar solicitud">
        <template #paso-1>
          <AppCard titulo="Origen de la solicitud" kicker="Paso 01" :Icono="pasos[0]!.Icono">
            <div class="grid gap-3 sm:grid-cols-2">
              <button type="button" class="sigai-panel sigai-panel-interactivo flex items-start gap-3 p-4 text-left" :class="modoOrigen === 'directo' ? 'border-[var(--sigai-primary)] bg-[var(--sigai-primary-soft)]' : ''" @click="modoOrigen = 'directo'">
                <component :is="PackagePlus" :size="20" class="mt-0.5 text-[var(--sigai-primary)]" />
                <span><span class="block text-sm font-bold">Inventario disponible</span><span class="mt-1 block text-xs text-[var(--sigai-muted)]">Selecciona bienes y cantidades directamente.</span></span>
              </button>
              <button type="button" class="sigai-panel sigai-panel-interactivo flex items-start gap-3 p-4 text-left" :class="modoOrigen === 'apartado' ? 'border-[var(--sigai-primary)] bg-[var(--sigai-primary-soft)]' : ''" @click="modoOrigen = 'apartado'">
                <component :is="ClipboardList" :size="20" class="mt-0.5 text-[var(--sigai-primary)]" />
                <span><span class="block text-sm font-bold">Apartado confirmado</span><span class="mt-1 block text-xs text-[var(--sigai-muted)]">Convierte una reserva vigente en préstamo.</span></span>
              </button>
            </div>
            <div v-if="modoOrigen === 'apartado'" class="mt-5">
              <AppSelect v-model="form.apartado_id" label="Apartado confirmado" required :opciones="apartados.map(a => ({ value: a.id, label: `${a.folio} · ${a.nombre_articulo} (${a.cantidad} uds.)` }))" placeholder="Selecciona un apartado confirmado" />
              <p v-if="apartadoSeleccionado" class="mt-2 text-xs text-[var(--sigai-muted)]">
                Solicitante: {{ apartadoSeleccionado.solicitante_nombre }} {{ apartadoSeleccionado.solicitante_apellidos ?? '' }} · {{ apartadoSeleccionado.numero_control ?? 'sin número de control' }}
              </p>
              <p v-else-if="!apartados.length" class="mt-2 text-xs text-[var(--sigai-warning)]">No hay apartados confirmados. Puedes solicitar el préstamo directamente desde inventario disponible.</p>
            </div>
          </AppCard>
        </template>

        <template #paso-2>
          <AppCard v-if="modoOrigen === 'directo'" titulo="Artículos solicitados" kicker="Paso 02" :Icono="pasos[1]!.Icono">
            <template #acciones>
              <button type="button" class="text-[0.7rem] font-bold uppercase tracking-wider text-[var(--sigai-primary)] hover:underline" @click="agregarDetalle">+ Agregar artículo</button>
            </template>
            <div v-for="(detalle, indice) in detalles" :key="indice" class="mb-4 grid gap-4 rounded-xl border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] p-4 md:grid-cols-[2fr_1fr_auto]">
              <AppSelect v-model="detalle.inventario_id" label="Artículo disponible" required :opciones="articulos.map(a => ({ value: a.id, label: `${a.codigo_inventario} · ${a.nombre_articulo} (${a.cantidad_disponible} uds.)` }))" />
              <AppInput v-model="detalle.cantidad" label="Cantidad" type="number" min="1" required />
              <AppButton v-if="detalles.length > 1" variant="ghost" class="self-end" @click="quitarDetalle(indice)">Quitar</AppButton>
            </div>
          </AppCard>

          <AppCard v-else titulo="Solicitante y vigencia" kicker="Paso 02" :Icono="pasos[1]!.Icono">
            <div class="grid gap-5 md:grid-cols-2">
              <AppInput v-model="form.motivo" label="Motivo del préstamo" required placeholder="Uso didáctico, actividad administrativa…" />
              <AppInput v-model="form.actividad" label="Actividad" placeholder="Materia, evento o proyecto" />
              <AppInput v-model="form.fecha_limite" label="Fecha límite *" type="date" name="fecha_limite" required :min="hoy"
                hint="Selecciona la fecha en el calendario." />
              <div class="md:col-span-2"><AppInput v-model="form.observaciones" label="Observaciones" /></div>
            </div>
          </AppCard>
        </template>

        <template #paso-3>
          <AppCard v-if="modoOrigen === 'directo'" titulo="Solicitante y vigencia" kicker="Paso 03" :Icono="pasos[2]!.Icono">
            <div class="grid gap-5 md:grid-cols-2">
              <AppInput v-model="form.motivo" label="Motivo del préstamo" required placeholder="Uso didáctico, actividad administrativa…" />
              <AppInput v-model="form.actividad" label="Actividad" placeholder="Materia, evento o proyecto" />
              <AppInput v-model="form.fecha_limite" label="Fecha límite *" type="date" name="fecha_limite" required :min="hoy"
                hint="Selecciona la fecha en el calendario." />
            </div>
            <div class="sigai-rule mt-6 pt-5">
              <div class="flex flex-wrap gap-2">
                <button type="button" class="sigai-btn" :class="modoSolicitante === 'existente' ? 'sigai-btn--primary' : 'sigai-btn--ghost'" @click="modoSolicitante = 'existente'">Solicitante registrado</button>
                <button type="button" class="sigai-btn" :class="modoSolicitante === 'nuevo' ? 'sigai-btn--primary' : 'sigai-btn--ghost'" @click="modoSolicitante = 'nuevo'">Nuevo solicitante</button>
              </div>
              <div v-if="modoSolicitante === 'existente'" class="mt-4">
                <AppSelect v-model="form.solicitante_id" label="Selecciona un solicitante" required :opciones="solicitantes.map(s => ({ value: s.id, label: `${s.nombre} ${s.apellidos ?? ''}${s.numero_control ? ` · ${s.numero_control}` : ''}` }))" />
              </div>
              <div v-else class="mt-4 grid gap-5 md:grid-cols-2">
                <AppSelect v-model="solicitante.tipo" label="Tipo de solicitante" :opciones="[{ value: 'estudiante', label: 'Estudiante' }, { value: 'personal', label: 'Personal' }, { value: 'externo', label: 'Externo' }]" />
                <AppInput v-model="solicitante.nombre" label="Nombre" name="nombre_solicitante" autocomplete="name" required />
                <AppInput v-model="solicitante.apellidos" label="Apellidos" name="apellidos_solicitante" autocomplete="family-name" :required="esEstudiante" />
                <AppInput v-model="solicitante.telefono" label="Teléfono" name="telefono_solicitante" autocomplete="tel" inputmode="tel" :required="esEstudiante" />
                <AppInput v-model="solicitante.correo" label="Correo electrónico" name="correo_solicitante" autocomplete="email" inputmode="email" :required="esEstudiante" />
                <template v-if="esEstudiante">
                  <AppInput v-model="solicitante.numero_control" label="Número de control" name="numero_control" autocomplete="off" required :maxlength="9"
                    hint="8 dígitos, o una C seguida de 8 dígitos." />
                  <AppInput v-model="solicitante.carrera" label="Carrera" name="carrera" autocomplete="off" required />
                  <AppInput v-model="solicitante.semestre" label="Semestre" type="number" min="1" max="20" required />
                </template>
              </div>
            </div>
            <div class="mt-5"><AppInput v-model="form.observaciones" label="Observaciones" /></div>
          </AppCard>

          <AppCard v-else titulo="Términos y condiciones" kicker="Paso 03" :Icono="pasos[2]!.Icono">
            <div v-if="terminoActivo" class="rounded-xl border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] p-4">
              <p class="sigai-kicker">Versión {{ terminoActivo.version }}</p>
              <p class="mt-2 text-sm leading-relaxed">{{ terminoActivo.contenido }}</p>
            </div>
            <AlertBanner v-else titulo="Sin términos activos" texto="Configura una versión activa de términos antes de solicitar préstamos." tono="error" class="mt-4" />
            <div class="mt-5 grid gap-5 md:grid-cols-2">
              <AppInput v-model="form.identidad" label="Nombre de quien acepta" name="identidad_acepta" autocomplete="name" readonly required
                hint="Se usa el nombre registrado del usuario en sesión." />
              <label class="flex items-end gap-3 pb-2 text-sm font-medium">
                <input v-model="acepto" type="checkbox" class="sigai-check">
                Acepto los términos y condiciones vigentes
              </label>
            </div>
          </AppCard>
        </template>

        <template #paso-4>
          <AppCard titulo="Términos y condiciones" kicker="Paso 04" :Icono="pasos[3]!.Icono">
            <div v-if="terminoActivo" class="rounded-xl border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] p-4">
              <p class="sigai-kicker">Versión {{ terminoActivo.version }}</p>
              <p class="mt-2 text-sm leading-relaxed">{{ terminoActivo.contenido }}</p>
            </div>
            <AlertBanner v-else titulo="Sin términos activos" texto="Configura una versión activa de términos antes de solicitar préstamos." tono="error" class="mt-4" />
            <div class="mt-5 grid gap-5 md:grid-cols-2">
              <AppInput v-model="form.identidad" label="Nombre de quien acepta" name="identidad_acepta" autocomplete="name" readonly required
                hint="Se usa el nombre registrado del usuario en sesión." />
              <label class="flex items-end gap-3 pb-2 text-sm font-medium">
                <input v-model="acepto" type="checkbox" class="sigai-check">
                Acepto los términos y condiciones vigentes
              </label>
            </div>
          </AppCard>
        </template>
      </AppWizard>
    </form>

    <AppProgreso :visible="enviando" titulo="Registrando solicitud" :mensajes="['Validando existencias…', 'Verificando términos aceptados…', 'Generando folio de préstamo…']" />
  </div>
</template>
