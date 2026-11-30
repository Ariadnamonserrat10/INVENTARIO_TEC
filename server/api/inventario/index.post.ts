import { requirePermission, datosConexion } from '../../utils/auth'
import { withTransaction } from '../../utils/db'
import { parsear, esquemaArticulo } from '../../utils/validacion'
import { registrarAuditoria } from '../../utils/auditoria'
import { siguienteFolio } from '../../utils/inventario'
import { fail, traducirErrorDb } from '../../utils/errores'

interface Categoria { id: number; prefijo_folio: string }
interface ArticuloCreado { id: number; codigo_inventario: string }

export default defineEventHandler(async (event) => {
  const usuario = await requirePermission(event, 'inventario.crear')
  const datos = parsear(esquemaArticulo, await readBody(event).catch(() => ({})))
  const { ip, userAgent } = datosConexion(event)

  try {
    const resultado = await withTransaction(async (client) => {
      const categoria = await client.query<Categoria>(
        'SELECT id, prefijo_folio FROM categorias WHERE id = $1 AND activo',
        [datos.categoria_id]
      )
      const cat = categoria.rows[0]
      if (!cat) fail(400, 'La categoría indicada no existe o está desactivada.')

      const area = await client.query('SELECT id FROM areas WHERE id = $1 AND activo', [datos.area_id])
      if (!area.rowCount) fail(400, 'El área indicada no existe o está desactivada.')

      const codigo = datos.codigo_inventario
        ?? await siguienteFolio(client, cat.prefijo_folio)
      const duplicado = await client.query('SELECT id FROM inventario WHERE codigo_inventario = $1', [codigo])
      if (duplicado.rowCount) fail(409, 'El código de inventario ya está registrado.')

      const esMantenimiento = datos.estado === 'mantenimiento'
      const articulo = await client.query<ArticuloCreado>(
        `INSERT INTO inventario
          (codigo_inventario, nombre_articulo, descripcion, categoria_id,
           area_id, ubicacion_id, proveedor_id, responsable_resguardo, tipo_control,
           marca, modelo, numero_serie, unidad_medida_id,
           cantidad_total, cantidad_disponible, cantidad_mantenimiento, estado,
           fecha_adquisicion, valor_adquisicion, imagen_url, origen_bien, origen_detalle,
           observaciones, creado_por)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
         RETURNING id, codigo_inventario`,
        [
          codigo,
          datos.nombre_articulo,
          datos.descripcion,
          datos.categoria_id,
          datos.area_id,
          datos.ubicacion_id ?? null,
          datos.proveedor_id ?? null,
          datos.responsable_resguardo,
          datos.tipo_control,
          datos.marca,
          datos.modelo,
          datos.numero_serie,
          datos.unidad_medida_id ?? null,
          datos.cantidad_total,
          esMantenimiento ? 0 : datos.cantidad_total,
          esMantenimiento ? datos.cantidad_total : 0,
          datos.estado,
          datos.fecha_adquisicion ?? null,
          datos.valor_adquisicion ?? null,
          datos.imagen_url,
          datos.origen_bien,
          datos.origen_detalle,
          datos.observaciones,
          usuario.id
        ]
      )
      const creado = articulo.rows[0]
      if (!creado) fail(500, 'No se pudo registrar el artículo.')

      if (datos.tipo_control === 'unidad') {
        const unidades = datos.unidades?.length
          ? datos.unidades
          : [{ codigo_individual: `${codigo}-01`, numero_serie: datos.numero_serie }]
        for (const unidad of unidades) {
          await client.query(
            `INSERT INTO inventario_unidades
              (inventario_id, codigo_individual, numero_serie, estado, ubicacion_actual)
             VALUES ($1, $2, $3, $4, $5)`,
            [
              creado.id,
              unidad.codigo_individual.toUpperCase(),
              unidad.numero_serie,
              esMantenimiento ? 'mantenimiento' : 'disponible',
              null
            ]
          )
        }
      }

      const folio = await siguienteFolio(client, 'MOV')
      await client.query(
        `INSERT INTO movimientos_inventario
          (folio, inventario_id, tipo_movimiento, cantidad, usuario_id, area_destino_id, motivo, observaciones, referencia_tipo, referencia_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          folio,
          creado.id,
          'entrada',
          datos.cantidad_total,
          usuario.id,
          datos.area_id,
          'Registro inicial de inventario',
          datos.observaciones,
          'inventario',
          String(creado.id)
        ]
      )

      await registrarAuditoria({
        client,
        usuarioId: usuario.id,
        accion: 'articulo_creado',
        modulo: 'inventario',
        entidad: 'inventario',
        entidadId: String(creado.id),
        descripcion: `Alta de artículo ${creado.codigo_inventario}.`,
        valoresNuevos: datos,
        ip,
        userAgent
      })

      return creado
    })
    return resultado
  } catch (error) {
    throw traducirErrorDb(error)
  }
})
