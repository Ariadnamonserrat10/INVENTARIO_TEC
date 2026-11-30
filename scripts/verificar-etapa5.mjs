// Prueba de humo de extremo a extremo para la Etapa 5 (devoluciones) contra PostgreSQL.

import pg from 'pg'

const BASE = process.env.SIGAI_URL ?? 'http://127.0.0.1:3001/api'
const PASSWORD = process.env.SIGAI_PASSWORD_NUEVA ?? 'Sigai.Admin.2026!'
const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms))
let cookie = ''
let entregadoPor = ''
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
const aceptacion = () => ({ forma_aceptacion: 'click', identidad_solicitante: `Devolución ${sufijo}` })

async function crearArticulo(tipo, cantidad, codigo) {
  const catalogos = await peticion('/catalogos').then((r) => r.datos)
  const categoria = catalogos.categorias[0]
  const area = catalogos.areas[0]
  afirmar(Boolean(categoria && area), 'No hay catálogos base.')
  const cuerpo = {
    codigo_inventario: codigo,
    nombre_articulo: `Verificación devoluciones ${codigo}`,
    categoria_id: categoria.id,
    area_id: area.id,
    tipo_control: tipo,
    cantidad_total: cantidad,
    observaciones: 'Creado por verificación automatizada de la Etapa 5'
  }
  if (tipo === 'unidad') {
    cuerpo.unidades = Array.from({ length: cantidad }, (_, i) => ({
      codigo_individual: `${codigo}-${String(i + 1).padStart(2, '0')}`,
      numero_serie: `SER${codigo}${i + 1}`
    }))
  }
  return peticion('/inventario', { metodo: 'POST', cuerpo }).then((r) => r.datos)
}

async function crearPrestamoEntregado(detalles) {
  const creado = await peticion('/prestamos', {
    metodo: 'POST',
    cuerpo: {
      motivo: 'Verificación automatizada de devoluciones',
      observaciones: 'Verificación automatizada Etapa 5',
      fecha_limite: fechaFutura(5),
      detalles,
      solicitante: {
        tipo: 'estudiante',
        nombre: `Solicitante dev ${sufijo}`,
        apellidos: `Verificación ${sufijo}`,
        telefono: '9511234567',
        numero_control: numeroControl,
        carrera: 'Sistemas',
        semestre: 4,
        correo: `dev${sufijo}@ejemplo.mx`
      },
      aceptacion: aceptacion()
    }
  }).then((r) => r.datos)
  await peticion(`/prestamos/${creado.id}/autorizar`, { metodo: 'POST' })
  await peticion(`/prestamos/${creado.id}/entregar`, { metodo: 'POST', cuerpo: { entregado_por: entregadoPor } })
  const ficha = await peticion(`/prestamos/${creado.id}`).then((r) => r.datos)
  return { creado, ficha }
}

async function cantidades(id) {
  return peticion(`/inventario/${id}`).then((r) => r.datos.articulo)
}

try {
  const ingreso = await login()
  console.log(`login=${ingreso.status} permisos=${ingreso.datos.permisos.length}`)
  const entregables = await peticion('/usuarios/entrega').then((r) => r.datos)
  afirmar(entregables.length > 0, 'No hay usuarios habilitados para entregar préstamos.')
  entregadoPor = entregables[0].id

  const existencia = await crearArticulo('existencia', 10, `DVX${sufijo}`)
  const individual = await crearArticulo('unidad', 2, `DVU${sufijo}`)
  console.log(`articulos=${existencia.id},${individual.id}`)

  const { ficha } = await crearPrestamoEntregado([
    { inventario_id: existencia.id, cantidad: 4 },
    { inventario_id: individual.id, cantidad: 2 }
  ])
  const detalleExistencia = ficha.detalles.find((d) => d.inventario_id === existencia.id)
  const detalleUnidad = ficha.detalles.find((d) => d.inventario_id === individual.id)
  afirmar(detalleExistencia && detalleUnidad, 'No se generaron los detalles del préstamo.')

  const antesExistencia = await cantidades(existencia.id)
  const antesUnidad = await cantidades(individual.id)
  afirmar(antesExistencia.cantidad_prestada === 4 && antesUnidad.cantidad_prestada === 2, 'El préstamo no reservó correctamente.')

  await debeFallar(
    peticion('/devoluciones', {
      metodo: 'POST',
      cuerpo: {
        prestamo_id: ficha.prestamo.id,
        items: [{ prestamo_detalle_id: detalleExistencia.id, cantidad: 6, condicion: 'bueno' }]
      }
    }),
    400,
    'devolución que excede pendiente'
  )

  const parcial = await peticion('/devoluciones', {
    metodo: 'POST',
    cuerpo: {
      prestamo_id: ficha.prestamo.id,
      observaciones: 'Primera recepción parcial',
      items: [{ prestamo_detalle_id: detalleExistencia.id, cantidad: 2, condicion: 'desgaste' }]
    }
  }).then((r) => r.datos)
  afirmar(parcial.estado_prestamo === 'devuelto_parcialmente' && parcial.pendiente === 4, 'La devolución parcial no conservó el pendiente.')
  const despuesParcial = await cantidades(existencia.id)
  afirmar(despuesParcial.cantidad_disponible === antesExistencia.cantidad_disponible + 2, 'La devolución no incrementó disponibilidad.')
  afirmar(despuesParcial.cantidad_prestada === antesExistencia.cantidad_prestada - 2, 'La devolución no redujo prestados.')
  console.log(`parcial=${parcial.folio} estado=${parcial.estado_prestamo} pendiente=${parcial.pendiente}`)

  const unidadesFicha = await peticion(`/prestamos/${ficha.prestamo.id}`).then((r) => r.datos.unidades)
  afirmar(unidadesFicha.length === 2, 'No se vincularon las unidades individuales.')
  const unidadDanada = unidadesFicha.find((u) => u.estado_unidad === 'prestada')
  await debeFallar(
    peticion('/devoluciones', {
      metodo: 'POST',
      cuerpo: {
        prestamo_id: ficha.prestamo.id,
        items: [{ prestamo_detalle_id: detalleUnidad.id, cantidad: 1, condicion: 'bueno' }]
      }
    }),
    400,
    'devolución de unidad sin detalle individual'
  )

  const conDanos = await peticion('/devoluciones', {
    metodo: 'POST',
    cuerpo: {
      prestamo_id: ficha.prestamo.id,
      observaciones: 'Recepción con daño y extravío',
      items: [
        { prestamo_detalle_id: detalleExistencia.id, cantidad: 2, condicion: 'danado' },
        {
          prestamo_detalle_id: detalleUnidad.id,
          cantidad: 2,
          condicion: 'bueno',
          unidades: [
            { unidad_id: unidadesFicha[0].unidad_id, condicion: 'bueno' },
            { unidad_id: unidadesFicha[1].unidad_id, condicion: 'extraviado' }
          ]
        }
      ]
    }
  }).then((r) => r.datos)
  afirmar(conDanos.pendiente === 0 && conDanos.estado_prestamo === 'devuelto', 'El cierre de la devolución no fue correcto.')
  console.log(`devolucion_final=${conDanos.folio} movimientos=${conDanos.movimientos.length}`)

  const finalExistencia = await cantidades(existencia.id)
  const finalUnidad = await cantidades(individual.id)
  afirmar(finalExistencia.cantidad_danada === 2 && finalExistencia.cantidad_prestada === 0, 'El daño no se registró en bodega específica.')
  afirmar(finalUnidad.cantidad_extraviada === 1 && finalUnidad.cantidad_disponible === 1, 'El extravío no se registró sin borrar el bien.')
  console.log(`bodegas=${JSON.stringify({ danada: finalExistencia.cantidad_danada, extraviada: finalUnidad.cantidad_extraviada })}`)

  const fichaFinal = await peticion(`/prestamos/${ficha.prestamo.id}`).then((r) => r.datos)
  afirmar(fichaFinal.devoluciones.length === 2, 'El historial de devoluciones del préstamo está incompleto.')
  const detalleFinal = fichaFinal.unidades.find((u) => u.unidad_id === unidadesFicha[1].unidad_id)
  afirmar(detalleFinal.estado_unidad === 'extraviada', 'La unidad extraviada no conservó su identidad.')

  const detalleDev = await peticion(`/devoluciones/${conDanos.id}`).then((r) => r.datos)
  afirmar(detalleDev.unidades.length === 2 && detalleDev.movimientos.length === 3, 'La ficha de devolución no enlaza unidades y movimientos.')

  const inmutable = await poolIntentaModificar()
  afirmar(inmutable, 'Los detalles de devolución permitieron UPDATE/DELETE.')

  const listado = await peticion('/devoluciones?estado=cerrada').then((r) => r.datos)
  afirmar(listado.items.some((d) => d.id === conDanos.id), 'El listado filtrado no incluyó la devolución cerrada.')
  console.log(`listado=${listado.total} resumen=${JSON.stringify(listado.resumen)}`)

  const resumen = await peticion('/dashboard/resumen').then((r) => r.datos)
  afirmar(resumen.etapa_actual >= 5 && resumen.indicadores_devoluciones.registradas >= 2, 'El dashboard no refleja al menos la Etapa 5.')
  console.log(`dashboard_etapa=${resumen.etapa_actual} devoluciones=${JSON.stringify(resumen.indicadores_devoluciones)}`)

  const forzado = await crearPrestamoEntregado([{ inventario_id: existencia.id, cantidad: 1 }])
  await debeFallar(
    peticion(`/prestamos/${forzado.creado.id}/cerrar`, { metodo: 'POST' }),
    400,
    'cierre forzado sin motivo'
  )
  const cierre = await peticion(`/prestamos/${forzado.creado.id}/cerrar`, {
    metodo: 'POST',
    cuerpo: { forzar: true, motivo: 'Resolución administrativa de verificación' }
  }).then((r) => r.datos)
  afirmar(cierre.estado === 'devuelto' && cierre.unidades_baja === 0, 'El cierre forzado no se registró correctamente.')
  console.log(`cierre_forzado=${cierre.folio}`)

  const auditoria = await pool.query(
    `SELECT count(*)::int AS total FROM auditoria
      WHERE modulo = 'devoluciones' AND accion = 'devolucion_registrada'`
  )
  console.log(`bd_auditoria_devoluciones=${auditoria.rows[0].total}`)

  await peticion('/auth/logout', { metodo: 'POST' })
  await debeFallar(peticion('/auth/me'), 401, 'sesión cerrada')
  console.log('VERIFICACION_ETAPA_5=OK')
} catch (error) {
  console.error(`VERIFICACION_ETAPA_5=FAIL ${error.message}`)
  if (error.datos) console.error(JSON.stringify(error.datos).slice(0, 1000))
  process.exitCode = 1
} finally {
  await pool?.end()
}

async function poolIntentaModificar() {
  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
  try {
    const { rows } = await pool.query(
      'SELECT id FROM devolucion_detalles ORDER BY id DESC LIMIT 1'
    )
    if (!rows[0]) throw new Error('No hay detalles para probar inmutabilidad.')
    try {
      await pool.query('UPDATE devolucion_detalles SET cantidad = 99 WHERE id = $1', [rows[0].id])
      return false
    } catch {
      try {
        await pool.query('DELETE FROM devolucion_detalles WHERE id = $1', [rows[0].id])
        return false
      } catch {
        return true
      }
    }
  } catch (error) {
    throw error
  }
}
