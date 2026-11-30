/**
 * Asistencia de texto: las sugerencias se proponen, nunca se aplican en silencio.
 * Datos identificativos (códigos, series, teléfonos, números de control) no se normalizan.
 */
export function normalizarEspacios(valor: string): string {
  return valor.replace(/\s+/g, ' ').trim()
}

export function capitalizarNombre(valor: string): string {
  return normalizarEspacios(valor)
    .toLocaleLowerCase('es-MX')
    .split(' ')
    .map((parte) => parte.charAt(0).toLocaleUpperCase('es-MX') + parte.slice(1))
    .join(' ')
}

export function sugerirCoincidencias(valor: string, opciones: string[], limite = 5): string[] {
  const consulta = normalizarEspacios(valor).toLocaleLowerCase('es-MX')
  if (consulta.length < 2) return []
  return opciones
    .filter((opcion) => opcion.toLocaleLowerCase('es-MX').includes(consulta))
    .slice(0, limite)
}
