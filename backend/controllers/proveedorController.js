const pool = require('../db');

/**
 * GET /api/proveedores
 */
const getProveedores = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM public.proveedor ORDER BY nombre ASC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/**
 * POST /api/proveedores
 */
const createProveedor = async (req, res) => {
  try {
    const b = req.body || {};
    const nombre = String(b.nombre || '').trim();
    if (!nombre) {
      return res.status(400).json({ error: 'El nombre comercial del proveedor es obligatorio.' });
    }

    const result = await pool.query(
      `INSERT INTO public.proveedor (
        nombre, razon_social, rfc, contacto, telefono, email,
        direccion, categoria_suministro, condiciones_pago, dias_credito,
        banco, cuenta_clabe, notas, activo
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10,
        $11, $12, $13, $14
      ) RETURNING *`,
      [
        nombre,
        String(b.razon_social || '').trim(),
        String(b.rfc || '').trim().toUpperCase(),
        String(b.contacto || '').trim(),
        String(b.telefono || '').trim(),
        String(b.email || '').trim(),
        String(b.direccion || '').trim(),
        String(b.categoria_suministro || '').trim(),
        String(b.condiciones_pago || 'Contado').trim(),
        Math.max(0, parseInt(b.dias_credito, 10) || 0),
        String(b.banco || '').trim(),
        String(b.cuenta_clabe || '').trim(),
        String(b.notas || '').trim(),
        b.activo !== undefined ? Boolean(b.activo) : true,
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/**
 * PUT /api/proveedores/:id
 */
const updateProveedor = async (req, res) => {
  try {
    const { id } = req.params;
    const b = req.body || {};
    const nombre = String(b.nombre || '').trim();
    if (!nombre) {
      return res.status(400).json({ error: 'El nombre comercial del proveedor es obligatorio.' });
    }

    const result = await pool.query(
      `UPDATE public.proveedor SET
        nombre = $1,
        razon_social = $2,
        rfc = $3,
        contacto = $4,
        telefono = $5,
        email = $6,
        direccion = $7,
        categoria_suministro = $8,
        condiciones_pago = $9,
        dias_credito = $10,
        banco = $11,
        cuenta_clabe = $12,
        notas = $13,
        activo = $14
      WHERE idproveedor = $15
      RETURNING *`,
      [
        nombre,
        String(b.razon_social || '').trim(),
        String(b.rfc || '').trim().toUpperCase(),
        String(b.contacto || '').trim(),
        String(b.telefono || '').trim(),
        String(b.email || '').trim(),
        String(b.direccion || '').trim(),
        String(b.categoria_suministro || '').trim(),
        String(b.condiciones_pago || 'Contado').trim(),
        Math.max(0, parseInt(b.dias_credito, 10) || 0),
        String(b.banco || '').trim(),
        String(b.cuenta_clabe || '').trim(),
        String(b.notas || '').trim(),
        b.activo !== undefined ? Boolean(b.activo) : true,
        id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Proveedor no encontrado.' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/**
 * DELETE /api/proveedores/:id
 */
const deleteProveedor = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'DELETE FROM public.proveedor WHERE idproveedor = $1 RETURNING idproveedor',
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Proveedor no encontrado.' });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

module.exports = {
  getProveedores,
  createProveedor,
  updateProveedor,
  deleteProveedor,
};
