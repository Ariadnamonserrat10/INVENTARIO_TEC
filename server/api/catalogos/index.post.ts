import type { H3Event } from 'h3'
import { requirePermission, datosConexion } from '../../utils/auth'
import { crearCatalogo, esquemaPara, type EntidadCatalogo } from '../../utils/catalogos'
import { registrarAuditoria } from '../../utils/auditoria'
import { parsear, esquemaCatalogo } from '../../utils/validacion'
import { traducirErrorDb } from '../../utils/errores'
import { z } from 'zod'

async function crear(event: H3Event) {
  const usuario = await requirePermission(event, 'configuracion.editar')
  const { entidad, datos } = parsear(esquemaCatalogo, await readBody(event).catch(() => ({})))
  const validados = esquemaPara(entidad as EntidadCatalogo).parse(datos)
  const { ip, userAgent } = datosConexion(event)
  try {
    const registro = await crearCatalogo(entidad as EntidadCatalogo, validados as Record<string, unknown>)
    await registrarAuditoria({
      usuarioId: usuario.id,
      accion: 'catalogo_creado',
      modulo: 'configuracion',
      entidad,
      entidadId: String((registro as { id?: number })?.id ?? ''),
      descripcion: `Alta en catálogo ${entidad}.`,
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

export default defineEventHandler((event) => crear(event))
