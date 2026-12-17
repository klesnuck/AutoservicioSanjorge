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
 * GET /api/clientes-credito/:id/tickets
 * Tickets de ventas a crédito con saldo pendiente > 0 para aplicar abonos.
 */
const getTicketsPendientes = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `SELECT
         v.idventa AS folio,
         COALESCE(NULLIF(v.caja, ''), 'Servidor') AS caja,
         v.total::numeric(12,2) AS importe,
         v.saldo_pendiente::numeric(12,2) AS saldo,
         v.fecha
       FROM public.venta v
       WHERE v.id_cliente_credito = $1
         AND v.saldo_pendiente > 0
       ORDER BY v.fecha ASC, v.idventa ASC`,
      [id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/**
 * GET /api/clientes-credito/:id/historial
 * Historial de cargos (ventas a crédito) y abonos del cliente, con filtros opcionales.
 */
const getHistorialPagos = async (req, res) => {
  try {
    const { id } = req.params;
    const { desde, hasta, tipo } = req.query;

    const conditions = ['p.id_cliente_credito = $1'];
    const params = [id];

    if (desde) {
      params.push(desde);
      conditions.push(`p.fecha::date >= $${params.length}::date`);
    }
    if (hasta) {
      params.push(hasta);
      conditions.push(`p.fecha::date <= $${params.length}::date`);
    }
    if (tipo === 'venta' || tipo === 'cargo') {
      conditions.push(`p.tipo = 'cargo'`);
    } else if (tipo === 'pago' || tipo === 'abono') {
      conditions.push(`p.tipo = 'abono'`);
    }

    const result = await pool.query(
      `SELECT
         p.id,
         p.id_cliente_credito,
         p.id_venta,
         p.tipo,
         p.monto,
         p.saldo_resultante,
         p.metodo_pago,
         p.referencia,
         p.notas,
         COALESCE(NULLIF(p.empleado, ''), 'Administrador') AS empleado,
         COALESCE(NULLIF(p.caja, ''), 'Servidor') AS caja,
         p.fecha
       FROM public.pagos_cliente_credito p
       WHERE ${conditions.join(' AND ')}
       ORDER BY p.fecha ASC, p.id ASC`,
      params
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

    let tarjeta = String(b.tarjeta || '').trim();
    if (!tarjeta) {
      const nextRes = await pool.query(
        `SELECT COALESCE(MAX(CASE WHEN tarjeta ~ '^[0-9]+$' THEN tarjeta::int ELSE 0 END), 0) + 1 AS next_num
         FROM public.clientes_credito`
      );
      tarjeta = String(nextRes.rows[0].next_num).padStart(4, '0');
    }

    const estadoCredito = b.estado_credito || (b.credito_activo === false ? 'Suspendido' : 'Activo');
    const creditoActivo = estadoCredito === 'Activo';
    const diasCredito = Math.max(1, parseInt(b.dias_credito, 10) || 30);

    const result = await pool.query(
      `INSERT INTO public.clientes_credito (
        tarjeta, nombres, apellido_paterno, apellido_materno, nombre_corto,
        fecha_nacimiento, sexo, rfc, estado_civil, aniversario, hijos,
        pregunta_secreta, respuesta_secreta,
        calle_numero, senas, colonia, email,
        telefono_oficina, telefono_casa, telefono_movil,
        limite_credito, dias_credito, saldo_actual, credito_activo, notas_credito,
        comision_porcentaje, comision_fija, descuento_porcentaje,
        estado_credito, estado_desde, estado_anterior, total_suspensiones, fecha_limite_pago
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9, $10, $11,
        $12, $13,
        $14, $15, $16, $17,
        $18, $19, $20,
        $21, $22, $23, $24, $25,
        $26, $27, $28,
        $29, $30, $31, $32, $33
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
        diasCredito,
        Number(b.saldo_actual ?? 0),
        creditoActivo,
        String(b.notas_credito || '').trim(),
        Number(b.comision_porcentaje ?? 0),
        Number(b.comision_fija ?? 0),
        Number(b.descuento_porcentaje ?? 0),
        estadoCredito,
        b.estado_desde || new Date().toISOString().slice(0, 10),
        String(b.estado_anterior || '').trim(),
        Math.max(0, parseInt(b.total_suspensiones, 10) || 0),
        b.fecha_limite_pago || null,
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
 * Actualiza datos personales, contacto y características/estado de crédito.
 */
const updateClienteCredito = async (req, res) => {
  try {
    const { id } = req.params;
    const b = req.body || {};
    const nombres = String(b.nombres || '').trim();
    if (!nombres) {
      return res.status(400).json({ error: 'El campo Nombres es obligatorio.' });
    }

    const prevRes = await pool.query(
      'SELECT estado_credito, estado_anterior, total_suspensiones FROM public.clientes_credito WHERE id = $1',
      [id]
    );
    if (prevRes.rows.length === 0) {
      return res.status(404).json({ error: 'Cliente de crédito no encontrado.' });
    }

    const prev = prevRes.rows[0];
    const nuevoEstado = b.estado_credito || prev.estado_credito || 'Activo';
    const cambioEstado = nuevoEstado !== prev.estado_credito;
    const estadoAnterior = cambioEstado
      ? prev.estado_credito || ''
      : String(b.estado_anterior ?? prev.estado_anterior ?? '').trim();
    const totalSuspensiones =
      cambioEstado && nuevoEstado === 'Suspendido'
        ? Number(prev.total_suspensiones || 0) + 1
        : Number(prev.total_suspensiones || 0);
    const creditoActivo = nuevoEstado === 'Activo';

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
        comision_porcentaje = $25,
        comision_fija = $26,
        descuento_porcentaje = $27,
        estado_credito = $28,
        estado_desde = $29,
        estado_anterior = $30,
        total_suspensiones = $31,
        fecha_limite_pago = $32,
        updated_at = now()
      WHERE id = $33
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
        creditoActivo,
        String(b.notas_credito || '').trim(),
        Number(b.comision_porcentaje ?? 0),
        Number(b.comision_fija ?? 0),
        Number(b.descuento_porcentaje ?? 0),
        nuevoEstado,
        b.estado_desde || new Date().toISOString().slice(0, 10),
        estadoAnterior,
        totalSuspensiones,
        b.fecha_limite_pago || null,
        id,
      ]
    );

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
 * Registra un pago/abono (a un ticket seleccionado o FIFO a tickets pendientes),
 * actualiza saldo_actual del cliente y guarda el saldo resultante en el historial.
 */
const registrarAbono = async (req, res) => {
  const { id } = req.params;
  const monto = Number(req.body?.monto || 0);
  const metodo_pago = String(req.body?.metodo_pago || 'Efectivo pesos').trim();
  const referencia = String(req.body?.referencia || '').trim();
  const notas = String(req.body?.notas || '').trim();
  const empleado = String(req.body?.empleado || 'Administrador').trim();
  const caja = String(req.body?.caja || 'Servidor').trim();
  const id_venta = req.body?.id_venta ? Number(req.body.id_venta) : null;
  const fechaInput = req.body?.fecha ? String(req.body.fecha).trim() : null;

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

    const saldoAnterior = Number(cliRes.rows[0].saldo_actual || 0);
    const nuevoSaldo = Math.max(0, Number((saldoAnterior - monto).toFixed(2)));

    // Aplicar abono a ticket específico o distribuir FIFO en tickets pendientes
    if (id_venta) {
      await client.query(
        `UPDATE public.venta
         SET saldo_pendiente = GREATEST(0, saldo_pendiente - $1)
         WHERE idventa = $2 AND id_cliente_credito = $3`,
        [monto, id_venta, id]
      );
    } else {
      let restante = monto;
      const pendRes = await client.query(
        `SELECT idventa, saldo_pendiente
         FROM public.venta
         WHERE id_cliente_credito = $1 AND saldo_pendiente > 0
         ORDER BY fecha ASC, idventa ASC
         FOR UPDATE`,
        [id]
      );
      for (const row of pendRes.rows) {
        if (restante <= 0) break;
        const sal = Number(row.saldo_pendiente || 0);
        const aplicar = Math.min(sal, restante);
        await client.query(
          'UPDATE public.venta SET saldo_pendiente = GREATEST(0, saldo_pendiente - $1) WHERE idventa = $2',
          [aplicar, row.idventa]
        );
        restante = Number((restante - aplicar).toFixed(2));
      }
    }

    const pagoRes = await client.query(
      `INSERT INTO public.pagos_cliente_credito
        (id_cliente_credito, id_venta, tipo, monto, saldo_resultante, metodo_pago, referencia, notas, empleado, caja, fecha)
       VALUES ($1, $2, 'abono', $3, $4, $5, $6, $7, $8, $9, COALESCE($10::timestamptz, now()))
       RETURNING *`,
      [
        id,
        id_venta,
        monto,
        nuevoSaldo,
        metodo_pago,
        referencia || (id_venta ? `Ticket #${id_venta}` : 'Abono a saldo'),
        notas,
        empleado,
        caja,
        fechaInput ? `${fechaInput}T${new Date().toTimeString().slice(0, 8)}` : null,
      ]
    );

    const updRes = await client.query(
      `UPDATE public.clientes_credito
       SET saldo_actual = $1, updated_at = now()
       WHERE id = $2
       RETURNING *`,
      [nuevoSaldo, id]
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
  getTicketsPendientes,
  getHistorialPagos,
  createClienteCredito,
  updateClienteCredito,
  deleteClienteCredito,
  registrarAbono,
};
