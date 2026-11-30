import { getUserFromEvent } from '../utils/auth'

/** Adjunta el usuario a todas las rutas API. La autorización se verifica en cada endpoint. */
export default defineEventHandler(async (event) => {
  const ruta = getRequestURL(event).pathname
  if (!ruta.startsWith('/api/') || ruta === '/api/auth/login') return

  try {
    event.context.sigaiUser = await getUserFromEvent(event)
  } catch {
    event.context.sigaiUser = null
  }
})
