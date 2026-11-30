<script setup lang="ts">
/** Catálogo individual. La entidad se fija por ruta y el servidor valida los campos. */
const props = defineProps<{ entidad: string }>()
const auth = useAuth()

interface Campo { clave: string; etiqueta: string; tipo?: string; requerido?: boolean; autogenerado?: boolean; hint?: string }
interface Definicion { etiqueta: string; campos: Campo[]; columnas: string[] }

const DEFINICIONES: Record<string, Definicion> = {
  categorias: {
    etiqueta: 'Categorías',
    campos: [
      { clave: 'codigo', etiqueta: 'Código', requerido: true, autogenerado: true, hint: 'Código asignado automáticamente; no editable.' },
      { clave: 'nombre', etiqueta: 'Nombre', requerido: true },
      { clave: 'prefijo_folio', etiqueta: 'Prefijo de folio', hint: 'Se usa para generar los folios de inventario (2-8 letras).' },
      { clave: 'descripcion', etiqueta: 'Descripción' }
    ],
    columnas: ['codigo', 'nombre', 'prefijo_folio', 'activo']
  },
  areas: {
    etiqueta: 'Áreas',
    campos: [
      { clave: 'codigo', etiqueta: 'Código', requerido: true, autogenerado: true, hint: 'Código asignado automáticamente; no editable.' },
      { clave: 'nombre', etiqueta: 'Nombre', requerido: true },
      { clave: 'descripcion', etiqueta: 'Descripción' }
    ],
    columnas: ['codigo', 'nombre', 'activo']
  },
  ubicaciones: {
    etiqueta: 'Ubicaciones',
    campos: [
      { clave: 'area_id', etiqueta: 'ID de área', tipo: 'number' },
      { clave: 'edificio', etiqueta: 'Edificio' },
      { clave: 'oficina', etiqueta: 'Oficina' },
      { clave: 'almacen', etiqueta: 'Almacén' },
      { clave: 'salon', etiqueta: 'Salón' },
      { clave: 'ubicacion_especifica', etiqueta: 'Ubicación específica' },
      { clave: 'descripcion', etiqueta: 'Descripción' }
    ],
    columnas: ['edificio', 'oficina', 'salon', 'ubicacion_especifica', 'activo']
  },
  unidades_medida: {
    etiqueta: 'Unidades de medida',
    campos: [
      { clave: 'codigo', etiqueta: 'Código', requerido: true, autogenerado: true, hint: 'Código asignado automáticamente; no editable.' },
      { clave: 'nombre', etiqueta: 'Nombre', requerido: true }
    ],
    columnas: ['codigo', 'nombre', 'activo']
  },
  proveedores: {
    etiqueta: 'Proveedores',
    campos: [
      { clave: 'nombre', etiqueta: 'Nombre', requerido: true },
      { clave: 'rfc', etiqueta: 'RFC' },
      { clave: 'telefono', etiqueta: 'Teléfono', tipo: 'tel' },
      { clave: 'correo', etiqueta: 'Correo', tipo: 'email' },
      { clave: 'direccion', etiqueta: 'Dirección' }
    ],
    columnas: ['nombre', 'rfc', 'telefono', 'activo']
  }
}

const definitiva = computed(() => DEFINICIONES[props.entidad] ?? DEFINICIONES.categorias!)
const prefijos: Record<string, string> = { categorias: 'CAT', areas: 'ARE', unidades_medida: 'UM' }

type Registro = Record<string, unknown> & { id: number; activo?: boolean }
type Coleccion = Record<string, Registro[]>

const { data: catalogos, error: errorCatalogos, refresh: refrescarCatalogos } = await useAsyncData<Coleccion>(
  `catalogos-${props.entidad}`,
  () => $fetch('/api/catalogos', { credentials: 'include' }),
  { default: () => ({}) }
)
const datos = ref<Coleccion>(catalogos.value ?? {})
const formulario = reactive<Record<string, string>>({})
const mensaje = ref('')
const fallo = ref('')
const procesando = ref(false)

const registros = computed(() => datos.value[props.entidad] ?? [])
const codigoSugerido = computed(() => {
  const prefijo = prefijos[props.entidad]
  if (!prefijo) return ''
  const usados = new Set(registros.value.map((registro) => String(registro.codigo ?? '').toUpperCase()))
  let consecutivo = 1
  while (usados.has(`${prefijo}-${String(consecutivo).padStart(4, '0')}`)) consecutivo++
  return `${prefijo}-${String(consecutivo).padStart(4, '0')}`
})

function iniciarFormulario() {
  Object.keys(formulario).forEach((clave) => delete formulario[clave])
  for (const campo of definitiva.value.campos) formulario[campo.clave] = ''
  if (codigoSugerido.value) formulario.codigo = codigoSugerido.value
  if (props.entidad === 'categorias') formulario.prefijo_folio = 'INV'
}

async function cargar() {
  fallo.value = ''
  await refrescarCatalogos()
  if (errorCatalogos.value) {
    fallo.value = 'No se pudieron cargar los catálogos.'
    return
  }
  if (codigoSugerido.value) formulario.codigo = codigoSugerido.value
}

watch(catalogos, (valor) => {
  datos.value = valor ?? {}
  if (codigoSugerido.value) formulario.codigo = codigoSugerido.value
})
iniciarFormulario()

const cambios = useCambiosSinGuardar([formulario], {
  mensaje: 'El registro nuevo no se ha guardado. ¿Quieres salir y perder los datos?'
})
cambios.protegerRuta()

async function crear() {
  fallo.value = ''
  mensaje.value = ''
  procesando.value = true
  try {
    const cuerpo: Record<string, unknown> = {}
    for (const campo of definitiva.value.campos) {
      const valor = formulario[campo.clave]
      if (valor && valor.trim()) cuerpo[campo.clave] = campo.tipo === 'number' ? Number(valor) : valor
    }
    await $fetch('/api/catalogos', { method: 'POST', credentials: 'include', body: { entidad: props.entidad, datos: cuerpo } })
    mensaje.value = 'Registro creado correctamente.'
    await cargar()
    iniciarFormulario()
    cambios.sincronizar()
  } catch (e) {
    fallo.value = (e as { statusMessage?: string })?.statusMessage ?? 'No se pudo crear el registro. Revisa códigos únicos y campos obligatorios.'
  } finally {
    procesando.value = false
  }
}

async function alternar(registro: Registro) {
  const { pedir } = useConfirmacion()
  const acepta = await pedir({
    titulo: registro.activo === false ? 'Activar registro' : 'Desactivar registro',
    mensaje: registro.activo === false
      ? 'El registro volverá a estar disponible para nuevas capturas.'
      : 'El registro dejará de usarse en nuevas capturas; su historial se conserva. ¿Continuar?',
    aceptar: registro.activo === false ? 'Activar' : 'Desactivar',
    tono: registro.activo === false ? 'normal' : 'danger'
  })
  if (!acepta) return
  fallo.value = ''
  mensaje.value = ''
  try {
    await $fetch(`/api/catalogos/${registro.id}`, {
      method: 'PATCH',
      credentials: 'include',
      body: { entidad: props.entidad, datos: { activo: !registro.activo } }
    })
    await cargar()
  } catch {
    fallo.value = 'No se pudo cambiar el estado del registro.'
  }
}

function valorCelda(registro: Registro, columna: string) {
  const valor = registro[columna]
  if (typeof valor === 'boolean') return valor ? 'Activo' : 'Inactivo'
  return valor === null || valor === undefined || valor === '' ? '—' : String(valor)
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--sigai-border)] pb-5">
      <div>
        <p class="sigai-kicker">Configuración · Catálogos</p>
        <h1 class="sigai-display mt-2 text-[clamp(2.2rem,4.5vw,3.4rem)]">{{ definitiva.etiqueta }}</h1>
        <p class="mt-1 text-xs text-[var(--sigai-muted)]">Dar de baja un registro conserva su historial asociado.</p>
      </div>
      <NuxtLink to="/configuracion/catalogos" class="sigai-btn sigai-btn--ghost">Todos los catálogos</NuxtLink>
    </div>

    <AlertBanner v-if="!auth.tienePermiso('configuracion.editar')" titulo="Solo lectura" texto="Tu rol no tiene permiso para modificar catálogos." class="mt-6" />
    <AlertBanner v-if="fallo" tono="error" titulo="No se pudo completar la operación" :texto="fallo" class="mt-6" />
    <AlertBanner v-if="mensaje" tono="exito" titulo="Registro guardado" :texto="mensaje" class="mt-6" />

    <div class="mt-6 grid gap-5 lg:grid-cols-[minmax(280px,0.9fr)_1.4fr]">
      <form v-if="auth.tienePermiso('configuracion.editar')" class="sigai-panel h-fit p-5" data-tutorial="catalogo-form" @submit.prevent="crear">
        <h2 class="border-b border-[var(--sigai-border)] pb-3 text-lg font-bold">Nuevo · {{ definitiva.etiqueta }}</h2>
        <div class="mt-4 space-y-4">
          <AppInput
            v-for="campo in definitiva.campos" :key="campo.clave"
            v-model="formulario[campo.clave]"
            :label="campo.etiqueta"
            :type="campo.tipo ?? 'text'"
            :required="campo.requerido"
            :readonly="campo.autogenerado"
            :hint="campo.hint"
          />
        </div>
        <AppButton type="submit" class="mt-5 w-full" :loading="procesando">Agregar registro</AppButton>
      </form>

      <div class="sigai-panel overflow-x-auto">
        <div class="mb-3 flex items-center justify-between gap-3">
          <p class="sigai-kicker">{{ definitiva.etiqueta }}</p>
          <span class="text-xs text-[var(--sigai-muted)]">{{ registros.length }} registro(s)</span>
        </div>
        <table class="sigai-table" data-tutorial="catalogo-tabla">
          <thead>
            <tr>
              <th v-for="columna in definitiva.columnas" :key="columna">{{ columna.replace(/_/g, ' ') }}</th>
              <th v-if="auth.tienePermiso('configuracion.editar')">Acción</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="registro in registros" :key="registro.id">
              <td v-for="columna in definitiva.columnas" :key="columna">{{ valorCelda(registro, columna) }}</td>
              <td v-if="auth.tienePermiso('configuracion.editar')">
                <button class="text-xs font-bold uppercase tracking-wider underline" @click="alternar(registro)">
                  {{ registro.activo === false ? 'Activar' : 'Desactivar' }}
                </button>
              </td>
            </tr>
            <tr v-if="!registros.length">
              <td :colspan="definitiva.columnas.length + 1" class="py-10 text-center text-sm text-[var(--sigai-muted)]">Aún no hay registros en este catálogo.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
