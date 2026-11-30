# API REST — Etapa 1

Base: `/api`. Todas las rutas usan cookies `httpOnly` (`credentials: include`). Las respuestas de error tienen `statusMessage` seguro; nunca incluyen SQL ni trazas.

| Método | Ruta | Permiso | Descripción |
|---|---|---|---|
| POST | `/auth/login` | público | Valida credenciales, aplica bloqueo temporal, crea sesión y registra auditoría |
| GET | `/auth/me` | sesión | Devuelve usuario, permisos y configuración pública |
| POST | `/auth/logout` | sesión | Cierra la sesión en BD, registra auditoría y limpia cookie |
| POST | `/auth/cambiar-password` | sesión | Cambia hash, cierra todas las sesiones y audita |
| GET | `/dashboard/resumen` | sesión | Estado real de la etapa 1; indicadores de inventario marcados como pendientes |

## Contratos

### POST `/auth/login`

```json
{ "nombre_usuario": "superadmin", "password": "contraseña" }
```

Respuesta 200:

```json
{
  "usuario": { "id": 1, "nombre": "Super", "apellidos": "Administrador", "rol_codigo": "superadministrador", "debe_cambiar_password": true },
  "permisos": ["inventario.ver", "..."],
  "configuracion": { "nombre_institucion": "", "color_acento": "#173A5E" }
}
```

Errores: `400` validación, `401` credenciales incorrectas, `423` cuenta bloqueada, `500` fallo de servidor.

### POST `/auth/cambiar-password`

```json
{ "password_actual": "...", "nueva_password": "..." }
```

Requiere al menos 10 caracteres, letras y números. Respuesta: `{ "ok": true, "requiere_reingreso": true }`.

## Etapas siguientes

Los endpoints de inventario, apartados, préstamos, devoluciones, incidencias, reportes y auditoría se documentarán aquí al implementarse, con sus códigos de permiso y reglas transaccionales.
