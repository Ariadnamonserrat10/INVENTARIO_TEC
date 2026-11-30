import { requirePermission, datosConexion } from '../../../utils/auth'
import { withTransaction } from '../../../utils/db'
import { parsear, esquemaCancelarPrestamo } from '../../../utils/validacion'
import { cambiarEstadoPrestamo, liberarReservasPrestamo } from '../../../utils/prestamos'
import { aplicarMovimiento } from '../../../utils/inventario'
import { registrarAuditoria } from '../../../utils/auditoria'
import { fail, traducirErrorDb } from '../../../utils/errores'

interface Detalle { inventario_id: number; cantidad: number; area_id: number }

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'prestamos.autorizar')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const datos = parsear(esquemaCancelarPrestamo, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const { anterior } = await cambiarEstadoPrestamo(client, id, 'cancelado', {
        cancelado_por: usuario.id,
        cancelado_en: new Date(),
        motivo_cancelacion: datos.motivo
      })

      const folios: string[] = []
      if (!anterior.apartado_id) {
        const consulta = await client.query<Detalle>(
          `SELECT pd.inventario_id, pd.cantidad, i.area_id
             FROM prestamo_detalles pd
             JOIN inventario i ON i.id = pd.inventario_id
            WHERE pd.prestamo_id = $1
            ORDER BY pd.inventario_id`,
          [id]
        )
        for (const detalle of consulta.rows) {
          const movimiento = await aplicarMovimiento(client, {
            inventarioId: detalle.inventario_id,
            tipo: 'liberacion_apartado',
            cantidad: detalle.cantidad,
            usuarioId: usuario.id,
            motivo: `Cancelación de préstamo ${anterior.folio}`,
            observaciones: datos.motivo,
            areaOrigenId: anterior.area_id,
            areaDestinoId: detalle.area_id,
            referenciaTipo: 'prestamo',
            referenciaId: String(id)
          })
          folios.push(movimiento.folio)
        }
      }
      const liberadas = await liberarReservasPrestamo(client, id, !anterior.apartado_id)

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'prestamo_cancelado',
        modulo: 'prestamos',
        entidad: 'prestamos',
        entidadId: String(id),
        descripcion: `Préstamo ${anterior.folio} cancelado. ${liberadas} reserva(s) liberada(s).`,
        valoresAnteriores: { estado: anterior.estado },
        valoresNuevos: { estado: 'cancelado', motivo: datos.motivo, movimientos: folios },
        ip,
        userAgent
      })

      return { id, folio: anterior.folio, estado: 'cancelado', movimientos: folios }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
