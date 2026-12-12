/* ==========================================================================
   CLINOVA — Configuración de la tienda
   Todo lo que quieras ajustar sin tocar el código está aquí.
   ========================================================================== */

window.CLINOVA_CONFIG = {
  /* --- Conexión con la app ---------------------------------------------
     Mientras esté vacío, la tienda funciona sola: usa catalogo.js y los
     pedidos se guardan en el navegador del cliente y se envían por WhatsApp.

     Conectada al sistema CLINOVA (app.clinova.com.gt, repo servimedic):
     el catálogo, las fotos, la existencia, los precios, las promociones y
     los cupones se manejan en el módulo "Tienda en línea" del sistema, y
     los pedidos llegan ahí mismo.
     Si el sistema no responde, la tienda usa catalogo.js como respaldo y
     el pedido se envía por WhatsApp como antes.
     La tienda llamará a:
       GET  API_URL?a=catalogo            → { categorias, productos }
       POST API_URL?a=pedido              → { ok, numero, total, ... }
       GET  API_URL?a=estado&numero=XXX   → { ok, estado }
       POST API_URL?a=cupon               → { ok, descuento, mensaje }
  ----------------------------------------------------------------------- */
  API_URL: 'https://app.clinova.com.gt/api/tienda.php',

  /* --- WhatsApp ------------------------------------------------------- */
  WHATSAPP_PEDIDOS: '50259167747',      // recibe los pedidos de la tienda
  WHATSAPP_CITAS: '50250525292',
  WHATSAPP_SUEROTERAPIA: '50247217618',

  /* --- Datos de contacto (pie de página) ------------------------------- */
  TELEFONOS: ['3404-9600', '5915-2494'],
  DIRECCION: '7ma. Av. 7-25 Zona 1, Huehuetenango',
  HORARIO: 'Lun — Dom, 8:00 — 20:00',

  /* --- Moneda ----------------------------------------------------------- */
  MONEDA: 'GTQ',
  SIMBOLO: 'Q',

  /* --- Envío --------------------------------------------------------------
     costo:        precio del envío en quetzales. null = "se confirma por
                   WhatsApp" (no se suma al total).
     gratisDesde:  monto mínimo para envío gratis. null = sin envío gratis
                   (no se muestra la barra de progreso).
  ----------------------------------------------------------------------- */
  ENVIO: {
    costo: null,
    gratisDesde: null
  },

  /* --- Métodos de pago que aparecen en el checkout -------------------- */
  METODOS_PAGO: [
    { id: 'efectivo', nombre: 'Efectivo contra entrega', icono: 'fa-money-bill-wave' },
    { id: 'transferencia', nombre: 'Transferencia o depósito', icono: 'fa-building-columns' },
    { id: 'tarjeta', nombre: 'Tarjeta contra entrega', icono: 'fa-credit-card' }
  ],

  /* --- Cupones ------------------------------------------------------------
     Se crean en el sistema (Tienda en línea → Cupones) y se validan allí.
     El campo solo aparece cuando API_URL está configurado.
  ----------------------------------------------------------------------- */
  CUPONES: true,

  /* --- Prefijo del número de pedido (CL-AAMMDD-XXXX) ------------------ */
  PREFIJO_PEDIDO: 'CL',

  /* --- Galería (imágenes en assets/images/feed/imagenN.jpeg) ---------- */
  GALERIA_TOTAL: 90,

  /* --- Dominio público (para enlaces compartidos) ---------------------- */
  SITIO: 'https://clinova.com.gt'
};

window.CLINOVA_DEPARTAMENTOS = [
  'Alta Verapaz', 'Baja Verapaz', 'Chimaltenango', 'Chiquimula', 'El Progreso',
  'Escuintla', 'Guatemala', 'Huehuetenango', 'Izabal', 'Jalapa', 'Jutiapa',
  'Petén', 'Quetzaltenango', 'Quiché', 'Retalhuleu', 'Sacatepéquez',
  'San Marcos', 'Santa Rosa', 'Sololá', 'Suchitepéquez', 'Totonicapán', 'Zacapa'
];
