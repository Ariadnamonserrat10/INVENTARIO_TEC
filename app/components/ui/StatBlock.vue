<script setup lang="ts">
withDefaults(defineProps<{
  etiqueta: string
  valor: string | number | null
  nota?: string
  tono?: 'neutro' | 'vigente' | 'alerta' | 'vencido'
  Icono?: unknown
  indice?: number
}>(), {
  nota: '',
  tono: 'neutro',
  Icono: undefined,
  indice: 0
})
</script>

<template>
  <article
    class="sigai-panel sigai-panel-interactivo sigai-risen group relative overflow-hidden px-5 py-5"
    :style="{ '--retraso': `${Math.min(indice, 11) * 45}ms` }"
  >
    <span
      class="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-100"
      :class="{
        'bg-[var(--sigai-primary-soft)]': tono === 'neutro' || tono === 'vigente',
        'bg-[var(--sigai-warning-soft)]': tono === 'alerta',
        'bg-[var(--sigai-danger-soft)]': tono === 'vencido'
      }"
      aria-hidden="true"
    />
    <div class="relative flex items-start justify-between gap-3">
      <p class="sigai-kicker leading-tight">{{ etiqueta }}</p>
      <component
        :is="Icono"
        v-if="Icono"
        :size="17"
        :stroke-width="1.8"
        class="mt-0.5 shrink-0 text-[var(--sigai-faint)] transition-colors group-hover:text-[var(--sigai-primary)]"
        aria-hidden="true"
      />
    </div>
    <p
      class="sigai-numero relative mt-4 text-[clamp(2.6rem,5vw,3.6rem)]"
      :class="{
        'text-[var(--sigai-primary)]': tono === 'vigente',
        'text-[var(--sigai-warning)]': tono === 'alerta',
        'text-[var(--sigai-danger)]': tono === 'vencido'
      }"
    >
      {{ valor === null ? '—' : valor }}
    </p>
    <div class="relative mt-2 flex items-center gap-2">
      <span class="h-px w-6 bg-[var(--sigai-border-strong)]" />
      <p v-if="nota" class="text-[0.7rem] text-[var(--sigai-muted)]">{{ nota }}</p>
    </div>
  </article>
</template>
