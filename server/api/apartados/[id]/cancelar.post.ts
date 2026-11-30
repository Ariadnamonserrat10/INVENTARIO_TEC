import { requirePermission, datosConexion } from '../../../utils/auth'
import { withTransaction } from '../../../utils/db'
import { parsear, esquemaCancelarApartado } from '../../../utils/validacion'
import { cambiarEstadoApartado, liberarUnidades } from '../../../utils/apartados'
import { aplicarMovimiento } from '../../../utils/inventario'
import { registrarAuditoria } from '../../../utils/auditoria'
import { fail, traducirErrorDb } from '../../../utils/errores'

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'apartados.cancelar')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const datos = parsear(esquemaCancelarApartado, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const { anterior } = await cambiarEstadoApartado(client, id, 'cancelado', {
        cancelado_por: usuario.id,
        cancelado_en: new Date(),
        motivo_cancelacion: datos.motivo
      })
      // Un apartado vencido ya liberó existencias en el proceso de vencimiento.
      const liberarExistencias = anterior.estado !== 'vencido'
      let folioMovimiento: string | null = null
      if (liberarExistencias) {
        const movimiento = await aplicarMovimiento(client, {
          inventarioId: anterior.inventario_id,
          tipo: 'liberacion_apartado',
          cantidad: anterior.cantidad,
          usuarioId: usuario.id,
          motivo: `Cancelación de apartado ${anterior.folio}`,
          observaciones: datos.motivo,
          referenciaTipo: 'apartado',
          referenciaId: String(id)
        })
        folioMovimiento = movimiento.folio
        await liberarUnidades(client, id)
      }
      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'apartado_cancelado',
        modulo: 'apartados',
        entidad: 'apartados',
        entidadId: String(id),
        descripcion: liberarExistencias
          ? `Apartado ${anterior.folio} cancelado. Existencias liberadas con folio ${folioMovimiento}.`
          : `Apartado ${anterior.folio} cancelado. Sus existencias ya habían sido liberadas por vencimiento.`,
        valoresAnteriores: { estado: anterior.estado, cantidad: anterior.cantidad },
        valoresNuevos: { estado: 'cancelado', motivo: datos.motivo },
        ip,
        userAgent
      })
      return { id, folio: anterior.folio, estado: 'cancelado', folio_movimiento: folioMovimiento }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
