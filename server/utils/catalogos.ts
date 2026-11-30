import { z } from 'zod'
import { useDb } from './db'
import { fail } from './errores'

export type EntidadCatalogo = 'categorias' | 'areas' | 'ubicaciones' | 'unidades_medida' | 'proveedores'

const texto = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => v || null)
const requerido = (max: number, min = 2) => z.string().trim().min(min).max(max)

const esquemas = {
  categorias: z.object({
    codigo: requerido(30).transform((v) => v.toUpperCase()),
    nombre: requerido(120),
    descripcion: texto(500),
    prefijo_folio: z.string().trim().regex(/^[A-Z]{2,8}$/).default('INV').transform((v) => v.toUpperCase())
  }),
  areas: z.object({
    codigo: requerido(30).transform((v) => v.toUpperCase()),
    nombre: requerido(120),
    descripcion: texto(500)
  }),
  ubicaciones: z.object({
    area_id: z.coerce.number().int().positive().nullable().optional(),
    edificio: texto(120),
    oficina: texto(120),
    almacen: texto(120),
    salon: texto(120),
    ubicacion_especifica: texto(200),
    descripcion: texto(500)
  }),
  unidades_medida: z.object({
    codigo: requerido(20, 1).transform((v) => v.toUpperCase()),
    nombre: requerido(80)
  }),
  proveedores: z.object({
    nombre: requerido(160),
    rfc: texto(30),
    telefono: texto(40),
    correo: z.string().trim().email().nullable().optional().transform((v) => v || null),
    direccion: texto(300)
  })
}

export function esquemaPara(entidad: EntidadCatalogo) {
  const esquema = esquemas[entidad]
  return esquema
}

export function esquemaActualizacion(entidad: EntidadCatalogo) {
  return esquemas[entidad].partial().extend({ activo: z.boolean().optional() })
}

export async function listarCatalogos() {
  const db = useDb()
  const [categorias, areas, ubicaciones, unidades, proveedores] = await Promise.all([
    db.query('SELECT * FROM categorias ORDER BY nombre'),
    db.query('SELECT * FROM areas ORDER BY nombre'),
    db.query('SELECT * FROM ubicaciones ORDER BY id DESC'),
    db.query('SELECT * FROM unidades_medida ORDER BY nombre'),
    db.query('SELECT * FROM proveedores ORDER BY nombre')
  ])
  return {
    categorias: categorias.rows,
    areas: areas.rows,
    ubicaciones: ubicaciones.rows,
    unidades_medida: unidades.rows,
    proveedores: proveedores.rows
  }
}

export async function crearCatalogo(entidad: EntidadCatalogo, datos: Record<string, unknown>) {
  const db = useDb()
  switch (entidad) {
    case 'categorias': {
      const d = esquemas.categorias.parse(datos)
      const { rows } = await db.query(
        `INSERT INTO categorias (codigo, nombre, descripcion, prefijo_folio)
         VALUES ($1, $2, $3, $4) RETURNING id, nombre`,
        [d.codigo, d.nombre, d.descripcion, d.prefijo_folio]
      )
      return rows[0]
    }
    case 'areas': {
      const d = esquemas.areas.parse(datos)
      const { rows } = await db.query(
        'INSERT INTO areas (codigo, nombre, descripcion) VALUES ($1, $2, $3) RETURNING id, nombre',
        [d.codigo, d.nombre, d.descripcion]
      )
      return rows[0]
    }
    case 'ubicaciones': {
      const d = esquemas.ubicaciones.parse(datos)
      const { rows } = await db.query(
        `INSERT INTO ubicaciones
          (area_id, edificio, oficina, almacen, salon, ubicacion_especifica, descripcion)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, id AS ubicacion_id`,
        [d.area_id ?? null, d.edificio, d.oficina, d.almacen, d.salon, d.ubicacion_especifica, d.descripcion]
      )
      return rows[0]
    }
    case 'unidades_medida': {
      const d = esquemas.unidades_medida.parse(datos)
      const { rows } = await db.query(
        'INSERT INTO unidades_medida (codigo, nombre) VALUES ($1, $2) RETURNING id, nombre',
        [d.codigo, d.nombre]
      )
      return rows[0]
    }
    case 'proveedores': {
      const d = esquemas.proveedores.parse(datos)
      const { rows } = await db.query(
        `INSERT INTO proveedores (nombre, rfc, telefono, correo, direccion)
         VALUES ($1, $2, $3, $4, $5) RETURNING id, nombre`,
        [d.nombre, d.rfc, d.telefono, d.correo, d.direccion]
      )
      return rows[0]
    }
  }
}

const COLUMNAS: Record<EntidadCatalogo, string[]> = {
  categorias: ['codigo', 'nombre', 'descripcion', 'prefijo_folio', 'activo'],
  areas: ['codigo', 'nombre', 'descripcion', 'activo'],
  ubicaciones: ['area_id', 'edificio', 'oficina', 'almacen', 'salon', 'ubicacion_especifica', 'descripcion', 'activo'],
  unidades_medida: ['codigo', 'nombre', 'activo'],
  proveedores: ['nombre', 'rfc', 'telefono', 'correo', 'direccion', 'activo']
}

export async function actualizarCatalogo(entidad: EntidadCatalogo, id: number, datos: Record<string, unknown>) {
  const permitidas = COLUMNAS[entidad]
  const parseados = esquemaActualizacion(entidad).parse(datos) as Record<string, unknown>
  const entradas = Object.entries(parseados).filter(([clave, valor]) => permitidas.includes(clave) && valor !== undefined)
  if (!entradas.length) fail(400, 'No se indicaron cambios.')
  const valores = entradas.map(([, valor]) => valor)
  const sets = entradas.map(([clave], i) => `${clave} = $${i + 1}`).join(', ')
  const db = useDb()
  const { rows } = await db.query(
    `UPDATE ${entidad} SET ${sets}${entidad === 'categorias' || entidad === 'areas' || entidad === 'ubicaciones' ? ', actualizado_en = now()' : ''}
      WHERE id = $${entradas.length + 1} RETURNING id, nombre`,
    [...valores, id]
  )
  if (!rows[0]) fail(404, 'El registro de catálogo no existe.')
  return rows[0]
}
