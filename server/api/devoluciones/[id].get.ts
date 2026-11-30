import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'devoluciones.ver')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Identificador inválido.' })
  }

  const db = useDb()
  try {
    const cabecera = await db.query(
      `SELECT d.*, p.folio AS prestamo_folio, p.estado AS prestamo_estado,
              s.nombre AS solicitante_nombre, s.apellidos AS solicitante_apellidos,
              u.nombre AS registrado_por_nombre
         FROM devoluciones d
         JOIN prestamos p ON p.id = d.prestamo_id
         JOIN solicitantes s ON s.id = p.solicitante_id
         LEFT JOIN usuarios u ON u.id = d.registrado_por
        WHERE d.id = $1`,
      [id]
    )
    const devolucion = cabecera.rows[0]
    if (!devolucion) {
      throw createError({ statusCode: 404, statusMessage: 'La devolución no existe.' })
    }

    const detalles = await db.query(
      `SELECT dd.*, pd.cantidad AS cantidad_solicitada, pd.cantidad_devuelta,
              i.id AS inventario_id, i.codigo_inventario, i.nombre_articulo
         FROM devolucion_detalles dd
         JOIN prestamo_detalles pd ON pd.id = dd.prestamo_detalle_id
         JOIN inventario i ON i.id = pd.inventario_id
        WHERE dd.devolucion_id = $1
        ORDER BY dd.id`,
      [id]
    )
    const unidades = await db.query(
      `SELECT du.*, iu.codigo_individual, iu.numero_serie
         FROM devolucion_unidades du
         JOIN devolucion_detalles dd ON dd.id = du.devolucion_detalle_id
         JOIN inventario_unidades iu ON iu.id = du.unidad_id
        WHERE dd.devolucion_id = $1
        ORDER BY du.id`,
      [id]
    )
    const movimientos = await db.query(
      `SELECT m.folio, m.tipo_movimiento, m.cantidad,
              m.observaciones AS condicion, m.motivo, m.creado_en
         FROM movimientos_inventario m
        WHERE m.referencia_tipo = 'devolucion' AND m.referencia_id = $1
        ORDER BY m.id`,
      [id]
    )

    return {
      devolucion,
      detalles: detalles.rows,
      unidades: unidades.rows,
      movimientos: movimientos.rows
    }
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
