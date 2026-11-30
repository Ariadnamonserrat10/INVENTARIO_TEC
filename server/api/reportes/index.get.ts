import { requirePermission, datosConexion } from '../../utils/auth'
import { parsear, esquemaFiltrosReporte, esquemaExportarReporte } from '../../utils/validacion'
import { datosReporte, reporteCsv } from '../../utils/reportes'
import { registrarAuditoria } from '../../utils/auditoria'
import { traducirErrorDb } from '../../utils/errores'

/** Los reportes se calculan en cada consulta: nunca se almacena una copia de los datos. */
export default defineEventHandler(async (event) => {
  const consulta = getQuery(event)
  const exportar = consulta.formato === 'csv'
  const usuario = await requirePermission(event, exportar ? 'reportes.exportar' : 'reportes.ver')
  const filtros = parsear(exportar ? esquemaExportarReporte : esquemaFiltrosReporte, consulta)

  try {
    const reporte = await datosReporte(filtros)
    if (!exportar) return reporte

    const { ip, userAgent } = datosConexion(event)
    await registrarAuditoria({
      usuarioId: usuario.id,
      accion: 'reporte_exportado',
      modulo: 'reportes',
      entidad: 'reportes',
      entidadId: reporte.tipo,
      descripcion: `Se exportó el reporte ${reporte.nombre} en CSV con ${reporte.filas.length} fila(s).`,
      valoresNuevos: { filtros: reporte.filtros, filas: reporte.filas.length },
      ip,
      userAgent
    })

    const fecha = reporte.generado_en.slice(0, 10)
    setHeader(event, 'content-type', 'text/csv; charset=utf-8')
    setHeader(event, 'content-disposition', `attachment; filename="sigai-${reporte.tipo}-${fecha}.csv"`)
    setHeader(event, 'cache-control', 'no-store')
    return reporteCsv(reporte)
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
