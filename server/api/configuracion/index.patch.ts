import { requirePermission, datosConexion } from '../../utils/auth'
import { withTransaction } from '../../utils/db'
import { parsear, esquemaConfiguracion } from '../../utils/validacion'
import { registrarAuditoria } from '../../utils/auditoria'
import { traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'configuracion.editar')
  const datos = parsear(esquemaConfiguracion, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const anteriores = await client.query<{ clave: string; valor: unknown }>(
        `SELECT clave, valor FROM configuracion_institucion WHERE clave = ANY($1::text[])`,
        [Object.keys(datos)]
      )
      const valoresAnteriores = Object.fromEntries(anteriores.rows.map((fila) => [fila.clave, fila.valor]))

      for (const [clave, valor] of Object.entries(datos)) {
        await client.query(
          `UPDATE configuracion_institucion
              SET valor = $2::jsonb, actualizado_por = $3, actualizado_en = now()
            WHERE clave = $1`,
          [clave, JSON.stringify(valor), usuario.id]
        )
      }

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'configuracion_actualizada',
        modulo: 'configuracion',
        entidad: 'configuracion_institucion',
        descripcion: `Se actualizaron ${Object.keys(datos).length} parámetro(s) de configuración.`,
        valoresAnteriores,
        valoresNuevos: datos,
        ip,
        userAgent
      })

      return { ok: true, actualizadas: Object.keys(datos) }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
