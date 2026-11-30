// Prueba de humo de extremo a extremo para la Etapa 4 (préstamos) contra PostgreSQL.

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

function afirmar(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje)
}

function fechaFutura(dias) {
  return new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)
}

const sufijo = Date.now().toString(36).toUpperCase().slice(-6)
const numeroControl = String(Date.now()).slice(-8)
const aceptacion = () => ({ forma_aceptacion: 'click', identidad_solicitante: `Solicitante ${sufijo}` })

async function limpiarVerificacionesAnteriores() {
  const prestamos = await peticion('/prestamos?limite=100').then((r) => r.datos)
  for (const prestamo of prestamos.items) {
    if (
      prestamo.observaciones === 'Verificación automatizada'
      && ['pendiente_autorizacion', 'autorizado'].includes(prestamo.estado)
    ) {
      await peticion(`/prestamos/${prestamo.id}/cancelar`, {
        metodo: 'POST', cuerpo: { motivo: 'Limpieza de verificación anterior' }
      })
    }
  }
  const apartados = await peticion('/apartados?limite=100').then((r) => r.datos)
  for (const apartado of apartados.items) {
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

async function asegurarArticulos() {
  const catalogos = await peticion('/catalogos').then((r) => r.datos)
  const categoria = catalogos.categorias.find((c) => c.activo) ?? catalogos.categorias[0]
  const area = catalogos.areas.find((a) => a.activo) ?? catalogos.areas[0]
  afirmar(Boolean(categoria && area), 'No hay categorías o áreas configuradas.')

  const actual = await peticion('/inventario?limite=100&estado=activo').then((r) => r.datos)
  let existencia = actual.items.find((a) => a.tipo_control === 'existencia' && a.cantidad_disponible >= 5)
  if (!existencia) {
    existencia = await peticion('/inventario', {
      metodo: 'POST',
      cuerpo: {
        codigo_inventario: `EX${sufijo}`,
        nombre_articulo: `Existencia de verificación ${sufijo}`,
        categoria_id: categoria.id,
        area_id: area.id,
        tipo_control: 'existencia',
        cantidad_total: 12,
        observaciones: 'Creado por verificación automatizada de la Etapa 4'
      }
    }).then((r) => r.datos)
  }

  const posterior = await peticion('/inventario?limite=100&estado=activo').then((r) => r.datos)
  let unidad = posterior.items.find((a) => a.tipo_control === 'unidad' && a.cantidad_disponible >= 1)
  if (!unidad) {
    unidad = await peticion('/inventario', {
      metodo: 'POST',
      cuerpo: {
        codigo_inventario: `UN${sufijo}`,
        nombre_articulo: `Unidad de verificación ${sufijo}`,
        categoria_id: categoria.id,
        area_id: area.id,
        tipo_control: 'unidad',
        cantidad_total: 2,
        unidades: [
          { codigo_individual: `UN${sufijo}-01`, numero_serie: `SER${sufijo}01` },
          { codigo_individual: `UN${sufijo}-02`, numero_serie: `SER${sufijo}02` }
        ],
        observaciones: 'Creado por verificación automatizada de la Etapa 4'
      }
    }).then((r) => r.datos)
  }
  return { existencia, unidad }
}

try {
  const ingreso = await login()
  console.log(`login=${ingreso.status} permisos=${ingreso.datos.permisos.length}`)
  const entregables = await peticion('/usuarios/entrega').then((r) => r.datos)
  afirmar(entregables.length > 0, 'No hay usuarios habilitados para entregar préstamos.')
  const entregadoPor = entregables[0].id
  await limpiarVerificacionesAnteriores()

  const terminos = await peticion('/terminos').then((r) => r.datos)
  const termino = terminos.find((t) => t.activo)
  afirmar(Boolean(termino), 'No hay términos y condiciones activos.')
  console.log(`terminos=v${termino.version}`)

  const { existencia, unidad } = await asegurarArticulos()
  console.log(`articulos=${existencia.id},${unidad.id}`)

  const cantidades = async (id) => peticion(`/inventario/${id}`).then((r) => r.datos.articulo)
  const antesExistencia = await cantidades(existencia.id)
  const antesUnidad = await cantidades(unidad.id)

  const directo = await peticion('/prestamos', {
    metodo: 'POST',
    cuerpo: {
      motivo: 'Verificación automatizada de préstamo directo',
      actividad: 'Laboratorio',
      fecha_limite: fechaFutura(5),
      observaciones: 'Verificación automatizada',
      detalles: [
        { inventario_id: existencia.id, cantidad: 2 },
        { inventario_id: unidad.id, cantidad: 1 }
      ],
      solicitante: {
        tipo: 'estudiante',
        nombre: `Estudiante ${sufijo} prestamo`,
        apellidos: `Verificación ${sufijo}`,
        telefono: '9511234567',
        numero_control: numeroControl,
        carrera: 'Ingeniería de Sistemas',
        semestre: 5,
        correo: `prestamo${sufijo}1@ejemplo.mx`
      },
      aceptacion: aceptacion()
    }
  }).then((r) => r.datos)
  afirmar(directo.movimientos_reserva.length === 2, 'No se reservaron ambos artículos.')
  const reservadoExistencia = await cantidades(existencia.id)
  const reservadoUnidad = await cantidades(unidad.id)
  afirmar(reservadoExistencia.cantidad_disponible === antesExistencia.cantidad_disponible - 2, 'Reserva de existencia incorrecta.')
  afirmar(reservadoExistencia.cantidad_apartada === antesExistencia.cantidad_apartada + 2, 'Reserva de existencia no registrada.')
  afirmar(reservadoUnidad.cantidad_disponible === antesUnidad.cantidad_disponible - 1, 'Reserva de unidad incorrecta.')
  console.log(`solicitud=${directo.folio} reservas=${directo.movimientos_reserva.length}`)

  const detalleReservado = await peticion(`/prestamos/${directo.id}`).then((r) => r.datos)
  afirmar(detalleReservado.unidades.length === 1 && detalleReservado.unidades[0].estado_unidad === 'apartada', 'La unidad no quedó reservada.')
  afirmar(detalleReservado.aceptaciones.length === 1 && detalleReservado.aceptaciones[0].version === termino.version, 'No se registró la aceptación versionada.')

  await debeFallar(
    peticion(`/prestamos/${directo.id}/entregar`, { metodo: 'POST', cuerpo: { entregado_por: entregadoPor } }), 400, 'entrega sin autorización'
  )
  const autorizado = await peticion(`/prestamos/${directo.id}/autorizar`, { metodo: 'POST' }).then((r) => r.datos)
  const entregado = await peticion(`/prestamos/${directo.id}/entregar`, { metodo: 'POST', cuerpo: { entregado_por: entregadoPor } }).then((r) => r.datos)
  afirmar(autorizado.estado === 'autorizado' && entregado.estado === 'en_prestamo', 'Transición de entrega incorrecta.')
  await debeFallar(
    peticion(`/prestamos/${directo.id}/cancelar`, { metodo: 'POST', cuerpo: { motivo: 'Cancelación inválida' } }),
    400, 'cancelación de préstamo entregado'
  )
  const prestadoExistencia = await cantidades(existencia.id)
  const prestadoUnidad = await cantidades(unidad.id)
  afirmar(prestadoExistencia.cantidad_prestada === antesExistencia.cantidad_prestada + 2, 'No se registraron unidades prestadas.')
  afirmar(prestadoExistencia.cantidad_apartada === antesExistencia.cantidad_apartada, 'No se liberó la reserva al entregar.')
  afirmar(prestadoUnidad.cantidad_prestada === antesUnidad.cantidad_prestada + 1, 'La unidad no se marcó como prestada.')
  const detalleEntregado = await peticion(`/prestamos/${directo.id}`).then((r) => r.datos)
  afirmar(detalleEntregado.unidades[0].estado_unidad === 'prestada' && detalleEntregado.movimientos.length >= 3, 'Entrega sin movimientos o unidad_no_prestada.')
  console.log(`entrega=${entregado.estado} movimientos=${detalleEntregado.movimientos.length}`)

  const cancelable = await peticion('/prestamos', {
    metodo: 'POST',
    cuerpo: {
      motivo: 'Verificación automatizada de cancelación',
      fecha_limite: fechaFutura(4),
      observaciones: 'Verificación automatizada',
      detalles: [{ inventario_id: existencia.id, cantidad: 1 }],
      solicitante_id: detalleReservado.prestamo.solicitante_id,
      aceptacion: aceptacion()
    }
  }).then((r) => r.datos)
  const antesCancelar = await cantidades(existencia.id)
  await peticion(`/prestamos/${cancelable.id}/cancelar`, {
    metodo: 'POST', cuerpo: { motivo: 'Cancelación de prueba automatizada' }
  })
  const despuesCancelar = await cantidades(existencia.id)
  afirmar(despuesCancelar.cantidad_disponible === antesCancelar.cantidad_disponible + 1, 'La cancelación no liberó disponibilidad.')
  afirmar(despuesCancelar.cantidad_apartada === antesCancelar.cantidad_apartada - 1, 'La cancelación no liberó la reserva.')
  console.log(`cancelacion=${cancelable.folio} disponibilidad_restaurada=true`)

  const apartado = await peticion('/apartados', {
    metodo: 'POST',
    cuerpo: {
      inventario_id: existencia.id,
      cantidad: 1,
      fecha_limite: fechaFutura(6),
      observaciones: 'Verificación automatizada',
      solicitante_id: detalleReservado.prestamo.solicitante_id
    }
  }).then((r) => r.datos)
  await peticion(`/apartados/${apartado.id}/autorizar`, { metodo: 'POST' })
  await peticion(`/apartados/${apartado.id}/confirmar`, { metodo: 'POST' })
  const apartadoDetalle = await peticion(`/apartados/${apartado.id}`).then((r) => r.datos)
  const antesPrestamoApartado = await cantidades(existencia.id)
  const desdeApartado = await peticion('/prestamos', {
    metodo: 'POST',
    cuerpo: {
      apartado_id: apartado.id,
      solicitante_id: apartadoDetalle.apartado.solicitante_id,
      motivo: 'Verificación automatizada desde apartado',
      fecha_limite: fechaFutura(6),
      observaciones: 'Verificación automatizada',
      detalles: [{ inventario_id: existencia.id, cantidad: 1 }],
      aceptacion: aceptacion()
    }
  }).then((r) => r.datos)
  const sinCambio = await cantidades(existencia.id)
  afirmar(sinCambio.cantidad_apartada === antesPrestamoApartado.cantidad_apartada, 'El préstamo desde apartado duplicó la reserva.')
  await peticion(`/prestamos/${desdeApartado.id}/autorizar`, { metodo: 'POST' })
  await peticion(`/prestamos/${desdeApartado.id}/entregar`, { metodo: 'POST', cuerpo: { entregado_por: entregadoPor } })
  const despuesPrestamoApartado = await cantidades(existencia.id)
  afirmar(despuesPrestamoApartado.cantidad_prestada === antesPrestamoApartado.cantidad_prestada + 1, 'La conversión de apartado no registró préstamo.')
  afirmar(despuesPrestamoApartado.cantidad_apartada === antesPrestamoApartado.cantidad_apartada - 1, 'La conversión no liberó la reserva del apartado.')
  const apartadoFinal = await peticion(`/apartados/${apartado.id}`).then((r) => r.datos.apartado)
  afirmar(apartadoFinal.estado === 'entregado_prestamo', 'El apartado no se marcó como entregado.')
  console.log(`apartado_a_prestamo=${desdeApartado.folio} estado_apartado=${apartadoFinal.estado}`)

  const vencido = await peticion('/prestamos', {
    metodo: 'POST',
    cuerpo: {
      motivo: 'Verificación automatizada de vencimiento',
      fecha_limite: fechaFutura(3),
      observaciones: 'Verificación automatizada',
      detalles: [{ inventario_id: existencia.id, cantidad: 1 }],
      solicitante_id: detalleReservado.prestamo.solicitante_id,
      aceptacion: aceptacion()
    }
  }).then((r) => r.datos)
  await peticion(`/prestamos/${vencido.id}/autorizar`, { metodo: 'POST' })
  await peticion(`/prestamos/${vencido.id}/entregar`, { metodo: 'POST', cuerpo: { entregado_por: entregadoPor } })
  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
  await pool.query(
    `UPDATE prestamos
        SET fecha_solicitud = now() - interval '10 days',
            fecha_limite = now() - interval '1 day'
      WHERE id = $1`,
    [vencido.id]
  )
  const procesados = await peticion('/prestamos/vencer', { metodo: 'POST' }).then((r) => r.datos)
  const vencidoFinal = await peticion(`/prestamos/${vencido.id}`).then((r) => r.datos.prestamo)
  afirmar(vencidoFinal.estado === 'vencido' && procesados.folios.includes(vencido.folio), 'El vencimiento no se procesó.')
  console.log(`vencimiento=${vencido.folio} procesados=${procesados.procesados}`)

  let inmutable = false
  try {
    await pool.query('UPDATE aceptaciones_terminos SET identidad_solicitante = $1 WHERE prestamo_id = $2', ['Manipulada', directo.id])
  } catch { inmutable = true }
  afirmar(inmutable, 'La aceptación de términos permitió UPDATE.')
  console.log('aceptaciones=inmutables')

  const auditoria = await pool.query(
    `SELECT count(*)::int AS total FROM auditoria
      WHERE modulo = 'prestamos' AND accion IN
        ('prestamo_solicitado','prestamo_autorizado','prestamo_entregado',
         'prestamo_cancelado','prestamo_vencido')`
  )
  console.log(`bd_auditoria_prestamos=${auditoria.rows[0].total}`)

  const resumen = await peticion('/dashboard/resumen').then((r) => r.datos)
  afirmar(resumen.etapa_actual >= 4 && resumen.indicadores_prestamos, 'El dashboard no refleja al menos la Etapa 4.')
  console.log(`dashboard_etapa=${resumen.etapa_actual} prestamos=${JSON.stringify(resumen.indicadores_prestamos)}`)

  await peticion('/auth/logout', { metodo: 'POST' })
  await debeFallar(peticion('/auth/me'), 401, 'sesión cerrada')
  console.log('VERIFICACION_ETAPA_4=OK')
} catch (error) {
  console.error(`VERIFICACION_ETAPA_4=FAIL ${error.message}`)
  if (error.datos) console.error(JSON.stringify(error.datos).slice(0, 1000))
  process.exitCode = 1
} finally {
  await pool?.end()
}
