import { describe, expect, it } from 'vitest'
import {
  esquemaCrearDevolucion,
  esquemaCerrarPrestamo,
  bodegaPorCondicion,
  estadoDetalleUnidadPorCondicion,
  estadoUnidadPorCondicion
} from '../../server/utils/esquemasDevoluciones'
import { estadoTrasDevolucion } from '../../server/utils/devoluciones'

function datosValidos() {
  return {
    prestamo_id: 1,
    observaciones: 'Recepción en buen estado',
    items: [{ prestamo_detalle_id: 2, cantidad: 1, condicion: 'bueno' as const }]
  }
}

describe('reglas de devoluciones', () => {
  it('conserva el pendiente al registrar recepciones parciales', () => {
    expect(estadoTrasDevolucion(2, false)).toBe('devuelto_parcialmente')
    expect(estadoTrasDevolucion(2, true)).toBe('con_incidencia')
    expect(estadoTrasDevolucion(0, false)).toBe('devuelto')
    expect(estadoTrasDevolucion(0, true)).toBe('devuelto')
  })

  it('dirige las existencias según la condición declarada', () => {
    expect(bodegaPorCondicion('bueno')).toBe('cantidad_disponible')
    expect(bodegaPorCondicion('desgaste')).toBe('cantidad_disponible')
    expect(bodegaPorCondicion('danado')).toBe('cantidad_danada')
    expect(bodegaPorCondicion('extraviado')).toBe('cantidad_extraviada')
    expect(bodegaPorCondicion('revision')).toBe('cantidad_mantenimiento')
    expect(bodegaPorCondicion('incompleto')).toBe('cantidad_mantenimiento')
  })

  it('no elimina bienes individualizados dañados o extraviados', () => {
    expect(estadoUnidadPorCondicion('danado')).toBe('danada')
    expect(estadoUnidadPorCondicion('extraviado')).toBe('extraviada')
    expect(estadoDetalleUnidadPorCondicion('danado')).toBe('danado')
    expect(estadoDetalleUnidadPorCondicion('extraviado')).toBe('extraviado')
    expect(estadoDetalleUnidadPorCondicion('bueno')).toBe('devuelto')
  })

  it('exige cantidades positivas y artículos únicos', () => {
    expect(esquemaCrearDevolucion.safeParse(datosValidos()).success).toBe(true)
    expect(esquemaCrearDevolucion.safeParse({
      ...datosValidos(),
      items: [{ prestamo_detalle_id: 2, cantidad: 0, condicion: 'bueno' }]
    }).success).toBe(false)
    expect(esquemaCrearDevolucion.safeParse({
      ...datosValidos(),
      items: [
        { prestamo_detalle_id: 2, cantidad: 1, condicion: 'bueno' },
        { prestamo_detalle_id: 2, cantidad: 1, condicion: 'bueno' }
      ]
    }).success).toBe(false)
  })

  it('exige unidades explícitas cuando la cantidad lo requiere', () => {
    expect(esquemaCrearDevolucion.safeParse({
      ...datosValidos(),
      items: [{ prestamo_detalle_id: 2, cantidad: 2, condicion: 'bueno', unidades: [{ unidad_id: 3, condicion: 'bueno' }] }]
    }).success).toBe(false)
  })

  it('solo permite cierre forzado con motivo', () => {
    expect(esquemaCerrarPrestamo.safeParse({}).success).toBe(true)
    expect(esquemaCerrarPrestamo.safeParse({ forzar: true }).success).toBe(false)
    expect(esquemaCerrarPrestamo.safeParse({ forzar: true, motivo: 'Resolución administrativa firmada' }).success).toBe(true)
  })
})
