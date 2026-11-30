import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'prestamos.ver')
  try {
    const { rows } = await useDb().query(
      `SELECT t.id, t.version, t.contenido, t.activo, t.creado_en,
              u.nombre AS creado_por_nombre
         FROM terminos_condiciones t
         LEFT JOIN usuarios u ON u.id = t.creado_por
        ORDER BY t.version DESC`
    )
    return rows
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
