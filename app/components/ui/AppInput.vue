<script setup lang="ts">
import { Eye, EyeOff } from '@lucide/vue'

const props = withDefaults(defineProps<{
  modelValue: string | number | null | undefined
  label: string
  type?: string
  name?: string
  autocomplete?: string
  placeholder?: string
  error?: string
  hint?: string
  toggle?: boolean
  required?: boolean
  readonly?: boolean
  maxlength?: number
  min?: string | number
  max?: string | number
  step?: string | number
  spellcheck?: boolean
  inputmode?: 'text' | 'numeric' | 'decimal' | 'email' | 'tel' | 'url'
  lang?: string
}>(), {
  type: 'text',
  autocomplete: 'off',
  error: '',
  hint: '',
  toggle: false,
  required: false,
  readonly: false,
  lang: 'es-MX'
})

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const visible = ref(props.type !== 'password')
const tipoEfectivo = computed(() => (props.type === 'password' && !visible.value ? 'password' : 'text'))
const idCampo = useId()
</script>

<template>
  <label class="block" :for="idCampo">
    <span class="mb-1.5 flex items-baseline justify-between gap-2">
      <span class="sigai-kicker">
        {{ label }}<span v-if="required" class="text-[var(--sigai-danger)]"> *</span>
      </span>
      <span v-if="maxlength" class="font-mono text-[0.6rem] text-[var(--sigai-faint)]">{{ String(modelValue ?? '').length }}/{{ maxlength }}</span>
    </span>
    <span class="relative block">
      <input
        :id="idCampo"
        class="sigai-input"
        :name="name"
        :type="tipoEfectivo"
        :value="modelValue ?? ''"
        :placeholder="placeholder"
        :autocomplete="autocomplete"
        :required="required"
        :readonly="readonly"
        :maxlength="maxlength"
        :min="min"
        :max="max"
        :step="step"
        :spellcheck="spellcheck ?? tipoEfectivo === 'text'"
        :inputmode="inputmode"
        :lang="lang"
        :aria-invalid="Boolean(error)"
        @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      >
      <button
        v-if="toggle && type === 'password'"
        type="button"
        class="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--sigai-faint)] transition-colors hover:text-[var(--sigai-primary)]"
        :aria-label="visible ? 'Ocultar contraseña' : 'Mostrar contraseña'"
        @click.prevent="visible = !visible"
      >
        <component :is="visible ? EyeOff : Eye" :size="16" />
      </button>
    </span>
    <p v-if="error" class="mt-1.5 flex items-center gap-1 text-xs font-medium text-[var(--sigai-danger)]" role="alert">{{ error }}</p>
    <p v-else-if="hint" class="mt-1.5 text-xs leading-snug text-[var(--sigai-faint)]">{{ hint }}</p>
  </label>
</template>
