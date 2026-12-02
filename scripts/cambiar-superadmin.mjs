import pg from 'pg'
import { loadEnv, required } from './lib/env.mjs'
import { hashPassword } from '../server/utils/password.mjs'
import { escribirEnv } from './lib/configuracion.mjs'

loadEnv()

const nueva = process.argv[2]
if (!nueva || nueva.length < 10) {
  throw new Error('Indica la nueva contraseña (mínimo 10 caracteres): npm run superadmin:password -- "NuevaClaveSegura"')
}

const connectionString = required('DATABASE_URL')
const hash = await hashPassword(nueva)

const { Client } = pg
const cliente = new Client({ connectionString })
await cliente.connect()
try {
  const resultado = await cliente.query(
    `UPDATE usuarios
        SET password_hash = $1,
            debe_cambiar_password = false,
            intentos_fallidos = 0,
            bloqueado_hasta = NULL,
            password_actualizado_en = now(),
            actualizado_en = now()
      WHERE nombre_usuario = 'superadmin'
      RETURNING id, nombre_usuario`,
    [hash]
  )

  if (resultado.rowCount === 0) {
    throw new Error('No existe el usuario superadmin. Ejecuta primero la instalación.')
  }

  const ruta = escribirEnv({ SUPERADMIN_PASSWORD: nueva })
  console.log('[+] Contraseña de superadmin actualizada.')
  console.log(`    Usuario: ${resultado.rows[0].nombre_usuario}`)
  console.log(`    .env:    ${ruta}`)
  console.log('    El sistema ya no pedirá cambiarla en el siguiente ingreso.')
} finally {
  await cliente.end()
}
