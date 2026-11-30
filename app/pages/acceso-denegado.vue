<script setup lang="ts">
useHead({ title: 'Acceso denegado · SIGAI' })
</script>

<template>
  <div class="mx-auto max-w-xl py-20 text-center">
    <p class="sigai-kicker">Error 403</p>
    <h1 class="sigai-display mt-4 text-6xl">Acceso denegado</h1>
    <p class="mt-6 text-sm text-[var(--color-muted)]">
      Tu usuario no cuenta con el permiso necesario para esta operación.
    </p>
    <NuxtLink to="/" class="sigai-btn sigai-btn--secondary mt-8">Volver al panel</NuxtLink>
  </div>
</template>
