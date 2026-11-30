-- Ronda 3: simplificación de catálogos, préstamos y permisos.
-- Elimina subcategorías, institución del solicitante y quién cerró los expedientes.
-- Conserva prestamos.entregado_por como registro obligatorio de quien entrega.

ALTER TABLE inventario DROP COLUMN IF EXISTS subcategoria_id;
DROP TABLE IF EXISTS subcategorias;

ALTER TABLE solicitantes DROP COLUMN IF EXISTS institucion;

ALTER TABLE prestamos DROP COLUMN IF EXISTS cerrado_por;
ALTER TABLE devoluciones DROP COLUMN IF EXISTS cerrado_por;

-- Permisos reales por rol: administración operativa sin configuración/auditoría,
-- y consulta limitada a inventario, préstamos y devoluciones.
DELETE FROM rol_permisos
 WHERE rol_id IN (SELECT id FROM roles WHERE codigo IN ('administrador', 'consulta'));

INSERT INTO rol_permisos (rol_id, permiso_id)
SELECT r.id, p.id
  FROM roles r
  CROSS JOIN permisos p
 WHERE r.codigo = 'administrador'
   AND p.codigo IN (
     'inventario.ver', 'inventario.crear', 'inventario.editar',
     'apartados.ver', 'apartados.crear', 'apartados.cancelar',
     'prestamos.ver', 'prestamos.solicitar',
     'devoluciones.ver', 'incidencias.ver', 'incidencias.registrar',
     'reportes.ver', 'reportes.exportar'
   )
ON CONFLICT DO NOTHING;

INSERT INTO rol_permisos (rol_id, permiso_id)
SELECT r.id, p.id
  FROM roles r
  CROSS JOIN permisos p
 WHERE r.codigo = 'consulta'
   AND p.codigo IN ('inventario.ver', 'prestamos.ver', 'devoluciones.ver')
ON CONFLICT DO NOTHING;
