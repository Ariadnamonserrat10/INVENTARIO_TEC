import { requirePermission, datosConexion } from '../../../utils/auth'
import { withTransaction } from '../../../utils/db'
import { parsear, esquemaTransferencia } from '../../../utils/validacion'
import { aplicarMovimiento } from '../../../utils/inventario'
import { registrarAuditoria } from '../../../utils/auditoria'
import { fail, traducirErrorDb } from '../../../utils/errores'

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'inventario.movimientos')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const datos = parsear(esquemaTransferencia, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const anterior = await client.query<{ area_id: number }>('SELECT area_id FROM inventario WHERE id = $1', [id])
      const previo = anterior.rows[0]
      if (!previo) fail(404, 'El artículo no existe.')
      if (previo.area_id === datos.area_destino_id) fail(400, 'El área destino es igual al área actual.')

      const resultado = await aplicarMovimiento(client, {
        inventarioId: id,
        tipo: 'transferencia',
        cantidad: datos.cantidad,
        usuarioId: usuario.id,
        motivo: datos.motivo,
        observaciones: datos.observaciones,
        areaOrigenId: previo.area_id,
        areaDestinoId: datos.area_destino_id
      })
      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'transferencia_inventario',
        modulo: 'inventario',
        entidad: 'inventario',
        entidadId: String(id),
        descripcion: `Transferencia del área ${previo.area_id} al ${datos.area_destino_id}. Folio ${resultado.folio}.`,
        valoresAnteriores: { area_id: previo.area_id },
        valoresNuevos: { area_id: datos.area_destino_id },
        ip,
        userAgent
      })
      return resultado
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
