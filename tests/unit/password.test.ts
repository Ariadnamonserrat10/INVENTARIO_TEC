import { describe, expect, it } from 'vitest'
import { hashPassword, hashToken, randomToken, verifyPassword } from '../../server/utils/password.mjs'

describe('seguridad de contraseñas', () => {
  it('genera hashes distintos para la misma contraseña', async () => {
    const a = await hashPassword('ContraseñaSegura123')
    const b = await hashPassword('ContraseñaSegura123')
    expect(a).not.toBe(b)
    expect(a.startsWith('scrypt$N=16384$r=8$p=1$')).toBe(true)
  })

  it('verifica la contraseña correcta y rechaza una incorrecta', async () => {
    const hash = await hashPassword('ContraseñaSegura123')
    expect(await verifyPassword('ContraseñaSegura123', hash)).toBe(true)
    expect(await verifyPassword('ContraseñaSegura124', hash)).toBe(false)
  })

  it('rechaza formatos inválidos sin lanzar excepciones', async () => {
    expect(await verifyPassword('x', 'no-es-un-hash')).toBe(false)
    expect(await verifyPassword('x', '')).toBe(false)
  })

  it('exige al menos 10 caracteres', async () => {
    await expect(hashPassword('corta')).rejects.toThrow()
  })

  it('el token se persiste solo como SHA-256', () => {
    const token = randomToken()
    expect(token).toHaveLength(43)
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/)
    expect(hashToken(token)).not.toContain(token)
  })
})
