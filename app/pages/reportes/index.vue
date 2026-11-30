<script setup lang="ts">
useHead({ title: 'Informes · SIGAI' })

const informes = [
  { to: '/reportes/inventario', etiqueta: 'Inventario', descripcion: 'Bienes, existencias y estados.' },
  { to: '/reportes/movimientos', etiqueta: 'Movimientos', descripcion: 'Entradas, salidas y transferencias.' },
  { to: '/reportes/prestamos', etiqueta: 'Préstamos', descripcion: 'Solicitudes, vigencias y responsables.' },
  { to: '/reportes/devoluciones', etiqueta: 'Devoluciones', descripcion: 'Recepciones y condición de los bienes.' },
  { to: '/reportes/incidencias', etiqueta: 'Incidencias', descripcion: 'Daños, extravíos y resoluciones.' }
]
</script>

<template>
  <div>
    <div class="border-b border-[var(--sigai-border)] pb-6">
      <p class="sigai-kicker">Módulo 07 · Consultas y exportación</p>
      <h1 class="sigai-display mt-2 text-[clamp(2.2rem,4.5vw,3.4rem)]">Informes</h1>
      <p class="mt-2 max-w-2xl text-sm text-[var(--sigai-muted)]">
        Consulta cada informe en su propia página y exporta los resultados cuando tu rol lo permita.
      </p>
    </div>
    <div class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <NuxtLink v-for="informe in informes" :key="informe.to" :to="informe.to" class="sigai-panel sigai-risen p-5 transition-all hover:-translate-y-0.5 hover:border-[var(--sigai-primary)]">
        <p class="sigai-display text-xl">{{ informe.etiqueta }}</p>
        <p class="mt-2 text-sm text-[var(--sigai-muted)]">{{ informe.descripcion }}</p>
        <span class="mt-4 inline-block text-xs font-bold uppercase tracking-wider text-[var(--sigai-primary)]">Abrir informe →</span>
      </NuxtLink>
    </div>
  </div>
</template>
