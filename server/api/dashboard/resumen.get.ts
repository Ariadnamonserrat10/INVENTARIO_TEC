import { requireUser, permisosEnEvento } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { traducirErrorDb } from '../../utils/errores'

interface Indicadores {
  total_bienes: number
  total_unidades: number
  disponibles: number
  apartados: number
  prestados: number
  vencidos: number | null
  danados: number
  extraviados: number
  mantenimiento: number
}

/** Los indicadores disponibles se calculan desde la BD; los de módulos futuros quedan como null. */
export default defineEventHandler(async (event) => {
  const usuario = await requireUser(event)
  const permisos = await permisosEnEvento(event, usuario)
  const db = useDb()

  try {
    const [indicadores, apartados, prestamos, devoluciones, incidencias, movimientos, sesiones] = await Promise.all([
      db.query<Indicadores>(
        `SELECT count(*)::int AS total_bienes,
                COALESCE(sum(cantidad_total), 0)::int AS total_unidades,
                COALESCE(sum(cantidad_disponible), 0)::int AS disponibles,
                COALESCE(sum(cantidad_apartada), 0)::int AS apartados,
                COALESCE(sum(cantidad_prestada), 0)::int AS prestados,
                COALESCE(sum(cantidad_danada), 0)::int AS danados,
                COALESCE(sum(cantidad_extraviada), 0)::int AS extraviados,
                COALESCE(sum(cantidad_mantenimiento), 0)::int AS mantenimiento
           FROM inventario
          WHERE eliminado_en IS NULL`
      ),
      db.query<{
        pendientes: number
        autorizados: number
        apartados: number
        vencidos: number
        cancelados: number
      }>(
        `SELECT count(*) FILTER (WHERE estado = 'pendiente_autorizacion')::int AS pendientes,
                count(*) FILTER (WHERE estado = 'autorizado')::int AS autorizados,
                count(*) FILTER (WHERE estado = 'apartado')::int AS apartados,
                count(*) FILTER (WHERE estado = 'vencido'
                                   OR (estado IN ('pendiente_autorizacion','autorizado','apartado')
                                       AND fecha_limite < now()))::int AS vencidos,
                count(*) FILTER (WHERE estado = 'cancelado')::int AS cancelados
           FROM apartados`
      ),
      db.query<{
        pendientes: number
        autorizados: number
        entregados: number
        en_prestamo: number
        vencidos: number
        devueltos: number
      }>(
        `SELECT count(*) FILTER (WHERE estado = 'pendiente_autorizacion')::int AS pendientes,
                count(*) FILTER (WHERE estado = 'autorizado')::int AS autorizados,
                count(*) FILTER (WHERE estado = 'entregado')::int AS entregados,
                count(*) FILTER (WHERE estado IN ('en_prestamo', 'devuelto_parcialmente', 'con_incidencia'))::int AS en_prestamo,
                count(*) FILTER (WHERE estado = 'vencido'
                                   OR (estado IN ('en_prestamo', 'devuelto_parcialmente', 'con_incidencia')
                                       AND fecha_limite < now()))::int AS vencidos,
                count(*) FILTER (WHERE estado IN ('devuelto', 'devuelto_parcialmente'))::int AS devueltos
           FROM prestamos`
      ),
      db.query<{ registradas: number; cerradas: number }>(
        `SELECT count(*)::int AS registradas,
                count(*) FILTER (WHERE estado = 'cerrada')::int AS cerradas
           FROM devoluciones`
      ),
      db.query<{ registradas: number; atencion: number; resueltas: number; altas: number }>(
        `SELECT count(*) FILTER (WHERE estado = 'registrada')::int AS registradas,
                count(*) FILTER (WHERE estado = 'en_atencion')::int AS atencion,
                count(*) FILTER (WHERE estado = 'resuelta')::int AS resueltas,
                count(*) FILTER (WHERE gravedad = 'alta' AND estado <> 'resuelta')::int AS altas
           FROM incidencias`
      ),
      db.query(
        `SELECT m.folio, m.tipo_movimiento, m.cantidad, m.motivo, m.creado_en,
                i.nombre_articulo, u.nombre AS usuario_nombre
           FROM movimientos_inventario m
           JOIN inventario i ON i.id = m.inventario_id
           LEFT JOIN usuarios u ON u.id = m.usuario_id
          ORDER BY m.creado_en DESC, m.id DESC
          LIMIT 8`
      ),
      db.query<{ total: string }>(
        `SELECT count(*)::text AS total
           FROM sesiones
          WHERE cerrada_en IS NULL AND expira_en > now()`
      )
    ])

    const datos = indicadores.rows[0]
    return {
      etapa_actual: 8,
      sesiones_activas: Number(sesiones.rows[0]?.total ?? 0),
      indicadores_inventario: {
        total_bienes: datos?.total_bienes ?? 0,
        total_unidades: datos?.total_unidades ?? 0,
        disponibles: datos?.disponibles ?? 0,
        apartados: datos?.apartados ?? 0,
        prestados: datos?.prestados ?? 0,
        vencidos: prestamos.rows[0]?.vencidos ?? 0,
        danados: datos?.danados ?? 0,
        extraviados: datos?.extraviados ?? 0,
        mantenimiento: datos?.mantenimiento ?? 0
      },
      indicadores_apartados: {
        pendientes: apartados.rows[0]?.pendientes ?? 0,
        autorizados: apartados.rows[0]?.autorizados ?? 0,
        apartados: apartados.rows[0]?.apartados ?? 0,
        vencidos: apartados.rows[0]?.vencidos ?? 0,
        cancelados: apartados.rows[0]?.cancelados ?? 0
      },
      indicadores_prestamos: {
        pendientes: prestamos.rows[0]?.pendientes ?? 0,
        autorizados: prestamos.rows[0]?.autorizados ?? 0,
        entregados: prestamos.rows[0]?.entregados ?? 0,
        en_prestamo: prestamos.rows[0]?.en_prestamo ?? 0,
        vencidos: prestamos.rows[0]?.vencidos ?? 0,
        devueltos: prestamos.rows[0]?.devueltos ?? 0
      },
      indicadores_devoluciones: {
        registradas: devoluciones.rows[0]?.registradas ?? 0,
        cerradas: devoluciones.rows[0]?.cerradas ?? 0
      },
      indicadores_incidencias: {
        registradas: incidencias.rows[0]?.registradas ?? 0,
        en_atencion: incidencias.rows[0]?.atencion ?? 0,
        resueltas: incidencias.rows[0]?.resueltas ?? 0,
        altas: incidencias.rows[0]?.altas ?? 0
      },
      actividad_reciente: movimientos.rows,
      alertas: [],
      modulos: [
        { codigo: 'inventario', nombre: 'Inventario', estado: 'activo' },
        { codigo: 'apartados', nombre: 'Apartados', estado: 'activo' },
        { codigo: 'prestamos', nombre: 'Préstamos', estado: 'activo' },
        { codigo: 'devoluciones', nombre: 'Devoluciones', estado: 'activo' },
        { codigo: 'incidencias', nombre: 'Incidencias', estado: 'activo' },
        { codigo: 'reportes', nombre: 'Reportes', estado: 'activo' },
        { codigo: 'auditoria', nombre: 'Auditoría', estado: 'activo' },
        { codigo: 'configuracion', nombre: 'Configuración', estado: 'activo' }
      ],
      permisos
    }
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
