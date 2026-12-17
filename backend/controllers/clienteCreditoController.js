const pool = require('../db');

/**
 * GET /api/clientes-credito
 * Lista todos los clientes de crédito junto con su resumen de visitas de los últimos 3 meses.
 */
const getClientesCredito = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        cc.*,
        COALESCE(v_stats.visitas_mes_actual, 0)::int AS visitas_mes_actual,
        COALESCE(v_stats.total_mes_actual, 0)::numeric(12,2) AS total_mes_actual,
        COALESCE(v_stats.visitas_mes_anterior, 0)::int AS visitas_mes_anterior,
        COALESCE(v_stats.total_mes_anterior, 0)::numeric(12,2) AS total_mes_anterior,
        COALESCE(v_stats.visitas_hace_2_meses, 0)::int AS visitas_hace_2_meses,
        COALESCE(v_stats.total_hace_2_meses, 0)::numeric(12,2) AS total_hace_2_meses
      FROM public.clientes_credito cc
      LEFT JOIN LATERAL (
        SELECT
          COUNT(*) FILTER (
            WHERE date_trunc('month', v.fecha) = date_trunc('month', CURRENT_DATE)
          ) AS visitas_mes_actual,
          SUM(v.total) FILTER (
            WHERE date_trunc('month', v.fecha) = date_trunc('month', CURRENT_DATE)
          ) AS total_mes_actual,
          COUNT(*) FILTER (
            WHERE date_trunc('month', v.fecha) = date_trunc('month', CURRENT_DATE - INTERVAL '1 month')
          ) AS visitas_mes_anterior,
          SUM(v.total) FILTER (
            WHERE date_trunc('month', v.fecha) = date_trunc('month', CURRENT_DATE - INTERVAL '1 month')
          ) AS total_mes_anterior,
          COUNT(*) FILTER (
            WHERE date_trunc('month', v.fecha) = date_trunc('month', CURRENT_DATE - INTERVAL '2 months')
          ) AS visitas_hace_2_meses,
          SUM(v.total) FILTER (
            WHERE date_trunc('month', v.fecha) = date_trunc('month', CURRENT_DATE - INTERVAL '2 months')
          ) AS total_hace_2_meses
        FROM public.venta v
        WHERE v.id_cliente_credito = cc.id
      ) v_stats ON true
      ORDER BY cc.id ASC
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/**
 * GET /api/clientes-credito/:id/historial
 * Historial de cargos (ventas a crédito) y abonos del cliente.
 */
const getHistorialPagos = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `SELECT
         p.id,
         p.id_cliente_credito,
         p.id_venta,
         p.tipo,
         p.monto,
         p.metodo_pago,
         p.referencia,
         p.notas,
         p.fecha
       FROM public.pagos_cliente_credito p
       WHERE p.id_cliente_credito = $1
       ORDER BY p.fecha DESC, p.id DESC`,
      [id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/**
 * POST /api/clientes-credito
 * Registra un nuevo cliente con línea de crédito.
 */
const createClienteCredito = async (req, res) => {
  try {
    const b = req.body || {};
    const nombres = String(b.nombres || '').trim();
    if (!nombres) {
      return res.status(400).json({ error: 'El campo Nombres es obligatorio.' });
    }

    // Generar número de tarjeta correlativo (0001, 0002...) si viene vacío
    let tarjeta = String(b.tarjeta || '').trim();
    if (!tarjeta) {
      const nextRes = await pool.query(
        `SELECT COALESCE(MAX(CASE WHEN tarjeta ~ '^[0-9]+$' THEN tarjeta::int ELSE 0 END), 0) + 1 AS next_num
         FROM public.clientes_credito`
      );
      tarjeta = String(nextRes.rows[0].next_num).padStart(4, '0');
    }

    const result = await pool.query(
      `INSERT INTO public.clientes_credito (
        tarjeta, nombres, apellido_paterno, apellido_materno, nombre_corto,
        fecha_nacimiento, sexo, rfc, estado_civil, aniversario, hijos,
        pregunta_secreta, respuesta_secreta,
        calle_numero, senas, colonia, email,
        telefono_oficina, telefono_casa, telefono_movil,
        limite_credito, dias_credito, saldo_actual, credito_activo, notas_credito
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9, $10, $11,
        $12, $13,
        $14, $15, $16, $17,
        $18, $19, $20,
        $21, $22, $23, $24, $25
      ) RETURNING *`,
      [
        tarjeta,
        nombres,
        String(b.apellido_paterno || '').trim(),
        String(b.apellido_materno || '').trim(),
        String(b.nombre_corto || '').trim(),
        b.fecha_nacimiento || null,
        b.sexo || 'Masculino',
        String(b.rfc || '').trim().toUpperCase(),
        b.estado_civil || 'Soltero',
        b.aniversario || null,
        Math.max(0, parseInt(b.hijos, 10) || 0),
        String(b.pregunta_secreta || '').trim(),
        String(b.respuesta_secreta || '').trim(),
        String(b.calle_numero || '').trim(),
        String(b.senas || '').trim(),
        String(b.colonia || '').trim(),
        String(b.email || '').trim(),
        String(b.telefono_oficina || '').trim(),
        String(b.telefono_casa || '').trim(),
        String(b.telefono_movil || '').trim(),
        Number(b.limite_credito ?? 10000),
        Math.max(1, parseInt(b.dias_credito, 10) || 30),
        Number(b.saldo_actual ?? 0),
        b.credito_activo !== undefined ? Boolean(b.credito_activo) : true,
        String(b.notas_credito || '').trim(),
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Ya existe un cliente de crédito con ese número de tarjeta.' });
    }
    res.status(500).json({ error: err.message });
  }
};

/**
 * PUT /api/clientes-credito/:id
 * Actualiza los datos personales, contacto o condiciones de crédito del cliente.
 */
const updateClienteCredito = async (req, res) => {
  try {
    const { id } = req.params;
    const b = req.body || {};
    const nombres = String(b.nombres || '').trim();
    if (!nombres) {
      return res.status(400).json({ error: 'El campo Nombres es obligatorio.' });
    }

    const result = await pool.query(
      `UPDATE public.clientes_credito SET
        tarjeta = $1,
        nombres = $2,
        apellido_paterno = $3,
        apellido_materno = $4,
        nombre_corto = $5,
        fecha_nacimiento = $6,
        sexo = $7,
        rfc = $8,
        estado_civil = $9,
        aniversario = $10,
        hijos = $11,
        pregunta_secreta = $12,
        respuesta_secreta = $13,
        calle_numero = $14,
        senas = $15,
        colonia = $16,
        email = $17,
        telefono_oficina = $18,
        telefono_casa = $19,
        telefono_movil = $20,
        limite_credito = $21,
        dias_credito = $22,
        credito_activo = $23,
        notas_credito = $24,
        updated_at = now()
      WHERE id = $25
      RETURNING *`,
      [
        String(b.tarjeta || '').trim() || null,
        nombres,
        String(b.apellido_paterno || '').trim(),
        String(b.apellido_materno || '').trim(),
        String(b.nombre_corto || '').trim(),
        b.fecha_nacimiento || null,
        b.sexo || 'Masculino',
        String(b.rfc || '').trim().toUpperCase(),
        b.estado_civil || 'Soltero',
        b.aniversario || null,
        Math.max(0, parseInt(b.hijos, 10) || 0),
        String(b.pregunta_secreta || '').trim(),
        String(b.respuesta_secreta || '').trim(),
        String(b.calle_numero || '').trim(),
        String(b.senas || '').trim(),
        String(b.colonia || '').trim(),
        String(b.email || '').trim(),
        String(b.telefono_oficina || '').trim(),
        String(b.telefono_casa || '').trim(),
        String(b.telefono_movil || '').trim(),
        Number(b.limite_credito ?? 10000),
        Math.max(1, parseInt(b.dias_credito, 10) || 30),
        b.credito_activo !== undefined ? Boolean(b.credito_activo) : true,
        String(b.notas_credito || '').trim(),
        id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Cliente de crédito no encontrado.' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Ese número de tarjeta ya está asignado a otro cliente.' });
    }
    res.status(500).json({ error: err.message });
  }
};

/**
 * DELETE /api/clientes-credito/:id
 */
const deleteClienteCredito = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'DELETE FROM public.clientes_credito WHERE id = $1 RETURNING id',
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Cliente de crédito no encontrado.' });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/**
 * POST /api/clientes-credito/:id/abonos
 * Registra un pago/abono del cliente y descuenta de su saldo_actual.
 */
const registrarAbono = async (req, res) => {
  const { id } = req.params;
  const monto = Number(req.body?.monto || 0);
  const metodo_pago = String(req.body?.metodo_pago || 'Efectivo').trim();
  const referencia = String(req.body?.referencia || '').trim();
  const notas = String(req.body?.notas || '').trim();

  if (!monto || monto <= 0) {
    return res.status(400).json({ error: 'Ingresa un monto de abono válido mayor a 0.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const cliRes = await client.query(
      'SELECT id, saldo_actual FROM public.clientes_credito WHERE id = $1 FOR UPDATE',
      [id]
    );
    if (cliRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Cliente de crédito no encontrado.' });
    }

    const pagoRes = await client.query(
      `INSERT INTO public.pagos_cliente_credito
        (id_cliente_credito, tipo, monto, metodo_pago, referencia, notas)
       VALUES ($1, 'abono', $2, $3, $4, $5)
       RETURNING *`,
      [id, monto, metodo_pago, referencia, notas]
    );

    const updRes = await client.query(
      `UPDATE public.clientes_credito
       SET saldo_actual = GREATEST(0, saldo_actual - $1), updated_at = now()
       WHERE id = $2
       RETURNING *`,
      [monto, id]
    );

    await client.query('COMMIT');
    res.status(201).json({
      success: true,
      pago: pagoRes.rows[0],
      cliente: updRes.rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
};

module.exports = {
  getClientesCredito,
  getHistorialPagos,
  createClienteCredito,
  updateClienteCredito,
  deleteClienteCredito,
  registrarAbono,
};
