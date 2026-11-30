<script setup lang="ts">
import { Printer } from '@lucide/vue'

useHead({ title: 'Detalle de artículo · SIGAI' })
const auth = useAuth()
const ruta = useRoute()
const { imprimir } = useImpresion()

interface Detalle {
  articulo: Record<string, unknown> & {
    id: number; codigo_inventario: string; nombre_articulo: string; estado: string
    categoria_nombre: string | null; area_nombre: string | null; ubicacion_especifica: string | null
    cantidad_total: number; cantidad_disponible: number; cantidad_apartada: number
    cantidad_prestada: number; cantidad_danada: number; cantidad_extraviada: number
    cantidad_mantenimiento: number; cantidad_baja: number; tipo_control: string
  }
  unidades: Array<{ id: number; codigo_individual: string; numero_serie: string | null; estado: string }>
  movimientos: Array<{ id: number; folio: string; tipo_movimiento: string; cantidad: number; motivo: string; creado_en: string; usuario_nombre: string | null }>
}

const id = computed(() => Number(ruta.params.id))
const { data, pending, error, refresh } = await useAsyncData<Detalle>(`articulo-${id.value}`, () =>
  $fetch<Detalle>(`/api/inventario/${id.value}`, { credentials: 'include' })
)

const areas = ref<Array<{ id: number; nombre: string }>>([])
onMounted(async () => {
  try {
    const c = await $fetch<{ areas: Array<{ id: number; nombre: string }> }>('/api/catalogos', { credentials: 'include' })
    areas.value = c.areas
  } catch { /* Sin áreas no se puede transferir. */ }
})

const accion = ref<'entrada' | 'ajuste' | 'transferencia' | null>(null)
const mensaje = ref('')
const fallo = ref('')
const procesando = ref(false)
const entrada = reactive({ cantidad: '1', motivo: '', observaciones: '' })
const ajuste = reactive({ delta: '1', motivo: '', observaciones: '' })
const transferencia = reactive({ area_destino_id: '', cantidad: '1', motivo: '', observaciones: '' })
const editando = ref(false)
const edicion = reactive({ nombre_articulo: '', descripcion: '', marca: '', modelo: '', numero_serie: '', responsable_resguardo: '', observaciones: '' })

const cambios = useCambiosSinGuardar([edicion, entrada, ajuste, transferencia], {
  mensaje: 'Hay datos sin guardar en esta ficha. ¿Quieres salir y perderlos?'
})
cambios.protegerRuta()

async function cambiarAccion(nueva: 'entrada' | 'ajuste' | 'transferencia') {
  if (!(await cambios.confirmarDescartar())) return
  accion.value = accion.value === nueva ? null : nueva
  if (accion.value) cambios.sincronizar()
}

async function cancelarMovimiento() {
  if (await cambios.confirmarDescartar()) accion.value = null
}

async function ejecutarMovimiento() {
  if (!accion.value) return
  if (accion.value === 'ajuste' && Number(ajuste.delta) < 0) {
    const { pedir } = useConfirmacion()
    const acepta = await pedir({
      titulo: 'Baja de existencias',
      mensaje: `Se darán de baja ${Math.abs(Number(ajuste.delta))} unidad(es). Esta operación queda en la auditoría y no se puede deshacer. ¿Continuar?`,
      aceptar: 'Registrar baja',
      tono: 'danger'
    })
    if (!acepta) return
  }
  fallo.value = ''
  mensaje.value = ''
  procesando.value = true
  try {
    const cuerpo = accion.value === 'entrada'
      ? { cantidad: Number(entrada.cantidad), motivo: entrada.motivo, observaciones: entrada.observaciones }
      : accion.value === 'ajuste'
        ? { delta: Number(ajuste.delta), motivo: ajuste.motivo, observaciones: ajuste.observaciones }
        : { area_destino_id: Number(transferencia.area_destino_id), cantidad: Number(transferencia.cantidad), motivo: transferencia.motivo, observaciones: transferencia.observaciones }
    const r = await $fetch<{ folio: string }>(`/api/inventario/${id.value}/${accion.value === 'entrada' ? 'entradas' : accion.value === 'ajuste' ? 'ajustes' : 'transferencias'}`, {
      method: 'POST', credentials: 'include', body: cuerpo
    })
    mensaje.value = `Operación registrada con folio ${r.folio}.`
    accion.value = null
    cambios.sincronizar()
    await refresh()
  } catch (e) {
    fallo.value = 'No se pudo registrar la operación. Verifica las cantidades y el motivo.'
  } finally {
    procesando.value = false
  }
}

function abrirEdicion() {
  const a = data.value?.articulo
  if (!a) return
  edicion.nombre_articulo = String(a.nombre_articulo ?? '')
  edicion.descripcion = String(a.descripcion ?? '')
  edicion.marca = String(a.marca ?? '')
  edicion.modelo = String(a.modelo ?? '')
  edicion.numero_serie = String(a.numero_serie ?? '')
  edicion.responsable_resguardo = String(a.responsable_resguardo ?? '')
  edicion.observaciones = String(a.observaciones ?? '')
  editando.value = true
  cambios.sincronizar()
}

async function cancelarEdicion() {
  if (await cambios.confirmarDescartar()) editando.value = false
}
async function guardarEdicion() {
  fallo.value = ''
  mensaje.value = ''
  procesando.value = true
  try {
    await $fetch(`/api/inventario/${id.value}`, { method: 'PATCH', credentials: 'include', body: { ...edicion } })
    mensaje.value = 'Datos actualizados y auditados.'
    editando.value = false
    cambios.sincronizar()
    await refresh()
  } catch {
    fallo.value = 'No se pudo actualizar el artículo.'
  } finally {
    procesando.value = false
  }
}

function etiquetaMovimiento(tipo: string) {
  return tipo.replace(/_/g, ' ').toUpperCase()
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-ink)] pb-6">
      <div>
        <p class="sigai-kicker">Módulo 02 · Ficha de artículo</p>
        <h1 v-if="data" class="sigai-display mt-3 text-[clamp(2.4rem,5vw,4.5rem)]">{{ data.articulo.codigo_inventario }}</h1>
        <AppSkeleton v-else class="mt-4" altura="h-12" ancho="w-72" />
      </div>
      <div class="flex flex-wrap gap-2">
        <AppButton v-if="data" variant="secondary" class="sigai-no-imprimir" @click="imprimir">
          <component :is="Printer" :size="16" /> Imprimir ficha
        </AppButton>
        <NuxtLink to="/inventario" class="sigai-btn sigai-btn--ghost sigai-no-imprimir">Volver al listado</NuxtLink>
      </div>
    </div>

    <!-- Documento formal: sólo se ve al imprimir. -->
    <section v-if="data" class="sigai-print-only sigai-print-area sigai-print-articulo">
      <header class="sigai-print-membrete">
        <div class="sigai-print-logo" aria-hidden="true"><span>S</span></div>
        <div>
          <p class="sigai-print-institucion">{{ auth.nombreInstitucion.value }}</p>
          <p class="sigai-print-sistema">{{ auth.nombreSistema.value }} · Ficha técnica de inventario</p>
        </div>
        <div class="ml-auto text-right">
          <p class="sigai-print-folio">{{ data.articulo.codigo_inventario }}</p>
        </div>
      </header>

      <h2 class="sigai-print-titulo">Constancia de registro de bien institucional</h2>
      <table class="sigai-print-tabla">
        <tbody>
          <tr><th>Artículo</th><td>{{ data.articulo.nombre_articulo }}</td><th>Estado</th><td>{{ data.articulo.estado }}</td></tr>
          <tr><th>Categoría</th><td>{{ data.articulo.categoria_nombre ?? '—' }}</td><th>Área</th><td>{{ data.articulo.area_nombre ?? '—' }}</td></tr>
          <tr><th>Tipo de control</th><td>{{ data.articulo.tipo_control === 'unidad' ? 'Individual' : 'Por existencia' }}</td><th>Ubicación</th><td>{{ String(data.articulo.ubicacion_especifica ?? '—') }}</td></tr>
          <tr><th>Condición de ingreso</th><td>{{ String(data.articulo.origen_bien ?? 'compra').replace(/_/g, ' ') }}</td><th>Detalle del origen</th><td>{{ String(data.articulo.origen_detalle ?? '—') }}</td></tr>
          <tr><th>Marca / Modelo</th><td>{{ [data.articulo.marca, data.articulo.modelo].filter(Boolean).join(' / ') || '—' }}</td><th>Número de serie</th><td>{{ String(data.articulo.numero_serie ?? '—') }}</td></tr>
          <tr><th>Existencias</th><td>{{ data.articulo.cantidad_total }}</td><th>Disponibles</th><td>{{ data.articulo.cantidad_disponible }}</td></tr>
        </tbody>
      </table>

      <div v-if="data.unidades.length" class="mt-5">
        <h3 class="sigai-print-subtitulo">Códigos individuales</h3>
        <table class="sigai-print-tabla">
          <thead><tr><th>Código individual</th><th>Número de serie</th><th>Estado</th></tr></thead>
          <tbody>
            <tr v-for="unidad in data.unidades" :key="unidad.id">
              <td class="font-mono">{{ unidad.codigo_individual }}</td>
              <td>{{ unidad.numero_serie ?? '—' }}</td>
              <td>{{ unidad.estado }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p class="sigai-print-nota">
        El código de inventario identifica el artículo en el catálogo; el código individual identifica cada ejemplar físico.
        Cualquier modificación posterior queda registrada en la auditoría del sistema.
      </p>

      <div class="sigai-print-firmas">
        <div><span>Registró</span><strong>Responsable de inventario</strong></div>
        <div><span>Verificó</span><strong>________________________</strong></div>
        <div><span>Responsable del área</span><strong>________________________</strong></div>
      </div>
    </section>

    <AlertBanner v-if="error" tono="error" titulo="No se pudo cargar la ficha" class="mt-7" />
    <AlertBanner v-if="fallo" tono="error" titulo="Error" :texto="fallo" class="mt-7" />
    <AlertBanner v-if="mensaje" tono="exito" titulo="Operación completada" :texto="mensaje" class="mt-7" />

    <div v-if="pending" class="sigai-panel mt-7 h-64 p-5"><AppSkeleton :lineas="4" altura="h-9" /></div>

    <template v-else-if="data">
      <section class="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatBlock etiqueta="Existencias" :valor="data.articulo.cantidad_total" />
        <StatBlock etiqueta="Disponibles" :valor="data.articulo.cantidad_disponible" tono="vigente" />
        <StatBlock etiqueta="Apartadas" :valor="data.articulo.cantidad_apartada" />
        <StatBlock etiqueta="Prestadas" :valor="data.articulo.cantidad_prestada" />
        <StatBlock etiqueta="Dañadas" :valor="data.articulo.cantidad_danada" />
        <StatBlock etiqueta="Extraviadas" :valor="data.articulo.cantidad_extraviada" />
        <StatBlock etiqueta="Mantenimiento" :valor="data.articulo.cantidad_mantenimiento" tono="alerta" />
        <StatBlock etiqueta="Bajas" :valor="data.articulo.cantidad_baja" />
      </section>

      <section class="sigai-panel mt-8 p-6">
        <div class="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-ink)] pb-4">
          <div class="flex items-start gap-4">
            <img
              v-if="data.articulo.imagen_url"
              :src="String(data.articulo.imagen_url)"
              :alt="`Imagen de ${data.articulo.nombre_articulo}`"
              class="h-20 w-20 shrink-0 rounded-xl border border-[var(--sigai-border)] object-cover"
            >
            <div>
              <p class="sigai-kicker">Ficha completa</p>
              <h2 class="mt-2 text-2xl font-bold">{{ data.articulo.nombre_articulo }}</h2>
            </div>
          </div>
          <AppButton v-if="auth.tienePermiso('inventario.editar')" variant="secondary" @click="abrirEdicion">
            Editar datos
          </AppButton>
        </div>

        <p class="sigai-no-imprimir mt-4 rounded-xl border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] px-4 py-3 text-xs leading-relaxed text-[var(--sigai-muted)]">
          <strong class="text-[var(--sigai-text)]">Cómo leer los códigos:</strong>
          <span class="font-mono">NU2DRQ9N</span>, <span class="font-mono">INU2DRQ9N</span> o <span class="font-mono">INX2DRQ9N</span> son códigos de inventario;
          <span class="font-mono">INU2DRQ9N-01</span> identifica un ejemplar físico.
          Un texto como «Equipo de cómputo 2CBYS5» es la descripción del artículo o la categoría, no un folio.
        </p>

        <form v-if="editando" class="mt-5 grid gap-5 md:grid-cols-2" @submit.prevent="guardarEdicion">
          <AppInput v-model="edicion.nombre_articulo" label="Nombre" required />
          <AppInput v-model="edicion.marca" label="Marca" />
          <AppInput v-model="edicion.modelo" label="Modelo" />
          <AppInput v-model="edicion.numero_serie" label="Número de serie" />
          <AppInput v-model="edicion.responsable_resguardo" label="Responsable de resguardo" />
          <AppInput v-model="edicion.descripcion" label="Descripción" />
          <div class="md:col-span-2"><AppInput v-model="edicion.observaciones" label="Observaciones" /></div>
          <div class="flex gap-3 md:col-span-2">
            <AppButton type="submit" :loading="procesando">Guardar cambios</AppButton>
            <AppButton variant="ghost" @click="cancelarEdicion">Cancelar</AppButton>
          </div>
        </form>

        <dl v-else class="mt-5 grid gap-x-8 gap-y-4 md:grid-cols-3">
          <div v-for="campo in [
            ['Categoría', data.articulo.categoria_nombre],
            ['Área', data.articulo.area_nombre],
            ['Ubicación', data.articulo.ubicacion_especifica],
            ['Tipo de control', data.articulo.tipo_control === 'unidad' ? 'Individual' : 'Por existencia'],
            ['Marca', data.articulo.marca],
            ['Modelo', data.articulo.modelo],
            ['Número de serie', data.articulo.numero_serie],
            ['Responsable', data.articulo.responsable_resguardo],
            ['Condición de ingreso', String(data.articulo.origen_bien ?? 'compra').replace(/_/g, ' ')],
            ['Detalle del origen', data.articulo.origen_detalle],
            ['Estado', data.articulo.estado]
          ]" :key="String(campo[0])" class="border-t border-[var(--color-line)] pt-3">
            <dt class="sigai-kicker">{{ campo[0] }}</dt>
            <dd class="mt-1 text-sm font-semibold">{{ String(campo[1] ?? '') || '—' }}</dd>
          </div>
        </dl>
      </section>

      <section v-if="auth.tienePermiso('inventario.movimientos')" class="sigai-panel mt-8 p-6">
        <p class="sigai-kicker">Operaciones de inventario</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <AppButton variant="secondary" @click="cambiarAccion('entrada')">Registrar entrada</AppButton>
          <AppButton variant="secondary" @click="cambiarAccion('ajuste')">Registrar ajuste</AppButton>
          <AppButton variant="secondary" @click="cambiarAccion('transferencia')">Transferir</AppButton>
        </div>

        <form v-if="accion" class="mt-6 grid gap-5 border-t border-[var(--color-line)] pt-6 md:grid-cols-3" @submit.prevent="ejecutarMovimiento">
          <template v-if="accion === 'entrada'">
            <AppInput v-model="entrada.cantidad" label="Cantidad" type="number" min="1" required />
            <AppInput v-model="entrada.motivo" label="Motivo" required />
            <AppInput v-model="entrada.observaciones" label="Observaciones" />
          </template>
          <template v-else-if="accion === 'ajuste'">
            <AppInput v-model="ajuste.delta" label="Ajuste (+/-)" type="number" required hint="Negativo para dar de baja existencias." />
            <AppInput v-model="ajuste.motivo" label="Motivo" required />
            <AppInput v-model="ajuste.observaciones" label="Observaciones" />
          </template>
          <template v-else>
            <AppSelect v-model="transferencia.area_destino_id" label="Área destino" required :opciones="areas.map(a=>({value:a.id,label:a.nombre}))" />
            <AppInput v-model="transferencia.cantidad" label="Cantidad" type="number" min="1" required />
            <AppInput v-model="transferencia.motivo" label="Motivo" required />
            <div class="md:col-span-3"><AppInput v-model="transferencia.observaciones" label="Observaciones" /></div>
          </template>
          <div class="md:col-span-3 flex gap-3">
            <AppButton type="submit" :loading="procesando">Confirmar operación</AppButton>
            <AppButton variant="ghost" @click="cancelarMovimiento">Cancelar</AppButton>
          </div>
        </form>
      </section>

      <section v-if="data.unidades.length" class="sigai-panel mt-8 overflow-x-auto">
        <div class="p-6 pb-3"><p class="sigai-kicker">Unidades individualizadas</p></div>
        <table class="sigai-table">
          <thead><tr><th>Código individual</th><th>Serie</th><th>Estado</th></tr></thead>
          <tbody>
            <tr v-for="unidad in data.unidades" :key="unidad.id">
              <td class="font-mono text-xs font-bold">{{ unidad.codigo_individual }}</td>
              <td>{{ unidad.numero_serie ?? '—' }}</td>
              <td><span class="sigai-tag">{{ unidad.estado }}</span></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="sigai-panel mt-8 overflow-x-auto">
        <div class="p-6 pb-3"><p class="sigai-kicker">Historial de movimientos</p></div>
        <table class="sigai-table min-w-[760px]">
          <thead><tr><th>Folio</th><th>Tipo</th><th>Cantidad</th><th>Motivo</th><th>Responsable</th><th>Fecha</th></tr></thead>
          <tbody>
            <tr v-for="mov in data.movimientos" :key="mov.id">
              <td class="font-mono text-xs">{{ mov.folio }}</td>
              <td class="text-xs font-bold">{{ etiquetaMovimiento(mov.tipo_movimiento) }}</td>
              <td class="tabular-nums">{{ mov.cantidad }}</td>
              <td>{{ mov.motivo }}</td>
              <td>{{ mov.usuario_nombre ?? '—' }}</td>
              <td class="text-xs text-[var(--color-muted)]">{{ new Date(mov.creado_en).toLocaleString('es-MX') }}</td>
            </tr>
            <tr v-if="!data.movimientos.length">
              <td colspan="6" class="py-8 text-center text-sm text-[var(--color-muted)]">Sin movimientos registrados.</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>
