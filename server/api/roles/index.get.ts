import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'roles.ver')
  try {
    const db = useDb()
    const roles = await db.query(
      `SELECT r.id, r.codigo, r.nombre, r.descripcion, r.activo,
              count(u.id) FILTER (WHERE u.eliminado_en IS NULL)::int AS usuarios
         FROM roles r
         LEFT JOIN usuarios u ON u.rol_id = r.id
        GROUP BY r.id
        ORDER BY r.id`
    )
    const permisos = await db.query(
      `SELECT p.id, p.codigo, p.nombre, p.modulo FROM permisos p ORDER BY p.modulo, p.codigo`
    )
    const asignados = await db.query(
      `SELECT rp.rol_id, p.codigo FROM rol_permisos rp JOIN permisos p ON p.id = rp.permiso_id`
    )
    const porRol: Record<string, string[]> = {}
    for (const fila of asignados.rows as Array<{ rol_id: number; codigo: string }>) {
      (porRol[fila.rol_id] ??= []).push(fila.codigo)
    }
    return {
      roles: roles.rows.map((rol) => ({ ...rol, permisos: porRol[String(rol.id)] ?? [] })),
      permisos: permisos.rows
    }
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
