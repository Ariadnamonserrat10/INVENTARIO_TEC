import { requirePermission, datosConexion } from '../../../utils/auth'
import { withTransaction } from '../../../utils/db'
import { parsear, esquemaResolverIncidencia, efectoInventario } from '../../../utils/validacion'
import { cambiarEstadoIncidencia, origenDeIncidencia } from '../../../utils/incidencias'
import { prestamoBloqueado, cambiarEstadoPrestamo } from '../../../utils/prestamos'
import { puedeTransicionarPrestamo } from '../../../utils/esquemasPrestamos'
import { aplicarMovimiento, type Bodega } from '../../../utils/inventario'
import { registrarAuditoria } from '../../../utils/auditoria'
import { fail, traducirErrorDb } from '../../../utils/errores'

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'incidencias.resolver')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const datos = parsear(esquemaResolverIncidencia, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const incidencia = await cambiarEstadoIncidencia(client, id, 'resuelta')
      const responsableId = datos.responsable_id ?? usuario.id

      const resolucion = await client.query<{ id: number; fecha: Date }>(
        `INSERT INTO incidencia_resoluciones
          (incidencia_id, decision, resolucion, responsable_id)
         VALUES ($1,$2,$3,$4)
         RETURNING id, fecha`,
        [id, datos.decision, datos.resolucion, responsableId]
      )
      const registrada = resolucion.rows[0]
      if (!registrada) fail(500, 'No se pudo registrar la resolución.')

      let efecto: ReturnType<typeof efectoInventario> = efectoInventario(incidencia.tipo, datos.decision)
      if (datos.decision === 'baja') {
        efecto = {
          tipoMovimiento: 'baja' as const,
          destino: 'cantidad_baja' as const,
          estadoUnidad: 'baja' as const,
          estadoDetalleUnidad: 'devuelto' as const
        }
      }

      let movimiento: string | null = null
      if (efecto) {
        const origen = await origenDeIncidencia(
          client,
          incidencia,
          datos.origen as Bodega | null | undefined
        )
        const aplicado = await aplicarMovimiento(client, {
          inventarioId: Number(incidencia.inventario_id),
          tipo: efecto.tipoMovimiento,
          cantidad: Number(incidencia.cantidad),
          usuarioId: usuario.id,
          motivo: `Resolución de incidencia ${incidencia.folio}`,
          observaciones: `${incidencia.tipo} · ${datos.resolucion}`,
          unidadId: incidencia.unidad_id ?? null,
          origen,
          destino: efecto.destino,
          referenciaTipo: 'incidencia',
          referenciaId: String(id)
        })
        movimiento = aplicado.folio

        if (incidencia.unidad_id) {
          await client.query(
            'UPDATE inventario_unidades SET estado = $2 WHERE id = $1',
            [incidencia.unidad_id, efecto.estadoUnidad]
          )
          if (incidencia.prestamo_id) {
            await client.query(
              `UPDATE prestamo_detalle_unidades pdu
                  SET estado = $2
                 FROM prestamo_detalles pd
                WHERE pd.id = pdu.detalle_id
                  AND pd.prestamo_id = $3
                  AND pdu.unidad_id = $1
                  AND pdu.estado = 'activo'`,
              [incidencia.unidad_id, efecto.estadoDetalleUnidad, incidencia.prestamo_id]
            )
          }
        }
      }

      if (incidencia.prestamo_id) {
        const prestamo = await prestamoBloqueado(client, Number(incidencia.prestamo_id))
        if (puedeTransicionarPrestamo(prestamo.estado, 'con_incidencia')) {
          await cambiarEstadoPrestamo(client, Number(incidencia.prestamo_id), 'con_incidencia')
        }
      }

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'incidencia_resuelta',
        modulo: 'incidencias',
        entidad: 'incidencias',
        entidadId: String(id),
        descripcion: `Incidencia ${incidencia.folio} resuelta como ${datos.decision}. ${movimiento ? `Movimiento ${movimiento}.` : 'Sin movimiento de inventario.'}`,
        valoresAnteriores: { estado: 'en_atencion', tipo: incidencia.tipo },
        valoresNuevos: {
          estado: 'resuelta',
          decision: datos.decision,
          resolucion: datos.resolucion,
          responsable_id: responsableId,
          movimiento
        },
        ip,
        userAgent
      })

      return {
        id,
        folio: incidencia.folio,
        estado: 'resuelta',
        resolucion_id: registrada.id,
        movimiento
      }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
