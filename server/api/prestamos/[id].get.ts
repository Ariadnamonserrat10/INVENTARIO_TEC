import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { fail, traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'prestamos.ver')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')

  try {
    const db = useDb()
    const { rows } = await db.query(
      `SELECT p.*, s.nombre AS solicitante_nombre, s.apellidos AS solicitante_apellidos,
              s.tipo AS solicitante_tipo, s.numero_control, s.carrera, s.semestre,
              s.telefono, s.correo,
              ar.nombre AS area_nombre, a.folio AS apartado_folio,
              u.nombre AS autoriza_nombre, e.nombre AS entrega_nombre,
              x.nombre AS cancela_nombre
         FROM prestamos p
         JOIN solicitantes s ON s.id = p.solicitante_id
         JOIN areas ar ON ar.id = p.area_id
         LEFT JOIN apartados a ON a.id = p.apartado_id
         LEFT JOIN usuarios u ON u.id = p.autorizado_por
         LEFT JOIN usuarios e ON e.id = p.entregado_por
         LEFT JOIN usuarios x ON x.id = p.cancelado_por
        WHERE p.id = $1`,
      [id]
    )
    const prestamo = rows[0]
    if (!prestamo) fail(404, 'El préstamo no existe.')

    const [detalles, unidades, movimientos, aceptaciones, devoluciones] = await Promise.all([
      db.query(
        `SELECT pd.id, pd.cantidad, pd.cantidad_devuelta, pd.estado,
                i.id AS inventario_id, i.codigo_inventario, i.nombre_articulo, i.tipo_control,
                GREATEST(pd.cantidad - pd.cantidad_devuelta, 0) AS pendiente
           FROM prestamo_detalles pd
           JOIN inventario i ON i.id = pd.inventario_id
          WHERE pd.prestamo_id = $1
          ORDER BY i.codigo_inventario`,
        [id]
      ),
      db.query(
        `SELECT pdu.id, pdu.estado AS estado_reserva, pdu.entregada,
                u.id AS unidad_id, u.codigo_individual, u.numero_serie, u.estado AS estado_unidad,
                pd.id AS detalle_id, i.codigo_inventario
           FROM prestamo_detalle_unidades pdu
           JOIN prestamo_detalles pd ON pd.id = pdu.detalle_id
           JOIN inventario_unidades u ON u.id = pdu.unidad_id
           JOIN inventario i ON i.id = pd.inventario_id
          WHERE pd.prestamo_id = $1
          ORDER BY i.codigo_inventario, u.id`,
        [id]
      ),
      db.query(
        `SELECT m.*, u.nombre AS usuario_nombre
           FROM movimientos_inventario m
           LEFT JOIN usuarios u ON u.id = m.usuario_id
          WHERE m.referencia_tipo = 'prestamo' AND m.referencia_id = $1
          ORDER BY m.creado_en DESC, m.id DESC`,
        [String(id)]
      ),
      db.query(
        `SELECT a.id, a.forma_aceptacion, a.identidad_solicitante, a.fecha,
                t.version, t.contenido
           FROM aceptaciones_terminos a
           JOIN terminos_condiciones t ON t.id = a.termino_id
          WHERE a.prestamo_id = $1`,
        [id]
      ),
      db.query(
        `SELECT d.id, d.folio, d.fecha, d.estado, d.observaciones,
                u.nombre AS registrado_nombre,
                (SELECT COALESCE(sum(dd.cantidad), 0)::int FROM devolucion_detalles dd WHERE dd.devolucion_id = d.id) AS unidades
           FROM devoluciones d
           LEFT JOIN usuarios u ON u.id = d.registrado_por
          WHERE d.prestamo_id = $1
          ORDER BY d.fecha DESC, d.id DESC`,
        [id]
      )
    ])

    return {
      prestamo,
      detalles: detalles.rows,
      unidades: unidades.rows,
      movimientos: movimientos.rows,
      aceptaciones: aceptaciones.rows,
      devoluciones: devoluciones.rows
    }
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
