import { useDb } from './db'
import { fail } from './errores'
import type { TipoReporte } from './esquemasReportes'

export interface ColumnaReporte {
  clave: string
  etiqueta: string
}

export interface Reporte {
  nombre: string
  tipo: TipoReporte
  columnas: ColumnaReporte[]
  filas: Record<string, unknown>[]
  resumen: Record<string, number>
  agrupaciones: Record<string, Array<{ etiqueta: string; total: number }>>
  generado_en: string
  filtros: Record<string, unknown>
}

export interface FiltrosReporte {
  tipo: TipoReporte
  desde?: string
  hasta?: string
  area_id?: number
  categoria_id?: number
  inventario_id?: number
  solicitante_id?: number
  estado?: string
  condicion?: string
  gravedad?: string
  tipo_movimiento?: string
  tipo_incidencia?: string
  q?: string
}

const COLUMNAS: Record<TipoReporte, ColumnaReporte[]> = {
  inventario: [
    { clave: 'codigo_inventario', etiqueta: 'Código' },
    { clave: 'nombre_articulo', etiqueta: 'Artículo' },
    { clave: 'categoria', etiqueta: 'Categoría' },
    { clave: 'area', etiqueta: 'Área' },
    { clave: 'tipo_control', etiqueta: 'Control' },
    { clave: 'cantidad_total', etiqueta: 'Total' },
    { clave: 'cantidad_disponible', etiqueta: 'Disponible' },
    { clave: 'cantidad_apartada', etiqueta: 'Apartada' },
    { clave: 'cantidad_prestada', etiqueta: 'Prestada' },
    { clave: 'cantidad_danada', etiqueta: 'Dañada' },
    { clave: 'cantidad_extraviada', etiqueta: 'Extraviada' },
    { clave: 'cantidad_mantenimiento', etiqueta: 'Mantenimiento' },
    { clave: 'cantidad_baja', etiqueta: 'Baja' },
    { clave: 'estado', etiqueta: 'Estado' }
  ],
  movimientos: [
    { clave: 'folio', etiqueta: 'Folio' },
    { clave: 'creado_en', etiqueta: 'Fecha' },
    { clave: 'tipo_movimiento', etiqueta: 'Tipo' },
    { clave: 'codigo_inventario', etiqueta: 'Artículo' },
    { clave: 'nombre_articulo', etiqueta: 'Descripción' },
    { clave: 'cantidad', etiqueta: 'Cantidad' },
    { clave: 'usuario', etiqueta: 'Responsable' },
    { clave: 'area_origen', etiqueta: 'Área origen' },
    { clave: 'area_destino', etiqueta: 'Área destino' },
    { clave: 'motivo', etiqueta: 'Motivo' }
  ],
  prestamos: [
    { clave: 'folio', etiqueta: 'Folio' },
    { clave: 'solicitante', etiqueta: 'Solicitante' },
    { clave: 'area', etiqueta: 'Área' },
    { clave: 'fecha_solicitud', etiqueta: 'Solicitud' },
    { clave: 'fecha_limite', etiqueta: 'Límite' },
    { clave: 'fecha_entrega', etiqueta: 'Entrega' },
    { clave: 'fecha_cierre', etiqueta: 'Cierre' },
    { clave: 'estado', etiqueta: 'Estado' },
    { clave: 'articulos', etiqueta: 'Artículos' },
    { clave: 'unidades', etiqueta: 'Unidades' },
    { clave: 'pendiente', etiqueta: 'Pendiente' }
  ],
  devoluciones: [
    { clave: 'folio', etiqueta: 'Folio' },
    { clave: 'prestamo_folio', etiqueta: 'Préstamo' },
    { clave: 'fecha', etiqueta: 'Fecha' },
    { clave: 'solicitante', etiqueta: 'Solicitante' },
    { clave: 'articulos', etiqueta: 'Artículos' },
    { clave: 'unidades', etiqueta: 'Unidades' },
    { clave: 'condiciones', etiqueta: 'Condiciones' },
    { clave: 'registrado', etiqueta: 'Registró' },
    { clave: 'estado', etiqueta: 'Estado' }
  ],
  incidencias: [
    { clave: 'folio', etiqueta: 'Folio' },
    { clave: 'codigo_inventario', etiqueta: 'Artículo' },
    { clave: 'tipo', etiqueta: 'Tipo' },
    { clave: 'gravedad', etiqueta: 'Gravedad' },
    { clave: 'cantidad', etiqueta: 'Cantidad' },
    { clave: 'estado', etiqueta: 'Estado' },
    { clave: 'prestamo_folio', etiqueta: 'Préstamo' },
    { clave: 'descripcion', etiqueta: 'Descripción' },
    { clave: 'creado_en', etiqueta: 'Fecha' },
    { clave: 'resoluciones', etiqueta: 'Resoluciones' }
  ]
}

const NOMBRES: Record<TipoReporte, string> = {
  inventario: 'Inventario institucional',
  movimientos: 'Movimientos de inventario',
  prestamos: 'Control de préstamos',
  devoluciones: 'Recepción de devoluciones',
  incidencias: 'Incidencias y resoluciones'
}

function agregarFiltro(
  condiciones: string[],
  parametros: unknown[],
  valor: unknown,
  plantilla: (posicion: number) => string
) {
  if (valor === undefined || valor === null || valor === '') return
  parametros.push(valor)
  condiciones.push(plantilla(parametros.length))
}

function agregarFechas(condiciones: string[], parametros: unknown[], filtros: FiltrosReporte, campo: string) {
  agregarFiltro(condiciones, parametros, filtros.desde && `${filtros.desde}T00:00:00Z`, (p) => `${campo} >= $${p}`)
  agregarFiltro(condiciones, parametros, filtros.hasta && `${filtros.hasta}T23:59:59Z`, (p) => `${campo} <= $${p}`)
}

function grupo(filas: Array<{ etiqueta: string; total: number }>) {
  return filas.map((fila) => ({ etiqueta: fila.etiqueta, total: Number(fila.total) }))
}

export async function datosReporte(filtros: FiltrosReporte): Promise<Reporte> {
  const db = useDb()
  const condiciones = ['1 = 1']
  const parametros: unknown[] = []
  const { tipo } = filtros
  let sql = ''
  let sqlResumen = ''
  const agrupaciones: Reporte['agrupaciones'] = {}

  if (tipo === 'inventario') {
    condiciones.push('i.eliminado_en IS NULL')
    agregarFiltro(condiciones, parametros, filtros.area_id, (p) => `i.area_id = $${p}`)
    agregarFiltro(condiciones, parametros, filtros.categoria_id, (p) => `i.categoria_id = $${p}`)
    agregarFiltro(condiciones, parametros, filtros.estado, (p) => `i.estado = $${p}`)
    agregarFiltro(condiciones, parametros, filtros.q && `%${filtros.q}%`, (p) => `(i.codigo_inventario ILIKE $${p} OR i.nombre_articulo ILIKE $${p})`)
    const donde = condiciones.join(' AND ')
    sql = `SELECT i.codigo_inventario, i.nombre_articulo, c.nombre AS categoria, a.nombre AS area,
                  i.tipo_control, i.cantidad_total, i.cantidad_disponible, i.cantidad_apartada,
                  i.cantidad_prestada, i.cantidad_danada, i.cantidad_extraviada,
                  i.cantidad_mantenimiento, i.cantidad_baja, i.estado
             FROM inventario i
             JOIN categorias c ON c.id = i.categoria_id
             JOIN areas a ON a.id = i.area_id
            WHERE ${donde}
            ORDER BY c.nombre, i.codigo_inventario LIMIT 500`
    sqlResumen = `SELECT count(*)::int AS articulos,
                         COALESCE(sum(i.cantidad_total), 0)::int AS total,
                         COALESCE(sum(i.cantidad_disponible), 0)::int AS disponible,
                         COALESCE(sum(i.cantidad_apartada), 0)::int AS apartada,
                         COALESCE(sum(i.cantidad_prestada), 0)::int AS prestada,
                         COALESCE(sum(i.cantidad_danada), 0)::int AS danada,
                         COALESCE(sum(i.cantidad_extraviada), 0)::int AS extraviada,
                         COALESCE(sum(i.cantidad_mantenimiento), 0)::int AS mantenimiento,
                         COALESCE(sum(i.cantidad_baja), 0)::int AS baja
                    FROM inventario i WHERE ${donde}`
    const [porCategoria, porArea] = await Promise.all([
      db.query<{ etiqueta: string; total: number }>(
        `SELECT c.nombre AS etiqueta, count(*)::int AS total
           FROM inventario i JOIN categorias c ON c.id = i.categoria_id
          WHERE ${donde} GROUP BY c.nombre ORDER BY total DESC`, parametros),
      db.query<{ etiqueta: string; total: number }>(
        `SELECT a.nombre AS etiqueta, count(*)::int AS total
           FROM inventario i JOIN areas a ON a.id = i.area_id
          WHERE ${donde} GROUP BY a.nombre ORDER BY total DESC`, parametros)
    ])
    agrupaciones.categoria = grupo(porCategoria.rows)
    agrupaciones.area = grupo(porArea.rows)
  } else if (tipo === 'movimientos') {
    agregarFechas(condiciones, parametros, filtros, 'm.creado_en')
    agregarFiltro(condiciones, parametros, filtros.tipo_movimiento, (p) => `m.tipo_movimiento = $${p}`)
    agregarFiltro(condiciones, parametros, filtros.inventario_id, (p) => `m.inventario_id = $${p}`)
    agregarFiltro(condiciones, parametros, filtros.area_id, (p) => `(m.area_origen_id = $${p} OR m.area_destino_id = $${p})`)
    agregarFiltro(condiciones, parametros, filtros.q && `%${filtros.q}%`, (p) => `(m.folio ILIKE $${p} OR inv.nombre_articulo ILIKE $${p} OR m.motivo ILIKE $${p})`)
    const donde = condiciones.join(' AND ')
    sql = `SELECT m.folio, m.creado_en, m.tipo_movimiento, inv.codigo_inventario,
                  inv.nombre_articulo, m.cantidad, u.nombre AS usuario,
                  ao.nombre AS area_origen, ad.nombre AS area_destino, m.motivo
             FROM movimientos_inventario m
             JOIN inventario inv ON inv.id = m.inventario_id
             LEFT JOIN usuarios u ON u.id = m.usuario_id
             LEFT JOIN areas ao ON ao.id = m.area_origen_id
             LEFT JOIN areas ad ON ad.id = m.area_destino_id
            WHERE ${donde}
            ORDER BY m.creado_en DESC, m.id DESC LIMIT 500`
    sqlResumen = `SELECT count(*)::int AS movimientos,
                         COALESCE(sum(m.cantidad), 0)::int AS unidades
                    FROM movimientos_inventario m
                    JOIN inventario inv ON inv.id = m.inventario_id
                   WHERE ${donde}`
    const porTipo = await db.query<{ etiqueta: string; total: number }>(
      `SELECT m.tipo_movimiento AS etiqueta, count(*)::int AS total
         FROM movimientos_inventario m JOIN inventario inv ON inv.id = m.inventario_id
        WHERE ${donde} GROUP BY m.tipo_movimiento ORDER BY total DESC`,
      parametros
    )
    agrupaciones.tipo = grupo(porTipo.rows)
  } else if (tipo === 'prestamos') {
    agregarFechas(condiciones, parametros, filtros, 'p.fecha_solicitud')
    agregarFiltro(condiciones, parametros, filtros.estado, (p) => `p.estado = $${p}`)
    agregarFiltro(condiciones, parametros, filtros.area_id, (p) => `p.area_id = $${p}`)
    agregarFiltro(condiciones, parametros, filtros.solicitante_id, (p) => `p.solicitante_id = $${p}`)
    agregarFiltro(condiciones, parametros, filtros.q && `%${filtros.q}%`, (p) => `(p.folio ILIKE $${p} OR s.nombre ILIKE $${p} OR s.numero_control ILIKE $${p})`)
    const donde = condiciones.join(' AND ')
    sql = `SELECT p.folio, s.nombre || ' ' || COALESCE(s.apellidos, '') AS solicitante,
                  ar.nombre AS area, p.fecha_solicitud, p.fecha_limite,
                  p.fecha_entrega, p.fecha_cierre, p.estado,
                  count(pd.id)::int AS articulos, COALESCE(sum(pd.cantidad), 0)::int AS unidades,
                  COALESCE(sum(GREATEST(pd.cantidad - pd.cantidad_devuelta, 0)), 0)::int AS pendiente
             FROM prestamos p
             JOIN solicitantes s ON s.id = p.solicitante_id
             JOIN areas ar ON ar.id = p.area_id
             LEFT JOIN prestamo_detalles pd ON pd.prestamo_id = p.id
            WHERE ${donde}
            GROUP BY p.id, s.id, ar.id
            ORDER BY p.fecha_solicitud DESC, p.id DESC LIMIT 500`
    sqlResumen = `SELECT count(*)::int AS prestamos,
                         count(*) FILTER (WHERE p.estado = 'en_prestamo')::int AS en_prestamo,
                         count(*) FILTER (WHERE p.estado = 'vencido')::int AS vencidos,
                         count(*) FILTER (WHERE p.estado = 'devuelto')::int AS devueltos
                    FROM prestamos p JOIN solicitantes s ON s.id = p.solicitante_id
                   WHERE ${donde}`
    const porEstado = await db.query<{ etiqueta: string; total: number }>(
      `SELECT p.estado AS etiqueta, count(*)::int AS total
         FROM prestamos p JOIN solicitantes s ON s.id = p.solicitante_id
        WHERE ${donde} GROUP BY p.estado ORDER BY total DESC`, parametros
    )
    agrupaciones.estado = grupo(porEstado.rows)
  } else if (tipo === 'devoluciones') {
    agregarFechas(condiciones, parametros, filtros, 'd.fecha')
    agregarFiltro(condiciones, parametros, filtros.condicion, (p) => `EXISTS (
      SELECT 1 FROM devolucion_detalles dd WHERE dd.devolucion_id = d.id AND dd.condicion = $${p}
    )`)
    agregarFiltro(condiciones, parametros, filtros.estado, (p) => `d.estado = $${p}`)
    agregarFiltro(condiciones, parametros, filtros.q && `%${filtros.q}%`, (p) => `(d.folio ILIKE $${p} OR pr.folio ILIKE $${p})`)
    const donde = condiciones.join(' AND ')
    sql = `SELECT d.folio, pr.folio AS prestamo_folio, d.fecha,
                  s.nombre || ' ' || COALESCE(s.apellidos, '') AS solicitante,
                  count(DISTINCT dd.id)::int AS articulos,
                  COALESCE(sum(dd.cantidad), 0)::int AS unidades,
                  COALESCE(string_agg(DISTINCT dd.condicion, ', '), '') AS condiciones,
                  u.nombre AS registrado, d.estado
             FROM devoluciones d
             JOIN prestamos pr ON pr.id = d.prestamo_id
             JOIN solicitantes s ON s.id = pr.solicitante_id
             LEFT JOIN usuarios u ON u.id = d.registrado_por
             LEFT JOIN devolucion_detalles dd ON dd.devolucion_id = d.id
            WHERE ${donde}
            GROUP BY d.id, pr.id, s.id, u.id
            ORDER BY d.fecha DESC, d.id DESC LIMIT 500`
    sqlResumen = `SELECT count(DISTINCT d.id)::int AS devoluciones,
                         COALESCE(sum(dd.cantidad), 0)::int AS unidades
                    FROM devoluciones d
                    JOIN prestamos pr ON pr.id = d.prestamo_id
                    LEFT JOIN devolucion_detalles dd ON dd.devolucion_id = d.id
                   WHERE ${donde}`
    const porCondicion = await db.query<{ etiqueta: string; total: number }>(
      `SELECT dd.condicion AS etiqueta, COALESCE(sum(dd.cantidad), 0)::int AS total
         FROM devoluciones d
         JOIN prestamos pr ON pr.id = d.prestamo_id
         JOIN devolucion_detalles dd ON dd.devolucion_id = d.id
        WHERE ${donde} GROUP BY dd.condicion ORDER BY total DESC`, parametros
    )
    agrupaciones.condicion = grupo(porCondicion.rows)
  } else {
    agregarFechas(condiciones, parametros, filtros, 'i.creado_en')
    agregarFiltro(condiciones, parametros, filtros.tipo_incidencia, (p) => `i.tipo = $${p}`)
    agregarFiltro(condiciones, parametros, filtros.gravedad, (p) => `i.gravedad = $${p}`)
    agregarFiltro(condiciones, parametros, filtros.estado, (p) => `i.estado = $${p}`)
    agregarFiltro(condiciones, parametros, filtros.inventario_id, (p) => `i.inventario_id = $${p}`)
    agregarFiltro(condiciones, parametros, filtros.q && `%${filtros.q}%`, (p) => `(i.folio ILIKE $${p} OR i.descripcion ILIKE $${p})`)
    const donde = condiciones.join(' AND ')
    sql = `SELECT i.folio, inv.codigo_inventario, i.tipo, i.gravedad, i.cantidad, i.estado,
                  pr.folio AS prestamo_folio, i.descripcion, i.creado_en,
                  count(ir.id)::int AS resoluciones
             FROM incidencias i
             JOIN inventario inv ON inv.id = i.inventario_id
             LEFT JOIN prestamos pr ON pr.id = i.prestamo_id
             LEFT JOIN incidencia_resoluciones ir ON ir.incidencia_id = i.id
            WHERE ${donde}
            GROUP BY i.id, inv.id, pr.id
            ORDER BY i.creado_en DESC, i.id DESC LIMIT 500`
    sqlResumen = `SELECT count(*)::int AS incidencias,
                         COALESCE(sum(i.cantidad), 0)::int AS unidades,
                         count(*) FILTER (WHERE i.estado = 'resuelta')::int AS resueltas,
                         count(*) FILTER (WHERE i.gravedad = 'alta' AND i.estado <> 'resuelta')::int AS altas
                    FROM incidencias i WHERE ${donde}`
    const porTipo = await db.query<{ etiqueta: string; total: number }>(
      `SELECT i.tipo AS etiqueta, count(*)::int AS total FROM incidencias i WHERE ${donde} GROUP BY i.tipo ORDER BY total DESC`,
      parametros
    )
    agrupaciones.tipo = grupo(porTipo.rows)
  }

  const [filas, resumen] = await Promise.all([
    db.query<Record<string, unknown>>(sql, parametros),
    db.query<Record<string, number>>(sqlResumen, parametros)
  ])

  const resumenNormalizado: Record<string, number> = {}
  for (const [clave, valor] of Object.entries(resumen.rows[0] ?? {})) {
    resumenNormalizado[clave] = Number(valor)
  }

  const filtrosAplicados: Record<string, unknown> = { tipo }
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor !== undefined && valor !== '' && clave !== 'formato') filtrosAplicados[clave] = valor
  }

  return {
    nombre: NOMBRES[tipo],
    tipo,
    columnas: COLUMNAS[tipo],
    filas: filas.rows,
    resumen: resumenNormalizado,
    agrupaciones,
    generado_en: new Date().toISOString(),
    filtros: filtrosAplicados
  }
}

export function reporteCsv(reporte: Reporte): string {
  const escapar = (valor: unknown) => {
    const texto = valor === null || valor === undefined
      ? ''
      : valor instanceof Date ? valor.toISOString() : String(valor)
    return `"${texto.replace(/"/g, '""')}"`
  }
  const filas = [
    reporte.columnas.map((columna) => escapar(columna.etiqueta)).join(','),
    ...reporte.filas.map((fila) => reporte.columnas.map((columna) => escapar(fila[columna.clave])).join(','))
  ]
  return `\uFEFF${filas.join('\r\n')}\r\n`
}

export function asegurarReporte(tipo: string): TipoReporte {
  if (!(tipo in COLUMNAS)) fail(400, 'Tipo de reporte no válido.')
  return tipo as TipoReporte
}
