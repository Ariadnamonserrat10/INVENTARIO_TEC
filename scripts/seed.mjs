import pg from 'pg'
import { loadEnv, required } from './lib/env.mjs'
import { hashPassword } from '../server/utils/password.mjs'

loadEnv()
const connectionString = required('DATABASE_URL')
const passwordInicial = required('SUPERADMIN_PASSWORD')
if (passwordInicial.length < 10) throw new Error('SUPERADMIN_PASSWORD debe tener al menos 10 caracteres.')

const PERMISOS = [
  ['inventario.ver', 'Ver inventario', 'inventario'],
  ['inventario.crear', 'Registrar artículos', 'inventario'],
  ['inventario.editar', 'Editar artículos', 'inventario'],
  ['inventario.movimientos', 'Registrar entradas, ajustes y transferencias', 'inventario'],
  ['inventario.bajas', 'Autorizar bajas', 'inventario'],
  ['apartados.ver', 'Consultar apartados', 'apartados'],
  ['apartados.crear', 'Crear apartados', 'apartados'],
  ['apartados.autorizar', 'Autorizar apartados', 'apartados'],
  ['apartados.cancelar', 'Cancelar apartados', 'apartados'],
  ['prestamos.ver', 'Consultar préstamos', 'prestamos'],
  ['prestamos.solicitar', 'Solicitar préstamos', 'prestamos'],
  ['prestamos.autorizar', 'Autorizar préstamos', 'prestamos'],
  ['prestamos.entregar', 'Entregar préstamos', 'prestamos'],
  ['prestamos.cerrar', 'Cerrar préstamos', 'prestamos'],
  ['devoluciones.ver', 'Consultar devoluciones', 'devoluciones'],
  ['devoluciones.registrar', 'Registrar devoluciones', 'devoluciones'],
  ['incidencias.ver', 'Consultar incidencias', 'incidencias'],
  ['incidencias.registrar', 'Reportar incidencias', 'incidencias'],
  ['incidencias.resolver', 'Resolver incidencias', 'incidencias'],
  ['reportes.ver', 'Consultar reportes', 'reportes'],
  ['reportes.exportar', 'Exportar reportes', 'reportes'],
  ['auditoria.ver', 'Consultar auditoría', 'auditoria'],
  ['configuracion.ver', 'Consultar configuración', 'configuracion'],
  ['configuracion.editar', 'Editar configuración', 'configuracion'],
  ['usuarios.ver', 'Consultar usuarios', 'usuarios'],
  ['usuarios.crear', 'Crear usuarios', 'usuarios'],
  ['usuarios.editar', 'Editar usuarios', 'usuarios'],
  ['roles.ver', 'Consultar roles', 'roles'],
  ['roles.editar', 'Editar roles y permisos', 'roles'],
  ['terminos.editar', 'Editar términos y condiciones', 'terminos']
]

const ROLES = [
  ['superadministrador', 'Superadministrador', 'Control total del sistema'],
  ['administrador', 'Administrador', 'Operación administrativa configurable'],
  ['consulta', 'Consulta', 'Solo lectura de información']
]

const ADMIN_DEFAULT = new Set([
  'inventario.ver', 'inventario.crear', 'inventario.editar',
  'apartados.ver', 'apartados.crear', 'apartados.cancelar',
  'prestamos.ver', 'prestamos.solicitar',
  'devoluciones.ver', 'incidencias.ver', 'incidencias.registrar',
  'reportes.ver', 'reportes.exportar'
])

const CONSULTA_DEFAULT = new Set([
  'inventario.ver', 'prestamos.ver', 'devoluciones.ver'
])

const client = new pg.Client({ connectionString })

try {
  await client.connect()
  await client.query('BEGIN')

  for (const [codigo, nombre, descripcion] of ROLES) {
    await client.query(
      `INSERT INTO roles (codigo, nombre, descripcion)
       VALUES ($1, $2, $3) ON CONFLICT (codigo) DO NOTHING`,
      [codigo, nombre, descripcion]
    )
  }

  for (const [codigo, nombre, modulo] of PERMISOS) {
    await client.query(
      `INSERT INTO permisos (codigo, nombre, modulo, descripcion)
       VALUES ($1, $2, $3, $4) ON CONFLICT (codigo) DO NOTHING`,
      [codigo, nombre, modulo, nombre]
    )
  }

  const ids = {}
  for (const [codigo] of ROLES) {
    const { rows } = await client.query('SELECT id FROM roles WHERE codigo = $1', [codigo])
    ids[codigo] = rows[0].id
  }
  const permisos = await client.query('SELECT id, codigo FROM permisos')
  const idPorCodigo = new Map(permisos.rows.map((p) => [p.codigo, p.id]))

  for (const [rolCodigo, permitidos] of [
    ['superadministrador', null],
    ['administrador', ADMIN_DEFAULT],
    ['consulta', CONSULTA_DEFAULT]
  ]) {
    if (permitidos) {
      await client.query('DELETE FROM rol_permisos WHERE rol_id = $1', [ids[rolCodigo]])
    }
    for (const [codigo, permisoId] of idPorCodigo) {
      if (permitidos && !permitidos.has(codigo)) continue
      await client.query(
        `INSERT INTO rol_permisos (rol_id, permiso_id) VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [ids[rolCodigo], permisoId]
      )
    }
  }

  const existente = await client.query(
    'SELECT id FROM usuarios WHERE lower(nombre_usuario) = lower($1) AND eliminado_en IS NULL',
    ['superadmin']
  )
  if (!existente.rowCount) {
    const hash = await hashPassword(passwordInicial)
    await client.query(
      `INSERT INTO usuarios
        (nombre, apellidos, nombre_usuario, correo, password_hash, rol_id, debe_cambiar_password)
       VALUES ($1, $2, $3, $4, $5, $6, true)`,
      ['Super', 'Administrador', 'superadmin', 'superadmin@sigai.local', hash, ids.superadministrador]
    )
    console.log('[+] Usuario superadmin creado. Deberá cambiar la contraseña en el primer acceso.')
  } else {
    console.log('[=] El usuario superadmin ya existe; su contraseña no fue modificada.')
  }

  await client.query('COMMIT')
  console.log('Seed completado: 3 roles,', PERMISOS.length, 'permisos.')
} catch (error) {
  await client.query('ROLLBACK').catch(() => {})
  throw error
} finally {
  await client.end()
}
