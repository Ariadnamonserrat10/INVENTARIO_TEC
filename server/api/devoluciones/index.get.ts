import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { parsear, esquemaFiltrosDevoluciones } from '../../utils/validacion'
import { traducirErrorDb } from '../../utils/errores'

const ORDENES: Record<string, string> = {
  folio: 'd.folio',
  fecha: 'd.fecha',
  estado: 'd.estado'
}

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'devoluciones.ver')
  const filtros = parsear(esquemaFiltrosDevoluciones, getQuery(event))
  const condiciones = ['1 = 1']
  const parametros: unknown[] = []

  if (filtros.q) {
    parametros.push(`%${filtros.q}%`)
    const p = `$${parametros.length}`
    condiciones.push(`(d.folio ILIKE ${p} OR p.folio ILIKE ${p} OR s.nombre ILIKE ${p} OR i.nombre_articulo ILIKE ${p})`)
  }
  if (filtros.estado) {
    parametros.push(filtros.estado)
    condiciones.push(`d.estado = $${parametros.length}`)
  }
  if (filtros.condicion) {
    parametros.push(filtros.condicion)
    condiciones.push(`EXISTS (
      SELECT 1 FROM devolucion_detalles dd
       WHERE dd.devolucion_id = d.id AND dd.condicion = $${parametros.length}
    )`)
  }
  if (filtros.prestamo_id) {
    parametros.push(filtros.prestamo_id)
    condiciones.push(`d.prestamo_id = $${parametros.length}`)
  }
  if (filtros.desde) {
    parametros.push(`${filtros.desde}T00:00:00Z`)
    condiciones.push(`d.fecha >= $${parametros.length}`)
  }
  if (filtros.hasta) {
    parametros.push(`${filtros.hasta}T23:59:59Z`)
    condiciones.push(`d.fecha <= $${parametros.length}`)
  }

  const donde = condiciones.join(' AND ')
  const db = useDb()
  try {
    const conteo = await db.query<{ total: number }>(
      `SELECT count(*)::int AS total
         FROM devoluciones d
         JOIN prestamos p ON p.id = d.prestamo_id
         JOIN solicitantes s ON s.id = p.solicitante_id
         JOIN devolucion_detalles dd ON dd.devolucion_id = d.id
         JOIN prestamo_detalles pd ON pd.id = dd.prestamo_detalle_id
         JOIN inventario i ON i.id = pd.inventario_id
        WHERE ${donde}`,
      parametros
    )
    const total = conteo.rows[0]?.total ?? 0
    const offset = (filtros.pagina - 1) * filtros.limite
    const { rows } = await db.query(
      `SELECT d.*, p.folio AS prestamo_folio, p.estado AS prestamo_estado,
              s.nombre AS solicitante_nombre, s.apellidos AS solicitante_apellidos,
              u.nombre AS registrado_por_nombre,
              (SELECT count(*)::int FROM devolucion_detalles dd WHERE dd.devolucion_id = d.id) AS articulos,
              (SELECT COALESCE(sum(dd.cantidad), 0)::int FROM devolucion_detalles dd WHERE dd.devolucion_id = d.id) AS unidades
         FROM devoluciones d
         JOIN prestamos p ON p.id = d.prestamo_id
         JOIN solicitantes s ON s.id = p.solicitante_id
         LEFT JOIN usuarios u ON u.id = d.registrado_por
        WHERE ${donde}
        ORDER BY ${ORDENES[filtros.orden] ?? 'd.fecha'} ${filtros.direccion === 'asc' ? 'ASC' : 'DESC'}, d.id DESC
        LIMIT $${parametros.length + 1} OFFSET $${parametros.length + 2}`,
      [...parametros, filtros.limite, offset]
    )
    const resumen = await db.query<{ estado: string; total: number }>(
      'SELECT estado, count(*)::int AS total FROM devoluciones GROUP BY estado'
    )
    const indicadores: Record<string, number> = {}
    for (const fila of resumen.rows) indicadores[fila.estado] = fila.total

    return {
      items: rows,
      total,
      pagina: filtros.pagina,
      paginas: Math.max(1, Math.ceil(total / filtros.limite)),
      resumen: indicadores
    }
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
