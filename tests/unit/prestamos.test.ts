import { describe, expect, it } from 'vitest'
import {
  esquemaCrearPrestamo, puedeTransicionarPrestamo
} from '../../server/utils/esquemasPrestamos'

const fechaFutura = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10)

function solicitudValida() {
  return {
    solicitante_id: 1,
    motivo: 'Uso didáctico en laboratorio',
    fecha_limite: fechaFutura,
    detalles: [{ inventario_id: 1, cantidad: 1 }],
    aceptacion: { forma_aceptacion: 'click', identidad_solicitante: 'Ana Pérez' }
  }
}

describe('reglas de préstamos', () => {
  it('respeta las transiciones declaradas en base de datos', () => {
    expect(puedeTransicionarPrestamo('pendiente_autorizacion', 'autorizado')).toBe(true)
    expect(puedeTransicionarPrestamo('autorizado', 'entregado')).toBe(true)
    expect(puedeTransicionarPrestamo('entregado', 'en_prestamo')).toBe(true)
    expect(puedeTransicionarPrestamo('en_prestamo', 'devuelto_parcialmente')).toBe(true)
    expect(puedeTransicionarPrestamo('en_prestamo', 'cancelado')).toBe(false)
    expect(puedeTransicionarPrestamo('devuelto', 'vencido')).toBe(false)
  })

  it('exige aceptación de términos con identidad', () => {
    const datos = solicitudValida()
    const sinAceptacion = esquemaCrearPrestamo.safeParse({ ...datos, aceptacion: undefined })
    expect(sinAceptacion.success).toBe(false)

    const sinIdentidad = esquemaCrearPrestamo.safeParse({
      ...datos, aceptacion: { forma_aceptacion: 'click', identidad_solicitante: '' }
    })
    expect(sinIdentidad.success).toBe(false)

    expect(esquemaCrearPrestamo.safeParse(datos).success).toBe(true)
  })

  it('rechaza solicitudes con fecha vencida o sin artículos', () => {
    const datos = solicitudValida()
    expect(esquemaCrearPrestamo.safeParse({ ...datos, fecha_limite: '2020-01-01' }).success).toBe(false)
    expect(esquemaCrearPrestamo.safeParse({ ...datos, detalles: [] }).success).toBe(false)
  })

  it('rechaza artículos repetidos', () => {
    const datos = solicitudValida()
    const resultado = esquemaCrearPrestamo.safeParse({
      ...datos,
      detalles: [{ inventario_id: 1, cantidad: 1 }, { inventario_id: 1, cantidad: 2 }]
    })
    expect(resultado.success).toBe(false)
  })

  it('exige un solicitante', () => {
    const datos = solicitudValida()
    const resultado = esquemaCrearPrestamo.safeParse({ ...datos, solicitante_id: undefined })
    expect(resultado.success).toBe(false)
  })
})
