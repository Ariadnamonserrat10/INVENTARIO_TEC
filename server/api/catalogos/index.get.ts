import { requirePermission } from '../../utils/auth'
import { listarCatalogos } from '../../utils/catalogos'
import { traducirErrorDb } from '../../utils/errores'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'inventario.ver')
  try {
    return await listarCatalogos()
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
