import { requirePermission, datosConexion } from '../../../utils/auth'
import { withTransaction } from '../../../utils/db'
import { parsear, esquemaAtenderIncidencia } from '../../../utils/validacion'
import { cambiarEstadoIncidencia } from '../../../utils/incidencias'
import { registrarAuditoria } from '../../../utils/auditoria'
import { fail, traducirErrorDb } from '../../../utils/errores'

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'incidencias.resolver')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const datos = parsear(esquemaAtenderIncidencia, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const actual = await cambiarEstadoIncidencia(client, id, 'en_atencion', {
        atendido_por: usuario.id,
        atendido_en: new Date()
      })
      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'incidencia_atendida',
        modulo: 'incidencias',
        entidad: 'incidencias',
        entidadId: String(id),
        descripcion: `Incidencia ${actual.folio} tomada para atención.`,
        valoresAnteriores: { estado: 'registrada' },
        valoresNuevos: { estado: 'en_atencion', observaciones: datos.observaciones },
        ip,
        userAgent
      })
      return { id, folio: actual.folio, estado: actual.estado }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
