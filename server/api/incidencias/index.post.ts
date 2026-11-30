import { requirePermission, datosConexion } from '../../utils/auth'
import { withTransaction } from '../../utils/db'
import { parsear, esquemaCrearIncidencia } from '../../utils/validacion'
import { siguienteFolio } from '../../utils/inventario'
import { registrarAuditoria } from '../../utils/auditoria'
import { fail, traducirErrorDb } from '../../utils/errores'

interface Articulo { id: number; tipo_control: string; codigo_inventario: string }
interface Unidad { id: number; inventario_id: number }
interface Vinculo { id: number }

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'incidencias.registrar')
  const datos = parsear(esquemaCrearIncidencia, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const articulo = await client.query<Articulo>(
        'SELECT id, tipo_control, codigo_inventario FROM inventario WHERE id = $1 AND eliminado_en IS NULL',
        [datos.inventario_id]
      )
      const inv = articulo.rows[0]
      if (!inv) fail(404, 'El artículo indicado no existe.')

      if (datos.unidad_id) {
        const unidad = await client.query<Unidad>(
          'SELECT id, inventario_id FROM inventario_unidades WHERE id = $1',
          [datos.unidad_id]
        )
        if (!unidad.rows[0] || Number(unidad.rows[0].inventario_id) !== datos.inventario_id) {
          fail(400, 'La unidad indicada no pertenece al artículo reportado.')
        }
      }

      if (datos.prestamo_id) {
        const vinculo = await client.query<Vinculo>(
          `SELECT pd.id FROM prestamo_detalles pd
            WHERE pd.prestamo_id = $1 AND pd.inventario_id = $2 LIMIT 1`,
          [datos.prestamo_id, datos.inventario_id]
        )
        if (!vinculo.rows[0]) fail(400, 'El préstamo indicado no contiene el artículo reportado.')
      }

      if (datos.devolucion_id) {
        const vinculo = await client.query<Vinculo>(
          `SELECT dd.id
             FROM devolucion_detalles dd
             JOIN prestamo_detalles pd ON pd.id = dd.prestamo_detalle_id
            WHERE dd.devolucion_id = $1 AND pd.inventario_id = $2 LIMIT 1`,
          [datos.devolucion_id, datos.inventario_id]
        )
        if (!vinculo.rows[0]) fail(400, 'La devolución indicada no contiene el artículo reportado.')
      }

      const folio = await siguienteFolio(client, 'INC')
      const insert = await client.query<{ id: number; folio: string }>(
        `INSERT INTO incidencias
          (folio, tipo, gravedad, cantidad, inventario_id, unidad_id, prestamo_id,
           devolucion_id, descripcion, evidencia_url, reportado_por)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING id, folio`,
        [
          folio,
          datos.tipo,
          datos.gravedad,
          datos.cantidad,
          datos.inventario_id,
          datos.unidad_id,
          datos.prestamo_id,
          datos.devolucion_id,
          datos.descripcion,
          datos.evidencia_url,
          usuario.id
        ]
      )
      const incidencia = insert.rows[0]
      if (!incidencia) fail(500, 'No se pudo registrar la incidencia.')

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'incidencia_registrada',
        modulo: 'incidencias',
        entidad: 'incidencias',
        entidadId: String(incidencia.id),
        descripcion: `Incidencia ${incidencia.folio} registrada sobre ${inv.codigo_inventario}.`,
        valoresNuevos: datos,
        ip,
        userAgent
      })

      return { id: incidencia.id, folio: incidencia.folio, estado: 'registrada' }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
