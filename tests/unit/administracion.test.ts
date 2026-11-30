import { describe, expect, it } from 'vitest'
import {
  esquemaFiltrosAuditoria,
  esquemaCrearUsuario,
  esquemaEditarUsuario,
  esquemaPermisosRol,
  esquemaConfiguracion,
  esquemaCrearTermino,
  CLAVES_CONFIGURACION
} from '../../server/utils/esquemasAdministracion'

describe('filtros de auditoría', () => {
  it('aplica paginación y fechas por defecto', () => {
    const filtros = esquemaFiltrosAuditoria.parse({})
    expect(filtros.pagina).toBe(1)
    expect(filtros.limite).toBe(20)
    expect(filtros.q).toBe('')
    expect(esquemaFiltrosAuditoria.safeParse({ desde: '29/11/2026' }).success).toBe(false)
  })

  it('convierte identificadores y limita el paginado', () => {
    const filtros = esquemaFiltrosAuditoria.parse({ usuario_id: '7', pagina: '3', limite: '50' })
    expect(filtros.usuario_id).toBe(7)
    expect(filtros.pagina).toBe(3)
    expect(filtros.limite).toBe(50)
    expect(esquemaFiltrosAuditoria.safeParse({ limite: '500' }).success).toBe(false)
  })
})

describe('administración de cuentas', () => {
  const base = {
    nombre: 'Ana', apellidos: 'Pérez', nombre_usuario: 'ana.perez',
    correo: 'ana@sigai.local', rol_id: 3, password: 'Temporal.2026!'
  }

  it('valida la creación y aplica valores seguros por defecto', () => {
    const datos = esquemaCrearUsuario.parse(base)
    expect(datos.activo).toBe(true)
    expect(datos.debe_cambiar_password).toBe(true)
    expect(esquemaCrearUsuario.safeParse({ ...base, nombre_usuario: 'ana peres' }).success).toBe(false)
    expect(esquemaCrearUsuario.safeParse({ ...base, password: 'corta' }).success).toBe(false)
  })

  it('exige al menos un cambio al editar', () => {
    expect(esquemaEditarUsuario.safeParse({}).success).toBe(false)
    const datos = esquemaEditarUsuario.parse({ desbloquear: true })
    expect(datos.desbloquear).toBe(true)
    expect(esquemaEditarUsuario.safeParse({ nueva_password: 'corta' }).success).toBe(false)
  })

  it('rechaza permisos duplicados o con formato inválido', () => {
    expect(esquemaPermisosRol.parse({ permisos: ['inventario.ver'] }).permisos).toHaveLength(1)
    expect(esquemaPermisosRol.safeParse({ permisos: ['inventario.ver', 'inventario.ver'] }).success).toBe(false)
    expect(esquemaPermisosRol.safeParse({ permisos: ['INVENTARIO.VER'] }).success).toBe(false)
  })
})

describe('configuración institucional', () => {
  it('acepta claves conocidas y valida rangos', () => {
    const datos = esquemaConfiguracion.parse({ nombre_institucion: 'Escuela Normal', horas_sesion: '8' })
    expect(datos.nombre_institucion).toBe('Escuela Normal')
    expect(datos.horas_sesion).toBe(8)
    expect(esquemaConfiguracion.safeParse({ desconocida: 1 }).success).toBe(false)
    expect(esquemaConfiguracion.safeParse({ color_acento: 'rojo' }).success).toBe(false)
    expect(esquemaConfiguracion.safeParse({ horas_sesion: 99 }).success).toBe(false)
    expect(CLAVES_CONFIGURACION).toContain('minutos_bloqueo_login')
  })

  it('exige contenido suficiente para nuevas versiones de términos', () => {
    const datos = esquemaCrearTermino.parse({ contenido: 'Compromiso de cuidado y devolución oportuna de los bienes.' })
    expect(datos.activar).toBe(false)
    expect(esquemaCrearTermino.safeParse({ contenido: 'muy corto' }).success).toBe(false)
  })
})
