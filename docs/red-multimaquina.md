# SIGAI en varias máquinas

## Arquitectura recomendada

- **Una sola máquina maestra**: PostgreSQL y el servidor SIGAI (`SIGAI-Instalador.exe`).
- **Las demás máquinas**: solo `SIGAI-Cliente.exe`; no necesitan PostgreSQL ni una copia de la base.
- Toda la información vive en el maestro. Los clientes consultan y registran a través del servidor.
- No se deben crear bases "esclavas" en cada equipo: producirían datos duplicados y conflictos.

```
Máquina maestra                         Otras máquinas
┌──────────────────────────┐            ┌───────────────────────┐
│ PostgreSQL (solo local)  │            │ Navegador / SIGAI     │
│ Servidor SIGAI :3001     │◄── LAN ───►│ Cliente.exe           │
│ .env + respaldos         │◄─ Internet ►│ sin base de datos    │
└──────────────────────────┘            └───────────────────────┘
```

## Instalación

1. En el maestro ejecuta `SIGAI-Instalador.exe`, confirma con `INSTALAR` y termina con `INICIAR.cmd`.
2. El servidor anuncia su dirección en la red por UDP (`41234`). Anota también la URL por nombre que muestra la consola: `http://NOMBRE-EQUIPO:3001`.
3. Permite el programa Node/SIGAI en el firewall de Windows para ese puerto y para UDP `41234`.
4. En cada equipo cliente ejecuta `SIGAI-Cliente.exe`. **No hace falta escribir la IP**: busca el maestro en la red local y guarda la dirección encontrada.
5. Si el cliente no lo encuentra (red con difusión bloqueada), permite escribir manualmente la red local y una URL de internet.
6. El cliente crea el acceso directo `SIGAI`. Al abrirlo intenta la red local y, si no responde, la dirección de internet.

La URL por nombre del equipo no cambia cuando cambia la IP. Si se usa una IP local, conviene reservarla en el router (DHCP estático).

## Funcionamiento sin internet

- **En la misma red local**: sigue funcionando sin internet. El cliente descubre el maestro por la red y la base se conecta por `127.0.0.1` en el maestro.
- **Si cambia la IP del maestro**: el cliente reintenta el descubrimiento automático y actualiza la dirección guardada; no hay que reconfigurarlo. El `.env` y la base siguen en `127.0.0.1`.
- **Fuera de la red local**: se usa la URL de internet configurada. Sin internet no es posible conectarse desde fuera; ningún programa puede mantener una ruta que no existe. Opciones: enlace LTE de respaldo, Starlink u otra conexión.
- **Si se cae el maestro**: los clientes no pueden operar hasta que vuelva. Para alta disponibilidad se necesitaría replicación de PostgreSQL y promoción manual, que no forma parte de esta entrega.

## Publicar por internet

### Opción A: túnel HTTPS (recomendada)

Con Cloudflare Tunnel u otro túnel no se abren puertos del router y se obtiene una URL HTTPS estable. En el maestro:

```powershell
cloudflared tunnel --url http://127.0.0.1:3001
```

La URL que muestra el túnel se escribe en el cliente como dirección de internet. Para un dominio propio se configura un túnel con nombre. Ventajas: HTTPS, no importa la IP pública y no se expone PostgreSQL.

### Opción B: IP pública, DDNS y puerto

1. Contrata o verifica que el ISP entregue IP pública.
2. Configura un dominio dinámico (DuckDNS, No-IP u otro) para que el nombre siga a la IP.
3. Redirige TCP `3001` del router hacia el maestro.
4. Idealmente coloca un proxy HTTPS delante; no publiques HTTP con contraseñas.

El cliente usa el dominio, no la IP, así que un cambio de IP pública no obliga a reconfigurarlo.

### Opción C: Tailscale

Instala Tailscale en el maestro y en los clientes. Los equipos quedan en una red privada y se usa el nombre MagicDNS o la IP `100.x` del maestro. No requiere abrir puertos, pero sí internet.

## Seguridad mínima

- Cambia la contraseña de `superadmin` en el primer ingreso.
- Usa HTTPS para cualquier acceso por internet.
- No publiques el puerto de PostgreSQL (`5432`); solo el servidor SIGAI debe hablar con la base.
- Mantén el firewall cerrado salvo el puerto del servidor.
- Guarda los respaldos de `respaldos/` fuera del equipo maestro.
