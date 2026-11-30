import { requirePermission, datosConexion } from '../../utils/auth'
import { withTransaction } from '../../utils/db'
import { parsear, esquemaCrearUsuario } from '../../utils/validacion'
import { hashPassword } from '../../utils/password.mjs'
import { registrarAuditoria } from '../../utils/auditoria'
import { fail, traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'usuarios.crear')
  const datos = parsear(esquemaCrearUsuario, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    const hash = await hashPassword(datos.password)
    return await withTransaction(async (client) => {
      const rol = await client.query<{ id: number }>(
        'SELECT id FROM roles WHERE id = $1 AND activo',
        [datos.rol_id]
      )
      if (!rol.rows[0]) fail(400, 'El rol indicado no existe o está inactivo.')

      const inserted = await client.query<{ id: number }>(
        `INSERT INTO usuarios
          (nombre, apellidos, nombre_usuario, correo, password_hash, rol_id,
           imagen_url, activo, debe_cambiar_password)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         RETURNING id`,
        [
          datos.nombre, datos.apellidos, datos.nombre_usuario, datos.correo,
          hash, datos.rol_id, datos.imagen_url ?? null, datos.activo, datos.debe_cambiar_password
        ]
      )
      const creado = inserted.rows[0]
      if (!creado) fail(500, 'No se pudo crear el usuario.')

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'usuario_creado',
        modulo: 'usuarios',
        entidad: 'usuarios',
        entidadId: String(creado.id),
        descripcion: `Se creó la cuenta ${datos.nombre_usuario}.`,
        valoresNuevos: {
          nombre: datos.nombre, apellidos: datos.apellidos,
          nombre_usuario: datos.nombre_usuario, correo: datos.correo,
          rol_id: datos.rol_id, activo: datos.activo
        },
        ip,
        userAgent
      })

      return { id: creado.id, nombre_usuario: datos.nombre_usuario }
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
