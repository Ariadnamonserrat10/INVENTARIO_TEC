import { requirePermission, datosConexion } from '../../../utils/auth'
import { withTransaction } from '../../../utils/db'
import { cambiarEstadoApartado } from '../../../utils/apartados'
import { registrarAuditoria } from '../../../utils/auditoria'
import { fail, traducirErrorDb } from '../../../utils/errores'

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'apartados.autorizar')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const { anterior, actual } = await cambiarEstadoApartado(client, id, 'autorizado', {
        autorizado_por: usuario.id,
        autorizado_en: new Date()
      })
      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'apartado_autorizado',
        modulo: 'apartados',
        entidad: 'apartados',
        entidadId: String(id),
        descripcion: `Apartado ${anterior.folio} autorizado.`,
        valoresAnteriores: { estado: anterior.estado },
        valoresNuevos: { estado: actual.estado, autorizado_por: usuario.id },
        ip,
        userAgent
      })
      return { id, folio: anterior.folio, estado: actual.estado }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
