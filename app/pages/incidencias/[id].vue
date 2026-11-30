<script setup lang="ts">
useHead({ title: 'Detalle de incidencia · SIGAI' })
const auth = useAuth()
const ruta = useRoute()

interface Incidencia {
  id: number
  folio: string
  tipo: string
  estado: string
  gravedad: string
  cantidad: number
  descripcion: string
  evidencia_url: string | null
  creado_en: string
  atendido_en: string | null
  codigo_inventario: string
  nombre_articulo: string
  tipo_control: string
  codigo_individual: string | null
  numero_serie: string | null
  prestamo_folio: string | null
  devolucion_folio: string | null
  reportado_nombre: string | null
  atendido_nombre: string | null
}
interface Resolucion {
  id: number
  decision: string
  resolucion: string
  fecha: string
  responsable_nombre: string
}
interface Movimiento {
  folio: string
  tipo_movimiento: string
  cantidad: number
  observaciones: string | null
  motivo: string
  creado_en: string
}
interface Respuesta {
  incidencia: Incidencia
  resoluciones: Resolucion[]
  movimientos: Movimiento[]
}

const id = computed(() => Number(ruta.params.id))
const { data, pending, error, refresh } = await useAsyncData<Respuesta>(`incidencia-${id.value}`, () =>
  $fetch<Respuesta>(`/api/incidencias/${id.value}`, { credentials: 'include' })
)

const mensaje = ref('')
const fallo = ref('')
const procesando = ref(false)
const mostrandoResolver = ref(false)
const resolucion = reactive({ decision: 'reparacion', resolucion: '', origen: '' })

const decisiones = [
  { value: 'reparacion', label: 'Reparación' },
  { value: 'reposicion', label: 'Reposición' },
  { value: 'baja', label: 'Baja definitiva' },
  { value: 'sin_movimiento', label: 'Sin movimiento de inventario' }
]
const origenes = [
  { value: '', label: 'Ubicación real del bien' },
  { value: 'cantidad_disponible', label: 'Disponible' },
  { value: 'cantidad_apartada', label: 'Apartada' },
  { value: 'cantidad_prestada', label: 'Prestada' }
]

const cambios = useCambiosSinGuardar([resolucion], {
  mensaje: 'La resolución no se ha guardado. ¿Quieres salir y perderla?'
})
cambios.protegerRuta()

async function alternarResolucion() {
  if (mostrandoResolver.value) {
    if (await cambios.confirmarDescartar()) mostrandoResolver.value = false
    return
  }
  mostrandoResolver.value = true
  cambios.sincronizar()
}

function etiqueta(valor: string) {
  return ({
    danado: 'Daño', extraviado: 'Extravío', incompleto: 'Incompleto',
    mantenimiento: 'Mantenimiento', otro: 'Otro',
    registrada: 'Registrada', en_atencion: 'En atención', resuelta: 'Resuelta',
    baja: 'Baja', media: 'Media', alta: 'Alta',
    reparacion: 'Reparación', reposicion: 'Reposición', sin_movimiento: 'Sin movimiento'
  } as Record<string, string>)[valor] ?? valor.replace(/_/g, ' ')
}

async function accion(nombre: 'atender' | 'resolver') {
  if (nombre === 'resolver' && resolucion.decision === 'baja') {
    const { pedir } = useConfirmacion()
    const acepta = await pedir({
      titulo: 'Baja definitiva',
      mensaje: `Se dará de baja ${data.value?.incidencia.cantidad ?? 1} unidad(es). La decisión quedará en la auditoría y no se puede deshacer. ¿Continuar?`,
      aceptar: 'Confirmar baja',
      tono: 'danger'
    })
    if (!acepta) return
  }
  fallo.value = ''
  mensaje.value = ''
  procesando.value = true
  try {
    const cuerpo = nombre === 'resolver' ? {
      decision: resolucion.decision,
      resolucion: resolucion.resolucion,
      origen: resolucion.origen || null
    } : {}
    await $fetch(`/api/incidencias/${id.value}/${nombre}`, {
      method: 'POST', credentials: 'include', body: cuerpo
    })
    mensaje.value = nombre === 'atender' ? 'Incidencia tomada para atención.' : 'Incidencia resuelta y existencias actualizadas.'
    mostrandoResolver.value = false
    cambios.sincronizar()
    await refresh()
  } catch (e) {
    fallo.value = (e as { statusMessage?: string })?.statusMessage ?? 'No se pudo completar la operación.'
  } finally {
    procesando.value = false
  }
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-ink)] pb-6">
      <div>
        <p class="sigai-kicker">Módulo 06 · Ficha de incidencia</p>
        <h1 v-if="data" class="sigai-display mt-3 text-[clamp(2.4rem,5vw,4.5rem)]">{{ data.incidencia.folio }}</h1>
        <AppSkeleton v-else class="mt-4" altura="h-12" ancho="w-72" />
      </div>
      <NuxtLink to="/incidencias" class="sigai-btn sigai-btn--ghost">Volver al listado</NuxtLink>
    </div>

    <AlertBanner v-if="error" tono="error" titulo="No se pudo cargar la incidencia" class="mt-7">
      <button class="mt-2 underline" @click="refresh()">Reintentar</button>
    </AlertBanner>
    <AlertBanner v-if="fallo" tono="error" titulo="Error" :texto="fallo" class="mt-7" />
    <AlertBanner v-if="mensaje" tono="exito" titulo="Operación completada" :texto="mensaje" class="mt-7" />

    <div v-if="pending" class="sigai-panel mt-7 h-64 p-5"><AppSkeleton :lineas="4" altura="h-9" /></div>

    <template v-else-if="data">
      <section class="sigai-panel mt-8 p-6">
        <div class="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-ink)] pb-4">
          <div>
            <p class="sigai-kicker">Estado actual</p>
            <h2 class="mt-2 text-2xl font-bold">{{ etiqueta(data.incidencia.estado) }}</h2>
            <p class="mt-1 text-xs text-[var(--color-muted)]">
              Reportada el {{ new Date(data.incidencia.creado_en).toLocaleString('es-MX') }}
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <AppButton
              v-if="auth.tienePermiso('incidencias.resolver') && data.incidencia.estado === 'registrada'"
              variant="secondary"
              :loading="procesando"
              @click="accion('atender')"
            >
              Tomar para atención
            </AppButton>
            <AppButton
              v-if="auth.tienePermiso('incidencias.resolver') && ['registrada', 'en_atencion'].includes(data.incidencia.estado)"
              variant="secondary"
              :loading="procesando"
              @click="alternarResolucion"
            >
              Resolver
            </AppButton>
          </div>
        </div>

        <form v-if="mostrandoResolver" class="mt-5 grid gap-4 md:grid-cols-2" @submit.prevent="accion('resolver')">
          <AppSelect v-model="resolucion.decision" label="Decisión" required :opciones="decisiones" />
          <AppSelect v-model="resolucion.origen" label="Bodega de origen" :opciones="origenes" placeholder="Ubicación real del bien" />
          <AppInput v-model="resolucion.resolucion" label="Resolución" required placeholder="Describe la acción correctiva aplicada" />
          <AppButton type="submit" :loading="procesando" class="self-end">Confirmar resolución</AppButton>
        </form>

        <dl class="mt-5 grid gap-x-8 gap-y-4 md:grid-cols-3">
          <div v-for="campo in [
            ['Tipo', etiqueta(data.incidencia.tipo)],
            ['Gravedad', etiqueta(data.incidencia.gravedad)],
            ['Cantidad', data.incidencia.cantidad],
            ['Artículo', data.incidencia.nombre_articulo],
            ['Código', data.incidencia.codigo_inventario],
            ['Unidad', data.incidencia.codigo_individual ?? 'Por existencia'],
            ['Serie', data.incidencia.numero_serie],
            ['Préstamo', data.incidencia.prestamo_folio],
            ['Devolución', data.incidencia.devolucion_folio],
            ['Reportó', data.incidencia.reportado_nombre],
            ['Atendió', data.incidencia.atendido_nombre],
            ['Evidencia', data.incidencia.evidencia_url]
          ]" :key="String(campo[0])" class="border-t border-[var(--color-line)] pt-3">
            <dt class="sigai-kicker">{{ campo[0] }}</dt>
            <dd class="mt-1 text-sm font-semibold">
              <a v-if="campo[0] === 'Evidencia' && campo[1]" :href="String(campo[1])" target="_blank" rel="noopener" class="underline">Abrir evidencia</a>
              <span v-else>{{ campo[1] || '—' }}</span>
            </dd>
          </div>
        </dl>
        <p class="mt-5 border-t border-[var(--color-line)] pt-4 text-sm leading-relaxed">{{ data.incidencia.descripcion }}</p>
      </section>

      <section class="sigai-panel mt-8 overflow-x-auto">
        <div class="p-6 pb-3"><p class="sigai-kicker">Resoluciones registradas</p></div>
        <table class="sigai-table min-w-[720px]">
          <thead><tr><th>Decisión</th><th>Resolución</th><th>Responsable</th><th>Fecha</th></tr></thead>
          <tbody>
            <tr v-for="item in data.resoluciones" :key="item.id">
              <td class="font-bold">{{ etiqueta(item.decision) }}</td>
              <td>{{ item.resolucion }}</td>
              <td>{{ item.responsable_nombre }}</td>
              <td class="text-xs">{{ new Date(item.fecha).toLocaleString('es-MX') }}</td>
            </tr>
            <tr v-if="!data.resoluciones.length">
              <td colspan="4" class="py-8 text-center text-sm text-[var(--color-muted)]">Sin resolución registrada.</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="sigai-panel mt-8 overflow-x-auto">
        <div class="p-6 pb-3"><p class="sigai-kicker">Movimientos de inventario vinculados</p></div>
        <table class="sigai-table min-w-[760px]">
          <thead><tr><th>Folio</th><th>Tipo</th><th class="text-right">Cantidad</th><th>Motivo</th><th>Observaciones</th><th>Fecha</th></tr></thead>
          <tbody>
            <tr v-for="mov in data.movimientos" :key="mov.folio">
              <td class="font-mono text-xs">{{ mov.folio }}</td>
              <td class="text-xs font-bold">{{ mov.tipo_movimiento.toUpperCase() }}</td>
              <td class="text-right tabular-nums">{{ mov.cantidad }}</td>
              <td>{{ mov.motivo }}</td>
              <td>{{ mov.observaciones ?? '—' }}</td>
              <td class="text-xs">{{ new Date(mov.creado_en).toLocaleString('es-MX') }}</td>
            </tr>
            <tr v-if="!data.movimientos.length">
              <td colspan="6" class="py-8 text-center text-sm text-[var(--color-muted)]">Sin movimientos vinculados.</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>
