import { z } from 'zod'

const texto = (min: number, max: number) => z.string().trim().min(min).max(max)
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const id = z.coerce.number().int().positive()

export const esquemaFiltrosAuditoria = z.object({
  q: z.string().trim().max(120).optional().default(''),
  usuario_id: id.optional(),
  modulo: z.string().trim().max(40).optional(),
  accion: z.string().trim().max(80).optional(),
  entidad: z.string().trim().max(40).optional(),
  entidad_id: z.string().trim().max(60).optional(),
  desde: fecha.optional(),
  hasta: fecha.optional(),
  pagina: z.coerce.number().int().positive().default(1),
  limite: z.coerce.number().int().min(5).max(100).default(20)
})

export const esquemaCrearUsuario = z.object({
  nombre: texto(2, 80),
  apellidos: texto(2, 80),
  nombre_usuario: z.string().trim().min(3).max(60).regex(/^[a-zA-Z0-9._-]+$/, 'Solo letras, números, puntos, guiones y guion bajo.'),
  correo: z.string().trim().email().max(160),
  rol_id: id,
  password: z.string().min(10, 'La contraseña debe tener al menos 10 caracteres.').max(200),
  imagen_url: z.string().trim().max(500).nullable().optional(),
  activo: z.boolean().default(true),
  debe_cambiar_password: z.boolean().default(true)
})

export const esquemaEditarUsuario = z.object({
  nombre: texto(2, 80).optional(),
  apellidos: texto(2, 80).optional(),
  correo: z.string().trim().email().max(160).optional(),
  rol_id: id.optional(),
  imagen_url: z.string().trim().max(500).nullable().optional(),
  activo: z.boolean().optional(),
  desbloquear: z.boolean().optional().default(false),
  nueva_password: z.string().min(10, 'La contraseña debe tener al menos 10 caracteres.').max(200).optional()
}).superRefine((datos, ctx) => {
  const campos = ['nombre', 'apellidos', 'correo', 'rol_id', 'imagen_url', 'activo', 'nueva_password']
  if (!campos.some((campo) => datos[campo as keyof typeof datos] !== undefined) && !datos.desbloquear) {
    ctx.addIssue({ code: 'custom', message: 'Indica al menos un cambio.' })
  }
})

export const esquemaPermisosRol = z.object({
  permisos: z.array(z.string().regex(/^[a-z_]+(\.[a-z_]+)$/)).max(60)
}).superRefine((datos, ctx) => {
  if (new Set(datos.permisos).size !== datos.permisos.length) {
    ctx.addIssue({ code: 'custom', path: ['permisos'], message: 'No se permiten permisos duplicados.' })
  }
})

export const CLAVES_CONFIGURACION = [
  'nombre_institucion', 'nombre_sistema', 'nombre_departamento', 'color_acento',
  'horas_sesion', 'alerta_vencimiento_horas', 'intentos_login_maximos', 'minutos_bloqueo_login'
] as const

export const esquemaConfiguracion = z.object({
  nombre_institucion: texto(2, 120).optional(),
  nombre_sistema: texto(2, 160).optional(),
  nombre_departamento: texto(2, 120).optional(),
  color_acento: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Usa un color hexadecimal como #173A5E.').optional(),
  horas_sesion: z.coerce.number().int().min(1).max(24).optional(),
  alerta_vencimiento_horas: z.coerce.number().int().min(1).max(720).optional(),
  intentos_login_maximos: z.coerce.number().int().min(3).max(10).optional(),
  minutos_bloqueo_login: z.coerce.number().int().min(1).max(1440).optional()
}).strict().refine((datos) => Object.keys(datos).length > 0, 'Indica al menos una configuración.')

export const esquemaCrearTermino = z.object({
  contenido: texto(20, 4000),
  activar: z.boolean().default(false)
})
