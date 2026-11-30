import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { parsear, esquemaFiltrosPrestamos } from '../../utils/validacion'
import { traducirErrorDb } from '../../utils/errores'

const ORDENES: Record<string, string> = {
  folio: 'p.folio',
  fecha: 'p.fecha_solicitud',
  limite: 'p.fecha_limite',
  estado: 'p.estado'
}

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'prestamos.ver')
  const filtros = parsear(esquemaFiltrosPrestamos, getQuery(event))
  const condiciones = ['1 = 1']
  const parametros: unknown[] = []

  if (filtros.q) {
    parametros.push(`%${filtros.q}%`)
    const p = `$${parametros.length}`
    condiciones.push(`(p.folio ILIKE ${p} OR s.nombre ILIKE ${p} OR s.numero_control ILIKE ${p} OR p.motivo ILIKE ${p})`)
  }
  if (filtros.estado) {
    parametros.push(filtros.estado)
    condiciones.push(`p.estado = $${parametros.length}`)
  }
  if (filtros.solicitante_id) {
    parametros.push(filtros.solicitante_id)
    condiciones.push(`p.solicitante_id = $${parametros.length}`)
  }
  if (filtros.area_id) {
    parametros.push(filtros.area_id)
    condiciones.push(`p.area_id = $${parametros.length}`)
  }
  if (filtros.desde) {
    parametros.push(`${filtros.desde}T00:00:00Z`)
    condiciones.push(`p.fecha_solicitud >= $${parametros.length}`)
  }
  if (filtros.hasta) {
    parametros.push(`${filtros.hasta}T23:59:59Z`)
    condiciones.push(`p.fecha_solicitud <= $${parametros.length}`)
  }

  const donde = condiciones.join(' AND ')
  const db = useDb()
  try {
    const conteo = await db.query<{ total: number }>(
      `SELECT count(*)::int AS total
         FROM prestamos p
         JOIN solicitantes s ON s.id = p.solicitante_id
        WHERE ${donde}`,
      parametros
    )
    const total = conteo.rows[0]?.total ?? 0
    const offset = (filtros.pagina - 1) * filtros.limite
    const { rows } = await db.query(
      `SELECT p.*, s.nombre AS solicitante_nombre, s.apellidos AS solicitante_apellidos,
              s.numero_control, s.tipo AS solicitante_tipo,
              ar.nombre AS area_nombre, a.folio AS apartado_folio,
              (SELECT count(*)::int FROM prestamo_detalles pd WHERE pd.prestamo_id = p.id) AS articulos,
              (SELECT COALESCE(sum(pd.cantidad), 0)::int FROM prestamo_detalles pd WHERE pd.prestamo_id = p.id) AS unidades,
              (p.fecha_limite < now()) AS vencido
         FROM prestamos p
         JOIN solicitantes s ON s.id = p.solicitante_id
         JOIN areas ar ON ar.id = p.area_id
         LEFT JOIN apartados a ON a.id = p.apartado_id
        WHERE ${donde}
        ORDER BY ${ORDENES[filtros.orden] ?? 'p.fecha_solicitud'} ${filtros.direccion === 'asc' ? 'ASC' : 'DESC'}, p.id DESC
        LIMIT $${parametros.length + 1} OFFSET $${parametros.length + 2}`,
      [...parametros, filtros.limite, offset]
    )
    const indicadores = await db.query<{ estado: string; total: number }>(
      'SELECT estado, count(*)::int AS total FROM prestamos GROUP BY estado'
    )
    const resumen: Record<string, number> = {}
    for (const fila of indicadores.rows) resumen[fila.estado] = fila.total

    return {
      items: rows,
      total,
      pagina: filtros.pagina,
      paginas: Math.max(1, Math.ceil(total / filtros.limite)),
      resumen
    }
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
