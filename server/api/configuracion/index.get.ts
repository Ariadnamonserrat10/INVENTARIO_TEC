import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'configuracion.ver')
  try {
    const { rows } = await useDb().query(
      `SELECT c.clave, c.valor, c.actualizado_en,
              u.nombre || ' ' || COALESCE(u.apellidos, '') AS actualizado_por_nombre
         FROM configuracion_institucion c
         LEFT JOIN usuarios u ON u.id = c.actualizado_por
        ORDER BY c.clave`
    )
    return rows
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
