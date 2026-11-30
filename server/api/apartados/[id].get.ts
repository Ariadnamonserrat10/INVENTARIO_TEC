import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { fail, traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'apartados.ver')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')

  try {
    const db = useDb()
    const { rows } = await db.query(
      `SELECT a.*, i.codigo_inventario, i.nombre_articulo, i.tipo_control,
              s.nombre AS solicitante_nombre, s.apellidos AS solicitante_apellidos,
              s.tipo AS solicitante_tipo, s.numero_control, s.carrera, s.semestre,
              s.telefono, s.correo,
              ar.nombre AS area_nombre,
              u.nombre AS autoriza_nombre, c.nombre AS confirma_nombre, x.nombre AS cancela_nombre
         FROM apartados a
         JOIN inventario i ON i.id = a.inventario_id
         JOIN solicitantes s ON s.id = a.solicitante_id
         JOIN areas ar ON ar.id = a.area_id
         LEFT JOIN usuarios u ON u.id = a.autorizado_por
         LEFT JOIN usuarios c ON c.id = a.confirmado_por
         LEFT JOIN usuarios x ON x.id = a.cancelado_por
        WHERE a.id = $1`,
      [id]
    )
    const apartado = rows[0]
    if (!apartado) fail(404, 'El apartado no existe.')

    const [unidades, movimientos] = await Promise.all([
      db.query(
        `SELECT au.id, au.estado AS estado_apartado, u.id AS unidad_id,
                u.codigo_individual, u.numero_serie, u.estado AS estado_unidad
           FROM apartado_unidades au
           JOIN inventario_unidades u ON u.id = au.unidad_id
          WHERE au.apartado_id = $1
          ORDER BY u.id`,
        [id]
      ),
      db.query(
        `SELECT m.*, u.nombre AS usuario_nombre
           FROM movimientos_inventario m
           LEFT JOIN usuarios u ON u.id = m.usuario_id
          WHERE m.referencia_tipo = 'apartado' AND m.referencia_id = $1
          ORDER BY m.creado_en DESC, m.id DESC`,
        [String(id)]
      )
    ])

    return { apartado, unidades: unidades.rows, movimientos: movimientos.rows }
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
