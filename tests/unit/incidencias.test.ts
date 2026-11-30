import { describe, expect, it } from 'vitest'
import {
  esquemaCrearIncidencia,
  esquemaResolverIncidencia,
  puedeTransicionarIncidencia,
  efectoInventario
} from '../../server/utils/esquemasIncidencias'

const basica = () => ({
  tipo: 'danado' as const,
  gravedad: 'media' as const,
  cantidad: 1,
  inventario_id: 1,
  descripcion: 'Se detectó una abolladura en el laboratorio'
})

describe('reglas de incidencias', () => {
  it('respeta las transiciones controladas', () => {
    expect(puedeTransicionarIncidencia('registrada', 'en_atencion')).toBe(true)
    expect(puedeTransicionarIncidencia('registrada', 'resuelta')).toBe(true)
    expect(puedeTransicionarIncidencia('en_atencion', 'resuelta')).toBe(true)
    expect(puedeTransicionarIncidencia('resuelta', 'en_atencion')).toBe(false)
  })

  it('exige descripción suficiente y una sola unidad por ejemplar', () => {
    expect(esquemaCrearIncidencia.safeParse(basica()).success).toBe(true)
    expect(esquemaCrearIncidencia.safeParse({ ...basica(), descripcion: 'corto' }).success).toBe(false)
    expect(esquemaCrearIncidencia.safeParse({ ...basica(), unidad_id: 5, cantidad: 2 }).success).toBe(false)
    expect(esquemaCrearIncidencia.safeParse({ ...basica(), unidad_id: 5, cantidad: 1 }).success).toBe(true)
  })

  it('impide vincular préstamo y devolución a la vez', () => {
    const resultado = esquemaCrearIncidencia.safeParse({
      ...basica(),
      prestamo_id: 3,
      devolucion_id: 4
    })
    expect(resultado.success).toBe(false)
  })

  it('dirige cada tipo de incidencia a una bodega sin borrar el bien', () => {
    expect(efectoInventario('danado', 'reparacion')?.destino).toBe('cantidad_danada')
    expect(efectoInventario('extraviado', 'reposicion')?.destino).toBe('cantidad_extraviada')
    expect(efectoInventario('mantenimiento', 'reparacion')?.destino).toBe('cantidad_mantenimiento')
    expect(efectoInventario('incompleto', 'reparacion')?.destino).toBe('cantidad_mantenimiento')
    expect(efectoInventario('otro', 'reparacion')).toBeNull()
    expect(efectoInventario('danado', 'sin_movimiento')).toBeNull()
  })

  it('exige resolución escrita', () => {
    expect(esquemaResolverIncidencia.safeParse({ decision: 'reparacion', resolucion: 'corto' }).success).toBe(false)
    expect(esquemaResolverIncidencia.safeParse({
      decision: 'reparacion',
      resolucion: 'Se reparó el equipo y se devolvió a disponible'
    }).success).toBe(true)
  })
})
