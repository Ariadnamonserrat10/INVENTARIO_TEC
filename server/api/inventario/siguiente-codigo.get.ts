import { requirePermission } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { traducirErrorDb } from '../../utils/errores'

/** Vista previa del folio que el servidor asignará al guardar. No consume el consecutivo. */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'inventario.ver')
  const categoriaId = Number(getQuery(event).categoria_id)
  if (!Number.isInteger(categoriaId) || categoriaId <= 0) {
    return { codigo: '', prefijo: '' }
  }

  try {
    const { rows } = await useDb().query<{ prefijo_folio: string }>(
      'SELECT prefijo_folio FROM categorias WHERE id = $1 AND activo',
      [categoriaId]
    )
    const prefijo = rows[0]?.prefijo_folio
    if (!prefijo) return { codigo: '', prefijo: '' }

    const { rows: folios } = await useDb().query<{ codigo: string }>(
      `SELECT $1 || '-' || EXTRACT(YEAR FROM now())::text || '-' ||
              lpad((COALESCE((
                SELECT consecutivo FROM folios
                 WHERE prefijo = $1 AND anio = EXTRACT(YEAR FROM now())::int
              ), 0) + 1)::text, 4, '0') AS codigo`,
      [prefijo]
    )
    return { codigo: folios[0]?.codigo ?? '', prefijo }
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
