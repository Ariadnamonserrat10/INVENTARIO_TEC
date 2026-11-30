<script setup lang="ts">
withDefaults(defineProps<{
  lineas?: number
  altura?: string
  ancho?: string
  redondeo?: string
}>(), {
  lineas: 1,
  altura: 'h-4',
  ancho: 'w-full',
  redondeo: 'rounded-lg'
})
</script>

<template>
  <div class="space-y-2" role="status" aria-label="Cargando contenido">
    <div
      v-for="n in lineas"
      :key="n"
      class="sigai-skeleton"
      :class="[altura, ancho, redondeo, n === lineas && lineas > 1 ? 'opacity-70' : '']"
    />
  </div>
</template>
