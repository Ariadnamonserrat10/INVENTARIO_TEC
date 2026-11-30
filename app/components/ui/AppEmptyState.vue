<script setup lang="ts">
import { Inbox } from '@lucide/vue'

const props = withDefaults(defineProps<{
  titulo: string
  descripcion?: string
  Icono?: unknown
}>(), { descripcion: '' })

const icono = computed(() => props.Icono ?? Inbox)
</script>

<template>
  <div class="sigai-vacio">
    <span class="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--sigai-border)] bg-[var(--sigai-surface-2)] text-[var(--sigai-primary)]">
      <component :is="icono" :size="24" :stroke-width="1.6" />
    </span>
    <p class="font-display text-xl font-semibold uppercase tracking-wide text-[var(--sigai-text)]">{{ titulo }}</p>
    <p v-if="descripcion" class="max-w-md text-sm text-[var(--sigai-muted)]">{{ descripcion }}</p>
    <div class="mt-2"><slot /></div>
  </div>
</template>
