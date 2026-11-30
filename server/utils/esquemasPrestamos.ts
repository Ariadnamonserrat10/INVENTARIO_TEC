import { z } from 'zod'
import { esquemaSolicitante } from './esquemasApartados'

const idOpcional = z.coerce.number().int().positive().nullable().optional()
const textoOpcional = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => v || null)

export const esquemaDetallePrestamo = z.object({
  inventario_id: z.coerce.number().int().positive(),
  cantidad: z.coerce.number().int().positive('La cantidad debe ser mayor a cero.')
})

export const esquemaAceptacionTerminos = z.object({
  forma_aceptacion: z.enum(['click', 'firma', 'check_fisico']),
  identidad_solicitante: z.string().trim()
    .min(3, 'Escribe el nombre de quien acepta los términos.')
    .max(160)
})

export const esquemaCrearPrestamo = z.object({
  apartado_id: idOpcional,
  solicitante_id: idOpcional,
  solicitante: esquemaSolicitante.optional(),
  motivo: z.string().trim().min(4, 'Escribe el motivo del préstamo.').max(500),
  actividad: textoOpcional(160),
  fecha_limite: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Selecciona una fecha límite válida.'),
  observaciones: textoOpcional(1000),
  detalles: z.array(esquemaDetallePrestamo).min(1, 'Agrega al menos un artículo.'),
  aceptacion: esquemaAceptacionTerminos
}).superRefine((datos, ctx) => {
  if (!datos.solicitante_id && !datos.solicitante) {
    ctx.addIssue({ code: 'custom', path: ['solicitante'], message: 'Indica un solicitante existente o registra uno nuevo.' })
  }
  if (datos.solicitante_id && datos.solicitante) {
    ctx.addIssue({ code: 'custom', path: ['solicitante'], message: 'Indica solo un solicitante: existente o nuevo.' })
  }
  const limite = new Date(`${datos.fecha_limite}T23:59:59Z`)
  if (Number.isNaN(limite.getTime()) || limite.getTime() <= Date.now()) {
    ctx.addIssue({ code: 'custom', path: ['fecha_limite'], message: 'La fecha límite debe ser futura.' })
  }
  const vistos = new Set<number>()
  for (const detalle of datos.detalles) {
    if (vistos.has(detalle.inventario_id)) {
      ctx.addIssue({ code: 'custom', path: ['detalles'], message: 'No repitas artículos en un mismo préstamo.' })
      break
    }
    vistos.add(detalle.inventario_id)
  }
})

export const esquemaFiltrosPrestamos = z.object({
  q: z.string().trim().max(120).optional().default(''),
  estado: z.enum([
    'pendiente_autorizacion', 'autorizado', 'entregado', 'en_prestamo',
    'devuelto_parcialmente', 'devuelto', 'vencido', 'cancelado', 'con_incidencia'
  ]).optional(),
  solicitante_id: z.coerce.number().int().positive().optional(),
  area_id: z.coerce.number().int().positive().optional(),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  pagina: z.coerce.number().int().positive().default(1),
  limite: z.coerce.number().int().min(5).max(100).default(20),
  orden: z.enum(['folio', 'fecha', 'limite', 'estado']).optional().default('fecha'),
  direccion: z.enum(['asc', 'desc']).optional().default('desc')
})

export const esquemaCancelarPrestamo = z.object({
  motivo: z.string().trim().min(4, 'Escribe el motivo de la cancelación.').max(500)
})

export const esquemaEntregarPrestamo = z.object({
  entregado_por: z.coerce.number().int().positive('Selecciona quién entrega el préstamo.')
})

export const ESTADOS_PRESTAMO = [
  'pendiente_autorizacion', 'autorizado', 'entregado', 'en_prestamo',
  'devuelto_parcialmente', 'devuelto', 'vencido', 'cancelado', 'con_incidencia'
] as const

export type EstadoPrestamo = typeof ESTADOS_PRESTAMO[number]

const TRANSICIONES: Record<EstadoPrestamo, EstadoPrestamo[]> = {
  pendiente_autorizacion: ['autorizado', 'cancelado'],
  autorizado: ['entregado', 'cancelado'],
  entregado: ['en_prestamo'],
  en_prestamo: ['devuelto_parcialmente', 'devuelto', 'vencido', 'con_incidencia'],
  devuelto_parcialmente: ['devuelto', 'vencido', 'con_incidencia'],
  devuelto: [],
  vencido: ['devuelto_parcialmente', 'devuelto', 'con_incidencia'],
  cancelado: [],
  con_incidencia: ['devuelto_parcialmente', 'devuelto', 'vencido']
}

export function puedeTransicionarPrestamo(desde: EstadoPrestamo, hacia: EstadoPrestamo): boolean {
  return TRANSICIONES[desde]?.includes(hacia) ?? false
}
