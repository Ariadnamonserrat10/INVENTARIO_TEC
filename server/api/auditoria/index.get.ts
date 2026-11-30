import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { parsear, esquemaFiltrosAuditoria } from '../../utils/validacion'
import { traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'auditoria.ver')
  const filtros = parsear(esquemaFiltrosAuditoria, getQuery(event))
  const condiciones = ['1 = 1']
  const parametros: unknown[] = []

  if (filtros.q) {
    parametros.push(`%${filtros.q}%`)
    const p = `$${parametros.length}`
    condiciones.push(`(a.descripcion ILIKE ${p} OR a.accion ILIKE ${p} OR a.modulo ILIKE ${p} OR a.entidad ILIKE ${p} OR a.entidad_id ILIKE ${p})`)
  }
  const filtrosDirectos: Array<[unknown, string]> = [
    [filtros.usuario_id, 'a.usuario_id'],
    [filtros.modulo, 'a.modulo'],
    [filtros.accion, 'a.accion'],
    [filtros.entidad, 'a.entidad'],
    [filtros.entidad_id, 'a.entidad_id']
  ]
  for (const [valor, campo] of filtrosDirectos) {
    if (valor === undefined || valor === '') continue
    parametros.push(valor)
    condiciones.push(`${campo} = $${parametros.length}`)
  }
  if (filtros.desde) {
    parametros.push(`${filtros.desde}T00:00:00Z`)
    condiciones.push(`a.creado_en >= $${parametros.length}`)
  }
  if (filtros.hasta) {
    parametros.push(`${filtros.hasta}T23:59:59Z`)
    condiciones.push(`a.creado_en <= $${parametros.length}`)
  }

  const donde = condiciones.join(' AND ')
  const base = `
      FROM auditoria a
      LEFT JOIN usuarios u ON u.id = a.usuario_id
     WHERE ${donde}`
  const db = useDb()
  try {
    const conteo = await db.query<{ total: number }>(`SELECT count(*)::int AS total ${base}`, parametros)
    const total = conteo.rows[0]?.total ?? 0
    const offset = (filtros.pagina - 1) * filtros.limite
    const { rows } = await db.query(
      `SELECT a.id, a.usuario_id, a.accion, a.modulo, a.entidad, a.entidad_id,
              a.descripcion, a.valores_anteriores, a.valores_nuevos, a.ip, a.creado_en,
              u.nombre || ' ' || COALESCE(u.apellidos, '') AS usuario_nombre,
              u.nombre_usuario
         ${base}
        ORDER BY a.id DESC
        LIMIT $${parametros.length + 1} OFFSET $${parametros.length + 2}`,
      [...parametros, filtros.limite, offset]
    )
    const modulos = await db.query<{ modulo: string; total: number }>(
      `SELECT a.modulo, count(*)::int AS total FROM auditoria a GROUP BY a.modulo ORDER BY total DESC`
    )
    return {
      items: rows,
      total,
      pagina: filtros.pagina,
      paginas: Math.max(1, Math.ceil(total / filtros.limite)),
      modulos: modulos.rows.map((fila) => ({ ...fila, total: Number(fila.total) }))
    }
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
