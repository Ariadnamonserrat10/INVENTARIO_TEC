import type { H3Event } from 'h3'
import { deleteCookie, getCookie, getHeader, getRequestIP, getRequestProtocol, setCookie } from 'h3'
import { useDb } from './db'
import { fail } from './errores'
import { hashToken } from './password.mjs'

const COOKIE_SESION = 'sigai_session'
const HORAS_SESION = 8
const MAXIMO_INTENTOS = 5
const MINUTOS_BLOQUEO = 15

export interface UsuarioSesion {
  id: number
  nombre: string
  apellidos: string
  nombre_usuario: string
  correo: string
  rol_id: number
  rol_codigo: string
  rol_nombre: string
  debe_cambiar_password: boolean
  tutorial_visto: boolean
  sesion_id: string
}

interface ContextoAutenticacion {
  sigaiUser?: UsuarioSesion | null
  sigaiPermisos?: string[]
}

export async function getUserFromEvent(event: H3Event): Promise<UsuarioSesion | null> {
  const token = getCookie(event, COOKIE_SESION)
  if (!token) return null

  const { rows } = await useDb().query<UsuarioSesion & { ultima_actividad_en: Date }>(
    `SELECT u.id, u.nombre, u.apellidos, u.nombre_usuario, u.correo, u.rol_id,
            u.debe_cambiar_password, u.tutorial_visto, r.codigo AS rol_codigo, r.nombre AS rol_nombre,
            s.id AS sesion_id, s.ultima_actividad_en
       FROM sesiones s
       JOIN usuarios u ON u.id = s.usuario_id
       JOIN roles r ON r.id = u.rol_id
      WHERE s.token_hash = $1
        AND s.cerrada_en IS NULL
        AND s.expira_en > now()
        AND u.activo
        AND u.eliminado_en IS NULL
        AND r.activo
      LIMIT 1`,
    [hashToken(token)]
  )

  const usuario = rows[0]
  if (!usuario) return null

  await useDb().query(
    `UPDATE sesiones SET ultima_actividad_en = now()
      WHERE id = $1 AND ultima_actividad_en < now() - interval '1 minute'`,
    [usuario.sesion_id]
  )

  const { ultima_actividad_en: _ultima, ...datosPublicos } = usuario
  return datosPublicos
}

export async function requireUser(event: H3Event): Promise<UsuarioSesion> {
  const contexto = event.context as ContextoAutenticacion
  const usuario = contexto.sigaiUser === undefined ? await getUserFromEvent(event) : contexto.sigaiUser
  if (!usuario) fail(401, 'Inicia sesión para continuar.', 'NO_AUTENTICADO')
  return usuario
}

export async function permisosDeUsuario(rolId: number): Promise<string[]> {
  const { rows } = await useDb().query<{ codigo: string }>(
    `SELECT p.codigo
       FROM rol_permisos rp
       JOIN permisos p ON p.id = rp.permiso_id
      WHERE rp.rol_id = $1
      ORDER BY p.codigo`,
    [rolId]
  )
  return rows.map((fila) => fila.codigo)
}

export async function permisosEnEvento(event: H3Event, usuario: UsuarioSesion): Promise<string[]> {
  const contexto = event.context as ContextoAutenticacion
  if (!contexto.sigaiPermisos) contexto.sigaiPermisos = await permisosDeUsuario(usuario.rol_id)
  return contexto.sigaiPermisos
}

export async function requirePermission(event: H3Event, codigo: string): Promise<UsuarioSesion> {
  const usuario = await requireUser(event)
  const permisos = await permisosEnEvento(event, usuario)
  if (!permisos.includes(codigo)) fail(403, 'No tienes permiso para realizar esta operación.', 'PERMISO_DENEGADO')
  return usuario
}

export function setSessionCookie(event: H3Event, token: string, horas = HORAS_SESION): void {
  // La cookie sólo se marca Secure cuando la petición llegó por HTTPS. Así el
  // acceso por http://IP-DE-LA-RED:PUERTO sigue funcionando al cambiar de red,
  // sin obligar a reconfigurar ni a montar un certificado.
  setCookie(event, COOKIE_SESION, token, {
    httpOnly: true,
    secure: getRequestProtocol(event) === 'https',
    sameSite: 'lax',
    path: '/',
    maxAge: horas * 60 * 60
  })
}

export function clearSessionCookie(event: H3Event): void {
  deleteCookie(event, COOKIE_SESION, { path: '/' })
}

export function datosConexion(event: H3Event): { ip: string | null; userAgent: string | null } {
  return {
    ip: getRequestIP(event) ?? null,
    userAgent: getHeader(event, 'user-agent') ?? null
  }
}

export const configAuth = { HORAS_SESION, MAXIMO_INTENTOS, MINUTOS_BLOQUEO, COOKIE_SESION }
