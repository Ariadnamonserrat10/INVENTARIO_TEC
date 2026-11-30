<script setup lang="ts">
useHead({ title: 'Detalle de apartado · SIGAI' })
const auth = useAuth()
const ruta = useRoute()

interface Detalle {
  apartado: Record<string, unknown> & {
    id: number
    folio: string
    cantidad: number
    estado: string
    fecha_solicitud: string
    fecha_limite: string
    codigo_inventario: string
    nombre_articulo: string
    solicitante_nombre: string
    solicitante_apellidos: string | null
    solicitante_tipo: string
    numero_control: string | null
    carrera: string | null
    semestre: number | null
    telefono: string | null
    correo: string | null
    area_nombre: string
    observaciones: string | null
    motivo_cancelacion: string | null
    autoriza_nombre: string | null
    confirma_nombre: string | null
    cancela_nombre: string | null
  }
  unidades: Array<{ id: number; codigo_individual: string; numero_serie: string | null; estado_apartado: string; estado_unidad: string }>
  movimientos: Array<{ id: number; folio: string; tipo_movimiento: string; cantidad: number; motivo: string; creado_en: string; usuario_nombre: string | null }>
}

const id = computed(() => Number(ruta.params.id))
const { data, pending, error, refresh } = await useAsyncData<Detalle>(`apartado-${id.value}`, () =>
  $fetch<Detalle>(`/api/apartados/${id.value}`, { credentials: 'include' })
)

const mensaje = ref('')
const fallo = ref('')
const procesando = ref(false)
const cancelando = ref(false)
const motivo = ref('')

const cambios = useCambiosSinGuardar([motivo], {
  mensaje: 'El motivo de cancelación no se ha guardado. ¿Quieres salir y perderlo?'
})
cambios.protegerRuta()

async function alternarCancelacion() {
  if (cancelando.value) {
    if (await cambios.confirmarDescartar()) cancelando.value = false
    return
  }
  cancelando.value = true
  cambios.sincronizar()
}

async function accion(nombre: 'autorizar' | 'confirmar' | 'cancelar') {
  if (nombre === 'cancelar') {
    const { pedir } = useConfirmacion()
    const acepta = await pedir({
      titulo: 'Cancelar apartado',
      mensaje: 'La reserva se liberará y el motivo quedará en la auditoría. ¿Confirmas la cancelación?',
      aceptar: 'Cancelar apartado',
      tono: 'danger'
    })
    if (!acepta) return
  }
  fallo.value = ''
  mensaje.value = ''
  procesando.value = true
  try {
    const cuerpo = nombre === 'cancelar' ? { motivo: motivo.value } : undefined
    await $fetch(`/api/apartados/${id.value}/${nombre}`, {
      method: 'POST', credentials: 'include', body: cuerpo
    })
    mensaje.value = 'Operación registrada correctamente.'
    cancelando.value = false
    cambios.sincronizar()
    await refresh()
  } catch {
    fallo.value = 'No se pudo completar la operación. Verifica el estado actual del apartado.'
  } finally {
    procesando.value = false
  }
}

function etiquetaEstado(estado: string) {
  return ({
    pendiente_autorizacion: 'Pendiente de autorización',
    autorizado: 'Autorizado',
    apartado: 'Apartado',
    entregado_prestamo: 'Entregado a préstamo',
    cancelado: 'Cancelado',
    vencido: 'Vencido'
  } as Record<string, string>)[estado] ?? estado
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-ink)] pb-6">
      <div>
        <p class="sigai-kicker">Módulo 03 · Ficha de apartado</p>
        <h1 v-if="data" class="sigai-display mt-3 text-[clamp(2.4rem,5vw,4.5rem)]">{{ data.apartado.folio }}</h1>
        <AppSkeleton v-else class="mt-4" altura="h-12" ancho="w-72" />
      </div>
      <NuxtLink to="/apartados" class="sigai-btn sigai-btn--ghost">Volver al listado</NuxtLink>
    </div>

    <AlertBanner v-if="error" tono="error" titulo="No se pudo cargar el apartado" class="mt-7" />
    <AlertBanner v-if="fallo" tono="error" titulo="Error" :texto="fallo" class="mt-7" />
    <AlertBanner v-if="mensaje" tono="exito" titulo="Operación completada" :texto="mensaje" class="mt-7" />

    <div v-if="pending" class="sigai-panel mt-7 h-64 p-5"><AppSkeleton :lineas="4" altura="h-9" /></div>

    <template v-else-if="data">
      <section class="sigai-panel mt-8 p-6">
        <div class="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-ink)] pb-4">
          <div>
            <p class="sigai-kicker">Estado actual</p>
            <h2 class="mt-2 text-2xl font-bold">{{ etiquetaEstado(data.apartado.estado) }}</h2>
            <p class="mt-1 text-xs text-[var(--color-muted)]">
              Solicitado el {{ new Date(data.apartado.fecha_solicitud).toLocaleString('es-MX') }} ·
              límite {{ new Date(data.apartado.fecha_limite).toLocaleDateString('es-MX') }}
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <AppButton
              v-if="auth.tienePermiso('apartados.autorizar') && data.apartado.estado === 'pendiente_autorizacion'"
              variant="secondary"
              :loading="procesando"
              @click="accion('autorizar')"
            >
              Autorizar
            </AppButton>
            <AppButton
              v-if="auth.tienePermiso('apartados.autorizar') && data.apartado.estado === 'autorizado'"
              variant="secondary"
              :loading="procesando"
              @click="accion('confirmar')"
            >
              Confirmar apartado
            </AppButton>
            <AppButton
              v-if="auth.tienePermiso('apartados.cancelar') && ['pendiente_autorizacion','autorizado','apartado','vencido'].includes(data.apartado.estado)"
              variant="ghost"
              :loading="procesando"
              @click="alternarCancelacion"
            >
              Cancelar
            </AppButton>
          </div>
        </div>

        <form v-if="cancelando" class="mt-5 grid gap-4 md:grid-cols-[2fr_auto]" @submit.prevent="accion('cancelar')">
          <AppInput v-model="motivo" label="Motivo de cancelación" required placeholder="Describe por qué se libera la reserva" />
          <AppButton type="submit" :loading="procesando" class="self-end">Confirmar cancelación</AppButton>
        </form>

        <dl class="mt-5 grid gap-x-8 gap-y-4 md:grid-cols-3">
          <div v-for="campo in [
            ['Artículo', data.apartado.nombre_articulo],
            ['Código', data.apartado.codigo_inventario],
            ['Cantidad', data.apartado.cantidad],
            ['Área', data.apartado.area_nombre],
            ['Solicitante', `${data.apartado.solicitante_nombre} ${data.apartado.solicitante_apellidos ?? ''}`],
            ['Número de control', data.apartado.numero_control],
            ['Carrera', data.apartado.carrera],
            ['Semestre', data.apartado.semestre],
            ['Teléfono', data.apartado.telefono],
            ['Correo', data.apartado.correo],
            ['Autorizado por', data.apartado.autoriza_nombre],
            ['Confirmado por', data.apartado.confirma_nombre],
            ['Cancelado por', data.apartado.cancela_nombre],
            ['Observaciones', data.apartado.observaciones],
            ['Motivo de cancelación', data.apartado.motivo_cancelacion]
          ]" :key="String(campo[0])" class="border-t border-[var(--color-line)] pt-3">
            <dt class="sigai-kicker">{{ campo[0] }}</dt>
            <dd class="mt-1 text-sm font-semibold">{{ campo[1] || '—' }}</dd>
          </div>
        </dl>
      </section>

      <section v-if="data.unidades.length" class="sigai-panel mt-8 overflow-x-auto">
        <div class="p-6 pb-3"><p class="sigai-kicker">Unidades individuales reservadas</p></div>
        <table class="sigai-table">
          <thead><tr><th>Código individual</th><th>Serie</th><th>Reserva</th><th>Unidad</th></tr></thead>
          <tbody>
            <tr v-for="unidad in data.unidades" :key="unidad.id">
              <td class="font-mono text-xs font-bold">{{ unidad.codigo_individual }}</td>
              <td>{{ unidad.numero_serie ?? '—' }}</td>
              <td><span class="sigai-tag">{{ unidad.estado_apartado }}</span></td>
              <td><span class="sigai-tag">{{ unidad.estado_unidad }}</span></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="sigai-panel mt-8 overflow-x-auto">
        <div class="p-6 pb-3"><p class="sigai-kicker">Movimientos de inventario vinculados</p></div>
        <table class="sigai-table min-w-[760px]">
          <thead><tr><th>Folio</th><th>Tipo</th><th>Cantidad</th><th>Motivo</th><th>Responsable</th><th>Fecha</th></tr></thead>
          <tbody>
            <tr v-for="mov in data.movimientos" :key="mov.id">
              <td class="font-mono text-xs">{{ mov.folio }}</td>
              <td class="text-xs font-bold">{{ mov.tipo_movimiento.replace(/_/g, ' ').toUpperCase() }}</td>
              <td class="tabular-nums">{{ mov.cantidad }}</td>
              <td>{{ mov.motivo }}</td>
              <td>{{ mov.usuario_nombre ?? '—' }}</td>
              <td class="text-xs text-[var(--color-muted)]">{{ new Date(mov.creado_en).toLocaleString('es-MX') }}</td>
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
