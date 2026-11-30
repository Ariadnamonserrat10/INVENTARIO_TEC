import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'incidencias.ver')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Identificador inválido.' })
  }

  const db = useDb()
  try {
    const cabecera = await db.query(
      `SELECT i.*, inv.codigo_inventario, inv.nombre_articulo, inv.tipo_control,
              iu.codigo_individual, iu.numero_serie,
              p.folio AS prestamo_folio, d.folio AS devolucion_folio,
              u.nombre AS reportado_nombre, a.nombre AS atendido_nombre
         FROM incidencias i
         JOIN inventario inv ON inv.id = i.inventario_id
         LEFT JOIN inventario_unidades iu ON iu.id = i.unidad_id
         LEFT JOIN prestamos p ON p.id = i.prestamo_id
         LEFT JOIN devoluciones d ON d.id = i.devolucion_id
         LEFT JOIN usuarios u ON u.id = i.reportado_por
         LEFT JOIN usuarios a ON a.id = i.atendido_por
        WHERE i.id = $1`,
      [id]
    )
    const incidencia = cabecera.rows[0]
    if (!incidencia) {
      throw createError({ statusCode: 404, statusMessage: 'La incidencia no existe.' })
    }

    const [resoluciones, movimientos] = await Promise.all([
      db.query(
        `SELECT ir.*, u.nombre AS responsable_nombre
           FROM incidencia_resoluciones ir
           JOIN usuarios u ON u.id = ir.responsable_id
          WHERE ir.incidencia_id = $1
          ORDER BY ir.fecha DESC, ir.id DESC`,
        [id]
      ),
      db.query(
        `SELECT m.folio, m.tipo_movimiento, m.cantidad, m.observaciones, m.motivo, m.creado_en
           FROM movimientos_inventario m
          WHERE m.referencia_tipo = 'incidencia' AND m.referencia_id = $1
          ORDER BY m.id`,
        [String(id)]
      )
    ])

    return {
      incidencia,
      resoluciones: resoluciones.rows,
      movimientos: movimientos.rows
    }
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
