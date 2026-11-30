import { requirePermission, datosConexion } from '../../utils/auth'
import { withTransaction } from '../../utils/db'
import { cambiarEstadoApartado, liberarUnidades, type FilaApartado } from '../../utils/apartados'
import { aplicarMovimiento } from '../../utils/inventario'
import { registrarAuditoria } from '../../utils/auditoria'
import { traducirErrorDb } from '../../utils/errores'

/** Procesa apartados activos cuya fecha límite ya pasó y libera sus existencias. */
export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'apartados.autorizar')
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const { rows } = await client.query<FilaApartado>(
        `SELECT * FROM apartados
          WHERE estado IN ('pendiente_autorizacion','autorizado','apartado')
            AND fecha_limite < now()
          ORDER BY fecha_limite
          FOR UPDATE SKIP LOCKED`
      )
      const procesados: string[] = []
      for (const apartado of rows) {
        const { anterior } = await cambiarEstadoApartado(client, apartado.id, 'vencido')
        const movimiento = await aplicarMovimiento(client, {
          inventarioId: anterior.inventario_id,
          tipo: 'liberacion_apartado',
          cantidad: anterior.cantidad,
          usuarioId: usuario.id,
          motivo: `Vencimiento de apartado ${anterior.folio}`,
          referenciaTipo: 'apartado',
          referenciaId: String(anterior.id)
        })
        await liberarUnidades(client, anterior.id)
        await registrarAuditoria({
          client,
          usuarioId: usuario.id,
          accion: 'apartado_vencido',
          modulo: 'apartados',
          entidad: 'apartados',
          entidadId: String(anterior.id),
          descripcion: `Apartado ${anterior.folio} vencido. Existencias liberadas con folio ${movimiento.folio}.`,
          valoresAnteriores: { estado: anterior.estado },
          valoresNuevos: { estado: 'vencido' },
          ip,
          userAgent
        })
        procesados.push(anterior.folio)
      }
      return { procesados: procesados.length, folios: procesados }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
