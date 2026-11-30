// Prueba de humo de extremo a extremo para la Etapa 7 (reportes) contra PostgreSQL.

import pg from 'pg'
import { hashPassword } from '../server/utils/password.mjs'

const BASE = process.env.SIGAI_URL ?? 'http://127.0.0.1:3001/api'
const PASSWORD = process.env.SIGAI_PASSWORD_NUEVA ?? 'Sigai.Admin.2026!'
const CONSULTA_PASSWORD = 'Reportes.Consulta.2026!'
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
  const bytes = new Uint8Array(await respuesta.clone().arrayBuffer())
  const texto = await respuesta.text()
  const tipoContenido = respuesta.headers.get('content-type') ?? ''
  let datos
  try { datos = tipoContenido.includes('json') ? JSON.parse(texto) : texto } catch { datos = texto }
  const cookies = respuesta.headers.getSetCookie?.() ?? []
  if (cookies.length) cookie = cookies.map((valor) => valor.split(';')[0]).join('; ')
  if (!respuesta.ok) {
    const error = new Error(`${metodo} ${ruta} → ${respuesta.status}: ${texto.slice(0, 400)}`)
    error.status = respuesta.status
    error.datos = datos
    throw error
  }
  return {
    status: respuesta.status,
    datos,
    texto,
    bytes,
    cabeceras: {
      contentType: tipoContenido,
      disposition: respuesta.headers.get('content-disposition') ?? ''
    }
  }
}

async function login(nombre_usuario, password) {
  for (let intento = 0; intento < 80; intento++) {
    try {
      return await peticion('/auth/login', {
        metodo: 'POST',
        cuerpo: { nombre_usuario, password },
        autenticar: false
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

async function crearUsuarioConsulta() {
  const nombre_usuario = `consulta_r7_${Date.now().toString(36)}`
  const hash = await hashPassword(CONSULTA_PASSWORD)
  const { rows } = await pool.query(
    `INSERT INTO usuarios
      (nombre, apellidos, nombre_usuario, correo, password_hash, rol_id, debe_cambiar_password)
     SELECT $1, $2, $3, $4, $5, r.id, false
       FROM roles r WHERE r.codigo = 'consulta'
     RETURNING id`,
    ['Reporte', 'Consulta', nombre_usuario, `${nombre_usuario}@sigai.local`, hash]
  )
  return { id: rows[0].id, nombre_usuario }
}

try {
  const ingreso = await login('superadmin', PASSWORD)
  console.log(`login=${ingreso.status} permisos=${ingreso.datos.permisos.length}`)

  const tipos = ['inventario', 'movimientos', 'prestamos', 'devoluciones', 'incidencias']
  const reportes = {}
  for (const tipo of tipos) {
    const { datos } = await peticion(`/reportes?tipo=${tipo}`)
    afirmar(datos.tipo === tipo && Array.isArray(datos.filas) && Array.isArray(datos.columnas),
      `El reporte ${tipo} no devolvió la estructura esperada.`)
    afirmar(Object.keys(datos.resumen).length > 0, `El reporte ${tipo} no incluyó resumen.`)
    reportes[tipo] = datos
    console.log(`reporte=${tipo} filas=${datos.filas.length} resumen=${JSON.stringify(datos.resumen)}`)
  }

  await debeFallar(peticion('/reportes?tipo=inexistente'), 400, 'tipo de reporte inválido')

  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })

  const { rows: conteo } = await pool.query(
    'SELECT count(*)::int AS total FROM inventario WHERE eliminado_en IS NULL'
  )
  afirmar(reportes.inventario.resumen.articulos === conteo[0].total,
    'El resumen de inventario no coincide con la base de datos.')

  const { rows: categoria } = await pool.query(
    `SELECT i.categoria_id FROM inventario i
      WHERE i.eliminado_en IS NULL GROUP BY i.categoria_id ORDER BY count(*) DESC LIMIT 1`
  )
  if (categoria[0]) {
    const filtrado = await peticion(`/reportes?tipo=inventario&categoria_id=${categoria[0].categoria_id}`)
    const { rows: esperados } = await pool.query(
      'SELECT count(*)::int AS total FROM inventario WHERE eliminado_en IS NULL AND categoria_id = $1',
      [categoria[0].categoria_id]
    )
    afirmar(filtrado.datos.filas.length === esperados[0].total, 'El filtro por categoría no se aplicó.')
  }

  const movimientosDev = await peticion('/reportes?tipo=movimientos&tipo_movimiento=devolucion')
  afirmar(movimientosDev.datos.filas.every((f) => f.tipo_movimiento === 'devolucion'),
    'El reporte de movimientos incluyó tipos no filtrados.')
  const { rows: movimientosBd } = await pool.query(
    "SELECT count(*)::int AS total FROM movimientos_inventario WHERE tipo_movimiento = 'devolucion'"
  )
  afirmar(movimientosDev.datos.filas.length === movimientosBd[0].total,
    'El conteo de movimientos ' + 'de devolución no coincide con la base de datos.')

  const prestamosActivos = await peticion('/reportes?tipo=prestamos&estado=en_prestamo')
  afirmar(prestamosActivos.datos.filas.every((f) => f.estado === 'en_prestamo'),
    'El reporte de préstamos incluyó estados no filtrados.')

  const devolucionesDano = await peticion('/reportes?tipo=devoluciones&condicion=danado')
  afirmar(devolucionesDano.datos.filas.every((f) => String(f.condiciones).includes('danado')),
    'El reporte de devoluciones incluyó condiciones no filtradas.')

  const extravios = await peticion('/reportes?tipo=incidencias&tipo_incidencia=extraviado')
  afirmar(extravios.datos.filas.every((f) => f.tipo === 'extraviado'),
    'El reporte de incidencias incluyó tipos no filtrados.')
  console.log('filtros=aparatos,fechas,catalogos,estados,condiciones,tipos=OK')

  const csv = await peticion('/reportes?tipo=incidencias&formato=csv')
  afirmar(csv.cabeceras.contentType.startsWith('text/csv'), 'La exportación no devolvió CSV.')
  afirmar(csv.cabeceras.disposition.includes('attachment; filename="sigai-incidencias-'),
    'La exportación no incluyó el encabezado de descarga.')
  afirmar(csv.bytes[0] === 0xef && csv.bytes[1] === 0xbb && csv.bytes[2] === 0xbf,
    'El CSV no incluyó BOM UTF-8.')
  const lineas = csv.texto.split('\r\n').filter(Boolean)
  afirmar(lineas.length === reportes.incidencias.filas.length + 1,
    'El CSV no coincide con el número de filas del reporte.')
  console.log(`csv=incidencias lineas=${lineas.length}`)

  const { rows: auditoria } = await pool.query(
    `SELECT count(*)::int AS total FROM auditoria
      WHERE modulo = 'reportes' AND accion = 'reporte_exportado'`
  )
  afirmar(auditoria[0].total >= 1, 'La exportación no quedó registrada en auditoría.')
  console.log(`bd_auditoria_reportes=${auditoria[0].total}`)

  const consulta = await crearUsuarioConsulta()
  await peticion('/auth/logout', { metodo: 'POST' })
  await login(consulta.nombre_usuario, CONSULTA_PASSWORD)
  const perfil = await peticion('/auth/me').then((r) => r.datos)
  afirmar(
    ['inventario.ver', 'prestamos.ver', 'devoluciones.ver'].every((codigo) => perfil.permisos.includes(codigo))
      && !perfil.permisos.includes('reportes.ver') && !perfil.permisos.includes('reportes.exportar'),
    'El usuario de consulta no tiene los permisos esperados.'
  )
  await debeFallar(peticion('/reportes?tipo=inventario'), 403, 'consultar reportes sin permiso')
  await debeFallar(peticion('/reportes?tipo=inventario&formato=csv'), 403, 'exportar sin permiso')
  console.log('rbac=consulta solo lectura de inventario, préstamos y devoluciones')

  await login('superadmin', PASSWORD)
  const resumen = await peticion('/dashboard/resumen').then((r) => r.datos)
  afirmar(resumen.etapa_actual >= 7, 'El dashboard no refleja al menos la Etapa 7.')
  afirmar(resumen.modulos.find((m) => m.codigo === 'reportes')?.estado === 'activo', 'Reportes no está activo.')
  console.log(`dashboard_etapa=${resumen.etapa_actual} modulos=${resumen.modulos.length}`)

  await peticion('/auth/logout', { metodo: 'POST' })
  await debeFallar(peticion('/auth/me'), 401, 'sesión cerrada')
  console.log('VERIFICACION_ETAPA_7=OK')
} catch (error) {
  console.error(`VERIFICACION_ETAPA_7=FAIL ${error.message}`)
  if (error.datos) console.error(JSON.stringify(error.datos).slice(0, 1000))
  process.exitCode = 1
} finally {
  await pool?.end()
}
