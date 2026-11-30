import type { Pool, PoolClient } from 'pg'
import { useDb } from './db'

export interface AuditoriaEntrada {
  usuarioId?: number | null
  accion: string
  modulo: string
  entidad?: string | null
  entidadId?: string | null
  descripcion: string
  valoresAnteriores?: unknown
  valoresNuevos?: unknown
  ip?: string | null
  userAgent?: string | null
  client?: PoolClient | Pool
}

/** La auditoría es append-only: el trigger de BD bloquea UPDATE y DELETE. */
export async function registrarAuditoria(entrada: AuditoriaEntrada): Promise<void> {
  const conexion = entrada.client ?? useDb()
  await conexion.query(
    `INSERT INTO auditoria
      (usuario_id, accion, modulo, entidad, entidad_id, descripcion,
       valores_anteriores, valores_nuevos, ip, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, $10)`,
    [
      entrada.usuarioId ?? null,
      entrada.accion,
      entrada.modulo,
      entrada.entidad ?? null,
      entrada.entidadId ?? null,
      entrada.descripcion,
      entrada.valoresAnteriores == null ? null : JSON.stringify(entrada.valoresAnteriores),
      entrada.valoresNuevos == null ? null : JSON.stringify(entrada.valoresNuevos),
      entrada.ip ?? null,
      entrada.userAgent ?? null
    ]
  )
}
