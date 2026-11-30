import { Pool, type PoolClient } from 'pg'

let pool: Pool | null = null

export function useDb(): Pool {
  if (!pool) {
    const connectionString = useRuntimeConfig().databaseUrl
    if (!connectionString) {
      throw createError({
        statusCode: 500,
        statusMessage: 'DATABASE_URL no está configurada en el servidor.'
      })
    }
    pool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000
    })
    pool.on('error', () => {
      // No se registran detalles de conexión para evitar exponer datos sensibles.
    })
  }
  return pool
}

/** Transacción con rollback automático; todas las operaciones críticas la usan. */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await useDb().connect()
  try {
    await client.query('BEGIN')
    const resultado = await fn(client)
    await client.query('COMMIT')
    return resultado
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}
