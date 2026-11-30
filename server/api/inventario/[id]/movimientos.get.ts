import { requirePermission } from '../../../utils/auth'
import { useDb } from '../../../utils/db'
import { fail, traducirErrorDb } from '../../../utils/errores'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'inventario.ver')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  try {
    const { rows } = await useDb().query(
      `SELECT m.*, u.nombre AS usuario_nombre
         FROM movimientos_inventario m
         LEFT JOIN usuarios u ON u.id = m.usuario_id
        WHERE m.inventario_id = $1
        ORDER BY m.creado_en DESC, m.id DESC`,
      [id]
    )
    return rows
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
