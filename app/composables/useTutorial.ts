export interface CampoGuia {
  etiqueta: string
  como: string
  ejemplo?: string
  evitar?: string
  selector?: string
}

export interface PasoGuia {
  titulo: string
  texto: string
  selector: string
  ruta: string
  permiso?: string
  campos?: CampoGuia[]
  pasosFormulario?: number[]
  automatico?: string[]
  acciones?: string[]
}

const PASOS: PasoGuia[] = [
  {
    titulo: 'Panel y menú de módulos',
    texto: 'Aquí ves el estado del inventario y te mueves a cualquier módulo. El menú lateral se abre al pasar el puntero; un grupo queda abierto a la vez.',
    selector: 'nav[aria-label="Módulos del sistema"]',
    ruta: '/',
    acciones: [
      'Panel general: bienes, unidades, disponibles, apartadas, prestadas, vencidas y alertas. “Ver detalle” abre el inventario.',
      'Registrar bien lleva a /inventario/nuevo; Nueva solicitud lleva a /prestamos/nuevo.',
      'El buscador de la cabecera filtra módulos. Escribe, por ejemplo, “préstamos” y pulsa Enter.',
      'El botón circular Actualizar datos vuelve a consultar la base sin recargar la página.'
    ]
  },
  {
    titulo: 'Alta de bienes · identificación',
    texto: 'Primero identifica el objeto y dónde está. Si faltan categorías o áreas, créalas antes en Catálogos; sin ellas el formulario no avanza.',
    selector: '[data-tutorial="wizard-inventario"]',
    ruta: '/inventario/nuevo',
    permiso: 'inventario.crear',
    pasosFormulario: [1, 1, 1, 2, 2, 2, 2],
    campos: [
      {
        etiqueta: 'Nombre del artículo *',
        como: 'Escribe el nombre concreto y reconocible del bien. Entre 2 y 200 caracteres.',
        ejemplo: 'Computadora portátil',
        evitar: 'Nombres genéricos como “artículo”, “equipo” o el código del bien.'
      },
      {
        etiqueta: 'Categoría *',
        como: 'Elige la categoría del catálogo. Su prefijo define el folio final del inventario.',
        ejemplo: 'Categoría con prefijo INV',
        evitar: 'Escribir el prefijo a mano o inventar un código de categoría.'
      },
      {
        etiqueta: 'Descripción',
        como: 'Detalla características útiles: capacidad, color, estado físico o número de inventario interno. Máximo 1000 caracteres.',
        ejemplo: '16 GB de RAM, 512 GB SSD, incluye cargador y funda.'
      },
      {
        etiqueta: 'Área responsable *',
        como: 'Selecciona el área que responde por el bien. Debe existir en Catálogos.',
        ejemplo: 'Departamento de Actividades Extraescolares'
      },
      {
        etiqueta: 'Ubicación',
        como: 'Opcional. Elige edificio, oficina, almacén o salón conforme al catálogo de ubicaciones.',
        ejemplo: 'Edificio A, oficina 2',
        evitar: 'Una dirección libre que no esté en el catálogo.'
      },
      {
        etiqueta: 'Responsable del resguardo',
        como: 'Nombre de la persona que custodia el bien. Hasta 120 caracteres.',
        ejemplo: 'Ana García López'
      },
      {
        etiqueta: 'Proveedor',
        como: 'Opcional. Selecciona un proveedor del catálogo si el dato es conocido.',
        ejemplo: 'Proveedor registrado con RFC'
      }
    ],
    automatico: [
      'El código mostrado es una previsualización; consume el consecutivo recién al guardar.',
      'El folio definitivo se genera en el servidor con el prefijo de la categoría.'
    ],
    acciones: [
      'Pulsa Continuar solo después de completar Nombre del artículo y Categoría.',
      'Si aparece “Catálogos vacíos”, crea primero una categoría y un área.'
    ]
  },
  {
    titulo: 'Alta de bienes · control y guardado',
    texto: 'Define existencias, condición de ingreso y datos de control. La serie no se corrige automáticamente: transcríbela tal como aparece en el bien.',
    selector: '[data-tutorial="wizard-inventario"]',
    ruta: '/inventario/nuevo',
    permiso: 'inventario.crear',
    pasosFormulario: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4],
    campos: [
      {
        etiqueta: 'Tipo de control',
        como: 'Por existencia agrupa varias unidades iguales. Individual crea un código propio por ejemplar. Por defecto viene “Por existencia”.',
        ejemplo: 'Por existencia para 10 sillas; Individual para 2 laptops'
      },
      {
        etiqueta: 'Cantidad *',
        como: 'Número entero mayor que cero. Si eliges Individual y la cantidad supera 1, debes capturar una fila por unidad.',
        ejemplo: '1',
        evitar: 'Cero, decimales o una cantidad mayor que las unidades que realmente existen.'
      },
      {
        etiqueta: 'Unidad de medida',
        como: 'Opcional. Se usa para consumibles o bienes medidos por pieza, caja, rollo, entre otros.',
        ejemplo: 'Pieza'
      },
      {
        etiqueta: 'Condición de ingreso',
        como: 'Elige Compra, Donación, Reposición de alumno u Otro. Viene en Compra.',
        ejemplo: 'Donación'
      },
      {
        etiqueta: 'Detalle del origen',
        como: 'Si la condición es Donación, Reposición de alumno u Otro, escribe la referencia. Hasta 300 caracteres.',
        ejemplo: 'Donación del club de robótica'
      },
      {
        etiqueta: 'Marca',
        como: 'Marca visible del fabricante. Hasta 100 caracteres.',
        ejemplo: 'Lenovo'
      },
      {
        etiqueta: 'Modelo',
        como: 'Modelo exacto del fabricante. Hasta 100 caracteres.',
        ejemplo: 'ThinkPad E14 Gen 5'
      },
      {
        etiqueta: 'Número de serie',
        como: 'Transcribe la serie impresa en el bien. No se corrige automáticamente.',
        ejemplo: 'PF4ABCDE',
        evitar: 'Inventar ceros, guiones o una serie parecida “por si acaso”.'
      },
      {
        etiqueta: 'Estado inicial',
        como: 'Activo o En mantenimiento. Viene en Activo.',
        ejemplo: 'Activo'
      },
      {
        etiqueta: 'Fecha de adquisición',
        como: 'Fecha real de compra o recepción, en formato AAAA-MM-DD. Se elige en el calendario.',
        ejemplo: '2026-03-14',
        evitar: 'La fecha de hoy si el bien se recibió antes.'
      },
      {
        etiqueta: 'Valor de adquisición',
        como: 'Monto numérico mayor o igual a cero. Usa punto como separador decimal.',
        ejemplo: '12500.00'
      },
      {
        etiqueta: 'Código individual y Serie',
        como: 'Solo en control Individual. Completa una fila por cada ejemplar; los códigos vienen precargados y puedes usar + Agregar fila.',
        ejemplo: 'INV-2026-0001-01 con serie PF4ABCDE',
        evitar: 'Repetir códigos entre unidades o dejar filas vacías.'
      },
      {
        etiqueta: 'Observaciones',
        como: 'Notas de la revisión final. Hasta 1000 caracteres.',
        ejemplo: 'Incluye cargador original y funda.'
      },
      {
        etiqueta: 'Imagen (opcional)',
        como: 'URL de la foto del bien. Se muestra en su ficha; máximo 500 caracteres.',
        ejemplo: 'https://ejemplo.mx/fotos/laptop-01.jpg'
      }
    ],
    automatico: [
      'Los códigos individuales se precargan con el prefijo del artículo y el consecutivo.',
      'Al guardar se asigna el folio de inventario y se crea el movimiento inicial.',
      'La ficha calcula disponibles, apartadas, prestadas, dañadas y extraviadas.'
    ],
    acciones: [
      'Revisa la pestaña Confirmación antes de pulsar Guardar artículo.',
      'Si sales sin guardar, el sistema pregunta si deseas Seguir editando o Descartar cambios.'
    ]
  },
  {
    titulo: 'Ficha y operaciones de inventario',
    texto: 'Desde el listado abre Ver detalle en cualquier artículo. Ahí se editan los datos y se registran entradas, ajustes y transferencias.',
    selector: 'main table',
    ruta: '/inventario',
    permiso: 'inventario.ver',
    campos: [
      {
        etiqueta: 'Buscar / Categoría / Área / Estado',
        como: 'Filtros del listado. Buscar acepta código, nombre, marca, modelo o serie.',
        ejemplo: 'INV-2026-0001',
        evitar: 'Buscar con tildes si no estás seguro del nombre exacto.'
      },
      {
        etiqueta: 'Editar datos: Nombre, Marca, Modelo, Número de serie',
        como: 'Solo corrige datos descriptivos. El código de inventario y el tipo de control no se editan aquí.',
        ejemplo: 'Corregir “Thinkpad” a “ThinkPad”'
      },
      {
        etiqueta: 'Responsable de resguardo / Descripción / Observaciones',
        como: 'Actualiza quién custodia el bien y las notas vigentes. Guarda con Guardar cambios.',
        ejemplo: 'Responsable: Ana García López'
      },
      {
        etiqueta: 'Registrar entrada: Cantidad, Motivo, Observaciones',
        como: 'Cantidad positiva. Motivo de 4 a 300 caracteres que explique la entrada.',
        ejemplo: 'Cantidad 2; Motivo: Compra por reposición'
      },
      {
        etiqueta: 'Ajuste (+/-): Delta, Motivo, Observaciones',
        como: 'Delta positivo suma existencias; negativo da de baja. Motivo de 4 a 300 caracteres.',
        ejemplo: 'Delta -1; Motivo: Daño irreparable'
      },
      {
        etiqueta: 'Transferir: Área destino, Cantidad, Motivo, Observaciones',
        como: 'Elige un área diferente a la actual, cantidad positiva y motivo de 4 a 300 caracteres.',
        ejemplo: 'Área destino: Almacén central'
      }
    ],
    automatico: [
      'Cada movimiento recibe un folio MOV-AÑO-####.',
      'Las cantidades disponible, apartada, prestada, dañada, extraviada y de baja se recalculan solas.'
    ],
    acciones: [
      'Un ajuste negativo pide confirmar Baja de existencias; la operación queda en auditoría y no se deshace.',
      'Cambiar de operación con datos capturados también pide confirmación antes de descartarlos.',
      'Imprimir ficha genera una vista limpia para archivar.'
    ]
  },
  {
    titulo: 'Apartados · reserva y vigencia',
    texto: 'Reserva bienes disponibles con una fecha límite futura. El área se precarga con la del artículo; cámbiala solo si otra área responderá por la reserva.',
    selector: '[data-tutorial="wizard-apartado"]',
    ruta: '/apartados/nuevo',
    permiso: 'apartados.crear',
    campos: [
      {
        etiqueta: 'Artículo disponible *',
        como: 'Elige un artículo con existencias disponibles mayores que cero.',
        ejemplo: 'Computadora portátil con 3 disponibles'
      },
      {
        etiqueta: 'Cantidad a apartar *',
        como: 'Entero positivo menor o igual a la cantidad disponible. Si te pasas aparece “Cantidad excedida”.',
        ejemplo: '2',
        evitar: 'Apartar más de lo disponible o usar cero.'
      },
      {
        etiqueta: 'Fecha límite *',
        como: 'Fecha futura en formato AAAA-MM-DD. Viene precargada con hoy más 7 días; cámbiala en el calendario.',
        ejemplo: '2026-12-15',
        evitar: 'Una fecha pasada o la fecha de registro.'
      },
      {
        etiqueta: 'Área responsable',
        como: 'Opcional. Si la dejas vacía se usa el área del artículo.',
        ejemplo: 'Dejar “Usar área del artículo”'
      },
      {
        etiqueta: 'Observaciones',
        como: 'Contexto de la reserva. Hasta 1000 caracteres.',
        ejemplo: 'Reserva para práctica de laboratorio.'
      }
    ],
    automatico: [
      'El folio del apartado se asigna al guardar con formato APA-AÑO-####.',
      'Las existencias disponibles disminuyen al confirmar la reserva.'
    ],
    acciones: [
      'Continúa solo cuando la cantidad no exceda la disponibilidad.',
      'En el listado, Autorizar y Confirmar son pasos distintos; Procesar vencidos libera las existencias.'
    ]
  },
  {
    titulo: 'Apartados · solicitante',
    texto: 'Indica quién recibe los bienes. Puedes elegir un solicitante registrado o capturar uno nuevo; si es estudiante, los datos escolares son obligatorios.',
    selector: '[data-tutorial="wizard-apartado"]',
    ruta: '/apartados/nuevo',
    permiso: 'apartados.crear',
    pasosFormulario: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
    campos: [
      {
        etiqueta: 'Nuevo / Registrado',
        como: 'Registrado usa un solicitante ya dado de alta. Nuevo crea uno con los datos que escribas.',
        ejemplo: 'Registrado si el solicitante ya aparece en el catálogo',
        selector: 'boton:Nuevo'
      },
      {
        etiqueta: 'Selecciona un solicitante',
        como: 'Obligatorio solo en modo Registrado. Pulsa Registrado en la parte superior para ver este campo.',
        ejemplo: 'Solicitante con número de control C12345678',
        selector: 'boton:Registrado'
      },
      {
        etiqueta: 'Tipo de solicitante',
        como: 'Estudiante, Personal o Externo. Viene en Estudiante.',
        ejemplo: 'Estudiante'
      },
      {
        etiqueta: 'Nombre *',
        como: 'Nombre del solicitante. Entre 2 y 120 caracteres.',
        ejemplo: 'Ana'
      },
      {
        etiqueta: 'Apellidos',
        como: 'Obligatorio si el tipo es Estudiante. Hasta 120 caracteres.',
        ejemplo: 'García López'
      },
      {
        etiqueta: 'Teléfono',
        como: 'Obligatorio si el tipo es Estudiante. Hasta 40 caracteres.',
        ejemplo: '9511234567'
      },
      {
        etiqueta: 'Correo electrónico',
        como: 'Obligatorio si el tipo es Estudiante. Debe tener formato de correo.',
        ejemplo: 'ana@correo.com'
      },
      {
        etiqueta: 'Número de control',
        como: 'Obligatorio para estudiantes: 8 dígitos o una C seguida de 8 dígitos. Máximo 9 caracteres.',
        ejemplo: 'C12345678',
        evitar: 'ES12345678, espacios o menos de 8 dígitos.'
      },
      {
        etiqueta: 'Carrera',
        como: 'Obligatoria si el tipo es Estudiante. Hasta 120 caracteres.',
        ejemplo: 'Ingeniería en sistemas'
      },
      {
        etiqueta: 'Semestre',
        como: 'Obligatorio para estudiantes. Entero entre 1 y 20.',
        ejemplo: '5'
      }
    ],
    acciones: [
      'Revisa la pestaña Confirmación y pulsa Reservar bienes.',
      'Si sales sin guardar, elige Seguir editando o Descartar cambios.'
    ]
  },
  {
    titulo: 'Préstamos · origen y bienes',
    texto: 'Puedes crear la solicitud desde inventario disponible o convertir un apartado confirmado. En modo directo capturas los artículos; en modo apartado se precargan.',
    selector: '[data-tutorial="wizard-prestamo"]',
    ruta: '/prestamos/nuevo',
    permiso: 'prestamos.solicitar',
    pasosFormulario: [1, 1, 2, 2, 2, 2, 2, 2],
    campos: [
      {
        etiqueta: 'Inventario disponible / Apartado confirmado',
        como: 'Elige el origen en la primera etapa. Directo permite seleccionar bienes; Apartado usa una reserva vigente.',
        ejemplo: 'Inventario disponible',
        selector: 'boton:Inventario disponible'
      },
      {
        etiqueta: 'Apartado confirmado',
        como: 'Obligatorio solo si elegiste Apartado confirmado. Pulsa Apartado confirmado para ver este campo.',
        ejemplo: 'Apartado APA-2026-0003 en estado apartado',
        selector: 'boton:Apartado confirmado'
      },
      {
        etiqueta: 'Artículo disponible *',
        como: 'En modo directo, elige un artículo por cada fila. No repetir el mismo artículo en dos filas.',
        ejemplo: 'Computadora portátil'
      },
      {
        etiqueta: 'Cantidad *',
        como: 'Entero positivo. En modo apartado se toma del apartado y no se captura.',
        ejemplo: '1'
      },
      {
        etiqueta: 'Motivo del préstamo *',
        como: 'Explica el uso. Entre 4 y 500 caracteres.',
        ejemplo: 'Uso didáctico',
        evitar: '“Préstamo”, “x” u otros textos demasiado cortos.'
      },
      {
        etiqueta: 'Actividad',
        como: 'Materia, evento o proyecto relacionado. Hasta 160 caracteres.',
        ejemplo: 'Práctica de laboratorio'
      },
      {
        etiqueta: 'Fecha límite *',
        como: 'Fecha futura en formato AAAA-MM-DD. Se elige en el calendario y no puede ser anterior a hoy.',
        ejemplo: '2026-12-20'
      },
      {
        etiqueta: 'Observaciones',
        como: 'Notas adicionales de la solicitud. Hasta 1000 caracteres.',
        ejemplo: 'Se entrega con cargador y funda.'
      }
    ],
    automatico: [
      'Al elegir un apartado se precargan el solicitante, el artículo y la cantidad.',
      'Nombre de quien acepta se toma del usuario en sesión; no se escribe a mano.',
      'El folio PRE-AÑO-#### se asigna al registrar la solicitud.'
    ],
    acciones: [
      'En modo directo completa cada fila de artículo antes de avanzar.',
      'La solicitud queda pendiente de autorización; después debe autorizarse y entregarse.'
    ]
  },
  {
    titulo: 'Préstamos · solicitante y términos',
    texto: 'Define al solicitante y acepta la versión vigente de los términos. Sin un término activo no se puede registrar la solicitud.',
    selector: '[data-tutorial="wizard-prestamo"]',
    ruta: '/prestamos/nuevo',
    permiso: 'prestamos.solicitar',
    pasosFormulario: [3, 3, 3, 3, 4, 4],
    campos: [
      {
        etiqueta: 'Solicitante registrado / Nuevo solicitante',
        como: 'Selecciona una cuenta existente o captura los datos de una persona nueva.',
        ejemplo: 'Solicitante registrado',
        selector: 'boton:Solicitante registrado'
      },
      {
        etiqueta: 'Selecciona un solicitante',
        como: 'Obligatorio en modo registrado. Pulsa Solicitante registrado para ver este campo.',
        ejemplo: 'Solicitante con control C12345678',
        selector: 'boton:Solicitante registrado'
      },
      {
        etiqueta: 'Tipo de solicitante, Nombre, Apellidos, Teléfono, Correo',
        como: 'Si capturas uno nuevo, sigue las mismas reglas que en Apartados. Los datos escolares se piden solo para estudiantes.',
        ejemplo: 'Estudiante, Ana, García López, 9511234567, ana@correo.com'
      },
      {
        etiqueta: 'Número de control, Carrera, Semestre',
        como: 'Obligatorios para estudiantes. Control de 8 dígitos o C más 8 dígitos; semestre entre 1 y 20.',
        ejemplo: 'C12345678, Ingeniería en sistemas, 5'
      },
      {
        etiqueta: 'Nombre de quien acepta',
        como: 'Campo de solo lectura con el nombre registrado del usuario en sesión.',
        ejemplo: 'Super Administrador',
        evitar: 'Escribir el nombre del solicitante en este campo.'
      },
      {
        etiqueta: 'Acepto los términos y condiciones vigentes',
        como: 'Marca la casilla después de leer la versión vigente mostrada en pantalla.',
        ejemplo: 'Versión 1 aceptada con clic'
      }
    ],
    automatico: [
      'La forma de aceptación se guarda como clic.',
      'Solo se muestra la versión de términos marcada como vigente.'
    ],
    acciones: [
      'Si aparece “Sin términos activos”, activa una versión en /configuracion/terminos.',
      'Revisa la etapa de términos y pulsa Registrar solicitud.'
    ]
  },
  {
    titulo: 'Devoluciones',
    texto: 'Las devoluciones se registran desde la ficha del préstamo. En el listado localiza el préstamo, abre Ver y después Registrar devolución.',
    selector: '[data-tutorial="devoluciones-entrada"]',
    ruta: '/prestamos',
    permiso: 'devoluciones.ver',
    campos: [
      {
        etiqueta: 'Buscar / Estado',
        como: 'Filtra el listado por folio, solicitante, control o motivo, y por estado del préstamo.',
        ejemplo: 'PRE-2026-0001'
      },
      {
        etiqueta: 'Cantidad a recibir',
        como: 'En el modal, escribe cuántas unidades se reciben realmente. No puede superar el pendiente.',
        ejemplo: '2 de 3 pendientes'
      },
      {
        etiqueta: 'Condición',
        como: 'Elige Bueno, Desgaste, Dañado, Incompleto, Extraviado o En revisión según el estado real del bien.',
        ejemplo: 'Desgaste',
        evitar: 'Marcar Bueno para ocultar un daño visible.'
      },
      {
        etiqueta: 'URL de evidencia',
        como: 'Opcional. Enlace válido a foto o documento de la condición encontrada.',
        ejemplo: 'https://ejemplo.mx/evidencias/devolucion-01.jpg'
      },
      {
        etiqueta: 'Observaciones del artículo',
        como: 'Detalla lo encontrado por ejemplar. Hasta 500 caracteres.',
        ejemplo: 'Falta el cable de alimentación.'
      },
      {
        etiqueta: 'Condición por unidad',
        como: 'En bienes individualizados, revisa cada ejemplar en la etapa Condición.',
        ejemplo: 'Unidad 01 Bueno; unidad 02 Dañado'
      },
      {
        etiqueta: 'Observaciones generales',
        como: 'Notas globales de la recepción. Hasta 1000 caracteres.',
        ejemplo: 'Revisado junto con el responsable del área.'
      }
    ],
    automatico: [
      'El folio DEV-AÑO-#### se genera al confirmar.',
      'La condición define el destino: dañado, extraviado, mantenimiento o disponible.',
      'El préstamo se cierra solo cuando no queda nada pendiente.'
    ],
    acciones: [
      'Los artículos sin unidades activas se omiten y requieren una incidencia.',
      'Cerrar el modal con cambios capturados pide confirmación antes de descartarlos.',
      'Revisa Cantidades, Condición y Confirmación antes de pulsar Confirmar devolución.'
    ]
  },
  {
    titulo: 'Incidencias',
    texto: 'Reporta daños, extravíos, incompletos, mantenimiento u otros hechos. El bien no se elimina: su historial se conserva.',
    selector: '[data-tutorial="wizard-incidencia"]',
    ruta: '/incidencias/nuevo',
    permiso: 'incidencias.registrar',
    pasosFormulario: [1, 1, 1, 1, 1, 2, 2, 2, 2, 0],
    campos: [
      {
        etiqueta: 'Artículo *',
        como: 'Elige el bien afectado del catálogo activo.',
        ejemplo: 'Computadora portátil'
      },
      {
        etiqueta: 'Cantidad afectada *',
        como: 'Entero positivo. Si el bien es individualizado, la cantidad debe ser exactamente 1.',
        ejemplo: '1'
      },
      {
        etiqueta: 'Unidad individualizada',
        como: 'Obligatoria cuando el artículo usa control por unidad. Selecciona el ejemplar afectado.',
        ejemplo: 'INV-2026-0001-01'
      },
      {
        etiqueta: 'Préstamo relacionado',
        como: 'Opcional. Vincula el reporte con un préstamo existente.',
        ejemplo: 'PRE-2026-0001'
      },
      {
        etiqueta: 'Devolución relacionada',
        como: 'Opcional. No se puede usar al mismo tiempo que Préstamo relacionado.',
        ejemplo: 'DEV-2026-0001'
      },
      {
        etiqueta: 'Tipo',
        como: 'Daño, Extravío, Incompleto, Mantenimiento u Otro. Viene en Daño.',
        ejemplo: 'Extravío'
      },
      {
        etiqueta: 'Gravedad',
        como: 'Baja, Media o Alta. Viene en Media.',
        ejemplo: 'Alta'
      },
      {
        etiqueta: 'Descripción *',
        como: 'Cuenta qué ocurrió y cómo se detectó. Entre 10 y 1000 caracteres.',
        ejemplo: 'Se detectó falta de cargador al revisar el préstamo devuelto.'
      },
      {
        etiqueta: 'Evidencia (URL)',
        como: 'Opcional. Enlace válido a la foto o documento de soporte.',
        ejemplo: 'https://ejemplo.mx/evidencias/incidencia.jpg'
      },
      {
        etiqueta: 'Resolución (en la ficha)',
        como: 'Decisión: Reparación, Reposición, Baja definitiva o Sin movimiento. Origen de bodega si aplica. Resolución de 10 a 1000 caracteres.',
        ejemplo: 'Decisión Reposición; resolución: Se sustituye el cargador.'
      }
    ],
    automatico: [
      'El folio INC-AÑO-#### se asigna al registrar.',
      'El artículo permanece en el inventario con su historial.'
    ],
    acciones: [
      'Una Baja definitiva pide confirmación y queda en auditoría; no se puede deshacer.',
      'Revisa la pestaña Confirmación antes de Registrar incidencia.'
    ]
  },
  {
    titulo: 'Catálogos · base de altas',
    texto: 'Antes de registrar bienes crea categorías, áreas y unidades de medida. El código se asigna solo; el prefijo de folio de la categoría sí se captura.',
    selector: '[data-tutorial="catalogo-tabla"]',
    ruta: '/configuracion/catalogos/categorias',
    permiso: 'configuracion.ver',
    campos: [
      {
        etiqueta: 'Código',
        como: 'Campo automático y de solo lectura en el formulario. No lo escribas.',
        ejemplo: 'CAT-0001, ARE-0001 o UM-0001',
        evitar: 'Códigos inventados o repetidos.'
      },
      {
        etiqueta: 'Nombre *',
        como: 'Nombre del registro. Categorías y áreas de 2 a 120 caracteres; unidades de 2 a 80.',
        ejemplo: 'Categoría: Equipo de cómputo'
      },
      {
        etiqueta: 'Prefijo de folio',
        como: 'Solo en categorías. De 2 a 8 letras mayúsculas; se usa para los folios de inventario. Viene en INV.',
        ejemplo: 'INV',
        evitar: 'Números, guiones o más de 8 caracteres.'
      },
      {
        etiqueta: 'Descripción',
        como: 'Texto opcional para explicar el uso del catálogo.',
        ejemplo: 'Bienes de cómputo y periféricos.'
      }
    ],
    automatico: [
      'El código del catálogo se sugiere y asigna automáticamente.',
      'Los registros inactivos dejan de ofrecerse en nuevas capturas, pero conservan su historial.'
    ],
    acciones: [
      'Pulsa Agregar registro para guardar; Activar y Desactivar siempre piden confirmación.',
      'Carga primero categorías y áreas; después puedes dar altas de bienes.'
    ]
  },
  {
    titulo: 'Catálogos · ubicaciones y proveedores',
    texto: 'Ubicaciones y proveedores enriquecen la ficha del bien. Son opcionales en el alta, pero conviene capturarlos con datos reales.',
    selector: '[data-tutorial="catalogo-tabla"]',
    ruta: '/configuracion/catalogos/ubicaciones',
    permiso: 'configuracion.ver',
    campos: [
      {
        etiqueta: 'ID de área',
        como: 'Opcional. Asocia la ubicación a un área del catálogo.',
        ejemplo: 'Área responsable del edificio'
      },
      {
        etiqueta: 'Edificio / Oficina / Almacén / Salón',
        como: 'Textos opcionales de hasta 120 caracteres cada uno. Captura solo los que correspondan.',
        ejemplo: 'Edificio A, oficina 2'
      },
      {
        etiqueta: 'Ubicación específica',
        como: 'Detalle dentro del espacio, hasta 200 caracteres.',
        ejemplo: 'Estante 3, segunda repisa'
      },
      {
        etiqueta: 'Descripción',
        como: 'Notas adicionales del lugar o proveedor. Hasta 500 caracteres en ubicaciones y 300 en proveedores.',
        ejemplo: 'Acceso por la puerta sur.'
      },
      {
        etiqueta: 'Nombre * (proveedores)',
        como: 'Nombre o razón social del proveedor. De 2 a 160 caracteres.',
        ejemplo: 'Proveedor de cómputo del sur',
        selector: 'label:Nombre'
      },
      {
        etiqueta: 'RFC',
        como: 'Opcional. Hasta 30 caracteres.',
        ejemplo: 'ABC123456XYZ'
      },
      {
        etiqueta: 'Teléfono',
        como: 'Opcional. Hasta 40 caracteres.',
        ejemplo: '9511234567'
      },
      {
        etiqueta: 'Correo',
        como: 'Opcional, pero si se captura debe tener formato de correo.',
        ejemplo: 'ventas@proveedor.mx'
      },
      {
        etiqueta: 'Dirección',
        como: 'Opcional. Hasta 300 caracteres.',
        ejemplo: 'Calle Central 12, Tlaxiaco'
      }
    ],
    acciones: [
      'Guarda con Agregar registro y verifica que aparezca como Activo en la tabla.',
      'Desactivar un catálogo pide confirmación; no elimina su historial.'
    ]
  },
  {
    titulo: 'Usuarios y roles',
    texto: 'Crea cuentas con contraseña temporal y asígnale un rol. El correo institucional se genera solo; la contraseña se exige cambiar en el primer acceso.',
    selector: 'main',
    ruta: '/configuracion/usuarios',
    permiso: 'usuarios.ver',
    campos: [
      {
        etiqueta: 'Nombre * / Apellidos *',
        como: 'Datos personales de la cuenta. Entre 2 y 80 caracteres cada uno.',
        ejemplo: 'Ana / García López'
      },
      {
        etiqueta: 'Usuario *',
        como: 'De 3 a 60 caracteres. Solo letras, números, puntos, guiones y guion bajo.',
        ejemplo: 'ana.garcia',
        evitar: 'Espacios, tildes o símbolos como @ y #.'
      },
      {
        etiqueta: 'Rol *',
        como: 'Selecciona Superadministrador, Administrador o Consulta según las funciones que debe realizar.',
        ejemplo: 'Consulta para solo lectura'
      },
      {
        etiqueta: 'Contraseña temporal *',
        como: 'Mínimo 10 caracteres al crear la cuenta. Se exigirá cambio en el primer acceso.',
        ejemplo: 'Temporal2026'
      },
      {
        etiqueta: 'Imagen (opcional)',
        como: 'URL de la foto de perfil.',
        ejemplo: 'https://ejemplo.mx/perfiles/ana.jpg'
      },
      {
        etiqueta: 'Correo',
        como: 'No se captura al crear: se genera automáticamente. En Editar sí puede mostrarse y revisarse.',
        ejemplo: 'ana.garcia@sigai.local'
      },
      {
        etiqueta: 'Editar: Restablecer contraseña',
        como: 'Escribe una nueva contraseña temporal de 10 a 200 caracteres si la persona olvidó la suya.',
        ejemplo: 'NuevaTemporal2026'
      },
      {
        etiqueta: 'Editar: Cuenta activa / Desbloquear',
        como: 'Activa o desactiva la cuenta y reinicia intentos fallidos cuando corresponde.',
        ejemplo: 'Desbloquear y reiniciar intentos'
      }
    ],
    automatico: [
      'El correo se genera como usuario@sigai.local.',
      'La cuenta se crea activa y con cambio de contraseña obligatorio.'
    ],
    acciones: [
      'Revisa Identidad, Acceso y Confirmación antes de Crear cuenta.',
      'Desactivar una cuenta pide confirmación y cierra sus sesiones activas.'
    ]
  },
  {
    titulo: 'Roles y permisos',
    texto: 'Marca exactamente lo que cada rol puede hacer. El rol Superadministrador tiene acceso completo por diseño y no se edita desde esta vista.',
    selector: '[data-tutorial="roles-editar"]',
    ruta: '/configuracion/roles',
    permiso: 'roles.ver',
    campos: [
      {
        etiqueta: 'Permisos por módulo',
        como: 'Cada casilla corresponde a una acción concreta: ver, crear, editar, autorizar, cancelar, exportar y así sucesivamente.',
        ejemplo: 'Consultar devoluciones activo en el rol Consulta'
      },
      {
        etiqueta: 'Contadores activos/total',
        como: 'La tarjeta de cada rol muestra cuántos permisos tiene activos por módulo antes de abrir el modal.',
        ejemplo: 'Informes 2/2'
      }
    ],
    acciones: [
      'Abre Editar permisos, marca o desmarca casillas y pulsa Guardar permisos.',
      'Si sales sin guardar, el sistema ofrece Seguir editando o Descartar cambios.',
      'No concedas permisos de baja o autorización a roles que solo deben consultar.'
    ]
  },
  {
    titulo: 'Configuración institucional',
    texto: 'Estos valores identifican al sistema y ajustan seguridad. Los cambios de sesión y bloqueo se aplican en el próximo inicio de sesión.',
    selector: 'main form',
    ruta: '/configuracion',
    permiso: 'configuracion.ver',
    campos: [
      {
        etiqueta: 'Nombre de la institución *',
        como: 'Nombre oficial que aparece en el sistema. De 2 a 120 caracteres.',
        ejemplo: 'Instituto Tecnologico de Tlaxiaco'
      },
      {
        etiqueta: 'Nombre del sistema *',
        como: 'Nombre corto del sistema. De 2 a 160 caracteres.',
        ejemplo: 'SIGAI'
      },
      {
        etiqueta: 'Departamento responsable *',
        como: 'Área institucional dueña del inventario. De 2 a 120 caracteres.',
        ejemplo: 'Departamento de Actividades Extraescolares'
      },
      {
        etiqueta: 'Color institucional',
        como: 'Color hexadecimal de 6 dígitos con # inicial.',
        ejemplo: '#173A5E',
        evitar: 'Nombres de color, tres dígitos o valores sin #.'
      },
      {
        etiqueta: 'Duración de sesión (horas) *',
        como: 'Entero entre 1 y 24.',
        ejemplo: '8'
      },
      {
        etiqueta: 'Alerta de vencimiento (horas) *',
        como: 'Entero entre 1 y 720. Define cuándo se muestra una alerta de vencimiento.',
        ejemplo: '24'
      },
      {
        etiqueta: 'Intentos fallidos permitidos *',
        como: 'Entero entre 3 y 10 antes del bloqueo temporal.',
        ejemplo: '5'
      },
      {
        etiqueta: 'Bloqueo temporal (minutos) *',
        como: 'Entero entre 1 y 1440.',
        ejemplo: '15'
      }
    ],
    acciones: [
      'Pulsa Guardar configuración y comprueba que los valores se reflejen.',
      'Al salir con cambios sin guardar, elige Seguir editando o Descartar cambios.'
    ]
  },
  {
    titulo: 'Términos y condiciones',
    texto: 'Cada préstamo debe aceptar la versión vigente. Las versiones anteriores se conservan porque los préstamos ya aceptados las referencian.',
    selector: 'main',
    ruta: '/configuracion/terminos',
    campos: [
      {
        etiqueta: 'Contenido *',
        como: 'Texto de la nueva versión. Entre 20 y 4000 caracteres; el contador muestra cuántos llevas.',
        ejemplo: 'El solicitante se compromete a cuidar los bienes prestados y devolverlos en la fecha límite.'
      },
      {
        etiqueta: 'Activar inmediatamente',
        como: 'Si lo marcas, esta versión pasa a ser la vigente al crearla. Si no, queda como histórica.',
        ejemplo: 'Marcar para reemplazar a la versión 1'
      },
      {
        etiqueta: 'Versión mostrada en la lista',
        como: 'Cada registro indica Versión n, fecha, creador y etiqueta Vigente u Histórica.',
        ejemplo: 'Versión 2 · Vigente'
      }
    ],
    acciones: [
      'Crea la versión con Crear versión.',
      'Activar una versión pide confirmación y afecta solo a préstamos nuevos.',
      'Si sales sin guardar el texto, el sistema ofrece Seguir editando o Descartar cambios.'
    ]
  },
  {
    titulo: 'Informes',
    texto: 'Consulta la base en vivo y exporta resultados. Hay un máximo de 500 filas por consulta.',
    selector: '[data-tutorial="reportes-filtros"]',
    ruta: '/reportes/inventario',
    permiso: 'reportes.ver',
    campos: [
      {
        etiqueta: 'Buscar',
        como: 'Texto libre para folio, artículo, solicitante u otro dato según el informe. Hasta 120 caracteres.',
        ejemplo: 'PRE-2026-0001'
      },
      {
        etiqueta: 'Desde / Hasta',
        como: 'Rango de fechas en formato AAAA-MM-DD. Úsalo para acotar movimientos o solicitudes.',
        ejemplo: 'Desde 2026-01-01; Hasta 2026-12-31'
      },
      {
        etiqueta: 'Área / Categoría',
        como: 'Filtros por catálogo. Déjalos en Todas para ver todo.',
        ejemplo: 'Área: Almacén central'
      },
      {
        etiqueta: 'Estado',
        como: 'Aparece al pulsar Más filtros. Las opciones dependen del informe.',
        ejemplo: 'En préstamo'
      },
      {
        etiqueta: 'Tipo de movimiento',
        como: 'Solo en el informe de movimientos.',
        ejemplo: 'Transferencia'
      },
      {
        etiqueta: 'Condición',
        como: 'Solo en el informe de devoluciones.',
        ejemplo: 'Dañado'
      },
      {
        etiqueta: 'Tipo de incidencia / Gravedad',
        como: 'Solo en el informe de incidencias.',
        ejemplo: 'Extravío / Alta'
      }
    ],
    acciones: [
      'Pulsa Consultar para aplicar los filtros.',
      'Exportar CSV descarga sigai-{tipo}-{fecha}.csv si tu rol tiene permiso de exportación.',
      'Mostrar despliega el análisis por categoría.'
    ]
  },
  {
    titulo: 'Historial y auditoría',
    texto: 'Cada acción relevante queda registrada. Los eventos no se editan ni se eliminan.',
    selector: 'main form',
    ruta: '/auditoria',
    permiso: 'auditoria.ver',
    campos: [
      {
        etiqueta: 'Buscar',
        como: 'Filtra por descripción, acción o entidad. Hasta 120 caracteres.',
        ejemplo: 'prestamo_entregado'
      },
      {
        etiqueta: 'Desde / Hasta',
        como: 'Rango de fechas del evento en formato AAAA-MM-DD.',
        ejemplo: 'Desde 2026-11-01; Hasta 2026-11-30'
      },
      {
        etiqueta: 'Acción',
        como: 'Nombre exacto de la acción registrada. Hasta 80 caracteres.',
        ejemplo: 'incidencia_resuelta'
      },
      {
        etiqueta: 'Chips por módulo',
        como: 'Filtran por Inventario, Apartados, Préstamos, Devoluciones, Incidencias o Administración.',
        ejemplo: 'Préstamos (12)'
      }
    ],
    acciones: [
      'Pulsa una fila para ver Valores anteriores, Valores nuevos, usuario, IP y fecha.',
      'Usa Anterior y Siguiente para paginar; la vista muestra 25 eventos por página.'
    ]
  },
  {
    titulo: 'Cambiar contraseña',
    texto: 'Define una contraseña propia. Este paso aparece sola al primer ingreso y también desde el menú de cuenta.',
    selector: 'main form',
    ruta: '/cambiar-password',
    campos: [
      {
        etiqueta: 'Contraseña actual *',
        como: 'La contraseña vigente de tu cuenta antes del cambio.',
        ejemplo: 'Tu contraseña vigente'
      },
      {
        etiqueta: 'Contraseña nueva *',
        como: 'Entre 10 y 200 caracteres, con al menos una letra y un número. Debe diferir de la anterior.',
        ejemplo: 'Seguro2026',
        evitar: 'La contraseña inicial o una contraseña corta sin números.'
      },
      {
        etiqueta: 'Confirmar contraseña *',
        como: 'Repite exactamente la contraseña nueva.',
        ejemplo: 'Seguro2026',
        evitar: 'Una versión distinta con espacios o mayúsculas cambiadas.'
      }
    ],
    acciones: [
      'Guardar y volver a ingresar cierra las sesiones y te devuelve al inicio de sesión.'
    ]
  },
  {
    titulo: 'Tu cuenta',
    texto: 'Desde el menú de cuenta cambias tu contraseña, vuelves a abrir esta guía y cierras sesión de forma segura.',
    selector: '[data-tutorial="cuenta-trigger"]',
    ruta: '/',
    acciones: [
      'Cambiar contraseña abre el formulario de seguridad de la cuenta.',
      'Guía rápida vuelve a mostrar este recorrido cuando lo necesites.',
      'Cerrar sesión pide confirmación porque se pierden los cambios sin guardar.'
    ]
  }
]

const activo = ref(false)
const indice = ref(0)
const campoIndice = ref(0)
let vigilandoRuta = false
let vigilandoAuto = false
let ultimoUsuarioAuto: number | null = null

export function useTutorial() {
  const auth = useAuth()
  const ruta = useRoute()
  const shell = useShell()
  const pasos = computed(() => PASOS.filter((paso) => !paso.permiso || auth.tienePermiso(paso.permiso)))
  const paso = computed(() => pasos.value[indice.value] ?? null)
  const campos = computed(() => paso.value?.campos ?? [])
  const campoActual = computed(() => campos.value[campoIndice.value] ?? null)
  const totalCampos = computed(() => campos.value.length)
  const selector = computed(() => {
    const campo = campoActual.value
    if (!campo) return paso.value?.selector ?? ''
    return campo.selector ?? `label:${campo.etiqueta}`
  })
  const esUltimo = computed(() => indice.value >= pasos.value.length - 1 && !campoActual.value)

  function abrir() {
    indice.value = 0
    campoIndice.value = 0
    activo.value = true
  }

  async function finalizar() {
    activo.value = false
    campoIndice.value = 0
    try {
      await auth.marcarTutorial(true)
    } catch {
      // Si falla el registro, la guía no bloquea el trabajo del usuario.
    }
  }

  function retroceder() {
    if (campoIndice.value > 0) {
      campoIndice.value -= 1
      return
    }
    if (indice.value > 0) {
      indice.value -= 1
      const total = pasos.value[indice.value]?.campos?.length ?? 0
      campoIndice.value = total > 0 ? total : 0
    }
  }

  async function siguiente() {
    if (campoActual.value && campoIndice.value < totalCampos.value - 1) {
      campoIndice.value += 1
      return
    }
    if (esUltimo.value) {
      await finalizar()
      return
    }
    indice.value += 1
    campoIndice.value = 0
  }

  if (import.meta.client && !vigilandoRuta) {
    vigilandoRuta = true
    watch([activo, () => paso.value?.ruta, campoIndice], async () => {
      if (!activo.value || !paso.value) return
      shell.mostrar()
      if (ruta.path !== paso.value.ruta) await navigateTo(paso.value.ruta)
    }, { flush: 'post' })
  }

  function observarPrimerAcceso() {
    if (!import.meta.client || vigilandoAuto) return
    vigilandoAuto = true
    watch([() => auth.usuario.value?.id, () => ruta.path], ([id]) => {
      const usuario = auth.usuario.value
      if (!id || !usuario) {
        ultimoUsuarioAuto = null
        return
      }
      if (usuario.debe_cambiar_password || usuario.tutorial_visto) return
      if (['/login', '/cambiar-password'].includes(ruta.path)) return
      if (ultimoUsuarioAuto === id) return
      ultimoUsuarioAuto = id
      setTimeout(() => abrir(), 650)
    }, { immediate: true })
  }

  return {
    activo, indice, campoIndice, pasos, paso, campos, campoActual, totalCampos, selector,
    esUltimo, abrir, siguiente, retroceder, finalizar, observarPrimerAcceso
  }
}
