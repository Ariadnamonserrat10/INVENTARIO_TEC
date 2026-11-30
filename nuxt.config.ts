import tailwindcss from '@tailwindcss/vite'

// Evita el destello de tema: se aplica antes de que Vue hidrate la aplicación.
const temaInicial = `(function(){try{var m=localStorage.getItem('sigai-tema')||'system';var o=window.matchMedia('(prefers-color-scheme: dark)').matches;var d=m==='dark'||(m==='system'&&o);document.documentElement.setAttribute('data-theme',d?'dark':'light');document.documentElement.style.colorScheme=d?'dark':'light'}catch(e){document.documentElement.setAttribute('data-theme','dark');document.documentElement.style.colorScheme='dark'}})();`

export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  ssr: false,
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  components: [{ path: '~/components', pathPrefix: false }],
  vite: {
    plugins: [tailwindcss()]
  },
  runtimeConfig: {
    databaseUrl: process.env.DATABASE_URL ?? ''
  },
  app: {
    head: {
      title: 'SIGAI',
      htmlAttrs: { lang: 'es-MX' },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'theme-color', content: '#15171B' },
        { name: 'description', content: 'Sistema Integral de Gestión de Activos Institucionales' }
      ],
      style: [
        { innerHTML: 'html:not([data-theme]) body{opacity:0}', tagPosition: 'head' }
      ],
      script: [
        { innerHTML: temaInicial, tagPosition: 'head' }
      ]
    },
    pageTransition: { name: 'sigai-page', mode: 'out-in' }
  }
})
