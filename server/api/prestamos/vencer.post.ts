import { requirePermission, datosConexion } from '../../utils/auth'
import { withTransaction } from '../../utils/db'
import { cambiarEstadoPrestamo, type FilaPrestamo } from '../../utils/prestamos'
import { registrarAuditoria } from '../../utils/auditoria'
import { traducirErrorDb } from '../../utils/errores'

/** Marca como vencidos los préstamos activos cuya fecha límite pasó. */
export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'prestamos.autorizar')
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const { rows } = await client.query<FilaPrestamo>(
        `SELECT * FROM prestamos
          WHERE estado IN ('en_prestamo', 'devuelto_parcialmente', 'con_incidencia')
            AND fecha_limite < now()
          ORDER BY fecha_limite
          FOR UPDATE SKIP LOCKED`
      )
      const procesados: string[] = []
      for (const prestamo of rows) {
        const { anterior } = await cambiarEstadoPrestamo(client, prestamo.id, 'vencido')
        await registrarAuditoria({
          client,
          usuarioId: usuario.id,
          accion: 'prestamo_vencido',
          modulo: 'prestamos',
          entidad: 'prestamos',
          entidadId: String(prestamo.id),
          descripcion: `Préstamo ${anterior.folio} marcado como vencido al superar su fecha límite.`,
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
