import { requireUser, clearSessionCookie, datosConexion } from '../../utils/auth'
import { useDb, withTransaction } from '../../utils/db'
import { fail, traducirErrorDb } from '../../utils/errores'
import { parsear, esquemaCambioPassword } from '../../utils/validacion'
import { hashPassword, hashToken, verifyPassword } from '../../utils/password.mjs'
import { registrarAuditoria } from '../../utils/auditoria'

export default defineEventHandler(async (event) => {
  const usuario = await requireUser(event)
  const datos = parsear(esquemaCambioPassword, await readBody(event).catch(() => ({})))

  try {
    const { rows } = await useDb().query<{ password_hash: string }>(
      'SELECT password_hash FROM usuarios WHERE id = $1 AND eliminado_en IS NULL',
      [usuario.id]
    )
    const fila = rows[0]
    if (!fila) fail(401, 'La cuenta ya no está disponible.', 'NO_AUTENTICADO')
    if (!(await verifyPassword(datos.password_actual, fila.password_hash))) {
      fail(400, 'La contraseña actual es incorrecta.', 'PASSWORD_ACTUAL_INVALIDO')
    }
    if (datos.password_actual === datos.nueva_password) {
      fail(400, 'La contraseña nueva debe ser diferente.', 'PASSWORD_REPETIDO')
    }

    const hash = await hashPassword(datos.nueva_password)
    const { ip, userAgent } = datosConexion(event)

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE usuarios
            SET password_hash = $2, password_actualizado_en = now(), debe_cambiar_password = false
          WHERE id = $1`,
        [usuario.id, hash]
      )
      // Se cierran las demás sesiones; la actual permanece válida.
      await client.query(
        'UPDATE sesiones SET cerrada_en = now() WHERE usuario_id = $1 AND id <> $2 AND cerrada_en IS NULL',
        [usuario.id, usuario.sesion_id]
      )
      await client.query('UPDATE sesiones SET cerrada_en = now() WHERE id = $1', [usuario.sesion_id])
      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'cambio_password',
        modulo: 'autenticacion',
        entidad: 'usuarios',
        entidadId: String(usuario.id),
        descripcion: 'Contraseña actualizada por el propio usuario.',
        ip,
        userAgent
      })
    })
    // Se fuerza un nuevo ingreso para que el hash verificado sea el nuevo.
    clearSessionCookie(event)
    return { ok: true, requiere_reingreso: true }
  } catch (error) {
    if ((error as { statusCode?: number })?.statusCode) throw error
    throw traducirErrorDb(error)
  }
})
