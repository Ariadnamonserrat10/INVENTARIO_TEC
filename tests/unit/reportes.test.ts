import { describe, expect, it } from 'vitest'
import {
  esquemaFiltrosReporte,
  esquemaExportarReporte,
  TIPOS_REPORTE
} from '../../server/utils/esquemasReportes'
import { reporteCsv, type Reporte } from '../../server/utils/reportes'

describe('filtros de reportes', () => {
  it('aplica valores por defecto y rechaza tipos desconocidos', () => {
    const filtros = esquemaFiltrosReporte.parse({})
    expect(filtros.tipo).toBe('inventario')
    expect(filtros.formato).toBe('json')
    expect(filtros.q).toBe('')
    expect(esquemaFiltrosReporte.safeParse({ tipo: 'inexistente' }).success).toBe(false)
    expect(TIPOS_REPORTE).toHaveLength(5)
  })

  it('convierte identificadores y conserva filtros de fecha', () => {
    const filtros = esquemaFiltrosReporte.parse({
      tipo: 'prestamos', area_id: '3', desde: '2026-01-01', hasta: '2026-12-31'
    })
    expect(filtros.area_id).toBe(3)
    expect(filtros.desde).toBe('2026-01-01')
    expect(filtros.hasta).toBe('2026-12-31')
    expect(esquemaFiltrosReporte.safeParse({ desde: '01/01/2026' }).success).toBe(false)
  })

  it('fuerza formato CSV en la exportación', () => {
    const exportacion = esquemaExportarReporte.parse({ tipo: 'incidencias' })
    expect(exportacion.formato).toBe('csv')
    expect(esquemaExportarReporte.safeParse({ formato: 'json' }).success).toBe(false)
  })
})

describe('exportación CSV', () => {
  const reporte: Reporte = {
    nombre: 'Inventario institucional',
    tipo: 'inventario',
    columnas: [
      { clave: 'codigo_inventario', etiqueta: 'Código' },
      { clave: 'nombre_articulo', etiqueta: 'Artículo' }
    ],
    filas: [
      { codigo_inventario: 'INV-1', nombre_articulo: 'Laptop, "Laboratorio"' },
      { codigo_inventario: 'INV-2', nombre_articulo: null }
    ],
    resumen: { articulos: 2 },
    agrupaciones: {},
    generado_en: '2026-11-29T00:00:00.000Z',
    filtros: { tipo: 'inventario' }
  }

  it('incluye encabezados, BOM y escapa comillas', () => {
    const csv = reporteCsv(reporte)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('"Código","Artículo"')
    expect(csv).toContain('"Laptop, ""Laboratorio"""')
    expect(csv).toContain('"INV-2",""')
    expect(csv.split('\r\n').filter(Boolean)).toHaveLength(3)
  })
})
