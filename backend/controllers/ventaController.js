const pool = require('../db');

/**
 * GET /api/ventas
 */
const getVentas = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        v.idVenta AS id,
        v.total,
        v.metodo_pago,
        v.fecha,
        v.id_cliente_credito,
        COALESCE(
          NULLIF(TRIM(cc.nombre_corto), ''),
          NULLIF(TRIM(CONCAT_WS(' ', cc.nombres, cc.apellido_paterno, cc.apellido_materno)), ''),
          u.nombre,
          'Mostrador'
        ) AS cliente,
        COALESCE(cc.email, u.email) AS cliente_correo,
        cc.tarjeta AS cliente_tarjeta,
        STRING_AGG(p.nombre, ', ') AS producto_nombre
      FROM Venta v
      LEFT JOIN Usuarios u ON v.idUsuarios = u.idUsuarios
      LEFT JOIN public.clientes_credito cc ON v.id_cliente_credito = cc.id
      LEFT JOIN DetalleVenta dv ON v.idVenta = dv.idVenta
      LEFT JOIN Productos p ON dv.idProductos = p.idProductos
      GROUP BY v.idVenta, u.nombre, u.email, cc.nombre_corto, cc.nombres, cc.apellido_paterno, cc.apellido_materno, cc.email, cc.tarjeta
      ORDER BY v.idVenta DESC
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/**
 * POST /api/ventas
 * metodo_pago: 1 = Efectivo, 2 = Tarjeta, 3 = Crédito
 */
const createVenta = async (req, res) => {
  const { idUsuarios, id_cliente_credito, metodo_pago, total, productos } = req.body;
  const totalNum = Number(total || 0);
  const esCredito = Number(metodo_pago) === 3;

  if (esCredito && !id_cliente_credito) {
    return res.status(400).json({
      error: 'Debes seleccionar un cliente con crédito para completar una venta a crédito.',
    });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Validar crédito disponible si la venta es a crédito
    if (esCredito) {
      const cliRes = await client.query(
        `SELECT id, nombres, apellido_paterno, limite_credito, saldo_actual, credito_activo
         FROM public.clientes_credito
         WHERE id = $1
         FOR UPDATE`,
        [id_cliente_credito]
      );

      if (cliRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Cliente de crédito no encontrado.' });
      }

      const cli = cliRes.rows[0];
      if (!cli.credito_activo) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'El crédito de este cliente está suspendido.' });
      }

      const disponible = Number(cli.limite_credito || 0) - Number(cli.saldo_actual || 0);
      if (totalNum > disponible) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: `Crédito insuficiente. Disponible: $${disponible.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN.`,
        });
      }
    }

    // 1. Insertar Venta
    const resultVenta = await client.query(
      `INSERT INTO Venta (idUsuarios, id_cliente_credito, metodo_pago, total)
       VALUES ($1, $2, $3, $4) RETURNING idVenta`,
      [idUsuarios || null, esCredito ? id_cliente_credito : null, metodo_pago, Math.round(totalNum)]
    );
    const idVenta = resultVenta.rows[0].idventa;

    // 2. Insertar DetalleVenta y descontar stock
    for (const prod of productos) {
      await client.query(
        `INSERT INTO DetalleVenta (idVenta, idProductos, cantidad, precio_unitario, subtotal)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          idVenta,
          prod.idproductos,
          prod.cantidad,
          Math.round(Number(prod.precio_venta || 0)),
          Math.round(Number(prod.subtotal || 0)),
        ]
      );

      await client.query(
        'UPDATE Productos SET stock_actual = stock_actual - $1 WHERE idProductos = $2',
        [prod.cantidad, prod.idproductos]
      );
    }

    // 3. Si es venta a crédito, cargar al saldo del cliente y registrar movimiento
    if (esCredito) {
      await client.query(
        `UPDATE public.clientes_credito
         SET saldo_actual = saldo_actual + $1, updated_at = now()
         WHERE id = $2`,
        [totalNum, id_cliente_credito]
      );

      await client.query(
        `INSERT INTO public.pagos_cliente_credito
          (id_cliente_credito, id_venta, tipo, monto, metodo_pago, referencia, notas)
         VALUES ($1, $2, 'cargo', $3, 'Crédito', $4, 'Venta a crédito en Punto de Venta')`,
        [id_cliente_credito, idVenta, totalNum, `Venta #${idVenta}`]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ success: true, idVenta });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
};

module.exports = { getVentas, createVenta };
