import { requirePermission, datosConexion } from '../../utils/auth'
import { withTransaction } from '../../utils/db'
import { parsear, esquemaCrearPrestamo } from '../../utils/validacion'
import { aplicarMovimiento, siguienteFolio } from '../../utils/inventario'
import { obtenerOCrearSolicitante, apartadoBloqueado, fechaLimiteDe } from '../../utils/apartados'
import {
  terminoActivo, reservarUnidadesPrestamo, vincularUnidadesDeApartado
} from '../../utils/prestamos'
import { registrarAuditoria } from '../../utils/auditoria'
import { fail, traducirErrorDb } from '../../utils/errores'

interface Articulo { id: number; area_id: number; estado: string; cantidad_disponible: number; tipo_control: string }

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'prestamos.solicitar')
  const datos = parsear(esquemaCrearPrestamo, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const termino = await terminoActivo(client)
      const detalles = [...datos.detalles].sort((a, b) => a.inventario_id - b.inventario_id)

      let apartado = null
      let solicitanteId: number
      if (datos.apartado_id) {
        apartado = await apartadoBloqueado(client, datos.apartado_id)
        const apartadoSolicitanteId = Number(apartado.solicitante_id)
        const apartadoInventarioId = Number(apartado.inventario_id)
        const apartadoCantidad = Number(apartado.cantidad)
        if (apartado.estado !== 'apartado') {
          fail(400, 'El apartado indicado no está confirmado y listo para entrega.')
        }
        if (datos.solicitante || (datos.solicitante_id && datos.solicitante_id !== apartadoSolicitanteId)) {
          fail(400, 'El solicitante del préstamo debe ser el mismo del apartado.')
        }
        if (detalles.length !== 1
          || detalles[0]!.inventario_id !== apartadoInventarioId
          || detalles[0]!.cantidad !== apartadoCantidad) {
          fail(400, 'El préstamo debe corresponder íntegramente al artículo y cantidad del apartado.')
        }
        solicitanteId = apartadoSolicitanteId
      } else {
        solicitanteId = await obtenerOCrearSolicitante(client, datos.solicitante ?? null, datos.solicitante_id)
      }

      const areaArticulo = await client.query<{ area_id: number }>(
        'SELECT area_id FROM inventario WHERE id = $1 AND eliminado_en IS NULL',
        [detalles[0]!.inventario_id]
      )
      if (!areaArticulo.rows[0]) fail(404, 'El artículo indicado no existe.')
      const areaId = Number(areaArticulo.rows[0].area_id)

      const folio = await siguienteFolio(client, 'PRE')
      const insert = await client.query<{ id: number; folio: string }>(
        `INSERT INTO prestamos
          (folio, apartado_id, solicitante_id, area_id, motivo, actividad, fecha_limite,
           estado, creado_por, observaciones)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'pendiente_autorizacion',$8,$9)
         RETURNING id, folio`,
        [
          folio,
          apartado?.id ?? null,
          solicitanteId,
          areaId,
          datos.motivo,
          datos.actividad,
          fechaLimiteDe(datos.fecha_limite),
          usuario.id,
          datos.observaciones
        ]
      )
      const prestamo = insert.rows[0]
      if (!prestamo) fail(500, 'No se pudo registrar el préstamo.')

      await client.query(
        `INSERT INTO aceptaciones_terminos
          (prestamo_id, termino_id, forma_aceptacion, identidad_solicitante)
         VALUES ($1,$2,$3,$4)`,
        [
          prestamo.id,
          termino.id,
          datos.aceptacion.forma_aceptacion,
          datos.aceptacion.identidad_solicitante
        ]
      )

      const movimientos: string[] = []
      for (const detalle of detalles) {
        const consulta = await client.query<Articulo>(
          `SELECT id, area_id, estado, cantidad_disponible, tipo_control
             FROM inventario WHERE id = $1 AND eliminado_en IS NULL FOR UPDATE`,
          [detalle.inventario_id]
        )
        const articulo = consulta.rows[0]
        if (!articulo) fail(404, 'Uno de los artículos no existe.')
        if (articulo.estado !== 'activo') fail(400, 'Uno de los artículos no está disponible para préstamo.')

        const insertDetalle = await client.query<{ id: number }>(
          `INSERT INTO prestamo_detalles (prestamo_id, inventario_id, cantidad)
           VALUES ($1,$2,$3) RETURNING id`,
          [prestamo.id, detalle.inventario_id, detalle.cantidad]
        )
        const detalleId = insertDetalle.rows[0]?.id
        if (!detalleId) fail(500, 'No se pudo registrar el detalle del préstamo.')

        if (!apartado) {
          if (articulo.cantidad_disponible < detalle.cantidad) {
            fail(400, `Solo hay ${articulo.cantidad_disponible} unidad(es) disponible(s) de ${articulo.id}.`)
          }
          const movimiento = await aplicarMovimiento(client, {
            inventarioId: detalle.inventario_id,
            tipo: 'apartado',
            cantidad: detalle.cantidad,
            usuarioId: usuario.id,
            motivo: `Reserva por solicitud de préstamo ${folio}`,
            observaciones: datos.observaciones,
            areaOrigenId: articulo.area_id,
            areaDestinoId: areaId,
            referenciaTipo: 'prestamo',
            referenciaId: String(prestamo.id)
          })
          movimientos.push(movimiento.folio)
          await reservarUnidadesPrestamo(
            client, detalleId, detalle.inventario_id, detalle.cantidad
          )
        } else {
          await vincularUnidadesDeApartado(client, detalleId, apartado.id)
        }
      }

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'prestamo_solicitado',
        modulo: 'prestamos',
        entidad: 'prestamos',
        entidadId: String(prestamo.id),
        descripcion: `Solicitud de préstamo ${folio} con ${detalles.length} artículo(s). Términos v${termino.version} aceptados.`,
        valoresNuevos: { ...datos, solicitante_id: solicitanteId, area_id: areaId, termino_id: termino.id },
        ip,
        userAgent
      })

      return {
        id: prestamo.id,
        folio: prestamo.folio,
        movimientos_reserva: movimientos,
        termino_version: termino.version
      }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
