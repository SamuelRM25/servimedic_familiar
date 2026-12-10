/* ==========================================================================
   CLINOVA — Catálogo local
   --------------------------------------------------------------------------
   Este archivo es la "fuente de verdad" de la tienda mientras no esté
   conectada la app. Para cambiar un precio, agregar un producto o moverlo
   de categoría, solo edita este archivo.

   Cuando la app esté lista (CONFIG.API_URL en config.js), el catálogo se
   pedirá al servidor y este archivo quedará como respaldo.

   Estructura:
     categorias:  [{ id, corto (nombre en los filtros), nombre, descripcion, icono (Font Awesome), color }]
     productos:   [{
        id, nombre, corto (opcional: texto corto para la etiqueta del frasco),
        categoria, etiqueta (opcional), descripcion,
        presentaciones: [{ id, nombre, precio, stock (opcional) }]
     }]
   - "id" de presentación es lo que guarda el carrito. No lo cambies si ya
     hay clientes con ese producto en su carrito (se quitaría solo).
   - "stock": si lo pones, la tienda no deja agregar más de esa cantidad.
     Si lo dejas sin poner, no hay límite. stock: 0 = agotado.
   ========================================================================== */

window.CLINOVA_CATALOGO = {
  actualizado: '2026-12-10',

  categorias: [
    {
      id: 'vitaminas',
      corto: 'Vitaminas',
      nombre: 'Vitaminas y antioxidantes',
      descripcion: 'Vitamina C, glutatión, complejo B, NAD y más.',
      icono: 'fa-bolt',
      color: '#FF6B1A'
    },
    {
      id: 'aminoacidos',
      corto: 'Aminoácidos',
      nombre: 'Aminoácidos',
      descripcion: 'L-Carnitina, L-Lisina y N-Acetil Cisteína.',
      icono: 'fa-dna',
      color: '#1E88FF'
    },
    {
      id: 'minerales',
      corto: 'Minerales',
      nombre: 'Minerales y oligoelementos',
      descripcion: 'Zinc, selenio, magnesio, potasio y trazas.',
      icono: 'fa-atom',
      color: '#0FA37F'
    },
    {
      id: 'especiales',
      corto: 'Especiales',
      nombre: 'Quelantes y especiales',
      descripcion: 'EDTA, DMSO, azul de metileno y otros.',
      icono: 'fa-flask',
      color: '#7C3AED'
    }
  ],

  productos: [
    /* ---------------- Vitaminas y antioxidantes ---------------- */
    {
      id: 'ascorbato-de-sodio',
      corto: 'Ascorbato',
      nombre: 'Ascorbato de Sodio',
      etiqueta: 'Vitamina C',
      categoria: 'vitaminas',
      descripcion: 'Ascorbato de sodio 500 mg/ml, de origen alemán.',
      presentaciones: [
        { id: 'ascorbato-500-50', nombre: '500 mg/ml · 50 ml (Alemana)', precio: 550 },
        { id: 'ascorbato-500-100', nombre: '500 mg/ml · 100 ml (Alemana)', precio: 850 }
      ]
    },
    {
      id: 'glutation',
      nombre: 'Glutatión',
      categoria: 'vitaminas',
      descripcion: 'Glutatión en dos presentaciones.',
      presentaciones: [
        { id: 'glutation-10', nombre: '10 ml', precio: 395 },
        { id: 'glutation-50', nombre: '50 ml', precio: 995 }
      ]
    },
    {
      id: 'complejo-b',
      nombre: 'Complejo B',
      etiqueta: 'B1 · B6 · B12',
      categoria: 'vitaminas',
      descripcion: 'Complejo B con vitaminas B1, B6 y B12.',
      presentaciones: [
        { id: 'complejo-b-10', nombre: '10 ml', precio: 390 }
      ]
    },
    {
      id: 'acido-alfalipoico',
      corto: 'Alfalipoico',
      nombre: 'Ácido Alfalipoico',
      categoria: 'vitaminas',
      descripcion: 'Ácido alfalipoico, 1 ml = 60 mg.',
      presentaciones: [
        { id: 'alfalipoico-10', nombre: '10 ml · 60 mg/ml', precio: 450 }
      ]
    },
    {
      id: 'nad',
      nombre: 'NAD',
      categoria: 'vitaminas',
      descripcion: 'NAD en presentación de 10 ml.',
      presentaciones: [
        { id: 'nad-10', nombre: '10 ml', precio: 1500 }
      ]
    },
    {
      id: 'colina',
      nombre: 'Colina',
      categoria: 'vitaminas',
      descripcion: 'Colina 40 mg/ml.',
      presentaciones: [
        { id: 'colina-10', nombre: '10 ml · 40 mg/ml', precio: 390 }
      ]
    },
    {
      id: 'vitafusin',
      nombre: 'Vitafusin',
      categoria: 'vitaminas',
      descripcion: 'Vitafusin en presentación de 5 ml.',
      presentaciones: [
        { id: 'vitafusin-5', nombre: '5 ml', precio: 145 }
      ]
    },

    /* ---------------- Aminoácidos ---------------- */
    {
      id: 'l-carnitina',
      corto: 'L-Carnitina',
      nombre: 'L-Carnitina Clorhidrato',
      categoria: 'aminoacidos',
      descripcion: 'L-Carnitina clorhidrato 300 mg.',
      presentaciones: [
        { id: 'l-carnitina-10', nombre: '10 ml · 300 mg', precio: 390 }
      ]
    },
    {
      id: 'l-lisina',
      nombre: 'L-Lisina',
      categoria: 'aminoacidos',
      descripcion: 'L-Lisina, 1 ml = 300 mg.',
      presentaciones: [
        { id: 'l-lisina-10', nombre: '10 ml · 300 mg/ml', precio: 425 }
      ]
    },
    {
      id: 'cisteina-nac',
      corto: 'NAC',
      nombre: 'Cisteína NAC',
      etiqueta: 'N-Acetil Cisteína',
      categoria: 'aminoacidos',
      descripcion: 'N-Acetil Cisteína 150 mg/ml.',
      presentaciones: [
        { id: 'nac-10', nombre: '10 ml · 150 mg/ml', precio: 390 }
      ]
    },

    /* ---------------- Minerales y oligoelementos ---------------- */
    {
      id: 'zinc',
      nombre: 'Zinc',
      categoria: 'minerales',
      descripcion: 'Zinc 10 mg/ml.',
      presentaciones: [
        { id: 'zinc-10', nombre: '10 ml · 10 mg/ml', precio: 390 }
      ]
    },
    {
      id: 'selenio-organico',
      corto: 'Selenio',
      nombre: 'Selenio Orgánico',
      categoria: 'minerales',
      descripcion: 'Selenio orgánico 150 mcg/ml.',
      presentaciones: [
        { id: 'selenio-10', nombre: '10 ml · 150 mcg/ml', precio: 390 }
      ]
    },
    {
      id: 'sulfato-de-manganeso',
      corto: 'Manganeso',
      nombre: 'Sulfato de Manganeso',
      categoria: 'minerales',
      descripcion: 'Sulfato de manganeso 500 mg/ml.',
      presentaciones: [
        { id: 'manganeso-10', nombre: '10 ml · 500 mg/ml', precio: 390 }
      ]
    },
    {
      id: 'cloruro-de-magnesio',
      corto: 'Magnesio',
      nombre: 'Cloruro de Magnesio 10%',
      categoria: 'minerales',
      descripcion: 'Cloruro de magnesio al 10%.',
      presentaciones: [
        { id: 'magnesio-50', nombre: '50 ml', precio: 550 }
      ]
    },
    {
      id: 'cloruro-de-potasio',
      corto: 'Potasio',
      nombre: 'Cloruro de Potasio 10%',
      categoria: 'minerales',
      descripcion: 'Cloruro de potasio al 10%.',
      presentaciones: [
        { id: 'potasio-50', nombre: '50 ml', precio: 550 }
      ]
    },
    {
      id: 'tracefusin',
      nombre: 'Tracefusin',
      categoria: 'minerales',
      descripcion: 'Tracefusin en presentación de 20 ml.',
      presentaciones: [
        { id: 'tracefusin-20', nombre: '20 ml', precio: 130 }
      ]
    },

    /* ---------------- Quelantes y especiales ---------------- */
    {
      id: 'edta',
      corto: 'EDTA',
      nombre: 'EDTA 30%',
      categoria: 'especiales',
      descripcion: 'EDTA al 30%.',
      presentaciones: [
        { id: 'edta-50', nombre: '50 ml', precio: 690 }
      ]
    },
    {
      id: 'dmso',
      nombre: 'DMSO',
      categoria: 'especiales',
      descripcion: 'DMSO en presentación de 50 ml.',
      presentaciones: [
        { id: 'dmso-50', nombre: '50 ml', precio: 690 }
      ]
    },
    {
      id: 'azul-de-metileno',
      corto: 'Metileno',
      nombre: 'Azul de Metileno',
      categoria: 'especiales',
      descripcion: 'Azul de metileno en presentación de 10 ml.',
      presentaciones: [
        { id: 'azul-metileno-10', nombre: '10 ml', precio: 450 }
      ]
    },
    {
      id: 'peroxido-de-hidrogeno',
      corto: 'H₂O₂',
      nombre: 'Peróxido de Hidrógeno',
      etiqueta: 'H₂O₂',
      categoria: 'especiales',
      descripcion: 'Peróxido de hidrógeno (H₂O₂) al 3.75%.',
      presentaciones: [
        { id: 'peroxido-375', nombre: '3.75%', precio: 550 }
      ]
    },
    {
      id: 'cafeina',
      nombre: 'Cafeína',
      categoria: 'especiales',
      descripcion: 'Cafeína 50 mg/ml.',
      presentaciones: [
        { id: 'cafeina-10', nombre: '10 ml · 50 mg/ml', precio: 390 }
      ]
    }
  ]
};
