import { requirePermission, datosConexion } from '../../../utils/auth'
import { withTransaction } from '../../../utils/db'
import {
  prestamoBloqueado, cambiarEstadoPrestamo, entregarUnidadesPrestamo, aceptacionRegistrada
} from '../../../utils/prestamos'
import { cambiarEstadoApartado, entregarUnidades } from '../../../utils/apartados'
import { aplicarMovimiento } from '../../../utils/inventario'
import { registrarAuditoria } from '../../../utils/auditoria'
import { fail, traducirErrorDb } from '../../../utils/errores'
import { parsear, esquemaEntregarPrestamo } from '../../../utils/validacion'

interface Detalle { id: number; inventario_id: number; cantidad: number; area_id: number }

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'prestamos.entregar')
  await requirePermission(event, 'prestamos.autorizar')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const datos = parsear(esquemaEntregarPrestamo, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const prestamo = await prestamoBloqueado(client, id)
      if (prestamo.estado !== 'autorizado') {
        fail(400, 'Solo se puede entregar un préstamo autorizado.')
      }
      if (!await aceptacionRegistrada(client, id)) {
        fail(400, 'No existe constancia de aceptación de términos para este préstamo.')
      }

      const consulta = await client.query<Detalle>(
        `SELECT pd.id, pd.inventario_id, pd.cantidad, i.area_id
           FROM prestamo_detalles pd
           JOIN inventario i ON i.id = pd.inventario_id
          WHERE pd.prestamo_id = $1
          ORDER BY pd.inventario_id`,
        [id]
      )
      if (!consulta.rows.length) fail(400, 'El préstamo no tiene artículos registrados.')

      const entrega = await client.query<{ id: number }>(
        `SELECT u.id
           FROM usuarios u
           JOIN roles r ON r.id = u.rol_id
          WHERE u.id = $1 AND u.activo AND u.eliminado_en IS NULL
            AND r.codigo IN ('superadministrador', 'administrador')`,
        [datos.entregado_por]
      )
      const entregadoPor = entrega.rows[0]
      if (!entregadoPor) {
        fail(400, 'Quien entrega debe ser un usuario activo con rol superadministrador o administrador.')
      }

      const folios: string[] = []
      for (const detalle of consulta.rows) {
        const movimiento = await aplicarMovimiento(client, {
          inventarioId: detalle.inventario_id,
          tipo: 'prestamo',
          cantidad: detalle.cantidad,
          usuarioId: usuario.id,
          motivo: `Entrega de préstamo ${prestamo.folio}`,
          observaciones: 'Salida de existencias reservadas a préstamo.',
          areaOrigenId: detalle.area_id,
          areaDestinoId: prestamo.area_id,
          referenciaTipo: 'prestamo',
          referenciaId: String(id),
          desdeApartado: true
        })
        folios.push(movimiento.folio)
      }

      if (prestamo.apartado_id) {
        await cambiarEstadoApartado(client, prestamo.apartado_id, 'entregado_prestamo', {})
        await entregarUnidades(client, prestamo.apartado_id)
      }
      await entregarUnidadesPrestamo(client, id)

      await cambiarEstadoPrestamo(client, id, 'entregado', {
        entregado_por: Number(entregadoPor.id),
        fecha_entrega: new Date()
      })
      const { actual } = await cambiarEstadoPrestamo(client, id, 'en_prestamo')

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'prestamo_entregado',
        modulo: 'prestamos',
        entidad: 'prestamos',
        entidadId: String(id),
        descripcion: `Préstamo ${prestamo.folio} entregado. Movimientos: ${folios.join(', ')}.`,
        valoresAnteriores: { estado: prestamo.estado },
        valoresNuevos: { estado: actual.estado, entregado_por: Number(entregadoPor.id), movimientos: folios },
        ip,
        userAgent
      })

      return { id, folio: prestamo.folio, estado: actual.estado, movimientos: folios }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
