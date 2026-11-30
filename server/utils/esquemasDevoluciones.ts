import { z } from 'zod'

const textoOpcional = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => v || null)

export const CONDICIONES_DEVOLUCION = [
  'bueno', 'desgaste', 'danado', 'incompleto', 'extraviado', 'revision'
] as const

export type CondicionDevolucion = typeof CONDICIONES_DEVOLUCION[number]

export const esquemaUnidadDevuelta = z.object({
  unidad_id: z.coerce.number().int().positive(),
  condicion: z.enum(CONDICIONES_DEVOLUCION)
})

export const esquemaItemDevolucion = z.object({
  prestamo_detalle_id: z.coerce.number().int().positive(),
  cantidad: z.coerce.number().int().positive('La cantidad devuelta debe ser mayor a cero.'),
  condicion: z.enum(CONDICIONES_DEVOLUCION),
  evidencia_url: z.string().trim().url('La evidencia debe ser una URL válida.').nullable().optional().transform((v) => v || null),
  observaciones: textoOpcional(500),
  unidades: z.array(esquemaUnidadDevuelta).optional()
})

export const esquemaCrearDevolucion = z.object({
  prestamo_id: z.coerce.number().int().positive(),
  observaciones: textoOpcional(1000),
  items: z.array(esquemaItemDevolucion).min(1, 'Agrega al menos un artículo devuelto.')
}).superRefine((datos, ctx) => {
  const vistos = new Set<number>()
  for (const item of datos.items) {
    if (vistos.has(item.prestamo_detalle_id)) {
      ctx.addIssue({ code: 'custom', path: ['items'], message: 'No repitas artículos en una devolución.' })
      break
    }
    vistos.add(item.prestamo_detalle_id)
    if (item.unidades && item.unidades.length !== item.cantidad) {
      ctx.addIssue({
        code: 'custom',
        path: ['items', 'unidades'],
        message: 'Indica una unidad por cada ejemplar devuelto.'
      })
    }
  }
})

export const esquemaFiltrosDevoluciones = z.object({
  q: z.string().trim().max(120).optional().default(''),
  estado: z.enum(['registrada', 'cerrada']).optional(),
  condicion: z.enum(CONDICIONES_DEVOLUCION).optional(),
  prestamo_id: z.coerce.number().int().positive().optional(),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  pagina: z.coerce.number().int().positive().default(1),
  limite: z.coerce.number().int().min(5).max(100).default(20),
  orden: z.enum(['folio', 'fecha', 'estado']).optional().default('fecha'),
  direccion: z.enum(['asc', 'desc']).optional().default('desc')
})

export const esquemaCerrarPrestamo = z.object({
  forzar: z.boolean().optional().default(false),
  motivo: z.string().trim().min(10, 'Escribe el motivo de la resolución administrativa.').max(500).nullable().optional().transform((v) => v || null)
}).superRefine((datos, ctx) => {
  if (datos.forzar && !datos.motivo) {
    ctx.addIssue({ code: 'custom', path: ['motivo'], message: 'El cierre forzado requiere un motivo.' })
  }
})

export function bodegaPorCondicion(condicion: CondicionDevolucion) {
  switch (condicion) {
    case 'danado': return 'cantidad_danada' as const
    case 'extraviado': return 'cantidad_extraviada' as const
    case 'incompleto':
    case 'revision': return 'cantidad_mantenimiento' as const
    default: return 'cantidad_disponible' as const
  }
}

export function estadoUnidadPorCondicion(condicion: CondicionDevolucion) {
  switch (condicion) {
    case 'danado': return 'danada' as const
    case 'extraviado': return 'extraviada' as const
    case 'incompleto':
    case 'revision': return 'mantenimiento' as const
    default: return 'disponible' as const
  }
}

export function estadoDetalleUnidadPorCondicion(condicion: CondicionDevolucion) {
  if (condicion === 'danado') return 'danado' as const
  if (condicion === 'extraviado') return 'extraviado' as const
  return 'devuelto' as const
}
