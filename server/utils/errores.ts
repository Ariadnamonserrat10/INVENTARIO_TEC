export function fail(statusCode: number, statusMessage: string, code?: string): never {
  throw createError({ statusCode, statusMessage, data: code ? { code } : undefined })
}

/** Traduce errores de PostgreSQL a mensajes seguros para el cliente. */
export function traducirErrorDb(error: unknown): Error {
  const codigo = (error as { code?: string })?.code
  if (codigo === '23505') return createError({ statusCode: 409, statusMessage: 'Ya existe un registro con esos datos.' })
  if (codigo === '23503') return createError({ statusCode: 400, statusMessage: 'La referencia indicada no existe.' })
  if (codigo === '23514') return createError({ statusCode: 400, statusMessage: 'El valor no cumple una restricción de integridad.' })
  if (codigo === '23502') return createError({ statusCode: 400, statusMessage: 'Falta un campo obligatorio.' })
  if (codigo === '22P02') return createError({ statusCode: 400, statusMessage: 'El formato de un dato es inválido.' })
  const statusCode = (error as { statusCode?: number })?.statusCode
  if (statusCode && statusCode >= 400 && statusCode < 500) return error as Error
  return createError({ statusCode: 500, statusMessage: 'No se pudo completar la operación.' })
}
