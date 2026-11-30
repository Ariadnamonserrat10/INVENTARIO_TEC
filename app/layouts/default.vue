<script setup lang="ts">
const auth = useAuth()
const shell = useShell()
useTutorial().observarPrimerAcceso()
const anio = new Date().getFullYear()
const color = computed(() => {
  const valor = auth.colorAcento.value
  return /^#[0-9a-fA-F]{6}$/.test(valor) ? valor : '#4168C8'
})

useHead({
  style: [{ innerHTML: `:root{--sigai-institucional:${color.value};}` }]
})
</script>

<template>
  <div class="sigai-app-shell min-h-screen">
    <AppSidebar />
    <div
      class="flex min-h-screen flex-col transition-[padding] duration-500 ease-out"
      :class="shell.oculta.value ? 'lg:pl-0' : 'lg:pl-[276px]'"
    >
      <AppHeader />
      <main class="mx-auto w-full max-w-[1680px] flex-1 px-4 py-7 sm:px-6 lg:px-10 lg:py-10">
        <slot />
      </main>
      <footer class="sigai-no-imprimir border-t border-[var(--sigai-border)] px-6 py-5 text-center text-[0.68rem] tracking-wide text-[var(--sigai-faint)]">
        © {{ anio }} · SIGAI
      </footer>
    </div>
    <AppToasts />
    <ConfirmacionGlobal />
    <GuiaTutorial />
  </div>
</template>
