import { describe, expect, it } from 'vitest'
import { capitalizarNombre, normalizarEspacios, sugerirCoincidencias } from '../../app/composables/useNorm'

describe('asistencia de texto', () => {
  it('normaliza espacios duplicados', () => {
    expect(normalizarEspacios('  Computadora   portátil  ')).toBe('Computadora portátil')
  })

  it('capitaliza nombres sin tocar códigos', () => {
    expect(capitalizarNombre('  juan  pérez ')).toBe('Juan Pérez')
    expect(normalizarEspacios('INV-DEP-0001')).toBe('INV-DEP-0001')
  })

  it('sugiere opciones a partir de coincidencias', () => {
    const opciones = ['Computadora portátil', 'Computadora de escritorio', 'Mouse óptico']
    expect(sugerirCoincidencias('comput', opciones)).toEqual(['Computadora portátil', 'Computadora de escritorio'])
    expect(sugerirCoincidencias('c', opciones)).toEqual([])
  })
})
