import { z } from 'zod'

const idOpcional = z.coerce.number().int().positive().nullable().optional()
const textoOpcional = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => v || null)

const esquemaArticuloBase = z.object({
  nombre_articulo: z.string().trim().min(2, 'Escribe el nombre del artículo.').max(200),
  codigo_inventario: z.string().trim().regex(/^[A-Z0-9-]{4,40}$/, 'Código inválido (A-Z, 0-9 y guiones).').optional(),
  descripcion: textoOpcional(1000),
  categoria_id: z.coerce.number().int().positive(),
  area_id: z.coerce.number().int().positive(),
  ubicacion_id: idOpcional,
  proveedor_id: idOpcional,
  unidad_medida_id: idOpcional,
  responsable_resguardo: textoOpcional(120),
  tipo_control: z.enum(['unidad', 'existencia']).default('existencia'),
  marca: textoOpcional(100),
  modelo: textoOpcional(100),
  numero_serie: textoOpcional(100),
  cantidad_total: z.coerce.number().int().positive('La cantidad debe ser mayor a cero.'),
  unidades: z.array(z.object({
    codigo_individual: z.string().trim().min(3).max(60),
    numero_serie: textoOpcional(100)
  })).optional(),
  estado: z.enum(['activo', 'mantenimiento']).default('activo'),
  fecha_adquisicion: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  valor_adquisicion: z.coerce.number().nonnegative().nullable().optional(),
  imagen_url: textoOpcional(500),
  origen_bien: z.enum(['compra', 'donacion', 'reposicion_alumno', 'otro']).default('compra'),
  origen_detalle: textoOpcional(300),
  observaciones: textoOpcional(1000)
})

export const esquemaArticulo = esquemaArticuloBase.superRefine((datos, ctx) => {
  if (datos.unidades && datos.unidades.length !== datos.cantidad_total) {
    ctx.addIssue({
      code: 'custom',
      path: ['unidades'],
      message: 'Debes indicar una unidad por cada ejemplar registrado.'
    })
  }
  if (datos.tipo_control === 'unidad' && datos.cantidad_total > 1 && !datos.unidades) {
    ctx.addIssue({
      code: 'custom',
      path: ['unidades'],
      message: 'Los bienes individualizados requieren código individual por ejemplar.'
    })
  }
  const codigos = datos.unidades?.map((u) => u.codigo_individual.toUpperCase()) ?? []
  if (new Set(codigos).size !== codigos.length) {
    ctx.addIssue({ code: 'custom', path: ['unidades'], message: 'Los códigos individuales no pueden repetirse.' })
  }
})

export const esquemaEdicionArticulo = esquemaArticuloBase.partial().omit({ unidades: true, tipo_control: true })

export const esquemaFiltrosInventario = z.object({
  q: z.string().trim().max(120).optional().default(''),
  categoria_id: z.coerce.number().int().positive().optional(),
  area_id: z.coerce.number().int().positive().optional(),
  estado: z.enum(['activo', 'mantenimiento', 'baja', 'inactivo']).optional(),
  pagina: z.coerce.number().int().positive().default(1),
  limite: z.coerce.number().int().min(5).max(100).default(20),
  orden: z.enum(['codigo', 'articulo', 'disponible', 'creado']).optional().default('creado'),
  direccion: z.enum(['asc', 'desc']).optional().default('desc')
})

export const esquemaEntrada = z.object({
  cantidad: z.coerce.number().int().positive('La cantidad debe ser mayor a cero.'),
  motivo: z.string().trim().min(4, 'Escribe el motivo.').max(300),
  observaciones: textoOpcional(1000),
  area_origen_id: idOpcional
})

export const esquemaAjuste = z.object({
  delta: z.coerce.number().int().refine((v) => v !== 0, 'El ajuste no puede ser cero.'),
  motivo: z.string().trim().min(4, 'Escribe el motivo.').max(300),
  observaciones: textoOpcional(1000)
})

export const esquemaTransferencia = z.object({
  area_destino_id: z.coerce.number().int().positive(),
  cantidad: z.coerce.number().int().positive().default(1),
  motivo: z.string().trim().min(4, 'Escribe el motivo.').max(300),
  observaciones: textoOpcional(1000)
})

export const esquemaCatalogo = z.object({
  entidad: z.enum(['categorias', 'areas', 'ubicaciones', 'unidades_medida', 'proveedores']),
  datos: z.record(z.string(), z.unknown())
})
