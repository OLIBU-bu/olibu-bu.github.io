/* OLIBU — Promociones clicables para el carrito web */
(function () {
  'use strict';

  const REST = SB_URL + '/rest/v1/';
  const headers = {
    apikey: SB_KEY,
    Authorization: 'Bearer ' + SB_KEY,
    'Content-Type': 'application/json'
  };

  function avisar(message) {
    if (typeof mostrarToast === 'function') mostrarToast(message);
    else window.alert(message);
  }

  async function obtenerPromocion(id) {
    const response = await fetch(
      REST + 'promociones?select=id,titulo,tipo,activo,fecha_inicio,fecha_fin,modalidad_precio,precio_paquete&id=eq.' + encodeURIComponent(id) + '&tipo=eq.compra_directa&activo=eq.true',
      { headers, cache: 'no-store' }
    );
    if (!response.ok) throw new Error('No se pudo comprobar la vigencia de la promoción.');
    const rows = await response.json();
    if (!rows.length) throw new Error('Esta promoción ya no está disponible.');
    const promo = rows[0];
    const now = Date.now();
    if (promo.fecha_inicio && new Date(promo.fecha_inicio).getTime() > now) throw new Error('Esta promoción aún no está vigente.');
    if (promo.fecha_fin && new Date(promo.fecha_fin).getTime() <= now) throw new Error('Esta promoción ya venció.');
    return promo;
  }

  async function agregarPromocionWeb(id) {
    try {
      if (!Array.isArray(productos) || !productos.length) throw new Error('Estamos cargando el catálogo. Intenta nuevamente en unos segundos.');
      const promo = await obtenerPromocion(id);
      const response = await fetch(
        REST + 'promocion_productos?select=producto_id,cantidad,precio_promocional&promocion_id=eq.' + encodeURIComponent(id),
        { headers, cache: 'no-store' }
      );
      if (!response.ok) throw new Error('No se pudieron cargar los productos de esta promoción.');
      const asociaciones = await response.json();
      if (!Array.isArray(asociaciones) || !asociaciones.length) throw new Error('Esta promoción todavía no tiene productos asociados.');

      const lineas = asociaciones.map(function (asociacion) {
        const producto = productos.find(function (p) { return String(p.id) === String(asociacion.producto_id); });
        const cantidad = Number(asociacion.cantidad);
        if (!producto || !Number.isInteger(cantidad) || cantidad < 1) throw new Error('Uno de los productos de la promoción ya no está disponible en la tienda.');
        if (producto.stock != null && Number(producto.stock) < cantidad) throw new Error('Stock insuficiente para ' + producto.nombre + '.');
        const precioPromocional = asociacion.precio_promocional == null ? null : Number(asociacion.precio_promocional);
        if (promo.modalidad_precio === 'por_producto' && (!Number.isFinite(precioPromocional) || precioPromocional <= 0)) {
          throw new Error('La promoción tiene un precio especial pendiente de configurar.');
        }
        return {
          id: producto.id,
          nombre: producto.nombre,
          imagen: producto.imagen,
          cantidad: cantidad,
          precioNormal: obtenerPrecio(producto, cantidad),
          precioPromocional: precioPromocional
        };
      });

      const precioPaquete = Number(promo.precio_paquete);
      if (promo.modalidad_precio === 'paquete' && (!Number.isFinite(precioPaquete) || precioPaquete <= 0)) {
        throw new Error('El precio del paquete no está configurado correctamente.');
      }

      const existentes = Array.isArray(carritoPromos) ? carritoPromos : [];
      const existente = existentes.find(function (p) { return p.id === promo.id; });
      const nuevaCantidad = existente ? existente.cantidadPaquetes + 1 : 1;
      for (const linea of lineas) {
        const producto = productos.find(function (p) { return String(p.id) === String(linea.id); });
        if (producto && producto.stock != null && Number(producto.stock) < linea.cantidad * nuevaCantidad) {
          throw new Error('No hay stock suficiente para agregar otro pack de ' + promo.titulo + '.');
        }
      }

      if (existente) {
        existente.cantidadPaquetes = nuevaCantidad;
      } else {
        carritoPromos.push({
          id: promo.id,
          titulo: promo.titulo || 'Promoción OLIBU',
          modalidad: promo.modalidad_precio,
          precioPaquete: precioPaquete,
          cantidadPaquetes: 1,
          productos: lineas
        });
      }

      actualizarCarrito();
      if (typeof toggleCarrito === 'function' && !document.getElementById('carrito')?.classList.contains('activo')) toggleCarrito();
      avisar('🎁 ' + (promo.titulo || 'Promoción') + ' agregado al carrito.');
    } catch (error) {
      console.error('OLIBU promoción:', error);
      avisar(error.message || 'No se pudo agregar la promoción.');
    }
  }

  window.agregarPromocionWeb = agregarPromocionWeb;
})();
