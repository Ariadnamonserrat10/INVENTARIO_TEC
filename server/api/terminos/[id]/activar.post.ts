import { requirePermission, datosConexion } from '../../../utils/auth'
import { withTransaction } from '../../../utils/db'
import { registrarAuditoria } from '../../../utils/auditoria'
import { fail, traducirErrorDb } from '../../../utils/errores'

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'terminos.editar')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const termino = await client.query<{ id: number; version: number; activo: boolean }>(
        'SELECT id, version, activo FROM terminos_condiciones WHERE id = $1 FOR UPDATE',
        [id]
      )
      const actual = termino.rows[0]
      if (!actual) fail(404, 'La versión de términos no existe.')
      if (actual.activo) return { id, version: actual.version, activo: true }

      await client.query('UPDATE terminos_condiciones SET activo = false WHERE activo')
      await client.query('UPDATE terminos_condiciones SET activo = true WHERE id = $1', [id])

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'terminos_activados',
        modulo: 'terminos',
        entidad: 'terminos_condiciones',
        entidadId: String(id),
        descripcion: `Se activó la versión ${actual.version} de términos y condiciones.`,
        valoresAnteriores: { activo: false },
        valoresNuevos: { activo: true, version: actual.version },
        ip,
        userAgent
      })

      return { id, version: actual.version, activo: true }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
