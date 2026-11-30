import { hashPassword, randomToken, verifyPassword } from '../../utils/password.mjs'
import { useDb, withTransaction } from '../../utils/db'
import { fail, traducirErrorDb } from '../../utils/errores'
import { parsear, esquemaLogin } from '../../utils/validacion'
import {
  datosConexion, permisosDeUsuario, setSessionCookie
} from '../../utils/auth'
import { registrarAuditoria } from '../../utils/auditoria'
import { configuracionPublica, configuracionSeguridad } from '../../utils/configuracion'

interface FilaUsuario {
  id: number
  nombre: string
  apellidos: string
  nombre_usuario: string
  correo: string
  password_hash: string
  rol_id: number
  activo: boolean
  debe_cambiar_password: boolean
  intentos_fallidos: number
  bloqueado_hasta: Date | null
  rol_codigo: string
  rol_nombre: string
}

// Evita enumeración de usuarios por tiempo de respuesta (inicialización diferida).
let hashSenuelo: string | null = null
async function hashSenueloValue(): Promise<string> {
  if (!hashSenuelo) hashSenuelo = await hashPassword('usuario-inexistente-sigai-2026')
  return hashSenuelo
}

export default defineEventHandler(async (event) => {
  const cuerpo = await readBody(event).catch(() => ({}))
  const { nombre_usuario, password } = parsear(esquemaLogin, cuerpo)
  const db = useDb()
  const { ip, userAgent } = datosConexion(event)
  const seguridad = await configuracionSeguridad()

  try {
    const { rows } = await db.query<FilaUsuario>(
      `SELECT u.id, u.nombre, u.apellidos, u.nombre_usuario, u.correo, u.password_hash,
              u.rol_id, u.activo, u.debe_cambiar_password, u.intentos_fallidos,
              u.bloqueado_hasta, r.codigo AS rol_codigo, r.nombre AS rol_nombre
         FROM usuarios u
         JOIN roles r ON r.id = u.rol_id
        WHERE (lower(u.nombre_usuario) = lower($1) OR lower(u.correo) = lower($1))
          AND u.eliminado_en IS NULL
        LIMIT 1`,
      [nombre_usuario]
    )

    const usuario = rows[0]
    const passwordValida = await verifyPassword(password, usuario?.password_hash ?? await hashSenueloValue())

    if (usuario?.bloqueado_hasta && new Date(usuario.bloqueado_hasta) > new Date()) {
      await registrarAuditoria({
        usuarioId: usuario.id,
        accion: 'login_bloqueado',
        modulo: 'autenticacion',
        entidad: 'usuarios',
        entidadId: String(usuario.id),
        descripcion: 'Intento de acceso con cuenta bloqueada temporalmente.',
        ip,
        userAgent
      })
      fail(423, 'Cuenta bloqueada temporalmente. Intenta más tarde.', 'CUENTA_BLOQUEADA')
    }

    if (!usuario || !usuario.activo || !passwordValida) {
      if (usuario) {
        const intentos = usuario.intentos_fallidos + 1
        const bloqueadoHasta = intentos >= seguridad.maxIntentos
          ? new Date(Date.now() + seguridad.minutosBloqueo * 60_000)
          : null
        await db.query(
          `UPDATE usuarios
              SET intentos_fallidos = $2, bloqueado_hasta = COALESCE($3, bloqueado_hasta)
            WHERE id = $1`,
          [usuario.id, intentos, bloqueadoHasta]
        )
        await registrarAuditoria({
          usuarioId: usuario.id,
          accion: 'login_fallido',
          modulo: 'autenticacion',
          entidad: 'usuarios',
          entidadId: String(usuario.id),
          descripcion: 'Contraseña incorrecta.',
          valoresNuevos: { intentos_fallidos: intentos },
          ip,
          userAgent
        })
      }
      fail(401, 'Credenciales incorrectas.', 'CREDENCIALES_INVALIDAS')
    }

    const token = randomToken()
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE usuarios
            SET ultimo_acceso = now(), intentos_fallidos = 0, bloqueado_hasta = NULL
          WHERE id = $1`,
        [usuario.id]
      )
      await client.query(
        `INSERT INTO sesiones (usuario_id, token_hash, expira_en, ip, user_agent)
         VALUES ($1, $2, now() + ($3 || ' hours')::interval, $4, $5)`,
        [usuario.id, hashToken(token), String(seguridad.horasSesion), ip, userAgent]
      )
      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'login',
        modulo: 'autenticacion',
        entidad: 'sesiones',
        descripcion: 'Inicio de sesión correcto.',
        ip,
        userAgent
      })
    })

    setSessionCookie(event, token, seguridad.horasSesion)
    const permisos = await permisosDeUsuario(usuario.rol_id)
    const configuracion = await configuracionPublica()

    return {
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        apellidos: usuario.apellidos,
        nombre_usuario: usuario.nombre_usuario,
        correo: usuario.correo,
        rol_codigo: usuario.rol_codigo,
        rol_nombre: usuario.rol_nombre,
        debe_cambiar_password: usuario.debe_cambiar_password
      },
      permisos,
      configuracion
    }
  } catch (error) {
    if ((error as { statusCode?: number })?.statusCode) throw error
    throw traducirErrorDb(error)
  }
})
