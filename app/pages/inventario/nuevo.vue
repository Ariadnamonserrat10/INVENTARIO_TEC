<script setup lang="ts">
import { ArrowLeft, Boxes, Check, FileCheck2, IdCard, Settings2, Tags } from '@lucide/vue'

useHead({ title: 'Registrar artículo · SIGAI' })
const { notificar } = useToasts()

interface Catalogos {
  categorias: Array<{ id: number; nombre: string; prefijo_folio: string }>
  areas: Array<{ id: number; nombre: string }>
  ubicaciones: Array<{ id: number; ubicacion_especifica: string | null; edificio: string | null; descripcion: string | null }>
  proveedores: Array<{ id: number; nombre: string }>
  unidades_medida: Array<{ id: number; nombre: string }>
}

const catalogos = ref<Catalogos>({
  categorias: [], areas: [], ubicaciones: [], proveedores: [], unidades_medida: []
})
const error = ref('')
const enviando = ref(false)
const paso = ref(0)

const form = reactive({
  nombre_articulo: '', descripcion: '', categoria_id: '',
  area_id: '', ubicacion_id: '', proveedor_id: '', unidad_medida_id: '',
  responsable_resguardo: '', tipo_control: 'existencia', marca: '', modelo: '', numero_serie: '',
  cantidad_total: '1', estado: 'activo', fecha_adquisicion: '', valor_adquisicion: '',
  origen_bien: 'compra', origen_detalle: '', observaciones: '', imagen_url: ''
})

const unidades = ref<Array<{ codigo_individual: string; numero_serie: string }>>([])
const imagenUrl = ref('')
const codigoPreview = ref('')

const cambios = useCambiosSinGuardar([form, unidades, imagenUrl], {
  mensaje: 'Este registro aún no se guarda. ¿Quieres salir y perder los datos capturados?'
})
cambios.protegerRuta()

/** El folio definitivo lo emite el servidor al guardar; aquí sólo se previsualiza para los códigos individuales. */
watch(() => form.categoria_id, async (categoriaId) => {
  codigoPreview.value = ''
  if (!categoriaId) return
  try {
    const respuesta = await $fetch<{ codigo: string }>('/api/inventario/siguiente-codigo', {
      credentials: 'include', query: { categoria_id: categoriaId }
    })
    codigoPreview.value = respuesta.codigo
  } catch {
    codigoPreview.value = ''
  }
})

const pasos = [
  { titulo: 'Identificación', descripcion: 'Datos generales', Icono: IdCard },
  { titulo: 'Ubicación', descripcion: 'Resguardo y área', Icono: Tags },
  { titulo: 'Control', descripcion: 'Existencias y serie', Icono: Settings2 },
  { titulo: 'Confirmación', descripcion: 'Revisión final', Icono: FileCheck2 }
]

const requiereUnidades = computed(() => form.tipo_control === 'unidad' && Number(form.cantidad_total) > 1)

const validos = computed(() => [
  Boolean(form.nombre_articulo.trim()) && Boolean(form.categoria_id),
  Boolean(form.area_id) && Number(form.cantidad_total) > 0,
  !requiereUnidades.value || unidades.value.length >= Number(form.cantidad_total),
  true
])

watch(requiereUnidades, (valor) => {
  if (valor && unidades.value.length < Number(form.cantidad_total)) {
    unidades.value = Array.from({ length: Number(form.cantidad_total) }, (_, i) => ({
      codigo_individual: codigoPreview.value ? `${codigoPreview.value.toUpperCase()}-${String(i + 1).padStart(2, '0')}` : '',
      numero_serie: ''
    }))
  }
})

function agregarUnidad() {
  unidades.value.push({ codigo_individual: '', numero_serie: '' })
}

onMounted(async () => {
  try {
    catalogos.value = await $fetch<Catalogos>('/api/catalogos', { credentials: 'include' })
  } catch {
    error.value = 'No se pudieron cargar los catálogos. Configura categorías y áreas antes de registrar artículos.'
  }
})

async function guardar() {
  if (enviando.value || validos.value.some((valor) => !valor)) {
    if (paso.value < pasos.length - 1) {
      error.value = 'Completa los campos obligatorios de esta etapa antes de continuar.'
    }
    return
  }
  error.value = ''
  enviando.value = true
  try {
    const cuerpo: Record<string, unknown> = {
      nombre_articulo: form.nombre_articulo,
      descripcion: form.descripcion,
      categoria_id: Number(form.categoria_id),
      area_id: Number(form.area_id),
      ubicacion_id: form.ubicacion_id ? Number(form.ubicacion_id) : null,
      proveedor_id: form.proveedor_id ? Number(form.proveedor_id) : null,
      unidad_medida_id: form.unidad_medida_id ? Number(form.unidad_medida_id) : null,
      responsable_resguardo: form.responsable_resguardo,
      tipo_control: form.tipo_control,
      marca: form.marca,
      modelo: form.modelo,
      numero_serie: form.numero_serie,
      cantidad_total: Number(form.cantidad_total),
      estado: form.estado,
      fecha_adquisicion: form.fecha_adquisicion || null,
      valor_adquisicion: form.valor_adquisicion ? Number(form.valor_adquisicion) : null,
      observaciones: form.observaciones,
      imagen_url: imagenUrl.value,
      origen_bien: form.origen_bien,
      origen_detalle: form.origen_detalle
    }
    if (form.tipo_control === 'unidad' && unidades.value.length) cuerpo.unidades = unidades.value

    const creado = await $fetch<{ id: number; codigo_inventario: string }>('/api/inventario', {
      method: 'POST', credentials: 'include', body: cuerpo
    })
    notificar(`Artículo registrado con código ${creado.codigo_inventario}.`, 'exito')
    cambios.sincronizar()
    await navigateTo(`/inventario/${creado.id}`)
  } catch {
    error.value = 'No se pudo registrar el artículo. Revisa los campos obligatorios.'
    notificar('No se pudo registrar el artículo.', 'error')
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
          <component :is="Boxes" :size="20" />
        </span>
        <div>
          <p class="sigai-kicker">Módulo 02 · Alta de bienes</p>
          <h1 class="sigai-display mt-1 text-[clamp(2.8rem,6vw,4.5rem)]">Registrar artículo</h1>
        </div>
      </div>
      <NuxtLink to="/inventario" class="sigai-btn sigai-btn--ghost"><component :is="ArrowLeft" :size="15" /> Volver al listado</NuxtLink>
    </section>

    <AlertBanner v-if="error" tono="error" titulo="Revisa el formulario" :texto="error" cerrable class="sigai-risen" @cerrar="error = ''" />
    <AlertBanner
      v-if="!catalogos.categorias.length || !catalogos.areas.length"
      titulo="Catálogos vacíos"
      texto="Antes de registrar artículos crea al menos una categoría y un área en Configuración."
      tono="advertencia"
    />

    <form novalidate data-tutorial="wizard-inventario" @submit.prevent="guardar">
      <AppWizard
        v-model="paso"
        :pasos="pasos"
        :validos="validos"
        :finalizando="enviando"
        texto-finalizar="Guardar artículo"
      >
        <template #paso-1>
          <AppCard titulo="Identificación del bien" kicker="Paso 01" :Icono="pasos[0]!.Icono">
            <div class="grid gap-5 md:grid-cols-2">
              <AppInput v-model="form.nombre_articulo" label="Nombre del artículo" name="nombre_articulo" autocomplete="off" required placeholder="Ej. Computadora portátil" />
              <AppSelect v-model="form.categoria_id" label="Categoría" required :opciones="catalogos.categorias.map(c=>({value:c.id,label:c.nombre}))" />
              <div class="md:col-span-2">
                <AppInput v-model="form.descripcion" label="Descripción" name="descripcion" autocomplete="off" placeholder="Características relevantes del artículo" />
              </div>
            </div>
          </AppCard>
        </template>

        <template #paso-2>
          <AppCard titulo="Ubicación y resguardo" kicker="Paso 02" :Icono="pasos[1]!.Icono">
            <div class="grid gap-5 md:grid-cols-2">
              <AppSelect v-model="form.area_id" label="Área responsable" required :opciones="catalogos.areas.map(a=>({value:a.id,label:a.nombre}))" />
              <AppSelect v-model="form.ubicacion_id" label="Ubicación" :opciones="catalogos.ubicaciones.map(u=>({value:u.id,label:[u.edificio,u.ubicacion_especifica,u.descripcion].filter(Boolean).join(' · ')}))" placeholder="Sin ubicación" />
              <AppInput v-model="form.responsable_resguardo" label="Responsable del resguardo" name="responsable" autocomplete="name" placeholder="Nombre de quien resguarda el bien" />
              <AppSelect v-model="form.proveedor_id" label="Proveedor" :opciones="catalogos.proveedores.map(p=>({value:p.id,label:p.nombre}))" placeholder="Ninguno" />
            </div>
          </AppCard>
        </template>

        <template #paso-3>
          <AppCard titulo="Control y existencias" kicker="Paso 03" :Icono="pasos[2]!.Icono">
            <div class="grid gap-5 md:grid-cols-3">
              <AppSelect v-model="form.tipo_control" label="Tipo de control" :opciones="[{value:'existencia',label:'Por existencia'},{value:'unidad',label:'Individual (código propio)'}]" />
              <AppInput v-model="form.cantidad_total" label="Cantidad" type="number" required min="1" />
              <AppSelect v-model="form.unidad_medida_id" label="Unidad de medida" :opciones="catalogos.unidades_medida.map(u=>({value:u.id,label:u.nombre}))" placeholder="Ninguna" />
              <AppSelect v-model="form.origen_bien" label="Condición de ingreso"
                :opciones="[
                  { value: 'compra', label: 'Compra' },
                  { value: 'donacion', label: 'Donación' },
                  { value: 'reposicion_alumno', label: 'Reposición de alumno' },
                  { value: 'otro', label: 'Otro' }
                ]" />
              <AppInput v-model="form.origen_detalle" label="Detalle del origen" name="origen_detalle" autocomplete="off"
                placeholder="Donante, alumno o referencia" class="md:col-span-2" />
              <AppInput v-model="form.marca" label="Marca" />
              <AppInput v-model="form.modelo" label="Modelo" />
              <AppInput v-model="form.numero_serie" label="Número de serie" hint="No se corrige automáticamente." />
              <AppSelect v-model="form.estado" label="Estado inicial" :opciones="[{value:'activo',label:'Activo'},{value:'mantenimiento',label:'En mantenimiento'}]" />
              <AppInput v-model="form.fecha_adquisicion" label="Fecha de adquisición" type="date" />
              <AppInput v-model="form.valor_adquisicion" label="Valor de adquisición" type="number" placeholder="0.00" />
            </div>

            <div v-if="requiereUnidades" class="sigai-rule mt-6 pt-5">
              <p class="sigai-kicker">Unidades individuales</p>
              <p class="mt-1 text-xs text-[var(--sigai-muted)]">Define el código propio de cada ejemplar.</p>
              <div v-for="(unidad, i) in unidades" :key="i" class="mt-4 grid gap-3 md:grid-cols-2">
                <AppInput v-model="unidad.codigo_individual" :label="`Código individual ${i + 1}`" required />
                <AppInput v-model="unidad.numero_serie" :label="`Serie ${i + 1}`" />
              </div>
              <button type="button" class="mt-4 text-xs font-bold uppercase tracking-wider text-[var(--sigai-primary)] hover:underline" @click="agregarUnidad">+ Agregar fila</button>
            </div>
          </AppCard>
        </template>

        <template #paso-4>
          <AppCard titulo="Observaciones y confirmación" kicker="Paso 04" :Icono="pasos[3]!.Icono">
            <div class="grid gap-5 md:grid-cols-2">
              <AppInput v-model="form.observaciones" label="Observaciones" name="observaciones" autocomplete="off" />
              <AppInput v-model="imagenUrl" label="Imagen (opcional)" name="imagen_url" autocomplete="url" inputmode="url" placeholder="Enlace a la imagen"
                hint="URL de la foto del bien; se muestra en su ficha." />
            </div>
            <div class="mt-5 rounded-xl border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] px-4 py-3 text-xs leading-relaxed text-[var(--sigai-muted)]">
              <strong class="text-[var(--sigai-text)]">Cómo leer los códigos:</strong>
              el <span class="font-mono">código de inventario</span> identifica el artículo en el catálogo;
              el <span class="font-mono">código individual</span> identifica cada ejemplar físico.
              El nombre del artículo es sólo una descripción legible (puede incluir un código en su texto).
            </div>
            <div class="sigai-rule mt-6 grid gap-4 pt-5 sm:grid-cols-2 lg:grid-cols-4">
              <div v-for="dato in [
                ['Artículo', form.nombre_articulo || '—'],
                ['Categoría', catalogos.categorias.find(c => String(c.id) === form.categoria_id)?.nombre ?? '—'],
                ['Área', catalogos.areas.find(a => String(a.id) === form.area_id)?.nombre ?? '—'],
                ['Existencias', `${form.cantidad_total} ${form.tipo_control === 'unidad' ? 'individuales' : 'unidades'}`]
              ]" :key="String(dato[0])">
                <p class="sigai-kicker">{{ dato[0] }}</p>
                <p class="mt-1 truncate text-sm font-semibold">{{ dato[1] }}</p>
              </div>
            </div>
            <div class="mt-6 flex items-center gap-2 rounded-xl border border-[var(--sigai-success)] bg-[var(--sigai-success-soft)] px-4 py-3 text-sm text-[var(--sigai-success)]">
              <component :is="Check" :size="17" /> Revisa la información antes de guardar. El folio se asigna al guardar.
            </div>
          </AppCard>
        </template>
      </AppWizard>
    </form>

    <AppProgreso
      :visible="enviando"
      titulo="Registrando bien institucional"
      :mensajes="['Validando catálogos…', 'Asignando folio de inventario…', 'Guardando existencias…']"
    />
  </div>
</template>
