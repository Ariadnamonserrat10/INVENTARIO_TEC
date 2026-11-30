<script setup lang="ts">
const auth = useAuth()
const color = computed(() => {
  const valor = auth.colorAcento.value
  return /^#[0-9a-fA-F]{6}$/.test(valor) ? valor : '#4168C8'
})
useHead({ style: [{ innerHTML: `:root{--sigai-institucional:${color.value};}` }] })
</script>

<template>
  <div class="relative grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
    <section class="sigai-entrada-panel relative hidden overflow-hidden border-r border-[var(--sigai-border)] bg-[var(--sigai-bg-2)] px-12 py-14 lg:flex lg:flex-col lg:justify-between xl:px-20">
      <div class="absolute inset-0 opacity-40" aria-hidden="true" style="background-image:linear-gradient(to right,var(--sigai-grid-line) 1px,transparent 1px),linear-gradient(to bottom,var(--sigai-grid-line) 1px,transparent 1px);background-size:56px 56px" />

      <div class="relative flex items-center justify-between">
        <div class="flex items-center gap-3">
          <span class="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--sigai-primary)] bg-[var(--sigai-primary-soft)] font-display text-2xl font-bold text-[var(--sigai-primary)]">S</span>
          <span class="sigai-display block text-2xl leading-none">SIGAI</span>
        </div>
        <ThemeSwitcher />
      </div>

      <div class="relative max-w-lg sigai-formal">
        <div class="h-px w-24 bg-[var(--sigai-primary)]" />
      </div>

      <div class="relative border-t border-[var(--sigai-border)] pt-6 text-[0.68rem] text-[var(--sigai-faint)]">
        <p>{{ auth.nombreInstitucion.value }}</p>
      </div>
    </section>

    <section class="sigai-entrada-formulario relative flex flex-col justify-center px-5 py-10 sm:px-12 lg:px-16">
      <div class="absolute right-5 top-5 lg:hidden"><ThemeSwitcher /></div>
      <div class="mx-auto w-full max-w-md">
        <div class="mb-8 flex items-center gap-3 lg:hidden">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--sigai-primary)] font-display text-xl font-bold text-[var(--sigai-primary-text)]">S</span>
          <span class="sigai-display text-2xl">SIGAI</span>
        </div>
        <slot />
      </div>
    </section>
    <AppToasts />
  </div>
</template>

<style scoped>
@keyframes sigai-entrada-lateral {
  from { opacity: 0; transform: translateX(-28px); }
  to { opacity: 1; transform: translateX(0); }
}
@keyframes sigai-entrada-acceso {
  from { opacity: 0; transform: translateY(20px); }
  to { opacity: 1; transform: translateY(0); }
}

.sigai-entrada-panel { animation: sigai-entrada-lateral 880ms cubic-bezier(.16,.84,.28,1) both; }
.sigai-entrada-formulario { animation: sigai-entrada-acceso 820ms cubic-bezier(.16,.84,.28,1) 120ms both; }

@media (prefers-reduced-motion: reduce) {
  .sigai-entrada-panel,
  .sigai-entrada-formulario { animation: none; }
}
</style>
