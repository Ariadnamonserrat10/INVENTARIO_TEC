import { requireUser } from '../../utils/auth'
import { useDb } from '../../utils/db'

/** Guarda si el usuario ya vio la guía. No expone datos de otros usuarios. */
export default defineEventHandler(async (event) => {
  const usuario = await requireUser(event)
  const cuerpo = await readBody<{ visto?: boolean } | null>(event)
  const visto = typeof cuerpo?.visto === 'boolean' ? cuerpo.visto : true

  await useDb().query(
    'UPDATE usuarios SET tutorial_visto = $1, actualizado_en = now() WHERE id = $2',
    [visto, usuario.id]
  )

  return { ok: true, tutorial_visto: visto }
})
