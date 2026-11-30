# SIGAI — Plan maestro técnico

Sistema Integral de Gestión de Activos Institucionales.
Directorio de trabajo: `C:\Users\osita\OneDrive\Escritorio\SIGAT`.

Estado: **Etapa 1 en implementación**. Los apartados de este documento son el contrato técnico del proyecto; el código se implementa por etapas y cada etapa se verifica antes de continuar.

---

## 1. Arquitectura propuesta

| Capa | Tecnología | Responsabilidad |
|---|---|---|
| Cliente | Nuxt 4 + Vue 3 (SSR desactivado para el panel, `ssr: false`) | Interfaz, formularios, tablas, filtros |
| Render | Tailwind CSS v4 + CSS propio con design tokens | Sistema visual editorial |
| API | Nitro / server routes (`server/api/**`) | Endpoints REST, validación, autorización |
| Servicios | `server/utils/**` | DB, sesiones, permisos, auditoría, folios, reglas de negocio |
| Datos | PostgreSQL 18 | Persistencia, integridad, transacciones, auditoría |
| Migraciones | SQL versionado + runner en Node (`pg`) | DDL reproducible |
| Validación | Zod (servidor) + validación ligera en cliente | Esquemas compartidos por módulo |
| Auth | Sesión opaca en cookie httpOnly + hash SHA-256 del token en BD | Login, expiración, bloqueo por intentos |
| Hash de password | `crypto.scrypt` (salt aleatorio por usuario, `timingSafeEqual`) | Ninguna contraseña en texto plano |
| PDF / Excel / CSV | `pdfkit`, `exceljs`, serializador CSV propio | Reportes y comprobantes (etapa 7) |
| Pruebas | Vitest + integración contra BD de prueba | Reglas críticas y permisos |

Decisiones justificadas:

- **Sesiones opacas en BD, no JWT**: permite revocar de inmediato, auditar cierre de sesión y expirar del lado servidor. El token viaja solo en cookie `httpOnly`; en BD se guarda `sha256(token)`, nunca el token.
- **`scrypt` nativo de Node**: evita dependencias nativas que fallan en Windows y cumple el requisito de hash seguro con salt por usuario.
- **SQL explícito con `pg`**: consultas parametrizadas (`$1`, `$2`, …), sin ORM que oculte transacciones ni restricciones. Las reglas críticas viven en funciones/transacciones del servidor.
- **Aislamiento por esquema**: la app usa un rol con permisos sobre el esquema `public` de la BD `sigai`; la auditoría y los movimientos tienen triggers que impiden `UPDATE`/`DELETE` (solo corrección mediante contrarresto auditado).
- **`ssr: false`**: simplify el manejo de cookies y evita duplicar estado auth entre servidor y cliente; la API corre en Nitro de todos modos.

---

## 2. Estructura de carpetas

```text
SIGAT/
├── app/
│   ├── assets/css/main.css
│   ├── components/
│   │   ├── layout/AppSidebar.vue, AppHeader.vue
│   │   └── ui/AppButton.vue, AppInput.vue, StatBlock.vue, AlertBanner.vue, ConfirmDialog.vue
│   ├── composables/useApi.ts, useAuth.ts, useNorm.ts
│   ├── layouts/default.vue, auth.vue
│   ├── middleware/auth.global.ts
│   ├── pages/
│   │   ├── index.vue              Dashboard
│   │   ├── login.vue
│   │   ├── acceso-denegado.vue
│   │   ├── inventario/            (etapa 2)
│   │   ├── apartados/             (etapa 3)
│   │   ├── prestamos/             (etapa 4)
│   │   ├── devoluciones/          (etapa 5)
│   │   ├── incidencias/           (etapa 6)
│   │   ├── reportes/              (etapa 7)
│   │   ├── auditoria/             (etapa 8)
│   │   └── configuracion/         (etapa 1/8)
│   ├── plugins/                   (fetcher autenticado)
│   └── app.vue
├── server/
│   ├── api/
│   │   ├── auth/login.post.ts, logout.post.ts, me.get.ts
│   │   ├── dashboard/resumen.get.ts
│   │   └── ... (por módulo)
│   ├── middleware/auth.global.ts
│   ├── utils/
│   │   ├── db.ts, auth.ts, permissions.ts, audit.ts
│   │   ├── errores.ts, validacion.ts, folios.ts, reglas.ts
│   │   └── normalizacion.ts
│   └── db/migrations/NNN_*.sql
├── scripts/migrate.mjs, seed.mjs
├── tests/unit/**, tests/integration/**
├── docs/00-plan-maestro.md, docs/01-api.md, docs/02-er.md
├── .env.example
├── nuxt.config.ts
├── package.json
└── README.md
```

Regla de dependencias: los componentes **nunca** ejecutan SQL ni deciden permisos. Toda operación crítica pasa por `server/utils` y se valida de nuevo en servidor.

---

## 3. Diagrama entidad-relación

```mermaid
erDiagram
    roles ||--o{ usuarios : "rol_id"
    roles ||--o{ rol_permisos : "rol_id"
    permisos ||--o{ rol_permisos : "permiso_id"
    usuarios ||--o{ sesiones : "usuario_id"
    usuarios ||--o{ auditoria : "usuario_id"
    usuarios ||--o{ movimientos_inventario : "usuario_id"
    usuarios ||--o{ prestamos : "autoriza / entrega"

    categorias ||--o{ subcategorias : "categoria_id"
    categorias ||--o{ inventario : "categoria_id"
    subcategorias ||--o{ inventario : "subcategoria_id"
    areas ||--o{ inventario : "area_id"
    areas ||--o{ ubicaciones : "area_id"
    areas ||--o{ prestamos : "area_id"
    ubicaciones ||--o{ inventario : "ubicacion_id"
    proveedores ||--o{ inventario : "proveedor_id"

    inventario ||--o{ inventario_unidades : "inventario_id"
    inventario ||--o{ movimientos_inventario : "inventario_id"
    inventario ||--o{ apartados : "inventario_id"
    inventario ||--o{ prestamo_detalles : "inventario_id"
    inventario ||--o{ incidencias : "inventario_id"

    apartados ||--o| prestamos : "apartado_id"
    prestamos ||--o{ prestamo_detalles : "prestamo_id"
    prestamos ||--o{ devoluciones : "prestamo_id"
    prestamos ||--o{ aceptaciones_terminos : "prestamo_id"
    prestamos ||--o{ incidencias : "prestamo_id"
    terminos_condiciones ||--o{ aceptaciones_terminos : "termino_id"
    devoluciones ||--o{ devolucion_detalles : "devolucion_id"
    prestamo_detalles ||--o{ devolucion_detalles : "detalle_id"
    incidencias ||--o{ incidencia_resoluciones : "incidencia_id"
```

Detalle Cardinalidad clave: un préstamo tiene muchos detalles (artículos), cada detalle puede tener varias devoluciones parciales; el total devuelto se deriva de `devolucion_detalles` y se compara contra `cantidad_prestada` para cerrar. Las unidades individualizadas se bloquean con `SELECT ... FOR UPDATE SKIP LOCKED` sobre `inventario_unidades` para impedir doble préstamo concurrente.

---

## 4. Diseño de base de datos PostgreSQL

Convenciones: `snake_case`, sin acentos, singular para entidades, `timestamptz`, `bigint`/`bigserial` para IDs, `text` con `CHECK` para estados, `jsonb` solo para auditoría/configuración. `eliminado_en` para soft delete donde aplica.

### Etapa 1 (se implementa ahora)

| Tabla | Campos principales | Restricciones |
|---|---|---|
| `roles` | id, codigo, nombre, descripcion, activo, creado_en | `codigo` y `nombre` ÚNICOS |
| `permisos` | id, codigo, nombre, modulo, descripcion | `codigo` ÚNICO |
| `rol_permisos` | rol_id, permiso_id | PK compuesta, FKs CASCADE |
| `usuarios` | id, nombre, apellidos, nombre_usuario, correo, password_hash, password_actualizado_en, rol_id, activo, debe_cambiar_password, ultimo_acceso, intentos_fallidos, bloqueado_hasta, creado_en, actualizado_en, eliminado_en | índices únicos parciales sobre `lower(nombre_usuario)` y `lower(correo)` donde `eliminado_en IS NULL` |
| `sesiones` | id uuid, usuario_id, token_hash, creado_en, expira_en, ultima_actividad_en, cerrada_en, ip, user_agent | `token_hash` ÚNICO, FK usuario |
| `auditoria` | id, usuario_id, accion, modulo, entidad, entidad_id, descripcion, valores_anteriores jsonb, valores_nuevos jsonb, ip, user_agent, creado_en | trigger `prevent_update_delete` |
| `configuracion_institucion` | clave, valor jsonb, actualizado_por, actualizado_en | PK `clave` |

### Etapas 2–8 (diseñadas, se migran con su etapa)

- `categorias`, `subcategorias`, `areas`, `ubicaciones`, `proveedores`, `unidades_medida`.
- `inventario`: cantidades total/disponible/apartada/prestada/dañada/extraviada/en_mantenimiento/baja, `tipo_control` (`unidad` | `existencia`), `estado`, código configurable; `CHECK` de cantidades ≥ 0 y `disponible = total - apartada - prestada - danada - extraviada - mantenimiento - baja` mediante trigger.
- `inventario_unidades`: código_individual y número_serie únicos, estado, ubicación_actual; restricción de préstamo activo único por unidad.
- `movimientos_inventario`: folio, tipo_movimiento, cantidad, usuario_id, area_origen_id, area_destino_id, motivo, observaciones, referencia; inmutable por trigger.
- `folios`: prefijo, año, consecutivo; PK (prefijo, año); `SELECT ... FOR UPDATE` para consecutivos sin duplicados.
- `solicitantes`: tipo (`estudiante` | `personal` | `externo`), nombre, telefono, numero_control, carrera, semestre, area_id, institucion; validación condicional en API.
- `apartados`: folio, inventario_id, cantidad, solicitante_id, area_id, fechas, estado, autorizado_por; transición de estados controlada.
- `prestamos`: folio, apartado_id, solicitante_id, area_id, motivo, actividad, fecha_limite, estado, autorizado_por, entregado_por, fecha_autorizacion, fecha_entrega, cerrado_por; `prestamo_detalles` por artículo.
- `terminos_condiciones`: version, contenido, activo, creado_por; `aceptaciones_terminos` inmutable (prestamo_id, termino_id, forma_aceptacion, identidad_solicitante, fecha).
- `devoluciones` + `devolucion_detalles`: cantidad, condicion, responsable, evidencias; cierre prohibido con pendientes.
- `incidencias` + `incidencia_resoluciones`: tipo, cantidad, estado, resolucion, responsable; nunca borra el artículo.
- `reportes` no almacena datos: consultas sobre tablas + exportación.

---

## 5. Roles y permisos

Permisos granulares (código `modulo.accion`), verificados siempre en servidor:

- `inventario.ver|crear|editar|movimientos|bajas`
- `apartados.ver|crear|autorizar|cancelar`
- `prestamos.ver|solicitar|autorizar|entregar|cerrar`
- `devoluciones.ver|registrar`
- `incidencias.ver|registrar|resolver`
- `reportes.ver|exportar`
- `auditoria.ver`
- `configuracion.ver|editar`
- `usuarios.ver|crear|editar`
- `roles.ver|editar`
- `terminos.editar`

| Permiso | Superadministrador | Administrador | Consulta |
|---|---|---|---|
| Todos los anteriores | Sí | No | No |
| `inventario.ver`, `apartados.ver`, `prestamos.ver`, `devoluciones.ver`, `incidencias.ver`, `reportes.ver` | Sí | Sí | Sí |
| `inventario.crear|editar|movimientos`, `reportes.exportar`, `configuracion.ver` | Sí | Configurable (default: crear/editar sí, movimientos no) | No |
| `prestamos.autorizar|entregar`, `apartados.autorizar` | Sí | **No** por defecto (requiere otorgamiento explícito) | No |
| `auditoria.ver`, `configuracion.editar`, `usuarios.*`, `roles.*`, `terminos.editar`, `inventario.bajas` | Sí | No | No |

El frontend oculta controles según permisos, pero la API vuelve a verificar con `requirePermission`.

---

## 6. Flujos de apartado, préstamo y devolución

**Apartado**: `solicitado → pendiente_autorizacion → autorizado → apartado → entregado_prestamo | cancelado | vencido`.
- Crear: valida `cantidad ≤ disponible`, descuenta `cantidad_apartada`, suma movimiento `apartado`, genera folio `APA-YYYY-####`, auditoría.
- Cancelar: liberar unidades, movimiento `liberacion_apartado`, auditar. Nunca borrar.
- Convertir a préstamo: requiere `prestamos.autorizar` y `prestamos.entregar`; crea préstamo con `apartado_id`, mueve apartadas → prestadas.

**Préstamo**: `solicitado → pendiente_autorizacion → autorizado → entregado → en_prestamo → (proximo_vencer) → vencido | devuelto_parcialmente | devuelto | cancelado | con_incidencia`.
- Solicitante adaptado por tipo (estudiante: número de control y carrera obligatorios; personal/externo: no los pide).
- Aceptación de términos versionada antes de autorizar; registro inmutable.
- Entrega: transacción con `movimientos_inventario`, actualización de cantidades, registro de autoriza/entrega/recibe, folio `PRE-YYYY-####`.
- Concurrencia: `SELECT ... FOR UPDATE` sobre `inventario` (y unidades si aplica) dentro de la transacción.

**Devolución**: registrar por detalle → `condicion` (bueno/desgaste/dañado/incompleto/extraviado/revisión) → sumar `cantidad_devuelta`, restar prestada, sumar disponible (o dañada/extraviada), movimiento `devolucion`, folio `DEV-YYYY-####`. Cerrar solo si `pendiente = 0` o resolución administrativa autorizada (daño/extravío/baja). Devolución parcial conserva pendiente.

---

## 7. Reglas de negocio (implementadas en servidor/BD)

1. Sin préstamo de artículos no disponibles.
2. `cantidad ≤ disponible` en apartados y préstamos.
3. Apartado descuenta disponibilidad; cancelación la libera.
4. Préstamo exige solicitante, motivo y fecha límite.
5. Sin entrega sin movimiento de inventario (misma transacción).
6. Devolución actualiza existencias y conserva historial.
7. Parcial conserva pendiente; cierre restringido.
8. Daño/extravío no elimina el artículo; cambia condición.
9. Movimientos y auditoría inmutables por trigger.
10. Bloqueo pessimistico evita doble préstamo concurrente.
11. Unidad individualizada: máximo un préstamo activo.
12. Artículo dado de baja no se presta.
13. Préstamos históricos no se eliminan (soft delete solo si aplica).
14. Operaciones críticas requieren permiso explícito.
15. Todo cambio importante genera auditoría con valores anterior/nuevo.
16. Permisos validados en servidor.
17. Folios únicos por `(prefijo, año)` con bloqueo de fila.
18. Aceptación de términos inmutable y versionada.
19. Contraseñas hash; sesiones revocables; bloqueo por intentos.
20. Errores de BD traducidos a mensajes seguros (sin SQL ni stack en producción).

---

## 8. Diseño visual del sistema

**Tokens** (`app/assets/css/main.css`):

- Fondo `#EDEAE3` (beige grisáceo), superficie `#F7F5F0` (blanco cálido), texto `#1A1A18` (carbón), secundario `#6F6B63` (taupe), línea `#C9C4B8`.
- Acento institucional configurable: `#173A5E` (azul profundo) por defecto; se sobreescribe desde `configuracion_institucion`.
- Sin degradados, sin sombras decorativas, radios de 0–2 px, bordes de 1 px y reglas tipográficas fuertes.

**Tipografía**: títulos condensados en mayúsculas (`Arial Narrow`/`Barlow Condensed` fallback, tracking negativo), datos en sans serif moderna (`Inter`/`system-ui`), números grandes para estadísticas.

**Layout**: sidebar fija de 248 px con navegación por módulos y badge de alertas; header con institution name, búsqueda global y usuario; dashboard en grid de 12 columnas con bloques editoriales; tablas con cabeceras en mayúsculas y filas densas; panel lateral de detalle; formularios por secciones; modales solo para confirmaciones críticas.

**Responsive**: sidebar colapsable < 1024 px, tablas con scroll horizontal y tarjetas < 720 px, objetivos táctiles mínimos de 44 px.

**Estados**: skeleton al cargar, empty states con acción concreta, alertas por color (verde vigente, amarillo próximo, rojo vencido, azul devuelto, naranja incidencia), notificaciones tipo toast y confirmación antes de operaciones críticas.

---

## Orden de ejecución

Etapa 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8. Cada etapa termina con: migración aplicada, endpoint verificado, prueba automatizada de la regla crítica y `npm run check`.
