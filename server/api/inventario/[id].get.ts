import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { fail, traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'inventario.ver')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')

  try {
    const db = useDb()
    const { rows } = await db.query(
      `SELECT i.*, c.nombre AS categoria_nombre,
              a.nombre AS area_nombre, um.nombre AS unidad_medida_nombre,
              p.nombre AS proveedor_nombre, ub.ubicacion_especifica
         FROM inventario i
         LEFT JOIN categorias c ON c.id = i.categoria_id
         LEFT JOIN areas a ON a.id = i.area_id
         LEFT JOIN unidades_medida um ON um.id = i.unidad_medida_id
         LEFT JOIN proveedores p ON p.id = i.proveedor_id
         LEFT JOIN ubicaciones ub ON ub.id = i.ubicacion_id
        WHERE i.id = $1 AND i.eliminado_en IS NULL`,
      [id]
    )
    const articulo = rows[0]
    if (!articulo) fail(404, 'El artículo no existe.')

    const [unidades, movimientos] = await Promise.all([
      db.query('SELECT * FROM inventario_unidades WHERE inventario_id = $1 ORDER BY id', [id]),
      db.query(
        `SELECT m.*, u.nombre AS usuario_nombre, ao.nombre AS area_origen_nombre, ad.nombre AS area_destino_nombre
           FROM movimientos_inventario m
           LEFT JOIN usuarios u ON u.id = m.usuario_id
           LEFT JOIN areas ao ON ao.id = m.area_origen_id
           LEFT JOIN areas ad ON ad.id = m.area_destino_id
          WHERE m.inventario_id = $1
          ORDER BY m.creado_en DESC, m.id DESC
          LIMIT 100`,
        [id]
      )
    ])

    return { articulo, unidades: unidades.rows, movimientos: movimientos.rows }
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
