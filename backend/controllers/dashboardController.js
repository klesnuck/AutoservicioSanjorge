const pool = require('../db');

const MESES_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/**
 * GET /api/dashboard/stats
 * Devuelve KPIs reales del taller y 3 series de datos para las gráficas:
 * - salesByMonth (últimos 6 meses reales desde public.venta)
 * - inventoryByCategory (top 8 categorías por valor en inventario)
 * - servicesBreakdown (top 8 servicios/órdenes por ingreso o frecuencia)
 */
const getDashboardStats = async (req, res) => {
  try {
    const [
      invRes,
      salesRes,
      citasRes,
      vehRes,
      mantRes,
      credRes,
      salesMonthRes,
      invCatRes,
      srvRes,
      recentSalesRes,
    ] = await Promise.all([
      pool.query(`
        SELECT
          COALESCE(SUM(stock_actual * COALESCE(NULLIF(precio_venta, 0), precio_unitario, 0)), 0)::numeric(14,2) AS value,
          COUNT(*)::int AS total_products,
          COALESCE(SUM(stock_actual), 0)::int AS total_units,
          COUNT(*) FILTER (WHERE stock_minimo > 0 AND stock_actual < stock_minimo)::int AS low_stock
        FROM public.productos
      `),
      pool.query(`
        SELECT
          COALESCE(SUM(total), 0)::numeric(14,2) AS total,
          COUNT(*)::int AS count,
          COALESCE(SUM(total) FILTER (WHERE date_trunc('month', fecha) = date_trunc('month', CURRENT_DATE)), 0)::numeric(14,2) AS month_total
        FROM public.venta
      `),
      pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE estado = 'Pendiente')::int AS pending,
          COUNT(*) FILTER (WHERE estado = 'Confirmada')::int AS confirmed,
          COUNT(*)::int AS total
        FROM public.cita
      `),
      pool.query('SELECT COUNT(*)::int AS total FROM public.vehiculos'),
      pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE estado = 'Completado')::int AS completed,
          COUNT(*) FILTER (WHERE estado IN ('En proceso', 'Pendiente de Aprobación'))::int AS active,
          COALESCE(SUM(costo_final), 0)::numeric(14,2) AS total_revenue
        FROM public.mantenimiento
      `).catch(() => ({ rows: [{ completed: 0, active: 0, total_revenue: 0 }] })),
      pool.query(`
        SELECT
          COALESCE(SUM(saldo_actual), 0)::numeric(14,2) AS receivable,
          COUNT(*)::int AS count
        FROM public.clientes_credito
      `).catch(() => ({ rows: [{ receivable: 0, count: 0 }] })),
      pool.query(`
        WITH months AS (
          SELECT generate_series(
            date_trunc('month', CURRENT_DATE) - INTERVAL '5 months',
            date_trunc('month', CURRENT_DATE),
            INTERVAL '1 month'
          ) AS mes
        )
        SELECT
          EXTRACT(MONTH FROM m.mes)::int AS month_num,
          EXTRACT(YEAR FROM m.mes)::int AS year_num,
          COALESCE(SUM(v.total), 0)::numeric(14,2) AS total,
          COUNT(v.idventa)::int AS tickets
        FROM months m
        LEFT JOIN public.venta v
          ON date_trunc('month', v.fecha) = m.mes
        GROUP BY m.mes
        ORDER BY m.mes ASC
      `),
      pool.query(`
        SELECT
          COALESCE(NULLIF(TRIM(categoria), ''), 'Sin categoría') AS label,
          COALESCE(SUM(stock_actual * COALESCE(NULLIF(precio_venta, 0), precio_unitario, 0)), 0)::numeric(14,2) AS total,
          COALESCE(SUM(stock_actual), 0)::int AS units
        FROM public.productos
        WHERE stock_actual > 0
        GROUP BY COALESCE(NULLIF(TRIM(categoria), ''), 'Sin categoría')
        ORDER BY total DESC
        LIMIT 8
      `),
      pool.query(`
        SELECT
          s.nombre AS label,
          COALESCE(s.mano_obra, s.costo, 0)::numeric(12,2) AS base_cost,
          COUNT(sv.id)::int AS vehicles_count
        FROM public.servicios s
        LEFT JOIN public.servicio_vehiculos sv ON sv.idservicios = s.idservicios
        GROUP BY s.idservicios, s.nombre, s.mano_obra, s.costo
        ORDER BY vehicles_count DESC, base_cost DESC
        LIMIT 8
      `),
      pool.query(`
        SELECT
          v.idventa AS id,
          v.total,
          v.metodo_pago,
          v.fecha,
          COALESCE(
            NULLIF(TRIM(cc.nombre_corto), ''),
            NULLIF(TRIM(CONCAT_WS(' ', cc.nombres, cc.apellido_paterno)), ''),
            u.nombre,
            'Mostrador'
          ) AS cliente
        FROM public.venta v
        LEFT JOIN public.usuarios u ON v.idusuarios = u.idusuarios
        LEFT JOIN public.clientes_credito cc ON v.id_cliente_credito = cc.id
        ORDER BY v.idventa DESC
        LIMIT 6
      `),
    ]);

    const salesByMonth = salesMonthRes.rows.map((r) => ({
      label: `${MESES_ES[(Number(r.month_num) - 1) % 12]} ${String(r.year_num).slice(-2)}`,
      month: MESES_ES[(Number(r.month_num) - 1) % 12],
      total: Number(r.total || 0),
      tickets: Number(r.tickets || 0),
    }));

    const inventoryByCategory = invCatRes.rows.map((r) => ({
      label: r.label,
      total: Number(r.total || 0),
      units: Number(r.units || 0),
    }));

    const servicesBreakdown = srvRes.rows.map((r) => ({
      label: r.label,
      total: Number(r.base_cost || 0),
      count: Number(r.vehicles_count || 0),
    }));

    const inv = invRes.rows[0] || {};
    const sal = salesRes.rows[0] || {};
    const cit = citasRes.rows[0] || {};
    const veh = vehRes.rows[0] || {};
    const mant = mantRes.rows[0] || {};
    const cred = credRes.rows[0] || {};

    res.json({
      inventoryValue: Number(inv.value || 0),
      totalProducts: Number(inv.total_products || 0),
      totalUnits: Number(inv.total_units || 0),
      lowStockCount: Number(inv.low_stock || 0),
      totalSales: Number(sal.total || 0),
      salesCount: Number(sal.count || 0),
      monthSales: Number(sal.month_total || 0),
      pendingAppointments: Number(cit.pending || 0),
      confirmedAppointments: Number(cit.confirmed || 0),
      totalAppointments: Number(cit.total || 0),
      totalVehicles: Number(veh.total || 0),
      completedOrders: Number(mant.completed || 0),
      activeOrders: Number(mant.active || 0),
      ordersRevenue: Number(mant.total_revenue || 0),
      creditReceivable: Number(cred.receivable || 0),
      creditClientsCount: Number(cred.count || 0),
      chartData: salesByMonth,
      salesByMonth,
      inventoryByCategory,
      servicesBreakdown,
      recentSales: recentSalesRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

module.exports = { getDashboardStats };
