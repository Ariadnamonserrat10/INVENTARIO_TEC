<script setup lang="ts">
const { pendiente, responder } = useConfirmacion()
</script>

<template>
  <AppModal
    :visible="!!pendiente"
    :titulo="pendiente?.titulo ?? ''"
    :subtitulo="pendiente?.mensaje ?? ''"
    ancho="max-w-md"
    data-tutorial="confirmacion"
    @cerrar="responder(false)"
  >
    <div class="flex justify-end gap-2">
      <AppButton variant="ghost" @click="responder(false)">{{ pendiente?.cancelar ?? 'Cancelar' }}</AppButton>
      <AppButton :variant="pendiente?.tono === 'danger' ? 'danger' : 'primary'" @click="responder(true)">
        {{ pendiente?.aceptar ?? 'Confirmar' }}
      </AppButton>
    </div>
  </AppModal>
</template>
