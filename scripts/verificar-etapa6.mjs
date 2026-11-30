// Prueba de humo de extremo a extremo para la Etapa 6 (incidencias) contra PostgreSQL.

import pg from 'pg'

const BASE = process.env.SIGAI_URL ?? 'http://127.0.0.1:3001/api'
const PASSWORD = process.env.SIGAI_PASSWORD_NUEVA ?? 'Sigai.Admin.2026!'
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

async function login() {
  for (let intento = 0; intento < 80; intento++) {
    try {
      return await peticion('/auth/login', {
        metodo: 'POST',
        cuerpo: { nombre_usuario: 'superadmin', password: PASSWORD },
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

function fechaFutura(dias) {
  return new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)
}

const sufijo = Date.now().toString(36).toUpperCase().slice(-6)
const numeroControl = String(Date.now()).slice(-8)

async function crearArticulo(tipo, cantidad, codigo) {
  const catalogos = await peticion('/catalogos').then((r) => r.datos)
  const cuerpo = {
    codigo_inventario: codigo,
    nombre_articulo: `Verificación incidencias ${codigo}`,
    categoria_id: catalogos.categorias[0].id,
    area_id: catalogos.areas[0].id,
    tipo_control: tipo,
    cantidad_total: cantidad,
    observaciones: 'Creado por verificación automatizada de la Etapa 6'
  }
  if (tipo === 'unidad') {
    cuerpo.unidades = Array.from({ length: cantidad }, (_, i) => ({
      codigo_individual: `${codigo}-${String(i + 1).padStart(2, '0')}`,
      numero_serie: `SER${codigo}${i + 1}`
    }))
  }
  return peticion('/inventario', { metodo: 'POST', cuerpo }).then((r) => r.datos)
}

async function cantidades(id) {
  return peticion(`/inventario/${id}`).then((r) => r.datos.articulo)
}

try {
  const ingreso = await login()
  console.log(`login=${ingreso.status} permisos=${ingreso.datos.permisos.length}`)
  const entregables = await peticion('/usuarios/entrega').then((r) => r.datos)
  afirmar(entregables.length > 0, 'No hay usuarios habilitados para entregar préstamos.')
  const entregadoPor = entregables[0].id

  const existencia = await crearArticulo('existencia', 8, `INX${sufijo}`)
  const individual = await crearArticulo('unidad', 2, `INU${sufijo}`)
  console.log(`articulos=${existencia.id},${individual.id}`)

  const creado = await peticion('/prestamos', {
    metodo: 'POST',
    cuerpo: {
      motivo: 'Verificación automatizada de incidencias',
      observaciones: 'Verificación automatizada Etapa 6',
      fecha_limite: fechaFutura(5),
      detalles: [
        { inventario_id: existencia.id, cantidad: 2 },
        { inventario_id: individual.id, cantidad: 1 }
      ],
      solicitante: {
        tipo: 'estudiante',
        nombre: `Solicitante inc ${sufijo}`,
        apellidos: `Verificación ${sufijo}`,
        telefono: '9511234567',
        numero_control: numeroControl,
        carrera: 'Sistemas',
        semestre: 3,
        correo: `incidencia${sufijo}@ejemplo.mx`
      },
      aceptacion: { forma_aceptacion: 'click', identidad_solicitante: `Aceptante ${sufijo}` }
    }
  }).then((r) => r.datos)
  await peticion(`/prestamos/${creado.id}/autorizar`, { metodo: 'POST' })
  await peticion(`/prestamos/${creado.id}/entregar`, { metodo: 'POST', cuerpo: { entregado_por: entregadoPor } })
  const ficha = await peticion(`/prestamos/${creado.id}`).then((r) => r.datos)
  const unidadPrestada = ficha.unidades.find((u) => u.estado_unidad === 'prestada')
  afirmar(Boolean(unidadPrestada), 'No se prestó la unidad individualizada.')
  console.log(`prestamo=${creado.folio}`)

  const antesExistencia = await cantidades(existencia.id)
  const antesUnidad = await cantidades(individual.id)

  await debeFallar(
    peticion('/incidencias', {
      metodo: 'POST',
      cuerpo: {
        tipo: 'danado', cantidad: 2, inventario_id: individual.id,
        unidad_id: unidadPrestada.unidad_id,
        descripcion: 'Se reporta una unidad con cantidad inválida'
      }
    }),
    400,
    'unidad con cantidad mayor a uno'
  )
  await debeFallar(
    peticion('/incidencias', {
      metodo: 'POST',
      cuerpo: {
        tipo: 'danado', cantidad: 1, inventario_id: existencia.id,
        prestamo_id: creado.id, devolucion_id: 1,
        descripcion: 'Se intenta vincular préstamo y devolución a la vez'
      }
    }),
    400,
    'vínculo doble de incidencia'
  )

  const dano = await peticion('/incidencias', {
    metodo: 'POST',
    cuerpo: {
      tipo: 'danado', gravedad: 'alta', cantidad: 1,
      inventario_id: existencia.id, prestamo_id: creado.id,
      descripcion: 'El equipo devuelto presenta una abolladura en la carcasa',
      evidencia_url: 'https://ejemplo.mx/evidencia/dano'
    }
  }).then((r) => r.datos)
  const extravio = await peticion('/incidencias', {
    metodo: 'POST',
    cuerpo: {
      tipo: 'extraviado', gravedad: 'alta', cantidad: 1,
      inventario_id: individual.id, unidad_id: unidadPrestada.unidad_id,
      prestamo_id: creado.id,
      descripcion: 'No se localiza la unidad al realizarse el conteo del préstamo'
    }
  }).then((r) => r.datos)
  const sinCambio = await cantidades(existencia.id)
  afirmar(sinCambio.cantidad_danada === antesExistencia.cantidad_danada, 'Reportar una incidencia no debe mover existencias.')
  console.log(`reportes=${dano.folio},${extravio.folio}`)

  await peticion(`/incidencias/${dano.id}/atender`, { metodo: 'POST', cuerpo: { observaciones: 'Revisión física programada' } })
  const atendida = await peticion(`/incidencias/${dano.id}`).then((r) => r.datos.incidencia)
  afirmar(atendida.estado === 'en_atencion', 'La incidencia no pasó a atención.')

  const resueltaDano = await peticion(`/incidencias/${dano.id}/resolver`, {
    metodo: 'POST',
    cuerpo: {
      decision: 'reparacion',
      resolucion: 'Se dictaminó el daño y se envió el bien a bodega de dañados',
      origen: 'cantidad_prestada'
    }
  }).then((r) => r.datos)
  await debeFallar(
    peticion(`/incidencias/${dano.id}/atender`, { metodo: 'POST' }),
    400,
    'atender una incidencia resuelta'
  )
  const danada = await cantidades(existencia.id)
  afirmar(danada.cantidad_prestada === antesExistencia.cantidad_prestada - 1, 'La resolución no descontó la unidad prestada.')
  afirmar(danada.cantidad_danada === antesExistencia.cantidad_danada + 1, 'La resolución no registró el daño.')
  console.log(`dano=${resueltaDano.movimiento} estado_prestamo=con_incidencia`)

  const resueltaExtravio = await peticion(`/incidencias/${extravio.id}/resolver`, {
    metodo: 'POST',
    cuerpo: {
      decision: 'reposicion',
      resolucion: 'Se declaró el extravío y se inició el expediente de reposición',
      origen: 'cantidad_prestada'
    }
  }).then((r) => r.datos)
  const extraviada = await cantidades(individual.id)
  afirmar(extraviada.cantidad_extraviada === antesUnidad.cantidad_extraviada + 1, 'El extravío no se registró en bodega.')
  const unidadFinal = await peticion(`/inventario/${individual.id}`).then((r) => r.datos.unidades.find((u) => u.id === unidadPrestada.unidad_id))
  afirmar(unidadFinal.estado === 'extraviada', 'La unidad extraviada conserva su identidad y estado.')
  console.log(`extravio=${resueltaExtravio.movimiento}`)

  const mantenimiento = await peticion('/incidencias', {
    metodo: 'POST',
    cuerpo: {
      tipo: 'mantenimiento', gravedad: 'media', cantidad: 2,
      inventario_id: existencia.id,
      descripcion: 'Se detectó desgaste preventivo durante la revisión mensual'
    }
  }).then((r) => r.datos)
  const antesMantenimiento = await cantidades(existencia.id)
  const resueltaMantenimiento = await peticion(`/incidencias/${mantenimiento.id}/resolver`, {
    metodo: 'POST',
    cuerpo: {
      decision: 'reparacion',
      resolucion: 'Se enviaron dos ejemplares a mantenimiento correctivo',
      origen: 'cantidad_disponible'
    }
  }).then((r) => r.datos)
  const mantenido = await cantidades(existencia.id)
  afirmar(mantenido.cantidad_disponible === antesMantenimiento.cantidad_disponible - 2, 'El mantenimiento no descontó disponibilidad.')
  afirmar(mantenido.cantidad_mantenimiento === antesMantenimiento.cantidad_mantenimiento + 2, 'El mantenimiento no se registró en bodega.')
  console.log(`mantenimiento=${resueltaMantenimiento.movimiento}`)

  const fichaFinal = await peticion(`/prestamos/${creado.id}`).then((r) => r.datos)
  afirmar(fichaFinal.prestamo.estado === 'con_incidencia', 'El préstamo no refleja la incidencia registrada.')

  const detalle = await peticion(`/incidencias/${dano.id}`).then((r) => r.datos)
  afirmar(detalle.resoluciones.length === 1 && detalle.movimientos.length === 1, 'La ficha no enlaza resolución y movimiento.')

  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
  try {
    await pool.query('UPDATE incidencia_resoluciones SET resolucion = $1 WHERE id = $2', ['Manipulada', registradaId(detalle)])
    throw new Error('Las resoluciones permitieron UPDATE.')
  } catch (error) {
    if (error.message.includes('permitieron UPDATE')) throw error
  }
  console.log('resoluciones=inmutables')

  const listado = await peticion('/incidencias?estado=resuelta&tipo=extraviado').then((r) => r.datos)
  afirmar(listado.items.some((i) => i.id === extravio.id), 'El listado filtrado no incluyó el extravío resuelto.')
  console.log(`listado=${listado.total} resumen=${JSON.stringify(listado.resumen)}`)

  const resumen = await peticion('/dashboard/resumen').then((r) => r.datos)
  afirmar(resumen.etapa_actual >= 6 && resumen.indicadores_incidencias.resueltas >= 3, 'El dashboard no refleja al menos la Etapa 6.')
  console.log(`dashboard_etapa=${resumen.etapa_actual} incidencias=${JSON.stringify(resumen.indicadores_incidencias)}`)

  const auditoria = await pool.query(
    `SELECT count(*)::int AS total FROM auditoria
      WHERE modulo = 'incidencias'
        AND accion IN ('incidencia_registrada','incidencia_atendida','incidencia_resuelta')`
  )
  console.log(`bd_auditoria_incidencias=${auditoria.rows[0].total}`)

  await peticion('/auth/logout', { metodo: 'POST' })
  await debeFallar(peticion('/auth/me'), 401, 'sesión cerrada')
  console.log('VERIFICACION_ETAPA_6=OK')
} catch (error) {
  console.error(`VERIFICACION_ETAPA_6=FAIL ${error.message}`)
  if (error.datos) console.error(JSON.stringify(error.datos).slice(0, 1000))
  process.exitCode = 1
} finally {
  await pool?.end()
}

function registradaId(detalle) {
  return detalle.resoluciones[0].id
}
