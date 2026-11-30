// Prueba de humo de extremo a extremo para la Etapa 8 (auditoría y configuración).

import pg from 'pg'
import { hashPassword } from '../server/utils/password.mjs'
import { loadEnv, required } from './lib/env.mjs'

loadEnv()
const BASE = process.env.SIGAI_URL ?? 'http://127.0.0.1:3001/api'
const PASSWORD = process.env.SIGAI_PASSWORD_NUEVA ?? 'Sigai.Admin.2026!'
const TEMP_PASSWORD = 'Temporal.Etapa8.2026!'
const NUEVA_PASSWORD = 'Actualizada.Etapa8.2026!'
const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms))
let cookie = ''
let pool

async function peticion(ruta, { metodo = 'GET', cuerpo, autenticar = true } = {}) {
  const cabeceras = {}
  if (cuerpo !== undefined) cabeceras['content-type'] = 'application/json'
  if (autenticar && cookie) cabeceras.cookie = cookie
  const respuesta = await fetch(`${BASE}${ruta}`, {
    method: metodo,
    headers: cabeceras,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo)
  })
  const texto = await respuesta.text()
  let datos
  try { datos = JSON.parse(texto) } catch { datos = texto }
  const cookies = respuesta.headers.getSetCookie?.() ?? []
  if (cookies.length) cookie = cookies.map((valor) => valor.split(';')[0]).join('; ')
  if (!respuesta.ok) {
    const error = new Error(`${metodo} ${ruta} → ${respuesta.status}: ${texto.slice(0, 400)}`)
    error.status = respuesta.status
    error.datos = datos
    throw error
  }
  return { status: respuesta.status, datos }
}

async function login(nombre_usuario, password) {
  for (let intento = 0; intento < 80; intento++) {
    try {
      return await peticion('/auth/login', {
        metodo: 'POST', cuerpo: { nombre_usuario, password }, autenticar: false
      })
    } catch (error) {
      if (error.status === 401 || error.status === 423) throw error
      await esperar(500)
    }
  }
  throw new Error('El servidor no respondió en 40 segundos.')
}

async function debeFallar(promesa, estado, etiqueta) {
  try {
    await promesa
    throw new Error(`${etiqueta}: la operación debía fallar`)
  } catch (error) {
    if (error.message.includes('debía fallar')) throw error
    if (error.status !== estado) {
      throw new Error(`${etiqueta}: se esperaba ${estado}, se obtuvo ${error.status ?? 'sin estado'} (${error.message})`)
    }
    return error
  }
}

function afirmar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje)
}

async function main() {
  const connectionString = required('DATABASE_URL')
  pool = new pg.Pool({ connectionString })
  const sufijo = Date.now().toString(36)
  const nombreUsuario = `admin_r8_${sufijo}`
  const codigoRol = `TEMP_R8_${sufijo.toUpperCase()}`
  let idUsuario
  let idRol
  let idTerminoOriginal
  let valorOriginal

  const ingreso = await login('superadmin', PASSWORD)
  console.log(`login=${ingreso.status} permisos=${ingreso.datos.permisos.length}`)

  const configuracion = await peticion('/configuracion').then((r) => r.datos)
  afirmar(Array.isArray(configuracion) && configuracion.length >= 8, 'La configuración no se cargó correctamente.')
  const registroNombre = configuracion.find((fila) => fila.clave === 'nombre_departamento')
  afirmar(Boolean(registroNombre), 'Falta la clave nombre_departamento.')
  valorOriginal = registroNombre.valor
  await peticion('/configuracion', {
    metodo: 'PATCH', cuerpo: { nombre_departamento: `Verificación R8 ${sufijo}` }
  })
  const { rows: guardado } = await pool.query(
    `SELECT valor FROM configuracion_institucion WHERE clave = 'nombre_departamento'`
  )
  afirmar(guardado[0]?.valor === `Verificación R8 ${sufijo}`,
    'El cambio de configuración no se guardó en la base de datos.')
  console.log(`configuracion=claves ${configuracion.length} actualizada=OK`)

  const antesUsuarios = await peticion('/usuarios').then((r) => r.datos)
  afirmar(Array.isArray(antesUsuarios) && antesUsuarios.length > 0, 'El listado de usuarios está vacío.')
  const roles = await peticion('/roles').then((r) => r.datos)
  const consulta = roles.roles.find((rol) => rol.codigo === 'consulta')
  afirmar(Boolean(consulta), 'No existe el rol consulta.')
  const hash = await hashPassword(TEMP_PASSWORD)
  const creado = await peticion('/usuarios', {
    metodo: 'POST',
    cuerpo: {
      nombre: 'Temporal', apellidos: 'Etapa Ocho', nombre_usuario: nombreUsuario,
      correo: `${nombreUsuario}@sigai.local`, rol_id: consulta.id,
      password: TEMP_PASSWORD, activo: true, debe_cambiar_password: false
    }
  })
  idUsuario = creado.datos.id
  const { rows: hashGuardado } = await pool.query(
    'SELECT password_hash FROM usuarios WHERE id = $1', [idUsuario]
  )
  afirmar(hashGuardado[0]?.password_hash !== TEMP_PASSWORD, 'La contraseña se guardó en texto plano.')
  console.log(`usuarios=lista ${antesUsuarios.length} creado=${creado.datos.nombre_usuario}`)

  const insertRol = await pool.query(
    `INSERT INTO roles (codigo, nombre, descripcion) VALUES ($1, $2, $3) RETURNING id`,
    [codigoRol, `Temporal R8 ${sufijo}`, 'Rol temporal de verificación']
  )
  idRol = insertRol.rows[0].id
  const rolesActualizados = await peticion(`/roles/${idRol}`, {
    metodo: 'PATCH', cuerpo: { permisos: ['inventario.ver', 'reportes.ver'] }
  })
  afirmar(rolesActualizados.datos.permisos.length === 2, 'No se actualizaron los permisos del rol.')
  const { rows: permisosBd } = await pool.query(
    `SELECT p.codigo FROM rol_permisos rp JOIN permisos p ON p.id = rp.permiso_id WHERE rp.rol_id = $1 ORDER BY p.codigo`,
    [idRol]
  )
  afirmar(permisosBd.map((fila) => fila.codigo).join(',') === 'inventario.ver,reportes.ver',
    'Los permisos en BD no coinciden con la solicitud.')
  await debeFallar(
    peticion(`/roles/${roles.roles.find((rol) => rol.codigo === 'superadministrador').id}`, {
      metodo: 'PATCH', cuerpo: { permisos: ['inventario.ver'] }
    }), 400, 'modificar superadministrador'
  )
  console.log(`roles=${roles.roles.length} permisos_actualizados=OK`)

  const terminos = await peticion('/terminos').then((r) => r.datos)
  afirmar(Array.isArray(terminos) && terminos.length >= 1, 'No hay versiones de términos.')
  idTerminoOriginal = terminos.find((termino) => termino.activo)?.id
  afirmar(Boolean(idTerminoOriginal), 'No hay una versión vigente de términos.')
  const terminoCreado = await peticion('/terminos', {
    metodo: 'POST',
    cuerpo: {
      contenido: `Versión temporal de verificación ${sufijo}: el solicitante se compromete a cuidar los bienes y devolverlos oportunamente.`,
      activar: false
    }
  })
  await peticion(`/terminos/${terminoCreado.datos.id}/activar`, { metodo: 'POST' })
  const { rows: activos } = await pool.query(
    'SELECT id FROM terminos_condiciones WHERE activo'
  )
  afirmar(activos.length === 1 && activos[0].id === String(terminoCreado.datos.id),
    'No hay una única versión vigente de términos.')
  await peticion(`/terminos/${idTerminoOriginal}/activar`, { metodo: 'POST' })
  console.log(`terminos=${terminos.length} version=${terminoCreado.datos.version} vigente_restaurada=OK`)

  const auditoria = await peticion('/auditoria').then((r) => r.datos)
  afirmar(Array.isArray(auditoria.items) && auditoria.total > auditoria.items.length,
    'La auditoría no paginó los resultados.')
  const filtrada = await peticion('/auditoria?modulo=configuracion&accion=configuracion_actualizada')
    .then((r) => r.datos)
  afirmar(filtrada.items.length > 0 && filtrada.items.every((fila) => fila.modulo === 'configuracion'),
    'Los filtros de auditoría no se aplicaron.')
  const buscada = await peticion(`/auditoria?q=${encodeURIComponent(nombreUsuario)}`).then((r) => r.datos)
  afirmar(buscada.items.some((fila) => fila.accion === 'usuario_creado'),
    'La búsqueda no encontró la creación del usuario.')
  const { rows: inmutables } = await pool.query(
    `SELECT id FROM auditoria WHERE modulo = 'configuracion' ORDER BY id DESC LIMIT 1`
  )
  let inmutable = false
  try {
    await pool.query('UPDATE auditoria SET descripcion = $1 WHERE id = $2', ['Manipulada', inmutables[0].id])
  } catch {
    inmutable = true
  }
  afirmar(inmutable, 'La auditoría permitió modificar un registro.')
  console.log(`auditoria=total ${auditoria.total} filtros=OK inmutable=OK`)

  await peticion('/auth/logout', { metodo: 'POST' })
  await login(nombreUsuario, TEMP_PASSWORD)
  await debeFallar(peticion('/auditoria'), 403, 'auditoría sin permiso')
  await debeFallar(peticion('/configuracion'), 403, 'configuración sin permiso')
  await debeFallar(peticion('/usuarios'), 403, 'usuarios sin permiso')
  await debeFallar(peticion('/roles'), 403, 'roles sin permiso')
  await debeFallar(peticion('/terminos', { metodo: 'POST', cuerpo: { contenido: 'Texto suficiente para crear una versión de términos.' } }),
    403, 'términos sin permiso')
  await peticion('/terminos')
  console.log('rbac=consulta solo lectura de términos=OK')
  await login('superadmin', PASSWORD)

  const perfil = await pool.query('SELECT id FROM usuarios WHERE nombre_usuario = $1', ['superadmin'])
  await debeFallar(
    peticion(`/usuarios/${perfil.rows[0].id}`, { metodo: 'PATCH', cuerpo: { activo: false } }),
    400, 'desactivar propia cuenta'
  )
  await pool.query(
    `UPDATE usuarios SET intentos_fallidos = 3, bloqueado_hasta = now() + interval '10 minutes' WHERE id = $1`,
    [idUsuario]
  )
  await peticion(`/usuarios/${idUsuario}`, {
    metodo: 'PATCH',
    cuerpo: {
      nombre: 'Actualizada', activo: true, desbloquear: true, nueva_password: NUEVA_PASSWORD
    }
  })
  const { rows: editado } = await pool.query(
    `SELECT nombre, activo, intentos_fallidos, bloqueado_hasta, debe_cambiar_password, password_hash
       FROM usuarios WHERE id = $1`, [idUsuario]
  )
  afirmar(editado[0].nombre === 'Actualizada' && editado[0].intentos_fallidos === 0
    && editado[0].bloqueado_hasta === null && editado[0].debe_cambiar_password,
  'La edición, el desbloqueo o el restablecimiento no se aplicaron.')
  const { rows: traza } = await pool.query(
    `SELECT valores_nuevos FROM auditoria
      WHERE modulo = 'usuarios' AND accion = 'usuario_actualizado' AND entidad_id = $1
      ORDER BY id DESC LIMIT 1`, [String(idUsuario)]
  )
  const valores = JSON.stringify(traza[0]?.valores_nuevos ?? {})
  afirmar(valores.includes('[REDACTED]') && !valores.includes(NUEVA_PASSWORD),
    'La auditoría expuso una contraseña.')
  console.log('usuarios=edición, desbloqueo y contraseña redactada=OK')

  await peticion('/configuracion', {
    metodo: 'PATCH', cuerpo: { nombre_departamento: valorOriginal }
  })
  const resumen = await peticion('/dashboard/resumen').then((r) => r.datos)
  afirmar(resumen.etapa_actual === 8, 'El dashboard no refleja la Etapa 8.')
  afirmar(resumen.modulos.find((modulo) => modulo.codigo === 'auditoria')?.estado === 'activo'
    && resumen.modulos.find((modulo) => modulo.codigo === 'configuracion')?.estado === 'activo',
  'Los módulos de la Etapa 8 no están activos.')
  console.log(`dashboard_etapa=${resumen.etapa_actual} modulos=${resumen.modulos.length}`)

  await pool.query('UPDATE usuarios SET eliminado_en = now() WHERE id = $1', [idUsuario])
  await pool.query('UPDATE sesiones SET cerrada_en = now() WHERE usuario_id = $1 AND cerrada_en IS NULL', [idUsuario])
  await pool.query('DELETE FROM roles WHERE id = $1', [idRol])
  await peticion('/auth/logout', { metodo: 'POST' })
  await debeFallar(peticion('/auth/me'), 401, 'sesión cerrada')
  console.log('VERIFICACION_ETAPA_8=OK')
}

try {
  await main()
} catch (error) {
  console.error(`VERIFICACION_ETAPA_8=FAIL ${error.message}`)
  if (error.datos) console.error(JSON.stringify(error.datos).slice(0, 1000))
  process.exitCode = 1
} finally {
  await pool?.end()
}
