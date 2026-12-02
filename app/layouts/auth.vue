<script setup lang="ts">
const auth = useAuth()
const color = computed(() => {
  const valor = auth.colorAcento.value
  return /^#[0-9a-fA-F]{6}$/.test(valor) ? valor : '#4168C8'
})
useHead({ style: [{ innerHTML: `:root{--sigai-institucional:${color.value};}` }] })

const capacidades = [
  { titulo: 'Inventario trazable', texto: 'Altas, bajas y movimientos con folio.' },
  { titulo: 'Préstamos con control', texto: 'Autorización, entrega y devolución.' },
  { titulo: 'Incidencias atendidas', texto: 'Seguimiento hasta la resolución.' }
]
</script>

<template>
  <div class="sigai-acceso relative min-h-screen overflow-hidden bg-[var(--sigai-bg)] lg:grid lg:grid-cols-[1.06fr_0.94fr]">
    <section class="sigai-acceso-visual relative hidden overflow-hidden border-r border-[var(--sigai-border)] bg-[var(--sigai-bg-2)] px-12 py-12 lg:flex lg:flex-col lg:justify-between xl:px-20">
      <div class="sigai-aurora" aria-hidden="true">
        <span class="sigai-blob sigai-blob--1" />
        <span class="sigai-blob sigai-blob--2" />
        <span class="sigai-blob sigai-blob--3" />
      </div>
      <div class="sigai-acceso-grid absolute inset-0" aria-hidden="true" />
      <div class="sigai-scan" aria-hidden="true" />

      <div class="relative z-10 flex items-center justify-between">
        <div class="sigai-marca flex items-center gap-3">
          <span class="sigai-marca-emblema">
            <span class="sigai-marca-anillo" aria-hidden="true" />
            <span class="relative font-display text-2xl font-bold">S</span>
          </span>
          <span>
            <span class="sigai-display block text-2xl leading-none">SIGAI</span>
            <span class="sigai-kicker mt-1 block text-[0.6rem]">Inventario institucional</span>
          </span>
        </div>
        <ThemeSwitcher />
      </div>

      <div class="relative z-10 max-w-xl">
        <p class="sigai-acceso-kicker sigai-subida">Control interno de activos</p>
        <h1 class="sigai-display sigai-acceso-titulo sigai-subida" style="--retraso: 90ms">
          Cada activo,<br>
          <span class="sigai-acceso-titulo-acento">en su lugar.</span>
        </h1>
        <p class="sigai-subida mt-6 max-w-md text-sm leading-relaxed text-[var(--sigai-muted)]" style="--retraso: 170ms">
          Un solo flujo para registrar, resguardar y dar seguimiento a los bienes de la institución.
        </p>

        <ul class="mt-10 space-y-1">
          <li
            v-for="(capacidad, indice) in capacidades"
            :key="capacidad.titulo"
            class="sigai-capacidad sigai-subida"
            :style="{ '--retraso': `${250 + indice * 90}ms` }"
          >
            <span class="sigai-capacidad-punto" aria-hidden="true" />
            <span>
              <span class="block text-sm font-semibold text-[var(--sigai-text)]">{{ capacidad.titulo }}</span>
              <span class="block text-xs leading-relaxed text-[var(--sigai-muted)]">{{ capacidad.texto }}</span>
            </span>
          </li>
        </ul>

        <div class="sigai-servidor sigai-subida mt-10" style="--retraso: 540ms">
          <span class="sigai-servidor-pulso" aria-hidden="true" />
          <span class="font-mono text-[0.64rem] uppercase tracking-[0.18em] text-[var(--sigai-muted)]">
            Servidor local · rutas internas /api
          </span>
        </div>
      </div>

      <div class="relative z-10 flex items-center justify-between gap-6 border-t border-[var(--sigai-border)] pt-5 text-[0.68rem] text-[var(--sigai-faint)]">
        <p class="truncate">{{ auth.nombreInstitucion.value || 'SIGAI' }}</p>
        <p class="shrink-0 uppercase tracking-[0.16em]">Acceso restringido</p>
      </div>
    </section>

    <section class="sigai-acceso-formulario relative flex min-h-screen flex-col justify-center px-5 py-10 sm:px-10 lg:px-14">
      <div class="absolute right-5 top-5 lg:hidden"><ThemeSwitcher /></div>

      <div class="relative mx-auto flex w-full max-w-md flex-col justify-center">
        <div class="mb-8 flex items-center gap-3 lg:hidden">
          <span class="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--sigai-primary)] font-display text-xl font-bold text-[var(--sigai-primary-text)]">S</span>
          <span>
            <span class="sigai-display block text-2xl leading-none">SIGAI</span>
            <span class="sigai-kicker mt-1 block text-[0.6rem]">Inventario institucional</span>
          </span>
        </div>

        <div class="sigai-acceso-tarjeta">
          <span class="sigai-acceso-tarjeta-linea" aria-hidden="true" />
          <slot />
        </div>
      </div>
    </section>
    <AppToasts />
  </div>
</template>

<style scoped>
@keyframes sigai-fondo-deriva {
  0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
  33% { transform: translate3d(4%, -6%, 0) scale(1.08); }
  66% { transform: translate3d(-5%, 4%, 0) scale(0.96); }
}
@keyframes sigai-anillo-gira { to { transform: rotate(360deg); } }
@keyframes sigai-anillo-contra { to { transform: rotate(-360deg); } }
@keyframes sigai-escaneo {
  0% { transform: translateY(-20%); opacity: 0; }
  12% { opacity: .55; }
  88% { opacity: .55; }
  100% { transform: translateY(620%); opacity: 0; }
}
@keyframes sigai-subida {
  from { opacity: 0; transform: translateY(18px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes sigai-latido {
  0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--sigai-success) 55%, transparent); }
  70% { box-shadow: 0 0 0 7px transparent; }
}
@keyframes sigai-brillo-tarjeta {
  0%, 100% { opacity: .45; }
  50% { opacity: .9; }
}

.sigai-acceso-visual { isolation: isolate; }
.sigai-aurora { position: absolute; inset: -25%; pointer-events: none; }
.sigai-blob {
  position: absolute;
  width: 46%;
  aspect-ratio: 1;
  border-radius: 50%;
  filter: blur(70px);
  opacity: .5;
  will-change: transform;
}
.sigai-blob--1 {
  top: 4%; left: 2%;
  background: color-mix(in srgb, var(--sigai-primary) 55%, transparent);
  animation: sigai-fondo-deriva 18s ease-in-out infinite;
}
.sigai-blob--2 {
  right: -2%; top: 26%;
  background: color-mix(in srgb, var(--sigai-info) 38%, transparent);
  animation: sigai-fondo-deriva 22s ease-in-out -6s infinite reverse;
}
.sigai-blob--3 {
  bottom: 2%; left: 22%;
  background: color-mix(in srgb, var(--sigai-success) 26%, transparent);
  animation: sigai-fondo-deriva 26s ease-in-out -12s infinite;
}
.sigai-acceso-grid {
  opacity: .5;
  background-image:
    linear-gradient(to right, var(--sigai-grid-line) 1px, transparent 1px),
    linear-gradient(to bottom, var(--sigai-grid-line) 1px, transparent 1px);
  background-size: 56px 56px;
  mask-image: radial-gradient(circle at 30% 40%, #000 30%, transparent 78%);
}
.sigai-scan {
  position: absolute;
  left: 0;
  right: 0;
  top: 8%;
  height: 1px;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--sigai-primary) 70%, transparent), transparent);
  animation: sigai-escaneo 7s ease-in-out 1.2s infinite;
  pointer-events: none;
}

.sigai-marca-emblema {
  position: relative;
  display: flex;
  height: 2.9rem;
  width: 2.9rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.9rem;
  border: 1px solid var(--sigai-primary);
  color: var(--sigai-primary);
  background: var(--sigai-primary-soft);
  box-shadow: 0 12px 30px -22px var(--sigai-primary);
}
.sigai-marca-anillo {
  position: absolute;
  inset: -5px;
  border-radius: 1.1rem;
  border: 1px dashed color-mix(in srgb, var(--sigai-primary) 55%, transparent);
  animation: sigai-anillo-gira 22s linear infinite;
}
.sigai-marca-anillo::after {
  content: '';
  position: absolute;
  inset: 4px;
  border-radius: 0.8rem;
  border: 1px solid color-mix(in srgb, var(--sigai-primary) 24%, transparent);
  animation: sigai-anillo-contra 14s linear infinite;
}

.sigai-acceso-kicker {
  display: inline-flex;
  align-items: center;
  gap: .6rem;
  font-family: var(--font-mono);
  font-size: .62rem;
  letter-spacing: .22em;
  text-transform: uppercase;
  color: var(--sigai-primary);
}
.sigai-acceso-kicker::before {
  content: '';
  width: 1.9rem;
  height: 1px;
  background: var(--sigai-primary);
}
.sigai-acceso-titulo {
  margin-top: 1.1rem;
  font-size: clamp(2.9rem, 4.6vw, 4.4rem);
  line-height: .94;
  letter-spacing: -0.03em;
}
.sigai-acceso-titulo-acento {
  background: linear-gradient(100deg, var(--sigai-primary), color-mix(in srgb, var(--sigai-primary) 45%, var(--sigai-text)));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.sigai-capacidad {
  display: flex;
  align-items: flex-start;
  gap: .8rem;
  border: 1px solid transparent;
  border-radius: .8rem;
  padding: .65rem .8rem;
  transition: border-color 220ms ease, background-color 220ms ease, transform 220ms ease;
}
.sigai-capacidad:hover {
  border-color: var(--sigai-border);
  background: color-mix(in srgb, var(--sigai-surface) 55%, transparent);
  transform: translateX(4px);
}
.sigai-capacidad-punto {
  margin-top: .3rem;
  height: .5rem;
  width: .5rem;
  flex: 0 0 auto;
  border-radius: 999px;
  background: var(--sigai-primary);
  box-shadow: 0 0 0 4px var(--sigai-primary-soft);
}
.sigai-servidor {
  display: inline-flex;
  align-items: center;
  gap: .7rem;
  border-radius: 999px;
  border: 1px solid var(--sigai-border);
  background: color-mix(in srgb, var(--sigai-surface) 60%, transparent);
  padding: .45rem .9rem;
}
.sigai-servidor-pulso {
  height: .45rem;
  width: .45rem;
  border-radius: 999px;
  background: var(--sigai-success);
  animation: sigai-latido 2.4s ease-out infinite;
}

.sigai-subida { animation: sigai-subida 760ms cubic-bezier(.16,.84,.28,1) both; animation-delay: var(--retraso, 0ms); }

.sigai-acceso-formulario { animation: sigai-subida 820ms cubic-bezier(.16,.84,.28,1) 100ms both; }

.sigai-acceso-tarjeta {
  position: relative;
  overflow: hidden;
  border-radius: 1.35rem;
  border: 1px solid var(--sigai-border);
  background: color-mix(in srgb, var(--sigai-surface) 92%, transparent);
  padding: clamp(1.4rem, 3vw, 2.4rem);
  box-shadow: var(--sigai-shadow);
  backdrop-filter: blur(14px);
}
.sigai-acceso-tarjeta-linea {
  position: absolute;
  inset: 0 0 auto;
  height: 3px;
  background: linear-gradient(90deg, transparent, var(--sigai-primary), color-mix(in srgb, var(--sigai-primary) 25%, transparent));
  animation: sigai-brillo-tarjeta 4.5s ease-in-out infinite;
}

@media (prefers-reduced-motion: reduce) {
  .sigai-subida,
  .sigai-acceso-formulario,
  .sigai-blob,
  .sigai-scan,
  .sigai-marca-anillo,
  .sigai-marca-anillo::after,
  .sigai-servidor-pulso,
  .sigai-acceso-tarjeta-linea { animation: none; }
  .sigai-capacidad:hover { transform: none; }
}
</style>
