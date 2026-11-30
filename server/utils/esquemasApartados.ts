import { z } from 'zod'

const idOpcional = z.coerce.number().int().positive().nullable().optional()
const textoOpcional = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => v || null)

const esquemaSolicitanteBase = z.object({
  tipo: z.enum(['estudiante', 'personal', 'externo']),
  nombre: z.string().trim().min(2, 'Escribe el nombre del solicitante.').max(120),
  apellidos: textoOpcional(120),
  telefono: textoOpcional(40),
  correo: z.string().trim().email('Correo electrónico inválido.').nullable().optional().transform((v) => v || null),
  numero_control: textoOpcional(40),
  carrera: textoOpcional(120),
  semestre: z.coerce.number().int().min(1).max(20).nullable().optional(),
  area_id: idOpcional
})

export const esquemaSolicitante = esquemaSolicitanteBase.superRefine((datos, ctx) => {
  if (datos.tipo !== 'estudiante') return

  const obligatorios: Array<[keyof typeof datos, string]> = [
    ['apellidos', 'Escribe los apellidos del estudiante.'],
    ['telefono', 'Escribe el teléfono del estudiante.'],
    ['correo', 'Escribe el correo del estudiante.'],
    ['numero_control', 'El número de control es obligatorio para estudiantes.'],
    ['carrera', 'La carrera es obligatoria para estudiantes.'],
    ['semestre', 'Indica el semestre del estudiante.']
  ]
  for (const [campo, mensaje] of obligatorios) {
    if (datos[campo] === null || datos[campo] === undefined || datos[campo] === '') {
      ctx.addIssue({ code: 'custom', path: [campo], message: mensaje })
    }
  }
  if (datos.numero_control && !/^(?:C\d{8}|\d{8})$/i.test(datos.numero_control.trim())) {
    ctx.addIssue({
      code: 'custom',
      path: ['numero_control'],
      message: 'El número de control debe tener 8 dígitos, o una C seguida de 8 dígitos.'
    })
  }
})

export const esquemaActualizacionSolicitante = esquemaSolicitanteBase.partial().extend({
  activo: z.boolean().optional()
})

export const esquemaCrearApartado = z.object({
  inventario_id: z.coerce.number().int().positive(),
  cantidad: z.coerce.number().int().positive('La cantidad debe ser mayor a cero.'),
  fecha_limite: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Selecciona una fecha límite válida.'),
  area_id: idOpcional,
  observaciones: textoOpcional(1000),
  solicitante_id: idOpcional,
  solicitante: esquemaSolicitante.optional()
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
})

export const esquemaFiltrosApartados = z.object({
  q: z.string().trim().max(120).optional().default(''),
  estado: z.enum([
    'pendiente_autorizacion', 'autorizado', 'apartado',
    'entregado_prestamo', 'cancelado', 'vencido'
  ]).optional(),
  inventario_id: z.coerce.number().int().positive().optional(),
  solicitante_id: z.coerce.number().int().positive().optional(),
  area_id: z.coerce.number().int().positive().optional(),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  pagina: z.coerce.number().int().positive().default(1),
  limite: z.coerce.number().int().min(5).max(100).default(20),
  orden: z.enum(['folio', 'fecha', 'limite', 'estado']).optional().default('fecha'),
  direccion: z.enum(['asc', 'desc']).optional().default('desc')
})

export const esquemaCancelarApartado = z.object({
  motivo: z.string().trim().min(4, 'Escribe el motivo de la cancelación.').max(500)
})

export const ESTADOS_APARTADO = [
  'pendiente_autorizacion', 'autorizado', 'apartado',
  'entregado_prestamo', 'cancelado', 'vencido'
] as const

export type EstadoApartado = typeof ESTADOS_APARTADO[number]

const TRANSICIONES: Record<EstadoApartado, EstadoApartado[]> = {
  pendiente_autorizacion: ['autorizado', 'cancelado', 'vencido'],
  autorizado: ['apartado', 'cancelado', 'vencido'],
  apartado: ['entregado_prestamo', 'cancelado', 'vencido'],
  entregado_prestamo: [],
  cancelado: [],
  vencido: ['cancelado']
}

export function puedeTransicionar(desde: EstadoApartado, hacia: EstadoApartado): boolean {
  return TRANSICIONES[desde].includes(hacia)
}
