<script setup lang="ts">
useHead({ title: 'Catálogos · SIGAI' })

const catalogos = [
  { to: '/configuracion/catalogos/categorias', etiqueta: 'Categorías', descripcion: 'Clasificación de bienes y prefijos de folio.' },
  { to: '/configuracion/catalogos/areas', etiqueta: 'Áreas', descripcion: 'Áreas responsables de cada bien.' },
  { to: '/configuracion/catalogos/ubicaciones', etiqueta: 'Ubicaciones', descripcion: 'Edificios, oficinas, almacenes y salones.' },
  { to: '/configuracion/catalogos/unidades-medida', etiqueta: 'Unidades de medida', descripcion: 'Unidades para existencias y consumibles.' },
  { to: '/configuracion/catalogos/proveedores', etiqueta: 'Proveedores', descripcion: 'Proveedores de los bienes registrados.' }
]
</script>

<template>
  <div>
    <div class="border-b border-[var(--sigai-border)] pb-6">
      <p class="sigai-kicker">Configuración institucional</p>
      <h1 class="sigai-display mt-2 text-[clamp(2.2rem,4.5vw,3.4rem)]">Catálogos</h1>
      <p class="mt-2 max-w-2xl text-sm text-[var(--sigai-muted)]">
        Cada catálogo se administra en su propia página para mantener la vista clara y el menú consistente.
      </p>
    </div>
    <div class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <NuxtLink v-for="catalogo in catalogos" :key="catalogo.to" :to="catalogo.to" class="sigai-panel sigai-risen p-5 transition-all hover:-translate-y-0.5 hover:border-[var(--sigai-primary)]">
        <p class="sigai-display text-xl">{{ catalogo.etiqueta }}</p>
        <p class="mt-2 text-sm text-[var(--sigai-muted)]">{{ catalogo.descripcion }}</p>
        <span class="mt-4 inline-block text-xs font-bold uppercase tracking-wider text-[var(--sigai-primary)]">Abrir catálogo →</span>
      </NuxtLink>
    </div>
  </div>
</template>
