import { requirePermission, datosConexion } from '../../../utils/auth'
import { withTransaction } from '../../../utils/db'
import { parsear, esquemaCerrarPrestamo } from '../../../utils/validacion'
import { prestamoBloqueado, cambiarEstadoPrestamo } from '../../../utils/prestamos'
import { pendientesDePrestamo, resolverUnidadesPrestamo } from '../../../utils/devoluciones'
import { registrarAuditoria } from '../../../utils/auditoria'
import { fail, traducirErrorDb } from '../../../utils/errores'

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'prestamos.cerrar')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const datos = parsear(esquemaCerrarPrestamo, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const prestamo = await prestamoBloqueado(client, id)
      if (!['en_prestamo', 'devuelto_parcialmente', 'vencido', 'con_incidencia'].includes(prestamo.estado)) {
        fail(400, 'El préstamo indicado no puede cerrarse en su estado actual.')
      }
      const pendiente = await pendientesDePrestamo(client, id)
      if (pendiente.pendientes > 0 && !datos.forzar) {
        fail(400, `Aún quedan ${pendiente.pendientes} unidad(es) pendiente(s). Usa el cierre forzado solo con resolución administrativa.`)
      }

      const unidadesBaja = pendiente.pendientes > 0
        ? await resolverUnidadesPrestamo(client, id)
        : 0
      await cambiarEstadoPrestamo(client, id, 'devuelto', {
        fecha_cierre: new Date()
      })

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: datos.forzar ? 'prestamo_cerrado_forzado' : 'prestamo_cerrado',
        modulo: 'prestamos',
        entidad: 'prestamos',
        entidadId: String(id),
        descripcion: `Préstamo ${prestamo.folio} cerrado${datos.forzar ? ' por resolución administrativa' : ''}. Unidades dadas de baja: ${unidadesBaja}.`,
        valoresAnteriores: { estado: prestamo.estado, pendiente: pendiente.pendientes },
        valoresNuevos: { estado: 'devuelto', forzado: datos.forzar, motivo: datos.motivo },
        ip,
        userAgent
      })

      return {
        id,
        folio: prestamo.folio,
        estado: 'devuelto',
        pendiente_resuelto: pendiente.pendientes,
        unidades_baja: unidadesBaja
      }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
