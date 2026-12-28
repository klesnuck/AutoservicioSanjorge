/**
 * @file servicioController.js
 * @description Controlador CRUD para la gestión de servicios del taller.
 *
 * Permite listar, crear, actualizar y eliminar servicios registrados
 * en la tabla `Servicios` de la base de datos.
 *
 * @module controllers/servicioController
 */

const pool = require('../db');

/**
 * Obtiene todos los servicios registrados.
 *
 * @async
 * @function getServicios
 * @param {import('express').Request}  req - Objeto de solicitud HTTP (sin parámetros requeridos).
 * @param {import('express').Response} res - Objeto de respuesta HTTP.
 * @returns {Promise<void>} Responde con un arreglo JSON de servicios:
 *   `[{ id, nombre, descripcion, tiempoEstimado, costo, categoria, manoObra, refaccionesEstimadas }]`
 *
 * @example
 * // GET /api/servicios
 * // Respuesta: [{ "id": 1, "nombre": "Cambio de aceite", "costo": 350, ... }]
 */
const getServicios = async (req, res) => {
  try {
    const { rows: servicios } = await pool.query(
      'SELECT idServicios AS id, nombre, descripcion, tiempo_estimado AS tiempoEstimado, costo, categoria, mano_obra AS manoObra, refacciones_estimadas AS refaccionesEstimadas FROM Servicios'
    );

    // Obtener refacciones base y vehículos configurados (con sus refacciones) para cada servicio
    const result = await Promise.all(servicios.map(async (srv) => {
      const { rows: refacciones } = await pool.query(`
        SELECT p.idProductos as id, p.nombre, COALESCE(NULLIF(p.precio_venta, 0), p.precio_unitario, 0) AS precio_unitario, phs.cantidad
        FROM Productos_has_Servicios phs
        JOIN Productos p ON phs.idProductos = p.idProductos
        WHERE phs.idServicios = $1
      `, [srv.id]);

      const { rows: vehiculosRows } = await pool.query(`
        SELECT
          sv.id,
          sv.idservicios AS "idServicios",
          sv.idmarcas AS "idMarcas",
          ma.nombre AS marca,
          sv.idmodelos AS "idModelos",
          mo.nombre AS modelo,
          sv.idanio AS "idAnio",
          an.anio AS anio,
          sv.idmotores AS "idMotores",
          mt.tipo_motor AS motor,
          COALESCE(sv.tiempo, 1)::numeric(6,2) AS tiempo
        FROM servicio_vehiculos sv
        JOIN marca ma ON sv.idmarcas = ma.idmarcas
        JOIN modelos mo ON sv.idmodelos = mo.idmodelos
        LEFT JOIN anio an ON sv.idanio = an.idanio
        LEFT JOIN motores mt ON sv.idmotores = mt.idmotores
        WHERE sv.idservicios = $1
        ORDER BY ma.nombre, mo.nombre, an.anio DESC NULLS LAST
      `, [srv.id]);

      const manoObra = Number(srv.manoobra ?? srv.manoObra ?? 0);

      const vehiculos = await Promise.all(vehiculosRows.map(async (v) => {
        const { rows: vehRefs } = await pool.query(`
          SELECT
            p.idproductos AS id,
            p.nombre,
            COALESCE(NULLIF(p.precio_venta, 0), p.precio_unitario, 0) AS precio_unitario,
            svr.cantidad
          FROM servicio_vehiculo_refacciones svr
          JOIN productos p ON svr.idproductos = p.idproductos
          WHERE svr.servicio_vehiculo_id = $1
          ORDER BY p.nombre
        `, [v.id]);

        const subtotalRefacciones = vehRefs.reduce(
          (acc, r) => acc + Number(r.precio_unitario || 0) * Number(r.cantidad || 1),
          0
        );

        const tiempo = Number(v.tiempo ?? 1);
        const manoObraTotal = Number((manoObra * tiempo).toFixed(2));

        return {
          ...v,
          tiempo,
          refacciones: vehRefs,
          subtotalRefacciones,
          manoObra,
          manoObraTotal,
          precioTotal: Number((manoObraTotal + subtotalRefacciones).toFixed(2)),
        };
      }));

      return { ...srv, refacciones, vehiculos };
    }));

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/**
 * Crea un nuevo servicio en la base de datos.
 *
 * @async
 * @function createServicio
 * @param {import('express').Request}  req                          - Objeto de solicitud HTTP.
 * @param {Object}                     req.body                    - Cuerpo de la solicitud.
 * @param {string}                     req.body.nombre             - Nombre del servicio.
 * @param {string}                     [req.body.descripcion]      - Descripción del servicio.
 * @param {number}                     [req.body.categoria]        - Categoría numérica del servicio.
 * @param {number}                     [req.body.manoObra]         - Costo de mano de obra.
 * @param {number}                     [req.body.tiempoEstimado]   - Tiempo estimado en horas.
 * @param {number}                     [req.body.costo]            - Costo total del servicio.
 * @param {number}                     [req.body.refaccionesEstimadas] - Costo estimado de refacciones.
 * @param {import('express').Response} res                         - Objeto de respuesta HTTP.
 * @returns {Promise<void>} Responde con el servicio recién creado (200) o un error (500).
 *
 * @example
 * // POST /api/servicios
 * // Body: { "nombre": "Afinación mayor", "costo": 800, "manoObra": 400 }
 * // Respuesta: { "id": 5, "nombre": "Afinación mayor", "costo": 800, ... }
 */
const createServicio = async (req, res) => {
  const client = await pool.connect();
  try {
    const { nombre, categoria, manoObra, tiempoEstimado, descripcion, costo, refaccionesEstimadas, refacciones } = req.body;
    await client.query('BEGIN');

    const result = await client.query(
      'INSERT INTO Servicios (nombre, categoria, mano_obra, tiempo_estimado, descripcion, costo, refacciones_estimadas) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING idServicios AS id, nombre, descripcion, tiempo_estimado AS tiempoEstimado, costo, categoria, mano_obra AS manoObra, refacciones_estimadas AS refaccionesEstimadas',
      [nombre, categoria || 0, manoObra || 0, tiempoEstimado || 0, descripcion || '', costo || 0, refaccionesEstimadas || 0]
    );

    const newServicio = result.rows[0];

    // Insertar refacciones en la tabla pivote
    if (refacciones && Array.isArray(refacciones)) {
      for (const ref of refacciones) {
        await client.query(
          'INSERT INTO Productos_has_Servicios (idServicios, idProductos, cantidad) VALUES ($1, $2, $3)',
          [newServicio.id, ref.id, ref.cantidad || 1]
        );
      }
    }

    await client.query('COMMIT');
    res.json(newServicio);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
};

/**
 * Actualiza un servicio existente por su ID.
 *
 * @async
 * @function updateServicio
 * @param {import('express').Request}  req          - Objeto de solicitud HTTP.
 * @param {Object}                     req.params   - Parámetros de ruta.
 * @param {string}                     req.params.id - ID del servicio a actualizar.
 * @param {Object}                     req.body     - Campos a actualizar (mismos que `createServicio`).
 * @param {import('express').Response} res          - Objeto de respuesta HTTP.
 * @returns {Promise<void>} Responde con el servicio actualizado (200), no encontrado (404) o error (500).
 *
 * @example
 * // PUT /api/servicios/5
 * // Body: { "nombre": "Afinación mayor", "costo": 900 }
 * // Respuesta: { "id": 5, "nombre": "Afinación mayor", "costo": 900, ... }
 */
const updateServicio = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { nombre, categoria, manoObra, tiempoEstimado, descripcion, costo, refaccionesEstimadas, refacciones } = req.body;
    await client.query('BEGIN');

    const result = await client.query(
      'UPDATE Servicios SET nombre = $1, categoria = $2, mano_obra = $3, tiempo_estimado = $4, descripcion = $5, costo = $6, refacciones_estimadas = $7 WHERE idServicios = $8 RETURNING idServicios AS id, nombre, descripcion, tiempo_estimado AS tiempoEstimado, costo, categoria, mano_obra AS manoObra, refacciones_estimadas AS refaccionesEstimadas',
      [nombre, categoria || 0, manoObra || 0, tiempoEstimado || 0, descripcion || '', costo || 0, refaccionesEstimadas || 0, id]
    );

    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Servicio no encontrado' });
    }

    // Actualizar refacciones: borrar y recrear
    if (refacciones && Array.isArray(refacciones)) {
      await client.query('DELETE FROM Productos_has_Servicios WHERE idServicios = $1', [id]);
      for (const ref of refacciones) {
        await client.query(
          'INSERT INTO Productos_has_Servicios (idServicios, idProductos, cantidad) VALUES ($1, $2, $3)',
          [id, ref.id, ref.cantidad || 1]
        );
      }
    }

    await client.query('COMMIT');
    res.json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
};

/**
 * Elimina un servicio de la base de datos por su ID.
 *
 * @async
 * @function deleteServicio
 * @param {import('express').Request}  req          - Objeto de solicitud HTTP.
 * @param {Object}                     req.params   - Parámetros de ruta.
 * @param {string}                     req.params.id - ID del servicio a eliminar.
 * @param {import('express').Response} res          - Objeto de respuesta HTTP.
 * @returns {Promise<void>} Responde con un mensaje de confirmación (200) o error (500).
 *
 * @example
 * // DELETE /api/servicios/5
 * // Respuesta: { "message": "Servicio 5 eliminado." }
 */
const deleteServicio = async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM Servicios WHERE idServicios = $1', [id]);
    res.json({ message: `Servicio ${id} eliminado.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const saveServicioVehiculo = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { idMarcas, idModelos, idAnio, idMotores, tiempo, refacciones } = req.body;

    if (!idMarcas || !idModelos || !idMotores) {
      return res.status(400).json({ error: 'Marca, modelo y motor son obligatorios' });
    }

    const tiempoVal = Math.max(0.1, Number(tiempo || 1));

    await client.query('BEGIN');

    const { rows: inserted } = await client.query(
      `INSERT INTO servicio_vehiculos (idservicios, idmarcas, idmodelos, idanio, idmotores, tiempo)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [Number(id), Number(idMarcas), Number(idModelos), idAnio ? Number(idAnio) : null, idMotores ? Number(idMotores) : null, tiempoVal]
    );

    const assocId = inserted[0].id;

    if (Array.isArray(refacciones) && refacciones.length > 0) {
      for (const ref of refacciones) {
        await client.query(
          `INSERT INTO servicio_vehiculo_refacciones (servicio_vehiculo_id, idproductos, cantidad)
           VALUES ($1, $2, $3)
           ON CONFLICT (servicio_vehiculo_id, idproductos)
           DO UPDATE SET cantidad = EXCLUDED.cantidad`,
          [assocId, Number(ref.id), Math.max(1, Number(ref.cantidad || 1))]
        );
      }
    }

    await client.query('COMMIT');
    res.status(201).json({ id: assocId });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
};

const updateServicioVehiculo = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id, vehiculoAssocId } = req.params;
    const { idMarcas, idModelos, idAnio, idMotores, tiempo, refacciones } = req.body;

    if (!idMarcas || !idModelos || !idMotores) {
      return res.status(400).json({ error: 'Marca, modelo y motor son obligatorios' });
    }

    const tiempoVal = Math.max(0.1, Number(tiempo || 1));

    await client.query('BEGIN');

    const { rows: updated } = await client.query(
      `UPDATE servicio_vehiculos
       SET idmarcas = $1, idmodelos = $2, idanio = $3, idmotores = $4, tiempo = $5
       WHERE id = $6 AND idservicios = $7
       RETURNING id`,
      [Number(idMarcas), Number(idModelos), idAnio ? Number(idAnio) : null, idMotores ? Number(idMotores) : null, tiempoVal, Number(vehiculoAssocId), Number(id)]
    );

    if (updated.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Asociación vehículo-servicio no encontrada' });
    }

    await client.query(
      'DELETE FROM servicio_vehiculo_refacciones WHERE servicio_vehiculo_id = $1',
      [Number(vehiculoAssocId)]
    );

    if (Array.isArray(refacciones) && refacciones.length > 0) {
      for (const ref of refacciones) {
        await client.query(
          `INSERT INTO servicio_vehiculo_refacciones (servicio_vehiculo_id, idproductos, cantidad)
           VALUES ($1, $2, $3)
           ON CONFLICT (servicio_vehiculo_id, idproductos)
           DO UPDATE SET cantidad = EXCLUDED.cantidad`,
          [Number(vehiculoAssocId), Number(ref.id), Math.max(1, Number(ref.cantidad || 1))]
        );
      }
    }

    await client.query('COMMIT');
    res.json({ id: Number(vehiculoAssocId) });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
};

const deleteServicioVehiculo = async (req, res) => {
  try {
    const { id, vehiculoAssocId } = req.params;
    await pool.query(
      'DELETE FROM servicio_vehiculos WHERE id = $1 AND idservicios = $2',
      [Number(vehiculoAssocId), Number(id)]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

module.exports = {
  getServicios,
  createServicio,
  updateServicio,
  deleteServicio,
  saveServicioVehiculo,
  updateServicioVehiculo,
  deleteServicioVehiculo,
};
