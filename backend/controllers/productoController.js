const crypto = require('crypto');
const pool = require('../db');

/**
 * Vincula un producto con una lista de productos equivalentes dentro del mismo
 * `grupo_equivalencia_id` (transitivo: fusiona grupos existentes automáticamente).
 */
async function vincularEquivalencias(client, productoId, equivalentesIds) {
  const cleanIds = [
    ...new Set(
      (Array.isArray(equivalentesIds) ? equivalentesIds : [])
        .map((n) => Number(n))
        .filter((n) => !Number.isNaN(n) && n > 0 && n !== Number(productoId))
    ),
  ];
  if (cleanIds.length === 0) return null;

  const allIds = [Number(productoId), ...cleanIds];
  const { rows: existing } = await client.query(
    `SELECT DISTINCT grupo_equivalencia_id
     FROM Productos
     WHERE idProductos = ANY($1::int[]) AND grupo_equivalencia_id IS NOT NULL`,
    [allIds]
  );

  const existingGroups = existing.map((r) => r.grupo_equivalencia_id);
  const targetGroup = existingGroups[0] || crypto.randomUUID();

  if (existingGroups.length > 1) {
    const others = existingGroups.slice(1);
    await client.query(
      `UPDATE Productos
       SET grupo_equivalencia_id = $1
       WHERE grupo_equivalencia_id = ANY($2::uuid[])`,
      [targetGroup, others]
    );
  }

  await client.query(
    `UPDATE Productos
     SET grupo_equivalencia_id = $1
     WHERE idProductos = ANY($2::int[])`,
    [targetGroup, allIds]
  );

  return targetGroup;
}

/**
 * GET /api/productos
 * Lista todos los productos del catálogo.
 */
const getProductos = async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM Productos ORDER BY idProductos');
    res.json(rows);
  } catch (err) {
    console.error('Error al obtener productos:', err);
    res.status(500).json({ error: 'Error al obtener productos' });
  }
};

/**
 * GET /api/productos/categorias
 * Lista las categorías de productos registradas en `categorias_producto`.
 */
const getCategoriasProducto = async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, codigo, nombre, codigo_padre, nivel FROM categorias_producto WHERE activo = true ORDER BY nombre ASC'
    );
    res.json(rows);
  } catch (err) {
    console.error('Error al obtener categorías de producto:', err);
    res.status(500).json({ error: 'Error al obtener categorías de producto' });
  }
};

/**
 * POST /api/productos
 * Crea un nuevo producto.
 */
const createProducto = async (req, res) => {
  const {
    nombre,
    precio_unitario,
    precio_venta,
    stock_minimo,
    stock_actual,
    categoria,
    sku,
    ubicacion_almacen,
    marca,
    cantidad_comprada,
    numero_parte,
    clave_sat,
    codigo_barras,
    plu,
    equivalentes_ids,
  } = req.body;

  const cleanPlu = plu && String(plu).trim() ? String(plu).trim() : null;
  const cleanBarras = codigo_barras && String(codigo_barras).trim() ? String(codigo_barras).trim() : null;
  const cleanParte = numero_parte && String(numero_parte).trim() ? String(numero_parte).trim() : null;
  const cleanSat = clave_sat && String(clave_sat).trim() ? String(clave_sat).trim() : null;

  if (cleanPlu && !/^\d+$/.test(cleanPlu)) {
    return res.status(400).json({ error: 'El PLU debe contener únicamente números.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO Productos (
         nombre, precio_unitario, precio_venta, stock_minimo, stock_actual,
         categoria, sku, ubicacion_almacen, marca, cantidad_comprada,
         numero_parte, clave_sat, codigo_barras, plu
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING *`,
      [
        nombre,
        precio_unitario || 0,
        precio_venta || 0,
        stock_minimo || 0,
        stock_actual || 0,
        categoria || null,
        sku || null,
        ubicacion_almacen || null,
        marca || null,
        cantidad_comprada || 0,
        cleanParte,
        cleanSat,
        cleanBarras,
        cleanPlu,
      ]
    );
    const created = rows[0];
    if (Array.isArray(equivalentes_ids) && equivalentes_ids.length > 0) {
      const groupId = await vincularEquivalencias(client, created.idproductos, equivalentes_ids);
      created.grupo_equivalencia_id = groupId;
    }
    await client.query('COMMIT');
    res.status(201).json(created);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      if ((err.constraint || '').includes('plu') || (err.detail || '').includes('(plu)')) {
        return res.status(409).json({ error: 'Ese número PLU ya está asignado a otro producto. Cada PLU solo puede usarse una vez.' });
      }
      return res.status(409).json({ error: 'Ya existe un producto con ese SKU. Por favor usa uno diferente.' });
    }
    console.error('Error al crear producto:', err);
    res.status(500).json({ error: 'Error al crear producto' });
  } finally {
    client.release();
  }
};

/**
 * PUT /api/productos/:id
 * Actualiza un producto existente.
 */
const updateProducto = async (req, res) => {
  const { id } = req.params;
  const {
    nombre,
    precio_unitario,
    precio_venta,
    stock_minimo,
    stock_actual,
    categoria,
    sku,
    ubicacion_almacen,
    marca,
    cantidad_comprada,
    numero_parte,
    clave_sat,
    codigo_barras,
    plu,
    equivalentes_ids,
  } = req.body;

  const cleanPlu = plu && String(plu).trim() ? String(plu).trim() : null;
  const cleanBarras = codigo_barras && String(codigo_barras).trim() ? String(codigo_barras).trim() : null;
  const cleanParte = numero_parte && String(numero_parte).trim() ? String(numero_parte).trim() : null;
  const cleanSat = clave_sat && String(clave_sat).trim() ? String(clave_sat).trim() : null;

  if (cleanPlu && !/^\d+$/.test(cleanPlu)) {
    return res.status(400).json({ error: 'El PLU debe contener únicamente números.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `UPDATE Productos SET
         nombre = $1,
         precio_unitario = $2,
         precio_venta = $3,
         stock_minimo = $4,
         stock_actual = $5,
         categoria = $6,
         sku = $7,
         ubicacion_almacen = $8,
         marca = $9,
         cantidad_comprada = COALESCE($10, cantidad_comprada),
         numero_parte = $11,
         clave_sat = $12,
         codigo_barras = $13,
         plu = $14
       WHERE idProductos = $15 RETURNING *`,
      [
        nombre,
        precio_unitario || 0,
        precio_venta || 0,
        stock_minimo || 0,
        stock_actual || 0,
        categoria || null,
        sku || null,
        ubicacion_almacen || null,
        marca || null,
        cantidad_comprada ?? null,
        cleanParte,
        cleanSat,
        cleanBarras,
        cleanPlu,
        id,
      ]
    );
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Producto no encontrado' });
    }
    const updated = rows[0];
    if (Array.isArray(equivalentes_ids) && equivalentes_ids.length > 0) {
      const groupId = await vincularEquivalencias(client, Number(id), equivalentes_ids);
      updated.grupo_equivalencia_id = groupId;
    }
    await client.query('COMMIT');
    res.json(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      if ((err.constraint || '').includes('plu') || (err.detail || '').includes('(plu)')) {
        return res.status(409).json({ error: 'Ese número PLU ya está asignado a otro producto. Cada PLU solo puede usarse una vez.' });
      }
      return res.status(409).json({ error: 'Ya existe un producto con ese SKU. Por favor usa uno diferente.' });
    }
    console.error('Error al actualizar producto:', err);
    res.status(500).json({ error: 'Error al actualizar producto' });
  } finally {
    client.release();
  }
};

/**
 * DELETE /api/productos/:id/equivalencia
 * Desvincula un producto de su grupo de equivalencia.
 */
const quitarEquivalencia = async (req, res) => {
  const { id } = req.params;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT grupo_equivalencia_id FROM Productos WHERE idProductos = $1',
      [Number(id)]
    );
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Producto no encontrado' });
    }
    const oldGroup = rows[0].grupo_equivalencia_id;
    await client.query(
      'UPDATE Productos SET grupo_equivalencia_id = NULL WHERE idProductos = $1',
      [Number(id)]
    );

    if (oldGroup) {
      const { rows: rest } = await client.query(
        'SELECT idProductos FROM Productos WHERE grupo_equivalencia_id = $1',
        [oldGroup]
      );
      if (rest.length <= 1) {
        await client.query(
          'UPDATE Productos SET grupo_equivalencia_id = NULL WHERE grupo_equivalencia_id = $1',
          [oldGroup]
        );
      }
    }

    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error al desvincular equivalencia:', err);
    res.status(500).json({ error: 'Error al desvincular equivalencia' });
  } finally {
    client.release();
  }
};

/**
 * DELETE /api/productos/:id
 * Elimina un producto por ID.
 */
const deleteProducto = async (req, res) => {
  const { id } = req.params;
  try {
    const { rowCount } = await pool.query('DELETE FROM Productos WHERE idProductos = $1', [id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json({ message: 'Producto eliminado correctamente' });
  } catch (err) {
    console.error('Error al eliminar producto:', err);
    res.status(500).json({ error: 'Error al eliminar producto' });
  }
};

module.exports = {
  getProductos,
  getCategoriasProducto,
  createProducto,
  updateProducto,
  deleteProducto,
  quitarEquivalencia,
};
