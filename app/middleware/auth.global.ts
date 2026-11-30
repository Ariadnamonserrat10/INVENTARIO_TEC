export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return

  const publicas = new Set(['/login', '/acceso-denegado'])
  const auth = useAuth()

  if (!auth.usuario.value) await auth.fetchMe()

  if (!auth.usuario.value) {
    if (!publicas.has(to.path)) return navigateTo('/login')
    return
  }

  if (to.path === '/login') {
    return navigateTo(auth.usuario.value.debe_cambiar_password ? '/cambiar-password' : '/')
  }

  if (auth.usuario.value.debe_cambiar_password && to.path !== '/cambiar-password') {
    return navigateTo('/cambiar-password')
  }

  if (!auth.usuario.value.debe_cambiar_password && to.path === '/cambiar-password') {
    return navigateTo('/')
  }
})
