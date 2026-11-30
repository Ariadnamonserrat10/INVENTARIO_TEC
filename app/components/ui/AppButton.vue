<script setup lang="ts">
withDefaults(defineProps<{
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  type?: 'button' | 'submit'
  loading?: boolean
  block?: boolean
  Icono?: unknown
}>(), {
  variant: 'primary',
  type: 'button',
  loading: false,
  block: false,
  Icono: undefined
})
</script>

<template>
  <button
    :type="type"
    :disabled="loading"
    class="sigai-btn"
    :class="[`sigai-btn--${variant}`, block ? 'w-full' : '']"
  >
    <span v-if="loading" class="sigai-btn-spinner" aria-hidden="true" />
    <component :is="Icono" v-else-if="Icono" :size="16" :stroke-width="2" aria-hidden="true" />
    <slot />
  </button>
</template>

<style scoped>
.sigai-btn-spinner {
  width: 15px;
  height: 15px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: sigai-orbit 700ms linear infinite;
}
</style>
