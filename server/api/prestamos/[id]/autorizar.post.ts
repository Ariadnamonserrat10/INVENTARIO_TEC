import { requirePermission, datosConexion } from '../../../utils/auth'
import { withTransaction } from '../../../utils/db'
import { cambiarEstadoPrestamo, aceptacionRegistrada } from '../../../utils/prestamos'
import { registrarAuditoria } from '../../../utils/auditoria'
import { fail, traducirErrorDb } from '../../../utils/errores'

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'prestamos.autorizar')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      if (!await aceptacionRegistrada(client, id)) {
        fail(400, 'El solicitante debe aceptar los términos antes de autorizar el préstamo.')
      }
      const { anterior, actual } = await cambiarEstadoPrestamo(client, id, 'autorizado', {
        autorizado_por: usuario.id,
        fecha_autorizacion: new Date()
      })
      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'prestamo_autorizado',
        modulo: 'prestamos',
        entidad: 'prestamos',
        entidadId: String(id),
        descripcion: `Préstamo ${anterior.folio} autorizado.`,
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
