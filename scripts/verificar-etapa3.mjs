// Prueba de humo de extremo a extremo para la Etapa 3 (apartados) contra PostgreSQL.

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
    const error = new Error(`${metodo} ${ruta} → ${respuesta.status}: ${texto.slice(0, 350)}`)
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

function fechaFutura(dias) {
  return new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)
}

function afirmar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje)
}

async function limpiarVerificacionesAnteriores() {
  const { datos } = await peticion('/apartados?limite=100')
  for (const apartado of datos.items) {
    if (
      apartado.observaciones === 'Verificación automatizada'
      && ['pendiente_autorizacion', 'autorizado', 'apartado', 'vencido'].includes(apartado.estado)
    ) {
      await peticion(`/apartados/${apartado.id}/cancelar`, {
        metodo: 'POST', cuerpo: { motivo: 'Limpieza de verificación anterior' }
      })
    }
  }
}

const sufijo = Date.now().toString(36).toUpperCase().slice(-6)
const numeroControl = String(Date.now()).slice(-8)

try {
  const ingreso = await login()
  console.log(`login=${ingreso.status} permisos=${ingreso.datos.permisos.length}`)
  await limpiarVerificacionesAnteriores()

  const inventario = await peticion('/inventario?limite=100&estado=activo').then((r) => r.datos)
  const articulo = inventario.items.find((a) => a.tipo_control === 'existencia' && a.cantidad_disponible >= 3)
  const articuloUnidad = inventario.items.find((a) => a.tipo_control === 'unidad' && a.cantidad_disponible >= 1)
  if (!articulo || !articuloUnidad) throw new Error('Se necesita inventario por existencia e individualizado para verificar.')
  console.log(`articulos=${articulo.id},${articuloUnidad.id}`)

  const antes = await peticion(`/inventario/${articulo.id}`).then((r) => r.datos.articulo)
  const crear = (cantidad, numero, idArticulo = articulo.id) => peticion('/apartados', {
    metodo: 'POST',
    cuerpo: {
      inventario_id: idArticulo,
      cantidad,
      fecha_limite: fechaFutura(5),
      observaciones: 'Verificación automatizada',
      solicitante: {
        tipo: 'estudiante',
        nombre: `Estudiante ${sufijo} ${numero}`,
        apellidos: `Verificación ${sufijo}`,
        telefono: '9511234567',
        numero_control: numeroControl,
        carrera: 'Ingeniería de Sistemas',
        semestre: 4,
        correo: `apartado${sufijo}${numero}@ejemplo.mx`
      }
    }
  }).then((r) => r.datos)

  const creado = await crear(2, 1)
  const despues = await peticion(`/inventario/${articulo.id}`).then((r) => r.datos.articulo)
  afirmar(despues.cantidad_disponible === antes.cantidad_disponible - 2, 'El apartado no descontó disponibilidad.')
  afirmar(despues.cantidad_apartada === antes.cantidad_apartada + 2, 'El apartado no incrementó apartadas.')
  console.log(`apartado=${creado.folio} disponibles=${antes.cantidad_disponible}→${despues.cantidad_disponible} apartadas=${antes.cantidad_apartada}→${despues.cantidad_apartada}`)

  const listado = await peticion('/apartados').then((r) => r.datos)
  afirmar(listado.items.some((a) => a.id === creado.id), 'El apartado no aparece en el listado.')
  const detalle = await peticion(`/apartados/${creado.id}`).then((r) => r.datos)
  afirmar(detalle.movimientos.length >= 1, 'No se registró el movimiento de apartado.')
  console.log(`listado=${listado.total} detalle_movimientos=${detalle.movimientos.length}`)

  const autorizado = await peticion(`/apartados/${creado.id}/autorizar`, { metodo: 'POST' }).then((r) => r.datos)
  const confirmado = await peticion(`/apartados/${creado.id}/confirmar`, { metodo: 'POST' }).then((r) => r.datos)
  afirmar(autorizado.estado === 'autorizado' && confirmado.estado === 'apartado', 'Transición de autorización incorrecta.')
  await debeFallar(peticion(`/apartados/${creado.id}/autorizar`, { metodo: 'POST' }), 400, 'transición inválida')
  console.log(`transiciones=${autorizado.estado}→${confirmado.estado} invalida_rechazada=true`)

  await peticion(`/apartados/${creado.id}/cancelar`, {
    metodo: 'POST', cuerpo: { motivo: 'Cancelación de prueba automatizada' }
  })
  const restaurado = await peticion(`/inventario/${articulo.id}`).then((r) => r.datos.articulo)
  afirmar(restaurado.cantidad_disponible === antes.cantidad_disponible, 'La cancelación no liberó disponibilidad.')
  afirmar(restaurado.cantidad_apartada === antes.cantidad_apartada, 'La cancelación no liberó apartadas.')
  console.log(`cancelacion=disponibles_restaurados=${restaurado.cantidad_disponible}`)

  const individual = await crear(1, 2, articuloUnidad.id)
  const detalleIndividual = await peticion(`/apartados/${individual.id}`).then((r) => r.datos)
  afirmar(detalleIndividual.unidades.length === 1, 'No se reservó la unidad individualizada.')
  afirmar(detalleIndividual.unidades[0].estado_unidad === 'apartada', 'La unidad no cambió a apartada.')
  await peticion(`/apartados/${individual.id}/cancelar`, {
    metodo: 'POST', cuerpo: { motivo: 'Liberación de unidad de prueba' }
  })
  const despuesIndividual = await peticion(`/apartados/${individual.id}`).then((r) => r.datos)
  afirmar(despuesIndividual.unidades[0].estado_unidad === 'disponible', 'La unidad no volvió a disponible.')
  console.log(`unidad_individual=${individual.folio} apartada=true liberada=true`)

  const vencer = await crear(1, 3)
  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
  await pool.query(
    `UPDATE apartados
        SET fecha_solicitud = now() - interval '10 days',
            fecha_limite = now() - interval '1 day'
      WHERE folio = $1`,
    [vencer.folio]
  )
  const procesados = await peticion('/apartados/vencer', { metodo: 'POST' }).then((r) => r.datos)
  const vencido = await peticion(`/apartados/${vencer.id}`).then((r) => r.datos.apartado)
  afirmar(vencido.estado === 'vencido', 'El apartado vencido no cambió de estado.')
  afirmar(procesados.folios.includes(vencer.folio), 'El proceso de vencimientos no incluyó el apartado.')
  console.log(`vencimiento=${vencer.folio} procesados=${procesados.procesados}`)

  const disponiblesAntesConcurrencia = await peticion(`/inventario/${articulo.id}`).then((r) => r.datos.articulo.cantidad_disponible)
  const resultados = await Promise.allSettled([
    crear(disponiblesAntesConcurrencia, 4),
    crear(disponiblesAntesConcurrencia, 5)
  ])
  const exitosos = resultados.filter((r) => r.status === 'fulfilled')
  const rechazados = resultados.filter((r) => r.status === 'rejected')
  afirmar(exitosos.length === 1 && rechazados.length === 1, 'La concurrencia sobre existencias no fue controlada.')
  await debeFallar(Promise.reject(rechazados[0].reason), 400, 'reserva concurrente excedente')
  await peticion(`/apartados/${exitosos[0].value.id}/cancelar`, {
    metodo: 'POST', cuerpo: { motivo: 'Liberación posterior a prueba de concurrencia' }
  })
  console.log('concurrencia=una_reserva_aceptada_una_rechazada')

  const auditoria = await pool.query(
    `SELECT count(*)::int AS total FROM auditoria
      WHERE modulo = 'apartados' AND accion IN
        ('apartado_creado','apartado_autorizado','apartado_confirmado','apartado_cancelado','apartado_vencido')`
  )
  console.log(`bd_auditoria_apartados=${auditoria.rows[0].total}`)

  const resumen = await peticion('/dashboard/resumen').then((r) => r.datos)
  afirmar(resumen.etapa_actual >= 3 && resumen.indicadores_apartados, 'El dashboard no refleja al menos la Etapa 3.')
  console.log(`dashboard_etapa=${resumen.etapa_actual} apartados=${JSON.stringify(resumen.indicadores_apartados)}`)

  await peticion('/auth/logout', { metodo: 'POST' })
  await debeFallar(peticion('/auth/me'), 401, 'sesión cerrada')
  console.log('VERIFICACION_ETAPA_3=OK')
} catch (error) {
  console.error(`VERIFICACION_ETAPA_3=FAIL ${error.message}`)
  if (error.datos) console.error(JSON.stringify(error.datos).slice(0, 1000))
  process.exitCode = 1
} finally {
  await pool?.end()
}
