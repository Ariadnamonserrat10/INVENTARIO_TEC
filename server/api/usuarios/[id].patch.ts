import { requirePermission, datosConexion } from '../../utils/auth'
import { withTransaction } from '../../utils/db'
import { parsear, esquemaEditarUsuario } from '../../utils/validacion'
import { hashPassword } from '../../utils/password.mjs'
import { registrarAuditoria } from '../../utils/auditoria'
import { fail, traducirErrorDb } from '../../utils/errores'

interface FilaUsuario {
  id: number
  nombre: string
  apellidos: string
  nombre_usuario: string
  correo: string
  rol_id: number
  imagen_url: string | null
  activo: boolean
  debe_cambiar_password: boolean
}

const CAMPOS: Array<keyof FilaUsuario> = ['nombre', 'apellidos', 'correo', 'rol_id', 'activo', 'debe_cambiar_password', 'imagen_url']

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'usuarios.editar')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const datos = parsear(esquemaEditarUsuario, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const consulta = await client.query<FilaUsuario>(
        'SELECT * FROM usuarios WHERE id = $1 AND eliminado_en IS NULL FOR UPDATE',
        [id]
      )
      const anterior = consulta.rows[0]
      if (!anterior) fail(404, 'El usuario no existe.')

      if (id === Number(usuario.id) && datos.activo === false) {
        fail(400, 'No puedes desactivar tu propia cuenta.')
      }
      if (datos.rol_id !== undefined) {
        const rol = await client.query<{ id: number }>(
          'SELECT id FROM roles WHERE id = $1 AND activo',
          [datos.rol_id]
        )
        if (!rol.rows[0]) fail(400, 'El rol indicado no existe o está inactivo.')
      }

      const cambios: Record<string, unknown> = {}
      for (const campo of CAMPOS) {
        if (datos[campo as keyof typeof datos] !== undefined) cambios[campo] = datos[campo as keyof typeof datos]
      }
      if (datos.nueva_password) {
        cambios.password_hash = await hashPassword(datos.nueva_password)
        cambios.debe_cambiar_password = true
        cambios.password_actualizado_en = new Date()
      }
      if (datos.desbloquear) {
        cambios.intentos_fallidos = 0
        cambios.bloqueado_hasta = null
      }

      const columnas = Object.keys(cambios)
      if (columnas.length) {
        await client.query(
          `UPDATE usuarios SET ${columnas.map((clave, i) => `${clave} = $${i + 1}`).join(', ')} WHERE id = $${columnas.length + 1}`,
          [...columnas.map((clave) => cambios[clave]), id]
        )
      }
      if (datos.nueva_password) {
        await client.query(
          'UPDATE sesiones SET cerrada_en = now() WHERE usuario_id = $1 AND cerrada_en IS NULL',
          [id]
        )
      }

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'usuario_actualizado',
        modulo: 'usuarios',
        entidad: 'usuarios',
        entidadId: String(id),
        descripcion: `Se actualizó la cuenta ${anterior.nombre_usuario}${datos.nueva_password ? ' y se restableció su contraseña' : ''}.`,
        valoresAnteriores: Object.fromEntries(CAMPOS.map((campo) => [campo, anterior[campo]])),
        valoresNuevos: {
          ...cambios,
          password_hash: datos.nueva_password ? '[REDACTED]' : undefined,
          desbloqueado: datos.desbloquear
        },
        ip,
        userAgent
      })

      return { id, ...cambios, password_hash: undefined }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
