import { requirePermission, datosConexion } from '../../utils/auth'
import { withTransaction } from '../../utils/db'
import { parsear, esquemaSolicitante } from '../../utils/validacion'
import { obtenerOCrearSolicitante } from '../../utils/apartados'
import { registrarAuditoria } from '../../utils/auditoria'
import { traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'apartados.crear')
  const datos = parsear(esquemaSolicitante, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const id = await obtenerOCrearSolicitante(client, datos)
      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'solicitante_registrado',
        modulo: 'apartados',
        entidad: 'solicitantes',
        entidadId: String(id),
        descripcion: `Alta o reutilización de solicitante ${datos.nombre}.`,
        valoresNuevos: datos,
        ip,
        userAgent
      })
      return { id }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
