import { z } from 'zod'

export const TIPOS_REPORTE = [
  'inventario', 'movimientos', 'prestamos', 'devoluciones', 'incidencias'
] as const
export type TipoReporte = typeof TIPOS_REPORTE[number]

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
const id = z.coerce.number().int().positive().optional()

export const esquemaFiltrosReporte = z.object({
  tipo: z.enum(TIPOS_REPORTE).default('inventario'),
  desde: fecha,
  hasta: fecha,
  area_id: id,
  categoria_id: id,
  inventario_id: id,
  solicitante_id: id,
  estado: z.string().trim().max(40).optional(),
  condicion: z.string().trim().max(40).optional(),
  gravedad: z.string().trim().max(20).optional(),
  tipo_movimiento: z.string().trim().max(40).optional(),
  tipo_incidencia: z.string().trim().max(40).optional(),
  q: z.string().trim().max(120).optional().default(''),
  formato: z.enum(['json', 'csv']).optional().default('json')
})

export const esquemaExportarReporte = esquemaFiltrosReporte.extend({
  formato: z.literal('csv').default('csv')
})
