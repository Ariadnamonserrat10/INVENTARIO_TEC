<script setup lang="ts">
withDefaults(defineProps<{
  titulo?: string
  kicker?: string
  Icono?: unknown
  acento?: boolean
  indirecto?: boolean
  clases?: string
}>(), { titulo: '', kicker: '', Icono: undefined, acento: false, indirecto: false, clases: '' })
</script>

<template>
  <section
    class="sigai-panel sigai-risen p-5 sm:p-6"
    :class="[indirecto ? 'sigai-panel-interactivo' : '', clases]"
  >
    <header v-if="titulo || kicker || $slots.acciones" class="mb-5 flex flex-wrap items-start justify-between gap-4">
      <div class="flex items-start gap-3">
        <span
          v-if="Icono"
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)]"
          :class="acento ? 'text-[var(--sigai-primary)]' : 'text-[var(--sigai-muted)]'"
        >
          <component :is="Icono" :size="17" :stroke-width="1.9" />
        </span>
        <div>
          <p v-if="kicker" class="sigai-kicker">{{ kicker }}</p>
          <h2 v-if="titulo" class="mt-0.5 font-display text-xl font-semibold uppercase tracking-wide">{{ titulo }}</h2>
        </div>
      </div>
      <slot name="acciones" />
    </header>
    <slot />
    <footer v-if="$slots.pie" class="sigai-rule mt-5 pt-4">
      <slot name="pie" />
    </footer>
  </section>
</template>
