import { requirePermission, datosConexion } from '../../utils/auth'
import { withTransaction } from '../../utils/db'
import { parsear, esquemaCrearDevolucion } from '../../utils/validacion'
import { prestamoBloqueado, cambiarEstadoPrestamo } from '../../utils/prestamos'
import {
  pendientesDePrestamo, estadoTrasDevolucion, type PendientePrestamo
} from '../../utils/devoluciones'
import {
  bodegaPorCondicion, estadoUnidadPorCondicion, estadoDetalleUnidadPorCondicion,
  type CondicionDevolucion
} from '../../utils/esquemasDevoluciones'
import { aplicarMovimiento, siguienteFolio } from '../../utils/inventario'
import { registrarAuditoria } from '../../utils/auditoria'
import { fail, traducirErrorDb } from '../../utils/errores'

interface Detalle {
  id: number
  prestamo_id: number
  inventario_id: number
  cantidad: number
  cantidad_devuelta: number
  tipo_control: string
  area_id: number
}

interface UnidadActiva { id: number; unidad_id: number }

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'devoluciones.registrar')
  const datos = parsear(esquemaCrearDevolucion, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const prestamo = await prestamoBloqueado(client, datos.prestamo_id)
      if (!['en_prestamo', 'devuelto_parcialmente', 'vencido', 'con_incidencia'].includes(prestamo.estado)) {
        fail(400, 'El préstamo indicado no admite devoluciones.')
      }

      const folio = await siguienteFolio(client, 'DEV')
      const insert = await client.query<{ id: number; folio: string }>(
        `INSERT INTO devoluciones (folio, prestamo_id, estado, observaciones, registrado_por)
         VALUES ($1,$2,'registrada',$3,$4)
         RETURNING id, folio`,
        [folio, prestamo.id, datos.observaciones, usuario.id]
      )
      const devolucion = insert.rows[0]
      if (!devolucion) fail(500, 'No se pudo registrar la devolución.')

      const movimientos: string[] = []
      let huboIncidencia = false
      const items = [...datos.items].sort((a, b) => a.prestamo_detalle_id - b.prestamo_detalle_id)

      for (const item of items) {
        const consulta = await client.query<Detalle>(
          `SELECT pd.id, pd.prestamo_id, pd.inventario_id, pd.cantidad,
                  pd.cantidad_devuelta, i.tipo_control, i.area_id
             FROM prestamo_detalles pd
             JOIN inventario i ON i.id = pd.inventario_id
            WHERE pd.id = $1 AND pd.prestamo_id = $2
            FOR UPDATE OF pd`,
          [item.prestamo_detalle_id, prestamo.id]
        )
        const detalle = consulta.rows[0]
        if (!detalle) fail(400, 'Uno de los artículos no pertenece al préstamo indicado.')

        const cantidad = Number(detalle.cantidad)
        const devuelta = Number(detalle.cantidad_devuelta)
        const pendiente = cantidad - devuelta
        if (pendiente < item.cantidad) {
          fail(400, `Solo quedan ${pendiente} unidad(es) pendiente(s) de este artículo.`)
        }
        if (detalle.tipo_control === 'unidad' && (!item.unidades || item.unidades.length !== item.cantidad)) {
          fail(400, 'Los bienes individualizados requieren una unidad por cada ejemplar devuelto.')
        }

        const detalleInsert = await client.query<{ id: number }>(
          `INSERT INTO devolucion_detalles
            (devolucion_id, prestamo_detalle_id, cantidad, condicion, evidencia_url, observaciones)
           VALUES ($1,$2,$3,$4,$5,$6)
           RETURNING id`,
          [
            devolucion.id,
            detalle.id,
            item.cantidad,
            item.condicion,
            item.evidencia_url,
            item.observaciones
          ]
        )
        const devolucionDetalleId = detalleInsert.rows[0]?.id
        if (!devolucionDetalleId) fail(500, 'No se pudo registrar el detalle de devolución.')

        const unidadesActivas: UnidadActiva[] = []
        if (item.unidades?.length) {
          const ids = item.unidades.map((unidad) => unidad.unidad_id)
          const seleccion = await client.query<UnidadActiva>(
            `SELECT pdu.id, pdu.unidad_id
               FROM prestamo_detalle_unidades pdu
              WHERE pdu.detalle_id = $1 AND pdu.estado = 'activo'
                AND pdu.unidad_id = ANY($2::bigint[])
              FOR UPDATE OF pdu`,
            [detalle.id, ids]
          )
          if (seleccion.rows.length !== ids.length) {
            fail(400, 'Una de las unidades indicadas no está activa en este préstamo.')
          }
          unidadesActivas.push(...seleccion.rows)
        }

        const condiciones: CondicionDevolucion[] = item.unidades?.length
          ? item.unidades.map((unidad) => unidad.condicion)
          : Array.from({ length: item.cantidad }, () => item.condicion)

        if (item.unidades?.length) {
          // Cada ejemplar individualizado viaja a una bodega según su propia condición.
          for (const unidad of item.unidades) {
            const movimiento = await aplicarMovimiento(client, {
              inventarioId: Number(detalle.inventario_id),
              tipo: 'devolucion',
              cantidad: 1,
              usuarioId: usuario.id,
              motivo: `Devolución de préstamo ${prestamo.folio}`,
              observaciones: `${unidad.condicion}${item.observaciones ? ` · ${item.observaciones}` : ''}`,
              areaOrigenId: Number(prestamo.area_id),
              areaDestinoId: Number(detalle.area_id),
              unidadId: unidad.unidad_id,
              destino: bodegaPorCondicion(unidad.condicion),
              referenciaTipo: 'devolucion',
              referenciaId: String(devolucion.id)
            })
            movimientos.push(movimiento.folio)
          }
        } else {
          const movimiento = await aplicarMovimiento(client, {
            inventarioId: Number(detalle.inventario_id),
            tipo: 'devolucion',
            cantidad: item.cantidad,
            usuarioId: usuario.id,
            motivo: `Devolución de préstamo ${prestamo.folio}`,
            observaciones: `${item.condicion}${item.observaciones ? ` · ${item.observaciones}` : ''}`,
            areaOrigenId: Number(prestamo.area_id),
            areaDestinoId: Number(detalle.area_id),
            destino: bodegaPorCondicion(item.condicion),
            referenciaTipo: 'devolucion',
            referenciaId: String(devolucion.id)
          })
          movimientos.push(movimiento.folio)
        }

        const nuevaDevuelta = devuelta + item.cantidad
        const estadoDetalle = nuevaDevuelta < cantidad
          ? 'parcial'
          : condiciones.includes('extraviado')
            ? 'extraviado'
            : condiciones.includes('danado')
              ? 'danado'
              : 'devuelto'
        await client.query(
          'UPDATE prestamo_detalles SET cantidad_devuelta = $2, estado = $3 WHERE id = $1',
          [detalle.id, nuevaDevuelta, estadoDetalle]
        )

        for (const unidad of item.unidades ?? []) {
          const fila = unidadesActivas.find((activa) => Number(activa.unidad_id) === unidad.unidad_id)
          if (!fila) fail(400, 'Una de las unidades indicadas no está activa en este préstamo.')
          await client.query(
            'UPDATE inventario_unidades SET estado = $2 WHERE id = $1',
            [unidad.unidad_id, estadoUnidadPorCondicion(unidad.condicion)]
          )
          await client.query(
            'UPDATE prestamo_detalle_unidades SET estado = $2 WHERE id = $1',
            [fila.id, estadoDetalleUnidadPorCondicion(unidad.condicion)]
          )
          await client.query(
            `INSERT INTO devolucion_unidades (devolucion_detalle_id, unidad_id, condicion)
             VALUES ($1,$2,$3)`,
            [devolucionDetalleId, unidad.unidad_id, unidad.condicion]
          )
        }
        if (condiciones.some((condicion) => ['danado', 'extraviado'].includes(condicion))) {
          huboIncidencia = true
        }
      }

      const pendiente: PendientePrestamo = await pendientesDePrestamo(client, Number(prestamo.id))
      const estadoFinal = estadoTrasDevolucion(pendiente.pendientes, huboIncidencia)
      if (prestamo.estado !== estadoFinal) {
        await cambiarEstadoPrestamo(
          client,
          Number(prestamo.id),
          estadoFinal,
          estadoFinal === 'devuelto' ? { fecha_cierre: new Date() } : {}
        )
      }
      if (pendiente.pendientes === 0) {
        await client.query(
          `UPDATE devoluciones SET estado = 'cerrada', fecha_cierre = now()
            WHERE id = $1`,
          [devolucion.id]
        )
      }

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'devolucion_registrada',
        modulo: 'devoluciones',
        entidad: 'devoluciones',
        entidadId: String(devolucion.id),
        descripcion: `Devolución ${devolucion.folio} del préstamo ${prestamo.folio}. Movimientos: ${movimientos.join(', ')}.`,
        valoresNuevos: {
          prestamo_id: prestamo.id,
          items: datos.items,
          estado_prestamo: estadoFinal,
          pendiente: pendiente.pendientes
        },
        ip,
        userAgent
      })

      return {
        id: devolucion.id,
        folio: devolucion.folio,
        id_prestamo: prestamo.id,
        estado_prestamo: estadoFinal,
        pendiente: pendiente.pendientes,
        movimientos: movimientos
      }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
