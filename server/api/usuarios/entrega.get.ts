import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { traducirErrorDb } from '../../utils/errores'

/** Usuarios que pueden figurar como "Entregado por" en una ficha de préstamo. */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'prestamos.entregar')
  try {
    const { rows } = await useDb().query(
      `SELECT u.id, u.nombre, u.apellidos
         FROM usuarios u
         JOIN roles r ON r.id = u.rol_id
        WHERE u.eliminado_en IS NULL AND u.activo
          AND r.codigo IN ('superadministrador', 'administrador')
        ORDER BY u.nombre, u.apellidos, u.id`
    )
    return rows
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
