import { requirePermission, datosConexion } from '../../utils/auth'
import { withTransaction } from '../../utils/db'
import { parsear, esquemaEdicionArticulo } from '../../utils/validacion'
import { registrarAuditoria } from '../../utils/auditoria'
import { fail, traducirErrorDb } from '../../utils/errores'

const COLUMNAS = [
  'codigo_inventario', 'nombre_articulo', 'descripcion', 'categoria_id',
  'area_id', 'ubicacion_id', 'proveedor_id', 'responsable_resguardo', 'marca', 'modelo',
  'numero_serie', 'unidad_medida_id', 'fecha_adquisicion', 'valor_adquisicion',
  'imagen_url', 'origen_bien', 'origen_detalle', 'observaciones'
]

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'inventario.editar')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) fail(400, 'Identificador inválido.')
  const datos = parsear(esquemaEdicionArticulo, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    return await withTransaction(async (client) => {
      const anterior = await client.query('SELECT * FROM inventario WHERE id = $1 AND eliminado_en IS NULL FOR UPDATE', [id])
      const previo = anterior.rows[0]
      if (!previo) fail(404, 'El artículo no existe.')

      const cambios = Object.entries(datos as Record<string, unknown>)
        .filter(([clave, valor]) => COLUMNAS.includes(clave) && valor !== undefined)
      if (!cambios.length) fail(400, 'No se indicaron cambios.')

      const valores = cambios.map(([, valor]) => valor)
      const sets = cambios.map(([clave], i) => `${clave} = $${i + 1}`).join(', ')
      const { rows } = await client.query(
        `UPDATE inventario SET ${sets} WHERE id = $${cambios.length + 1} RETURNING *`,
        [...valores, id]
      )

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'articulo_editado',
        modulo: 'inventario',
        entidad: 'inventario',
        entidadId: String(id),
        descripcion: `Edición de artículo ${previo.codigo_inventario}.`,
        valoresAnteriores: Object.fromEntries(cambios.map(([clave]) => [clave, previo[clave as keyof typeof previo]])),
        valoresNuevos: Object.fromEntries(cambios),
        ip,
        userAgent
      })
      return rows[0]
    })
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
