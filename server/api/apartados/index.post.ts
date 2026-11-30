import { requirePermission, datosConexion } from '../../utils/auth'
import { withTransaction } from '../../utils/db'
import { parsear, esquemaCrearApartado } from '../../utils/validacion'
import {
  fechaLimiteDe, obtenerOCrearSolicitante, reservarUnidades, type FilaApartado
} from '../../utils/apartados'
import { aplicarMovimiento, siguienteFolio } from '../../utils/inventario'
import { registrarAuditoria } from '../../utils/auditoria'
import { fail, traducirErrorDb } from '../../utils/errores'

interface FilaInventario { id: number; area_id: number; estado: string; cantidad_disponible: number }

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'apartados.crear')
  const datos = parsear(esquemaCrearApartado, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const consulta = await client.query<FilaInventario>(
        `SELECT id, area_id, estado, cantidad_disponible FROM inventario
          WHERE id = $1 AND eliminado_en IS NULL FOR UPDATE`,
        [datos.inventario_id]
      )
      const articulo = consulta.rows[0]
      if (!articulo) fail(404, 'El artículo no existe.')
      if (articulo.estado !== 'activo') fail(400, 'El artículo no está disponible para apartados.')
      if (articulo.cantidad_disponible < datos.cantidad) {
        fail(400, `Solo hay ${articulo.cantidad_disponible} unidad(es) disponible(s).`)
      }

      const solicitanteId = await obtenerOCrearSolicitante(client, datos.solicitante ?? null, datos.solicitante_id)
      const areaId = datos.area_id ?? articulo.area_id
      const folio = await siguienteFolio(client, 'APA')

      const insert = await client.query<FilaApartado>(
        `INSERT INTO apartados
          (folio, inventario_id, cantidad, solicitante_id, area_id, fecha_limite, creado_por, observaciones)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         RETURNING *`,
        [
          folio,
          datos.inventario_id,
          datos.cantidad,
          solicitanteId,
          areaId,
          fechaLimiteDe(datos.fecha_limite),
          usuario.id,
          datos.observaciones
        ]
      )
      const apartado = insert.rows[0]
      if (!apartado) fail(500, 'No se pudo crear el apartado.')

      const movimiento = await aplicarMovimiento(client, {
        inventarioId: datos.inventario_id,
        tipo: 'apartado',
        cantidad: datos.cantidad,
        usuarioId: usuario.id,
        motivo: `Apartado ${folio}`,
        observaciones: datos.observaciones,
        areaDestinoId: areaId,
        referenciaTipo: 'apartado',
        referenciaId: String(apartado.id)
      })

      await reservarUnidades(client, datos.inventario_id, datos.cantidad, apartado.id)

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'apartado_creado',
        modulo: 'apartados',
        entidad: 'apartados',
        entidadId: String(apartado.id),
        descripcion: `Apartado ${folio} por ${datos.cantidad} unidad(es). Folio de inventario ${movimiento.folio}.`,
        valoresNuevos: { ...datos, solicitante_id: solicitanteId, area_id: areaId },
        ip,
        userAgent
      })

      return { id: apartado.id, folio }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
