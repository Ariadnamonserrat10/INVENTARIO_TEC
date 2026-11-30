-- Ronda 3: evitar el lema largo del sistema en membretes y pantallas.
UPDATE configuracion_institucion
   SET valor = '"SIGAI"'::jsonb,
       actualizado_en = now()
 WHERE clave = 'nombre_sistema'
   AND valor <> '"SIGAI"'::jsonb;
