import { z } from 'zod'

const textoOpcional = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => v || null)

export const TIPOS_INCIDENCIA = ['danado', 'extraviado', 'incompleto', 'mantenimiento', 'otro'] as const
export const GRAVEDADES_INCIDENCIA = ['baja', 'media', 'alta'] as const
export const ESTADOS_INCIDENCIA = ['registrada', 'en_atencion', 'resuelta'] as const
export const DECISIONES_INCIDENCIA = ['reparacion', 'reposicion', 'baja', 'sin_movimiento'] as const

export type TipoIncidencia = typeof TIPOS_INCIDENCIA[number]
export type EstadoIncidencia = typeof ESTADOS_INCIDENCIA[number]

export const esquemaCrearIncidencia = z.object({
  tipo: z.enum(TIPOS_INCIDENCIA),
  gravedad: z.enum(GRAVEDADES_INCIDENCIA).default('media'),
  cantidad: z.coerce.number().int().positive('La cantidad debe ser mayor a cero.'),
  inventario_id: z.coerce.number().int().positive(),
  unidad_id: z.coerce.number().int().positive().nullable().optional().default(null),
  prestamo_id: z.coerce.number().int().positive().nullable().optional().default(null),
  devolucion_id: z.coerce.number().int().positive().nullable().optional().default(null),
  descripcion: z.string().trim().min(10, 'Describe la incidencia con al menos 10 caracteres.').max(1000),
  evidencia_url: z.string().trim().url('La evidencia debe ser una URL válida.').nullable().optional().transform((v) => v || null)
}).superRefine((datos, ctx) => {
  if (datos.unidad_id && datos.cantidad !== 1) {
    ctx.addIssue({
      code: 'custom',
      path: ['cantidad'],
      message: 'Una unidad individualizada solo puede tener una incidencia por ejemplar.'
    })
  }
  if (datos.prestamo_id && datos.devolucion_id) {
    ctx.addIssue({
      code: 'custom',
      path: ['devolucion_id'],
      message: 'Vincula la incidencia a un préstamo o a una devolución, no a ambos.'
    })
  }
})

export const esquemaFiltrosIncidencias = z.object({
  q: z.string().trim().max(120).optional().default(''),
  estado: z.enum(ESTADOS_INCIDENCIA).optional(),
  tipo: z.enum(TIPOS_INCIDENCIA).optional(),
  gravedad: z.enum(GRAVEDADES_INCIDENCIA).optional(),
  inventario_id: z.coerce.number().int().positive().optional(),
  prestamo_id: z.coerce.number().int().positive().optional(),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  pagina: z.coerce.number().int().positive().default(1),
  limite: z.coerce.number().int().min(5).max(100).default(20),
  orden: z.enum(['folio', 'fecha', 'estado', 'gravedad']).optional().default('fecha'),
  direccion: z.enum(['asc', 'desc']).optional().default('desc')
})

export const esquemaAtenderIncidencia = z.object({
  observaciones: textoOpcional(500)
})

export const esquemaResolverIncidencia = z.object({
  decision: z.enum(DECISIONES_INCIDENCIA),
  resolucion: z.string().trim().min(10, 'Describe la resolución con al menos 10 caracteres.').max(1000),
  responsable_id: z.coerce.number().int().positive().optional().nullable(),
  origen: z.enum(['cantidad_disponible', 'cantidad_apartada', 'cantidad_prestada']).optional()
})

const TRANSICIONES: Record<EstadoIncidencia, EstadoIncidencia[]> = {
  registrada: ['en_atencion', 'resuelta'],
  en_atencion: ['resuelta'],
  resuelta: []
}

export function puedeTransicionarIncidencia(desde: EstadoIncidencia, hacia: EstadoIncidencia) {
  return TRANSICIONES[desde].includes(hacia)
}

export interface EfectoInventario {
  tipoMovimiento: 'extravio' | 'dano' | 'baja'
  destino: 'cantidad_extraviada' | 'cantidad_danada' | 'cantidad_mantenimiento' | 'cantidad_baja'
  estadoUnidad: 'extraviada' | 'danada' | 'mantenimiento' | 'baja'
  estadoDetalleUnidad: 'extraviado' | 'danado' | 'devuelto'
}

/** Bodega destino y tipo de movimiento aplicables a cada tipo de incidencia. */
export function efectoInventario(tipo: TipoIncidencia, decision: string): EfectoInventario | null {
  if (decision === 'sin_movimiento' || tipo === 'otro') return null
  if (tipo === 'extraviado') {
    return {
      tipoMovimiento: 'extravio' as const,
      destino: 'cantidad_extraviada' as const,
      estadoUnidad: 'extraviada' as const,
      estadoDetalleUnidad: 'extraviado' as const
    }
  }
  if (tipo === 'mantenimiento' || tipo === 'incompleto') {
    return {
      tipoMovimiento: 'dano' as const,
      destino: 'cantidad_mantenimiento' as const,
      estadoUnidad: 'mantenimiento' as const,
      estadoDetalleUnidad: 'devuelto' as const
    }
  }
  return {
    tipoMovimiento: 'dano' as const,
    destino: 'cantidad_danada' as const,
    estadoUnidad: 'danada' as const,
    estadoDetalleUnidad: 'danado' as const
  }
}
