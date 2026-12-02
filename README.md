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

Para definirla directamente, sin entrar al sistema (también actualiza `.env`):

```powershell
npm run superadmin:password -- "NuevaClaveSegura"
```

En el paquete instalado equivale a `CAMBIAR-CLAVE.cmd`.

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

## Exportar la base de datos

```powershell
npm run exportar:bd
```

Genera en `respaldos/` una copia binaria `sigai-FECHA.dump` (para `pg_restore`) y un volcado legible `sigai-FECHA.sql` (para `psql`). Detecta `pg_dump` en el PATH o en la instalación de PostgreSQL; si está en otra ruta, define `PG_DUMP` con la ruta completa.

Para restaurar un `.dump` (por ejemplo, en la máquina maestra nueva):

```powershell
npm run restaurar:bd -- "respaldos/sigai-FECHA.dump"
```

Sin ruta usa el `.dump` más reciente de `respaldos/`. Pide escribir `RESTAURAR`, cierra las conexiones abiertas y reemplaza el contenido de la base. En el paquete instalado equivale a `RESTAURAR-BD.cmd`.

## Trasladar el sistema a otra máquina maestra

```powershell
npm run exportar:bd
npm run empaquetar:exe
npm run exportar:maestro
```

Crea `dist/SIGAI-Maestro-VERSIÓN-FECHA.zip` con el instalador completo, el respaldo `.dump` más reciente y `LEEME-MAESTRO.txt`.

En la máquina que será la maestra:

1. Instala PostgreSQL 14 o superior y ten la contraseña de `postgres`.
2. Descomprime el kit y ejecuta el instalador; escribe `INSTALAR` y luego la contraseña de `postgres`.
3. Copia el `.dump` del kit a la carpeta `respaldos/` de la instalación.
4. Ejecuta `RESTAURAR-BD.cmd` y escribe `RESTAURAR`.
5. Ejecuta `INICIAR.cmd`.
6. **Apaga el servidor de la máquina anterior** para no tener dos maestros con la misma base.

Las demás máquinas no cambian: su `SIGAI-Cliente.exe` vuelve a descubrir al maestro nuevo en la red. Si tienen configurada una URL de internet, hay que actualizarla a la del maestro nuevo.

## Instalador para Windows

```powershell
npm run build
npm run empaquetar:exe
```

Crea `dist/SIGAI-Instalador-VERSIÓN.exe`. Al ejecutarlo:

- Pide escribir `INSTALAR` (instalación nueva) o `ACTUALIZAR` (si ya existe).
- Extrae la aplicación, Node, los scripts y las migraciones.
- Instala en `C:\SIGAI` si existe y tiene permisos; si no, en `%LOCALAPPDATA%\SIGAI`.
- Crea un acceso directo en el escritorio y en el menú Inicio.
- En una actualización conserva el `.env` y la base actual; no borra respaldos.
- Al terminar abre `INSTALAR.cmd` (nuevo) o `INICIAR.cmd` (actualización).

El ejecutable no está firmado digitalmente, así que Windows puede mostrar un aviso de SmartScreen por ser un programa generado localmente.

## Varias máquinas: maestro y clientes

El sistema usa **un solo servidor maestro** con PostgreSQL. Las demás máquinas no necesitan base de datos ni una copia esclava: usan `dist/SIGAI-Cliente-VERSIÓN.exe`.

- El maestro escucha en toda la red con `NITRO_HOST=0.0.0.0` y anuncia su dirección por UDP (puerto `41234`).
- El cliente busca el maestro automáticamente en la red local; no hay que escribir la IP.
- Si cambia la IP del maestro, el cliente vuelve a buscarlo y actualiza la dirección guardada.
- Si se configura una URL de internet, el cliente la usa como respaldo cuando no está en la red local.
- La base sigue en `127.0.0.1` del maestro; nunca se expone a la red.
- La URL por nombre del equipo (`http://NOMBRE-EQUIPO:3001`) tampoco cambia con la IP.

Guía completa de red, internet, DDNS, túneles y cortes de conexión: [`docs/red-multimaquina.md`](docs/red-multimaquina.md).

## Paquete portátil para entregar

```powershell
npm run build
npm run empaquetar
```

Crea `dist/SIGAI-VERSIÓN-FECHA.zip` con la aplicación compilada, Node incluido, los scripts de instalación, las migraciones y la configuración de `.env` ya generada. Al descomprimirlo en el equipo destino:

- `INSTALAR.cmd` pide la contraseña del rol `postgres` local, crea la base, aplica migraciones, siembra los datos base y deja la base limpia. Exige escribir `INSTALAR` para confirmar.
- `INICIAR.cmd` levanta el servidor y muestra la URL local y las URLs de red.
- `EXPORTAR-BD.cmd` guarda los respaldos en `respaldos/`.
- `RESTAURAR-BD.cmd` restaura el `.dump` más reciente y exige escribir `RESTAURAR`.
- `CAMBIAR-CLAVE.cmd` define una nueva contraseña de `superadmin`.
- `LIMPIAR-BD.cmd` exige escribir `LIMPIAR` antes de borrar datos operativos.

No es necesario instalar Node en el equipo destino. PostgreSQL sí debe estar instalado y en ejecución.

## Verificación

```powershell
npm run check
```

Comprueba tipos y ejecuta pruebas unitarias de hashing, tokens y normalización.

## Seguridad

- Ninguna contraseña en texto plano; hash `scrypt` con salt por usuario.
- Cookies `httpOnly` y `sameSite=lax`; `secure` sólo cuando la petición llega por HTTPS, para que el acceso por `http://IP-DE-RED` siga funcionando. Sólo `sha256(token)` en BD.
- Permisos verificados en servidor, no solo en la interfaz.
- Auditoría y movimientos protegidos contra `UPDATE`/`DELETE`.
- Consultas parametrizadas y traducción segura de errores de BD.

## Orden de desarrollo

Etapa 1 → Inventario → Apartados → Préstamos → Devoluciones → Incidencias → Dashboard y reportes → Auditoría y pruebas (completado).
