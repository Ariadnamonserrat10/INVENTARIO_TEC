import type { H3Event } from 'h3'
import { clearSessionCookie, datosConexion, getUserFromEvent } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { registrarAuditoria } from '../../utils/auditoria'
import { traducirErrorDb } from '../../utils/errores'

async function cerrar(event: H3Event) {
  const usuario = await getUserFromEvent(event)
  const { ip, userAgent } = datosConexion(event)
  if (usuario) {
    try {
      await useDb().query('UPDATE sesiones SET cerrada_en = now() WHERE id = $1 AND cerrada_en IS NULL', [usuario.sesion_id])
      await registrarAuditoria({
        usuarioId: usuario.id,
        accion: 'logout',
        modulo: 'autenticacion',
        entidad: 'sesiones',
        entidadId: usuario.sesion_id,
        descripcion: 'Cierre de sesión.',
        ip,
        userAgent
      })
    } catch (error) {
      throw traducirErrorDb(error)
    }
  }
  clearSessionCookie(event)
  return { ok: true }
}

export default defineEventHandler((event) => cerrar(event))
