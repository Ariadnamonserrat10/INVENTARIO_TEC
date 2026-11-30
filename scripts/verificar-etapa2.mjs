// Prueba de humo de extremo a extremo para la Etapa 2 contra PostgreSQL.
// Requiere: SIGAI_URL (opcional), DATABASE_URL, SUPERADMIN_PASSWORD y SIGAI_PASSWORD_NUEVA.

import pg from 'pg'

const BASE = process.env.SIGAI_URL ?? 'http://127.0.0.1:3001/api'
const USUARIO = process.env.SUPERADMIN_USUARIO ?? 'superadmin'
const PASSWORD_INICIAL = process.env.SUPERADMIN_PASSWORD ?? 'Sigai.Admin.2026'
const PASSWORD_NUEVA = process.env.SIGAI_PASSWORD_NUEVA ?? 'Sigai.Admin.2026!'

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms))
let cookie = ''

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

async function esperarServidor() {
  for (let intento = 0; intento < 80; intento++) {
    try {
      return await peticion('/auth/login', {
        metodo: 'POST',
        cuerpo: { nombre_usuario: USUARIO, password: PASSWORD_INICIAL },
        autenticar: false
      })
    } catch (error) {
      if (error.status === 401) throw error
      await esperar(500)
    }
  }
  throw new Error('El servidor no respondió en 40 segundos.')
}

async function debeFallar(promesa, estado, etiqueta) {
  try {
    await promesa
    throw new Error(`${etiqueta}: la operación debía fallar pero fue aceptada`)
  } catch (error) {
    if (error.message.includes('debía fallar')) throw error
    if (error.status !== estado) {
      throw new Error(`${etiqueta}: se esperaba ${estado}, se obtuvo ${error.status ?? 'sin estado'} (${error.message})`)
    }
    return error
  }
}

const sufijo = Date.now().toString(36).toUpperCase().slice(-6)
const grupo = `PR${sufijo}`

let pool
try {
  const primerLogin = await esperarServidor()
  console.log(`login_inicial=${primerLogin.status} permisos=${primerLogin.datos.permisos.length} debe_cambiar=${primerLogin.datos.usuario.debe_cambiar_password}`)

  const cambio = await peticion('/auth/cambiar-password', {
    metodo: 'POST',
    cuerpo: { password_actual: PASSWORD_INICIAL, nueva_password: PASSWORD_NUEVA }
  })
  console.log(`cambio_password=${cambio.status} requiere_reingreso=${cambio.datos.requiere_reingreso}`)

  cookie = ''
  const segundoLogin = await peticion('/auth/login', {
    metodo: 'POST',
    cuerpo: { nombre_usuario: USUARIO, password: PASSWORD_NUEVA },
    autenticar: false
  })
  const yo = await peticion('/auth/me')
  console.log(`reingreso=${segundoLogin.status} rol=${yo.datos.usuario.rol_codigo} debe_cambiar=${yo.datos.usuario.debe_cambiar_password}`)

  const crearCatalogo = (entidad, datos) => peticion('/catalogos', {
    metodo: 'POST', cuerpo: { entidad, datos }
  }).then((r) => r.datos)

  const categoria = await crearCatalogo('categorias', {
    codigo: `CAT${sufijo}`, nombre: `Equipo de cómputo ${sufijo}`, prefijo_folio: 'INV', descripcion: 'Prueba funcional'
  })
  const area = await crearCatalogo('areas', { codigo: `AR${sufijo}`, nombre: `Sistemas ${sufijo}` })
  const areaDestino = await crearCatalogo('areas', { codigo: `AD${sufijo}`, nombre: `Almacén ${sufijo}` })
  const unidadMedida = await crearCatalogo('unidades_medida', { codigo: `PZ${sufijo}`, nombre: `Pieza ${sufijo}` })
  console.log(`catalogos=${[categoria, area, areaDestino, unidadMedida].map((c) => c.id).join(',')}`)

  const articulo = await peticion('/inventario', {
    metodo: 'POST',
    cuerpo: {
      nombre_articulo: `Computadora portátil ${sufijo}`,
      categoria_id: categoria.id,
      area_id: area.id,
      unidad_medida_id: unidadMedida.id,
      tipo_control: 'existencia',
      cantidad_total: 10,
      marca: 'Lenovo',
      modelo: 'T14',
      estado: 'activo'
    }
  }).then((r) => r.datos)
  console.log(`articulo=${articulo.id} codigo=${articulo.codigo_inventario}`)

  const listado = await peticion('/inventario?limite=100').then((r) => r.datos)
  console.log(`listado_total=${listado.total}`)

  const entrada = await peticion(`/inventario/${articulo.id}/entradas`, {
    metodo: 'POST', cuerpo: { cantidad: 5, motivo: 'Compra verificada' }
  }).then((r) => r.datos)
  console.log(`entrada=${entrada.folio} disponibles=${entrada.cantidades.cantidad_disponible}`)

  const ajuste = await peticion(`/inventario/${articulo.id}/ajustes`, {
    metodo: 'POST', cuerpo: { delta: -2, motivo: 'Corrección de conteo' }
  }).then((r) => r.datos)
  console.log(`ajuste=${ajuste.folio} disponibles=${ajuste.cantidades.cantidad_disponible}`)

  const transferencia = await peticion(`/inventario/${articulo.id}/transferencias`, {
    metodo: 'POST', cuerpo: { area_destino_id: areaDestino.id, cantidad: 1, motivo: 'Reubicación autorizada' }
  }).then((r) => r.datos)
  console.log(`transferencia=${transferencia.folio}`)

  const detalle = await peticion(`/inventario/${articulo.id}`).then((r) => r.datos)
  console.log(`detalle_movimientos=${detalle.movimientos.length} area_final=${detalle.articulo.area_id === areaDestino.id}`)

  const unitario = await peticion('/inventario', {
    metodo: 'POST',
    cuerpo: {
      nombre_articulo: `Proyector ${sufijo}`,
      categoria_id: categoria.id,
      area_id: area.id,
      tipo_control: 'unidad',
      cantidad_total: 2,
      unidades: [
        { codigo_individual: `${grupo}-01`, numero_serie: `SER${sufijo}A` },
        { codigo_individual: `${grupo}-02`, numero_serie: `SER${sufijo}B` }
      ]
    }
  }).then((r) => r.datos)
  const detalleUnitario = await peticion(`/inventario/${unitario.id}`).then((r) => r.datos)
  console.log(`control_individual=${detalleUnitario.unidades.length} unidades`)

  const resumen = await peticion('/dashboard/resumen').then((r) => r.datos)
  console.log(`dashboard_bienes=${resumen.indicadores_inventario.total_bienes} unidades=${resumen.indicadores_inventario.total_unidades} disponibles=${resumen.indicadores_inventario.disponibles}`)

  await debeFallar(peticion('/inventario', {
    metodo: 'POST',
    cuerpo: {
      nombre_articulo: 'Código duplicado',
      categoria_id: categoria.id,
      area_id: area.id,
      codigo_inventario: articulo.codigo_inventario,
      cantidad_total: 1
    }
  }), 409, 'código duplicado')

  await debeFallar(peticion(`/inventario/${articulo.id}/ajustes`, {
    metodo: 'POST', cuerpo: { delta: -1000, motivo: 'Excede existencias' }
  }), 400, 'ajuste negativo excedente')

  await debeFallar(peticion('/inventario', {
    metodo: 'POST',
    cuerpo: {
      nombre_articulo: 'Individual sin códigos',
      categoria_id: categoria.id,
      area_id: area.id,
      tipo_control: 'unidad',
      cantidad_total: 2
    }
  }), 400, 'unidades individuales incompletas')

  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
  const auditoria = await pool.query(
    `SELECT count(*)::int AS total FROM auditoria
      WHERE accion IN ('cambio_password','catalogo_creado','articulo_creado','entrada_inventario','ajuste_inventario','transferencia_inventario')`
  )
  const movimientos = await pool.query('SELECT count(*)::int AS total FROM movimientos_inventario')
  const sesiones = await pool.query(
    `SELECT count(*)::int AS total FROM sesiones WHERE cerrada_en IS NULL AND expira_en > now()`
  )
  console.log(`bd_auditoria=${auditoria.rows[0].total} bd_movimientos=${movimientos.rows[0].total} bd_sesiones_activas=${sesiones.rows[0].total}`)

  const inmutable = async (consulta) => {
    try {
      await pool.query(consulta)
      throw new Error('Registro mutable: el trigger no bloqueó la operación')
    } catch (error) {
      if (error.message.includes('Registro mutable')) throw error
      if (error.code !== '23514') throw error
    }
  }
  await inmutable('UPDATE auditoria SET descripcion = descripcion WHERE id = (SELECT min(id) FROM auditoria)')
  await inmutable('UPDATE movimientos_inventario SET motivo = motivo WHERE id = (SELECT min(id) FROM movimientos_inventario)')
  console.log('inmutabilidad=auditoria_y_movimientos_protegidas')

  const logout = await peticion('/auth/logout', { metodo: 'POST' })
  await debeFallar(peticion('/auth/me'), 401, 'sesión cerrada')
  console.log(`logout=${logout.status} sesion_cerrada=true`)
  console.log('VERIFICACION_ETAPA_2=OK')
} catch (error) {
  console.error(`VERIFICACION_ETAPA_2=FAIL ${error.message}`)
  if (error.datos) console.error(JSON.stringify(error.datos).slice(0, 1000))
  process.exitCode = 1
} finally {
  await pool?.end()
}
