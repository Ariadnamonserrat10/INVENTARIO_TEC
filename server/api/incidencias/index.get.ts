import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { parsear, esquemaFiltrosIncidencias } from '../../utils/validacion'
import { traducirErrorDb } from '../../utils/errores'

const ORDENES: Record<string, string> = {
  folio: 'i.folio',
  fecha: 'i.creado_en',
  estado: 'i.estado',
  gravedad: "CASE i.gravedad WHEN 'alta' THEN 3 WHEN 'media' THEN 2 ELSE 1 END"
}

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'incidencias.ver')
  const filtros = parsear(esquemaFiltrosIncidencias, getQuery(event))
  const condiciones = ['1 = 1']
  const parametros: unknown[] = []

  if (filtros.q) {
    parametros.push(`%${filtros.q}%`)
    const p = `$${parametros.length}`
    condiciones.push(`(
      i.folio ILIKE ${p} OR i.descripcion ILIKE ${p}
      OR inv.codigo_inventario ILIKE ${p} OR inv.nombre_articulo ILIKE ${p}
      OR p.folio ILIKE ${p}
    )`)
  }
  if (filtros.estado) {
    parametros.push(filtros.estado)
    condiciones.push(`i.estado = $${parametros.length}`)
  }
  if (filtros.tipo) {
    parametros.push(filtros.tipo)
    condiciones.push(`i.tipo = $${parametros.length}`)
  }
  if (filtros.gravedad) {
    parametros.push(filtros.gravedad)
    condiciones.push(`i.gravedad = $${parametros.length}`)
  }
  if (filtros.inventario_id) {
    parametros.push(filtros.inventario_id)
    condiciones.push(`i.inventario_id = $${parametros.length}`)
  }
  if (filtros.prestamo_id) {
    parametros.push(filtros.prestamo_id)
    condiciones.push(`i.prestamo_id = $${parametros.length}`)
  }
  if (filtros.desde) {
    parametros.push(`${filtros.desde}T00:00:00Z`)
    condiciones.push(`i.creado_en >= $${parametros.length}`)
  }
  if (filtros.hasta) {
    parametros.push(`${filtros.hasta}T23:59:59Z`)
    condiciones.push(`i.creado_en <= $${parametros.length}`)
  }

  const donde = condiciones.join(' AND ')
  const db = useDb()
  try {
    const base = `
        FROM incidencias i
        JOIN inventario inv ON inv.id = i.inventario_id
        LEFT JOIN prestamos p ON p.id = i.prestamo_id
        LEFT JOIN usuarios u ON u.id = i.reportado_por
       WHERE ${donde}`
    const conteo = await db.query<{ total: number }>(`SELECT count(*)::int AS total ${base}`, parametros)
    const total = conteo.rows[0]?.total ?? 0
    const offset = (filtros.pagina - 1) * filtros.limite
    const { rows } = await db.query(
      `SELECT i.*, inv.codigo_inventario, inv.nombre_articulo,
              p.folio AS prestamo_folio, u.nombre AS reportado_nombre,
              (SELECT count(*)::int FROM incidencia_resoluciones ir WHERE ir.incidencia_id = i.id) AS resoluciones
         ${base}
        ORDER BY ${ORDENES[filtros.orden] ?? 'i.creado_en'} ${filtros.direccion === 'asc' ? 'ASC' : 'DESC'}, i.id DESC
        LIMIT $${parametros.length + 1} OFFSET $${parametros.length + 2}`,
      [...parametros, filtros.limite, offset]
    )
    const resumen = await db.query<{ estado: string; tipo: string; total: number }>(
      `SELECT estado, tipo, count(*)::int AS total FROM incidencias GROUP BY estado, tipo`
    )
    const indicadores: Record<string, number> = { registradas: 0, en_atencion: 0, resueltas: 0 }
    for (const fila of resumen.rows) {
      const clave = fila.estado === 'resuelta' ? 'resueltas' : fila.estado
      indicadores[clave] = (indicadores[clave] ?? 0) + Number(fila.total)
    }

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
