import { requirePermission, datosConexion } from '../../utils/auth'
import { withTransaction } from '../../utils/db'
import { parsear, esquemaCrearTermino } from '../../utils/validacion'
import { registrarAuditoria } from '../../utils/auditoria'
import { fail, traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'terminos.editar')
  const datos = parsear(esquemaCrearTermino, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      // Serie de versiones: bloqueo transaccional para evitar duplicados concurrentes.
      await client.query('SELECT pg_advisory_xact_lock($1)', [731_008])
      const version = await client.query<{ siguiente: number }>(
        'SELECT COALESCE(max(version), 0) + 1 AS siguiente FROM terminos_condiciones'
      )
      const nuevaVersion = version.rows[0]?.siguiente ?? 1
      const insert = await client.query<{ id: number }>(
        `INSERT INTO terminos_condiciones (version, contenido, activo, creado_por)
         VALUES ($1, $2, false, $3) RETURNING id`,
        [nuevaVersion, datos.contenido, usuario.id]
      )
      const creado = insert.rows[0]
      if (!creado) fail(500, 'No se pudo crear la versión de términos.')

      if (datos.activar) {
        await client.query('UPDATE terminos_condiciones SET activo = false WHERE activo')
        await client.query('UPDATE terminos_condiciones SET activo = true WHERE id = $1', [creado.id])
      }

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'terminos_creados',
        modulo: 'terminos',
        entidad: 'terminos_condiciones',
        entidadId: String(creado.id),
        descripcion: `Se creó la versión ${nuevaVersion} de términos y condiciones${datos.activar ? ' y se activó' : ''}.`,
        valoresNuevos: { version: nuevaVersion, contenido: datos.contenido, activo: datos.activar },
        ip,
        userAgent
      })

      return { id: creado.id, version: nuevaVersion, activo: datos.activar }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
