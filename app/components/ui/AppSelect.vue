<script setup lang="ts">
interface Opcion { value: string | number; label: string }
withDefaults(defineProps<{
  modelValue: string | number | null | undefined
  label: string
  opciones: Opcion[]
  placeholder?: string
  error?: string
  required?: boolean
  hint?: string
}>(), { placeholder: 'Selecciona…', error: '', required: false, hint: '' })

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const idCampo = useId()
</script>

<template>
  <label class="block" :for="idCampo">
    <span class="sigai-kicker mb-1.5 block">
      {{ label }}<span v-if="required" class="text-[var(--sigai-danger)]"> *</span>
    </span>
    <select
      :id="idCampo"
      class="sigai-input cursor-pointer"
      :value="modelValue ?? ''"
      :required="required"
      :aria-invalid="Boolean(error)"
      @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
    >
      <option value="">{{ placeholder }}</option>
      <option v-for="opcion in opciones" :key="opcion.value" :value="opcion.value">{{ opcion.label }}</option>
    </select>
    <p v-if="error" class="mt-1.5 text-xs font-medium text-[var(--sigai-danger)]" role="alert">{{ error }}</p>
    <p v-else-if="hint" class="mt-1.5 text-xs text-[var(--sigai-faint)]">{{ hint }}</p>
  </label>
</template>
