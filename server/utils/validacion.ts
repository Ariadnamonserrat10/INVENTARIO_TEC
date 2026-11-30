import { z } from 'zod'
import { fail } from './errores'

export * from './esquemasInventario'
export * from './esquemasApartados'
export * from './esquemasPrestamos'
export * from './esquemasDevoluciones'
export * from './esquemasIncidencias'
export * from './esquemasReportes'
export * from './esquemasAdministracion'

export const esquemaLogin = z.object({
  nombre_usuario: z.string().trim().min(3, 'Escribe tu usuario o correo.').max(120),
  password: z.string().min(1, 'Escribe tu contraseña.').max(200)
})

export const esquemaCambioPassword = z.object({
  password_actual: z.string().min(1, 'Escribe tu contraseña actual.'),
  nueva_password: z.string()
    .min(10, 'La nueva contraseña debe tener al menos 10 caracteres.')
    .max(200)
    .refine((valor) => /[A-Za-z]/.test(valor) && /\d/.test(valor), 'Incluye letras y números.')
})

export function parsear<T>(esquema: z.ZodType<T>, datos: unknown): T {
  const resultado = esquema.safeParse(datos)
  if (!resultado.success) {
    fail(400, resultado.error.issues[0]?.message ?? 'Datos inválidos.', 'VALIDACION')
  }
  return resultado.data
}
