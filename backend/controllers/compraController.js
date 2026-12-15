const pool = require('../db');

/**
 * Obtiene todas las compras con sus detalles y nombre del proveedor
 */
const getCompras = async (req, res) => {
  try {
    const { rows: compras } = await pool.query(`
      SELECT 
        c.numero_orden, 
        c.estado_compra, 
        c.estado_pago, 
        c.total, 
        c.fecha,
        c.numero_factura,
        c.fecha_factura,
        c.moneda,
        c.forma_pago,
        c.flete,
        c.miscelaneos,
        c.bonificacion,
        c.impuestos,
        c.dias_credito,
        c.fecha_vencimiento,
        c.fecha_pago,
        p.nombre as proveedor_nombre
      FROM Compra c
      LEFT JOIN Proveedor p ON c.idProveedor = p.idProveedor
      ORDER BY c.fecha DESC
    `);

    // Obtener detalles para cada compra (puede optimizarse con json_agg en una sola query)
    const result = await Promise.all(compras.map(async (compra) => {
      const { rows: detalles } = await pool.query(`
        SELECT 
          d.cantidad, 
          d.precio_unitario, 
          d.total,
          pr.nombre as producto_nombre
        FROM DetalleCompra d
        LEFT JOIN Productos pr ON d.idProductos = pr.idProductos
        WHERE d.numero_orden = $1
      `, [compra.numero_orden]);

      return {
        ...compra,
        productos: detalles
      };
    }));

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/**
 * Crea una nueva orden de compra y sus detalles
 * Aumenta el stock de los productos
 */
const createCompra = async (req, res) => {
  const {
    idProveedor,
    estado_compra,
    estado_pago,
    total,
    productos,
    numero_factura,
    fecha_factura,
    moneda,
    forma_pago,
    flete,
    miscelaneos,
    bonificacion,
    impuestos,
    dias_credito,
    fecha_vencimiento,
  } = req.body;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const estadoPagoFinal =
      estado_pago || (forma_pago === 'Crédito' ? 'Pendiente' : 'Pagado');

    // 1. Crear la Compra con datos de factura, crédito y forma de pago
    const insertCompra = await client.query(
      `INSERT INTO Compra (
         idProveedor, estado_compra, estado_pago, total,
         numero_factura, fecha_factura, moneda, forma_pago,
         flete, miscelaneos, bonificacion, impuestos,
         dias_credito, fecha_vencimiento, fecha_pago
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       RETURNING numero_orden, fecha`,
      [
        idProveedor ? Number(idProveedor) : null,
        estado_compra || 'Recibido',
        estadoPagoFinal,
        Number(total || 0),
        numero_factura || null,
        fecha_factura || null,
        moneda || 'Pesos (MXN)',
        forma_pago || 'Efectivo',
        Number(flete || 0),
        Number(miscelaneos || 0),
        Number(bonificacion || 0),
        Number(impuestos || 0),
        forma_pago === 'Crédito' ? Number(dias_credito || 0) : 0,
        forma_pago === 'Crédito' ? fecha_vencimiento || null : null,
        estadoPagoFinal === 'Pagado' ? new Date() : null,
      ]
    );

    const newCompraId = insertCompra.rows[0].numero_orden;

    // 2. Insertar Detalles y Actualizar Stock, Cantidad Comprada y Precios
    for (const prod of productos || []) {
      const cantidad = Number(prod.cantidad || 0);
      const costo = Number(prod.costo || 0);
      const importe = Number(prod.total ?? cantidad * costo);
      const precioVenta = prod.precio_venta !== undefined && prod.precio_venta !== '' ? Number(prod.precio_venta) : null;

      await client.query(
        `INSERT INTO DetalleCompra (numero_orden, idProductos, cantidad, precio_unitario, total)
         VALUES ($1, $2, $3, $4, $5)`,
        [newCompraId, Number(prod.productoId), cantidad, costo, importe]
      );

      await client.query(
        `UPDATE Productos
         SET
           stock_actual = COALESCE(stock_actual, 0) + $1,
           cantidad_comprada = COALESCE(cantidad_comprada, 0) + $1,
           precio_unitario = CASE WHEN $2 > 0 THEN $2 ELSE precio_unitario END,
           precio_venta = CASE WHEN $3 IS NOT NULL AND $3 > 0 THEN $3 ELSE precio_venta END
         WHERE idProductos = $4`,
        [cantidad, costo, precioVenta, Number(prod.productoId)]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ success: true, numero_orden: newCompraId });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
};

/**
 * Obtiene los productos con bajo stock
 */
const getBajoStock = async (req, res) => {
  try {
    const { rows: bajoStock } = await pool.query(`
      SELECT 
        idProductos as id, 
        nombre, 
        stock_actual, 
        stock_minimo, 
        precio_unitario,
        (stock_minimo - stock_actual) as sugerido,
        (stock_minimo - stock_actual) * precio_unitario as costo_total
      FROM Productos 
      WHERE stock_minimo > 0 AND stock_actual < stock_minimo
      ORDER BY stock_actual ASC
      LIMIT 50
    `);
    res.json(bajoStock);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/**
 * Marca una compra a crédito como pagada
 */
const pagarCompra = async (req, res) => {
  const { id } = req.params;
  const { forma_pago } = req.body || {};
  try {
    const { rows } = await pool.query(
      `UPDATE Compra
       SET
         estado_pago = 'Pagado',
         forma_pago = COALESCE($1, forma_pago),
         fecha_pago = NOW()
       WHERE numero_orden = $2
       RETURNING numero_orden, estado_pago, forma_pago, fecha_pago`,
      [forma_pago || 'Efectivo', Number(id)]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Compra no encontrada' });
    }
    res.json({ success: true, compra: rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

module.exports = {
  getCompras,
  createCompra,
  getBajoStock,
  pagarCompra,
};
