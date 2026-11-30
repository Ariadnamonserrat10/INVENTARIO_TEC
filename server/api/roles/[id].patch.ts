import { requirePermission, datosConexion } from '../../utils/auth'
import { withTransaction } from '../../utils/db'
import { parsear, esquemaPermisosRol } from '../../utils/validacion'
import { registrarAuditoria } from '../../utils/auditoria'
import { fail, traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'roles.editar')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const datos = parsear(esquemaPermisosRol, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const rol = await client.query<{ id: number; codigo: string }>(
        'SELECT id, codigo FROM roles WHERE id = $1 AND activo FOR UPDATE',
        [id]
      )
      const actual = rol.rows[0]
      if (!actual) fail(404, 'El rol no existe o está inactivo.')
      if (actual.codigo === 'superadministrador') {
        fail(400, 'Los permisos del superadministrador no pueden modificarse.')
      }

      const validos = await client.query<{ id: number; codigo: string }>('SELECT id, codigo FROM permisos')
      const porCodigo = new Map(validos.rows.map((permiso) => [permiso.codigo, permiso.id]))
      const desconocidos = datos.permisos.filter((codigo) => !porCodigo.has(codigo))
      if (desconocidos.length) fail(400, `Permisos desconocidos: ${desconocidos.join(', ')}.`)

      const anteriores = await client.query<{ codigo: string }>(
        `SELECT p.codigo FROM rol_permisos rp JOIN permisos p ON p.id = rp.permiso_id WHERE rp.rol_id = $1`,
        [id]
      )
      await client.query('DELETE FROM rol_permisos WHERE rol_id = $1', [id])
      for (const codigo of datos.permisos) {
        await client.query(
          'INSERT INTO rol_permisos (rol_id, permiso_id) VALUES ($1, $2)',
          [id, porCodigo.get(codigo)]
        )
      }

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'rol_permisos_actualizados',
        modulo: 'roles',
        entidad: 'roles',
        entidadId: String(id),
        descripcion: `Se actualizaron los permisos del rol ${actual.codigo}.`,
        valoresAnteriores: { permisos: anteriores.rows.map((fila) => fila.codigo) },
        valoresNuevos: { permisos: datos.permisos },
        ip,
        userAgent
      })

      return { id, codigo: actual.codigo, permisos: datos.permisos }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
