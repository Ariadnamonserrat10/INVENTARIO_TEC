import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'usuarios.ver')
  try {
    const { rows } = await useDb().query(
      `SELECT u.id, u.nombre, u.apellidos, u.nombre_usuario, u.correo,
              u.rol_id, r.nombre AS rol_nombre, r.codigo AS rol_codigo,
              u.imagen_url, u.activo, u.debe_cambiar_password, u.intentos_fallidos,
              u.bloqueado_hasta, u.ultimo_acceso, u.creado_en
         FROM usuarios u
         JOIN roles r ON r.id = u.rol_id
        WHERE u.eliminado_en IS NULL
        ORDER BY u.id`
    )
    return rows
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
