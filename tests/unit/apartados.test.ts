import { describe, expect, it } from 'vitest'
import {
  esquemaCrearApartado, esquemaSolicitante, puedeTransicionar
} from '../../server/utils/esquemasApartados'

const fechaFutura = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10)

describe('reglas de apartados', () => {
  it('permite solo transiciones declaradas', () => {
    expect(puedeTransicionar('pendiente_autorizacion', 'autorizado')).toBe(true)
    expect(puedeTransicionar('autorizado', 'apartado')).toBe(true)
    expect(puedeTransicionar('apartado', 'entregado_prestamo')).toBe(true)
    expect(puedeTransicionar('cancelado', 'autorizado')).toBe(false)
    expect(puedeTransicionar('entregado_prestamo', 'cancelado')).toBe(false)
  })

  it('exige todos los datos escolares y número de control de 8 dígitos para estudiantes', () => {
    const invalido = esquemaSolicitante.safeParse({
      tipo: 'estudiante', nombre: 'Ana Pérez'
    })
    expect(invalido.success).toBe(false)

    const controlCorto = esquemaSolicitante.safeParse({
      tipo: 'estudiante', nombre: 'Ana Pérez', apellidos: 'López', telefono: '9511234567',
      correo: 'ana@sigai.local', numero_control: '2026001', carrera: 'Sistemas', semestre: 4
    })
    expect(controlCorto.success).toBe(false)

    const valido = esquemaSolicitante.safeParse({
      tipo: 'estudiante', nombre: 'Ana Pérez', apellidos: 'López', telefono: '9511234567',
      correo: 'ana@sigai.local', numero_control: '20260018', carrera: 'Sistemas', semestre: 4
    })
    expect(valido.success).toBe(true)

    const conC = esquemaSolicitante.safeParse({
      tipo: 'estudiante', nombre: 'Ana Pérez', apellidos: 'López', telefono: '9511234567',
      correo: 'ana@sigai.local', numero_control: 'C20260018', carrera: 'Sistemas', semestre: 4
    })
    expect(conC.success).toBe(true)
  })

  it('no exige datos escolares a personal externo', () => {
    const resultado = esquemaSolicitante.safeParse({
      tipo: 'personal', nombre: 'Carlos Ruiz', correo: 'carlos@institucion.edu.mx'
    })
    expect(resultado.success).toBe(true)
  })

  it('rechaza apartados sin solicitante', () => {
    const resultado = esquemaCrearApartado.safeParse({
      inventario_id: 1, cantidad: 2, fecha_limite: fechaFutura
    })
    expect(resultado.success).toBe(false)
  })

  it('rechaza apartados con fecha límite vencida', () => {
    const resultado = esquemaCrearApartado.safeParse({
      inventario_id: 1,
      cantidad: 1,
      fecha_limite: '2020-01-01',
      solicitante: { tipo: 'externo', nombre: 'Invitado' }
    })
    expect(resultado.success).toBe(false)
  })
})
