import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { z } from 'zod'
import { parsear } from '../../utils/validacion'
import { traducirErrorDb } from '../../utils/errores'

const filtros = z.object({
  q: z.string().trim().max(120).optional().default(''),
  tipo: z.enum(['estudiante', 'personal', 'externo']).optional(),
  limite: z.coerce.number().int().min(1).max(200).default(50)
})

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'apartados.ver')
  const f = parsear(filtros, getQuery(event))
  const condiciones = ['s.eliminado_en IS NULL', 's.activo']
  const parametros: unknown[] = []
  if (f.q) {
    parametros.push(`%${f.q}%`)
    condiciones.push(`(nombre ILIKE $${parametros.length} OR apellidos ILIKE $${parametros.length} OR numero_control ILIKE $${parametros.length} OR correo ILIKE $${parametros.length})`)
  }
  if (f.tipo) {
    parametros.push(f.tipo)
    condiciones.push(`tipo = $${parametros.length}`)
  }
  parametros.push(f.limite)
  try {
    const { rows } = await useDb().query(
      `SELECT s.*, a.nombre AS area_nombre
         FROM solicitantes s
         LEFT JOIN areas a ON a.id = s.area_id
        WHERE ${condiciones.join(' AND ')}
        ORDER BY s.nombre
        LIMIT $${parametros.length}`,
      parametros
    )
    return rows
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
