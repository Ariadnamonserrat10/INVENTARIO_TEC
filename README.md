# INVENTARIO_TEC — SIGAI

Proyecto funcional de gestión de inventario, apartados, préstamos, devoluciones e incidencias para una institución educativa.

- Plan técnico completo: [`docs/00-plan-maestro.md`](docs/00-plan-maestro.md)
- API implementada: [`docs/01-api.md`](docs/01-api.md)

## Estado actual

**Sistema completo.** Incluye:

- PostgreSQL con migraciones versionadas y validación de checksum.
- Roles, permisos granulares y auditoría inmutable (triggers de BD).
- Login con hash `scrypt`, sesiones opacas revocables, bloqueo por intentos y registro de accesos.
- Cambio obligatorio de contraseña en el primer ingreso.
- Inventario, apartados, préstamos, devoluciones, incidencias, informes y configuración.
- Interfaz responsive, documentos imprimibles y permisos aplicados también en el servidor.

## Requisitos

- Node.js 22+
- PostgreSQL 14+ (en este equipo hay PostgreSQL 18 en ejecución)

## Configuración

1. Copia `.env.example` a `.env` y completa:

```dotenv
DATABASE_URL=postgresql://sigai:TU_PASSWORD@127.0.0.1:5432/sigai
PGADMIN_URL=postgresql://postgres:TU_PASSWORD_POSTGRES@127.0.0.1:5432/postgres
SIGAI_DB_PASSWORD=TU_PASSWORD
SUPERADMIN_PASSWORD=CONTRASEÑA_SEGURA_DE_10_MAS_CARACTERES
```

2. Crear rol y base de datos (solo la primera vez):

```powershell
npm install
npm run setup:db
```

3. Aplicar migraciones y cargar roles/permisos/usuario inicial:

```powershell
npm run migrate
npm run seed
```

4. Iniciar:

```powershell
npm run dev
```

Acceso inicial: usuario `superadmin`, contraseña la de `SUPERADMIN_PASSWORD`. El sistema obliga a cambiarla en el primer ingreso.

## Instalación limpia y red

Para preparar una base lista para entregar (sin inventario, movimientos, apartados, préstamos, incidencias, catálogos ni auditoría, pero con roles, permisos, configuración, términos y `superadmin`):

```powershell
npm run instalar
npm run build
npm run iniciar
```

`instalar` genera o conserva credenciales, crea la base, aplica migraciones, siembra los datos base y ejecuta la limpieza. `iniciar` elige un puerto libre, fija `NITRO_HOST=0.0.0.0` e imprime las URLs locales y de red. La IP de la red nunca se guarda en `.env`: el navegador siempre llama a `/api` de forma relativa y la base se conecta por `127.0.0.1`.

Si ya existe una instalación y sólo se quiere dejar limpia la base:

```powershell
npm run limpiar:bd
```

## Verificación

```powershell
npm run check
```

Comprueba tipos y ejecuta pruebas unitarias de hashing, tokens y normalización.

## Seguridad

- Ninguna contraseña en texto plano; hash `scrypt` con salt por usuario.
- Cookies `httpOnly`, `sameSite=lax` y `secure` en producción; solo `sha256(token)` en BD.
- Permisos verificados en servidor, no solo en la interfaz.
- Auditoría y movimientos protegidos contra `UPDATE`/`DELETE`.
- Consultas parametrizadas y traducción segura de errores de BD.

## Orden de desarrollo

Etapa 1 → Inventario → Apartados → Préstamos → Devoluciones → Incidencias → Dashboard y reportes → Auditoría y pruebas (completado).
