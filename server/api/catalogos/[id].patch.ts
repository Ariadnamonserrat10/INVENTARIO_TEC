import type { H3Event } from 'h3'
import { z } from 'zod'
import { requirePermission, datosConexion } from '../../utils/auth'
import { actualizarCatalogo, esquemaActualizacion, type EntidadCatalogo } from '../../utils/catalogos'
import { registrarAuditoria } from '../../utils/auditoria'
import { parsear, esquemaCatalogo } from '../../utils/validacion'
import { fail, traducirErrorDb } from '../../utils/errores'

async function actualizar(event: H3Event) {
  const usuario = await requirePermission(event, 'configuracion.editar')
  const idTexto = getRouterParam(event, 'id')
  const id = Number(idTexto)
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const { entidad, datos } = parsear(esquemaCatalogo, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    const validados = esquemaActualizacion(entidad as EntidadCatalogo).parse(datos)
    const registro = await actualizarCatalogo(entidad as EntidadCatalogo, id, validados as Record<string, unknown>)
    await registrarAuditoria({
      usuarioId: usuario.id,
      accion: 'catalogo_actualizado',
      modulo: 'configuracion',
      entidad,
      entidadId: String(id),
      descripcion: `Actualización en catálogo ${entidad}.`,
      valoresNuevos: validados,
      ip,
      userAgent
    })
    return registro
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw createError({ statusCode: 400, statusMessage: error.issues[0]?.message ?? 'Datos inválidos.' })
    }
    throw traducirErrorDb(error)
  }
}

export default defineEventHandler((event) => actualizar(event))
