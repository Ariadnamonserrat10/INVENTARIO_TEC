import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { parsear, esquemaFiltrosInventario } from '../../utils/validacion'
import { traducirErrorDb } from '../../utils/errores'

const ORDENES: Record<string, string> = {
  codigo: 'i.codigo_inventario',
  articulo: 'i.nombre_articulo',
  disponible: 'i.cantidad_disponible',
  creado: 'i.creado_en'
}

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'inventario.ver')
  const filtros = parsear(esquemaFiltrosInventario, getQuery(event))
  const condiciones = ['i.eliminado_en IS NULL']
  const parametros: unknown[] = []

  if (filtros.q) {
    parametros.push(`%${filtros.q}%`)
    const p = `$${parametros.length}`
    condiciones.push(`(i.codigo_inventario ILIKE ${p} OR i.nombre_articulo ILIKE ${p} OR i.marca ILIKE ${p} OR i.modelo ILIKE ${p} OR i.numero_serie ILIKE ${p})`)
  }
  if (filtros.categoria_id) {
    parametros.push(filtros.categoria_id)
    condiciones.push(`i.categoria_id = $${parametros.length}`)
  }
  if (filtros.area_id) {
    parametros.push(filtros.area_id)
    condiciones.push(`i.area_id = $${parametros.length}`)
  }
  if (filtros.estado) {
    parametros.push(filtros.estado)
    condiciones.push(`i.estado = $${parametros.length}`)
  }

  const donde = condiciones.join(' AND ')
  const db = useDb()
  try {
    const conteo = await db.query<{ total: number }>(`SELECT count(*)::int AS total FROM inventario i WHERE ${donde}`, parametros)
    const total = conteo.rows[0]?.total ?? 0
    const offset = (filtros.pagina - 1) * filtros.limite
    const orden = ORDENES[filtros.orden ?? ''] ?? 'i.creado_en'
    const direccion = filtros.direccion === 'asc' ? 'ASC' : 'DESC'
    const { rows } = await db.query(
      `SELECT i.*, c.nombre AS categoria_nombre,
              a.nombre AS area_nombre, um.nombre AS unidad_medida_nombre
         FROM inventario i
         LEFT JOIN categorias c ON c.id = i.categoria_id
         LEFT JOIN areas a ON a.id = i.area_id
         LEFT JOIN unidades_medida um ON um.id = i.unidad_medida_id
        WHERE ${donde}
        ORDER BY ${orden} ${direccion}, i.id DESC
        LIMIT $${parametros.length + 1} OFFSET $${parametros.length + 2}`,
      [...parametros, filtros.limite, offset]
    )
    return {
      items: rows,
      total,
      pagina: filtros.pagina,
      limite: filtros.limite,
      paginas: Math.max(1, Math.ceil(total / filtros.limite))
    }
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
