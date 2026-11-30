import { requirePermission, datosConexion } from '../../../utils/auth'
import { withTransaction } from '../../../utils/db'
import { parsear, esquemaEntrada } from '../../../utils/validacion'
import { aplicarMovimiento } from '../../../utils/inventario'
import { registrarAuditoria } from '../../../utils/auditoria'
import { fail, traducirErrorDb } from '../../../utils/errores'

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'inventario.movimientos')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const datos = parsear(esquemaEntrada, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const resultado = await aplicarMovimiento(client, {
        inventarioId: id,
        tipo: 'entrada',
        cantidad: datos.cantidad,
        usuarioId: usuario.id,
        motivo: datos.motivo,
        observaciones: datos.observaciones,
        areaOrigenId: datos.area_origen_id
      })
      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'entrada_inventario',
        modulo: 'inventario',
        entidad: 'inventario',
        entidadId: String(id),
        descripcion: `Entrada de ${datos.cantidad} unidades. Folio ${resultado.folio}.`,
        valoresNuevos: datos,
        ip,
        userAgent
      })
      return resultado
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
