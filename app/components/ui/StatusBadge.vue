<script setup lang="ts">
const props = withDefaults(defineProps<{
  estado: string
  texto?: string
  vencido?: boolean
}>(), { texto: '', vencido: false })

const mapa: Record<string, { etiqueta: string; tono: string }> = {
  activo: { etiqueta: 'Activo', tono: 'success' },
  disponible: { etiqueta: 'Disponible', tono: 'success' },
  apartado: { etiqueta: 'Apartado', tono: 'warning' },
  apartada: { etiqueta: 'Apartada', tono: 'warning' },
  pendiente_autorizacion: { etiqueta: 'Pendiente', tono: 'warning' },
  autorizado: { etiqueta: 'Autorizado', tono: 'info' },
  entregado: { etiqueta: 'Por entregar', tono: 'info' },
  en_prestamo: { etiqueta: 'En préstamo', tono: 'info' },
  devuelto_parcialmente: { etiqueta: 'Parcial', tono: 'warning' },
  devuelto: { etiqueta: 'Devuelto', tono: 'success' },
  cancelado: { etiqueta: 'Cancelado', tono: 'neutro' },
  vencido: { etiqueta: 'Vencido', tono: 'danger' },
  con_incidencia: { etiqueta: 'Con incidencia', tono: 'danger' },
  registrada: { etiqueta: 'Registrada', tono: 'info' },
  cerrada: { etiqueta: 'Cerrada', tono: 'success' },
  abierta: { etiqueta: 'Abierta', tono: 'warning' },
  en_atencion: { etiqueta: 'En atención', tono: 'warning' },
  resuelta: { etiqueta: 'Resuelta', tono: 'success' },
  danado: { etiqueta: 'Dañado', tono: 'danger' },
  extraviado: { etiqueta: 'Extraviado', tono: 'danger' },
  mantenimiento: { etiqueta: 'Mantenimiento', tono: 'warning' },
  baja: { etiqueta: 'Dado de baja', tono: 'neutro' },
  bueno: { etiqueta: 'Bueno', tono: 'success' },
  desgaste: { etiqueta: 'Desgaste', tono: 'warning' },
  incompleto: { etiqueta: 'Incompleto', tono: 'warning' },
  revision: { etiqueta: 'En revisión', tono: 'info' },
  alta: { etiqueta: 'Alta', tono: 'danger' },
  media: { etiqueta: 'Media', tono: 'warning' },
  baja_gravedad: { etiqueta: 'Baja', tono: 'info' }
}

const normalizado = computed(() => props.estado.replace(/_/g, ' '))
const entrada = computed(() => mapa[props.estado] ?? { etiqueta: normalizado.value, tono: 'neutro' })
const tono = computed(() => props.vencido ? 'danger' : entrada.value.tono)
</script>

<template>
  <span class="sigai-badge" :class="`sigai-badge--${tono}`">
    {{ texto || entrada.etiqueta }}
    <slot />
  </span>
</template>
