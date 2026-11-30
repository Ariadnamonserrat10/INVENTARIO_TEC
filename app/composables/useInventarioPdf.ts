interface ArticuloPdf {
  codigo_inventario: string
  nombre_articulo: string
  categoria_nombre: string | null
  area_nombre: string | null
  cantidad_total: number
  cantidad_disponible: number
  cantidad_apartada: number
  cantidad_prestada: number
  estado: string
}

interface OpcionesPdf {
  filtros: Record<string, string | number>
  indicadores: Record<string, string | number | null>
  institucion: string
  sistema?: string
}

/**
 * Genera un PDF real del inventario, leyendo todas las páginas filtradas
 * desde la API (no sólo la página visible en pantalla).
 */
export async function exportarInventarioPdf(opciones: OpcionesPdf) {
  const { jsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')

  const articulos: ArticuloPdf[] = []
  let pagina = 1
  let paginas = 1
  do {
    const respuesta = await $fetch<{ items: ArticuloPdf[]; paginas: number }>('/api/inventario', {
      query: { ...opciones.filtros, pagina, limite: 100 },
      credentials: 'include'
    })
    articulos.push(...respuesta.items)
    paginas = respuesta.paginas
    pagina++
  } while (pagina <= paginas && paginas > 1)

  const documento = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const ancho = documento.internal.pageSize.getWidth()
  const ahora = new Date()

  // Cabecera institucional
  documento.setFillColor(28, 31, 36)
  documento.rect(0, 0, ancho, 34, 'F')
  documento.setTextColor(255, 255, 255)
  documento.setFont('helvetica', 'bold')
  documento.setFontSize(20)
  documento.text('INVENTARIO INSTITUCIONAL', 14, 15)
  documento.setFont('helvetica', 'normal')
  documento.setFontSize(9)
  documento.text(opciones.institucion || '', 14, 23)
  documento.text(`Generado: ${ahora.toLocaleString('es-MX')}`, ancho - 14, 15, { align: 'right' })
  documento.text(`${articulos.length} artículo(s) · ${opciones.sistema || 'SIGAI'}`, ancho - 14, 23, { align: 'right' })

  // Resumen ejecutivo
  const ind = opciones.indicadores
  const resumen = [
    ['TOTAL BIENES', String(ind.total_bienes ?? 0)],
    ['UNIDADES', String(ind.total_unidades ?? 0)],
    ['DISPONIBLES', String(ind.disponibles ?? 0)],
    ['APARTADAS', String(ind.apartados ?? 0)],
    ['PRESTADAS', String(ind.prestados ?? 0)],
    ['DAÑADAS', String(ind.danados ?? 0)]
  ]
  const anchoCelda = (ancho - 28) / resumen.length
  resumen.forEach((celda, indice) => {
    const etiqueta = celda[0] ?? ''
    const valor = celda[1] ?? '0'
    const x = 14 + indice * anchoCelda
    documento.setFillColor(243, 242, 239)
    documento.roundedRect(x, 40, anchoCelda - 2.5, 15, 2, 2, 'F')
    documento.setTextColor(110, 114, 122)
    documento.setFontSize(6.5)
    documento.setFont('helvetica', 'bold')
    documento.text(etiqueta, x + 3, 45)
    documento.setTextColor(28, 31, 36)
    documento.setFontSize(13)
    documento.text(valor, x + 3, 52)
  })

  const filtrosActivos = Object.entries(opciones.filtros)
    .filter(([clave, valor]) => !['pagina', 'limite'].includes(clave) && valor !== '' && valor !== null)
    .map(([clave, valor]) => `${clave}: ${valor}`)

  autoTable(documento, {
    startY: 60,
    head: [['CÓDIGO', 'ARTÍCULO', 'CATEGORÍA', 'ÁREA', 'TOTAL', 'DISP.', 'APART.', 'PREST.', 'ESTADO']],
    body: articulos.map((articulo) => [
      articulo.codigo_inventario,
      articulo.nombre_articulo,
      articulo.categoria_nombre ?? '—',
      articulo.area_nombre ?? '—',
      String(articulo.cantidad_total),
      String(articulo.cantidad_disponible),
      String(articulo.cantidad_apartada),
      String(articulo.cantidad_prestada),
      articulo.estado.replace(/_/g, ' ')
    ]),
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.2, lineColor: [220, 220, 220], lineWidth: 0.1 },
    headStyles: { fillColor: [28, 31, 36], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.5 },
    alternateRowStyles: { fillColor: [249, 249, 247] },
    margin: { left: 14, right: 14, top: 60, bottom: 18 },
    didDrawPage: (datos) => {
      documento.setFontSize(7.5)
      documento.setTextColor(120, 120, 120)
      documento.text(`Página ${datos.pageNumber}`, 14, documento.internal.pageSize.getHeight() - 8)
      if (filtrosActivos.length) {
        documento.text(`Filtros: ${filtrosActivos.join(' · ')}`, ancho / 2, documento.internal.pageSize.getHeight() - 8, { align: 'center' })
      }
    }
  })

  const nombre = `SIGAI_Inventario_${ahora.toISOString().slice(0, 10)}.pdf`
  documento.save(nombre)
  return nombre
}
