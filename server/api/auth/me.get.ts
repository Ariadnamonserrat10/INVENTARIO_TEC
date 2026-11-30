import { requireUser, permisosEnEvento } from '../../utils/auth'
import { configuracionPublica } from '../../utils/configuracion'

export default defineEventHandler(async (event) => {
  const usuario = await requireUser(event)
  const permisos = await permisosEnEvento(event, usuario)
  const configuracion = await configuracionPublica()

  return {
    usuario: {
      id: usuario.id,
      nombre: usuario.nombre,
      apellidos: usuario.apellidos,
      nombre_usuario: usuario.nombre_usuario,
      correo: usuario.correo,
      rol_codigo: usuario.rol_codigo,
      rol_nombre: usuario.rol_nombre,
      debe_cambiar_password: usuario.debe_cambiar_password,
      tutorial_visto: usuario.tutorial_visto
    },
    permisos,
    configuracion
  }
})
