import { useState, useEffect, useMemo } from 'react';
import AdminLayout from '../layouts/AdminLayout';
import { useToast } from '../components/Toast';
import {
  fetchCompras,
  fetchProveedores,
  createProveedor,
  fetchBajoStock,
  createCompra,
  pagarCompra,
  fetchProductos,
} from '../utils/api';

const todayISO = () => new Date().toISOString().slice(0, 10);

const MONEDAS = ['Pesos (MXN)', 'Dólares (USD)', 'Euros (EUR)'];
const FORMAS_PAGO = ['Crédito', 'Efectivo', 'Pago en terminal externa'];
const DIAS_CREDITO_RAPIDOS = [15, 30, 45, 60];
const CONDICIONES_PAGO_PROV = [
  { label: 'Contado', dias: 0 },
  { label: 'Crédito 15 días', dias: 15 },
  { label: 'Crédito 30 días', dias: 30 },
  { label: 'Crédito 45 días', dias: 45 },
  { label: 'Crédito 60 días', dias: 60 },
];
const EMPTY_PROV_FORM = {
  nombre: '',
  razon_social: '',
  rfc: '',
  categoria_suministro: '',
  contacto: '',
  telefono: '',
  email: '',
  direccion: '',
  condiciones_pago: 'Contado',
  dias_credito: 0,
  banco: '',
  cuenta_clabe: '',
  notas: '',
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const calcularFechaVencimiento = (baseDateISO, dias) => {
  const base = baseDateISO ? new Date(`${baseDateISO}T12:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return '';
  base.setDate(base.getDate() + Math.max(0, Number(dias) || 0));
  return base.toISOString().slice(0, 10);
};

const getEstadoFacturaInfo = (compra) => {
  if ((compra.estado_pago || '').toLowerCase() === 'pagado') {
    return {
      label: 'Pagada',
      sublabel: compra.forma_pago || '',
      colorClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
      isPendiente: false,
    };
  }

  if (compra.fecha_vencimiento) {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const venc = new Date(`${String(compra.fecha_vencimiento).slice(0, 10)}T00:00:00`);
    const diffDays = Math.round((venc.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));
    const fechaFmt = venc.toLocaleDateString('es-MX');

    if (diffDays < 0) {
      return {
        label: `Vencida (hace ${Math.abs(diffDays)} d)`,
        sublabel: `Venció el ${fechaFmt}`,
        colorClass: 'bg-red-50 text-red-700 border border-red-200',
        isPendiente: true,
      };
    }
    if (diffDays === 0) {
      return {
        label: 'Vence hoy',
        sublabel: `Crédito · ${fechaFmt}`,
        colorClass: 'bg-red-50 text-red-700 border border-red-200',
        isPendiente: true,
      };
    }
    if (diffDays <= 3) {
      return {
        label: `Por vencer (${diffDays} ${diffDays === 1 ? 'día' : 'días'})`,
        sublabel: `Vence el ${fechaFmt}`,
        colorClass: 'bg-red-50 text-red-700 border border-red-200',
        isPendiente: true,
      };
    }
    return {
      label: `Vigente (${diffDays} días)`,
      sublabel: `Vence el ${fechaFmt}`,
      colorClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
      isPendiente: true,
    };
  }

  return {
    label: 'Pendiente',
    sublabel: compra.forma_pago || 'Crédito',
    colorClass: 'bg-red-50 text-red-700 border border-red-200',
    isPendiente: true,
  };
};

export default function Compras() {
  const toast = useToast();
  const [compras, setCompras] = useState([]);
  const [bajoStock, setBajoStock] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [productos, setProductos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Filtros de la tabla de compras
  const [busqueda, setBusqueda] = useState('');
  const [estadoPagoFiltro, setEstadoPagoFiltro] = useState('todos');
  const [fechaFiltro, setFechaFiltro] = useState('');
  const [compraDetalle, setCompraDetalle] = useState(null);
  const [metodoLiquidacion, setMetodoLiquidacion] = useState('Efectivo');
  const [pagandoFactura, setPagandoFactura] = useState(false);

  // Modal: Nuevo proveedor
  const [showProvModal, setShowProvModal] = useState(false);
  const [savingProv, setSavingProv] = useState(false);
  const [provForm, setProvForm] = useState(EMPTY_PROV_FORM);

  // Modal Wizard Nueva compra (1 = Compra, 2 = Detalle, 3 = Pago)
  const [showModal, setShowModal] = useState(false);
  const [paso, setPaso] = useState(1);

  // Paso 1: Compra (Proveedor + Factura)
  const [idProveedor, setIdProveedor] = useState('');
  const [numeroFactura, setNumeroFactura] = useState('');
  const [fechaFactura, setFechaFactura] = useState(todayISO());
  const [moneda, setMoneda] = useState('Pesos (MXN)');

  // Paso 2: Detalle (Buscador + Tabla + Gastos/Bonificaciones)
  const [prodSearch, setProdSearch] = useState('');
  const [showProdDropdown, setShowProdDropdown] = useState(false);
  const [desglosarImpuestos, setDesglosarImpuestos] = useState(false);
  const [items, setItems] = useState([]);
  const [bonifPct, setBonifPct] = useState(0);
  const [bonifMonto, setBonifMonto] = useState(0);
  const [flete, setFlete] = useState(0);
  const [miscelaneos, setMiscelaneos] = useState(0);

  // Paso 3: Pago
  const [formaPago, setFormaPago] = useState('Efectivo');
  const [diasCredito, setDiasCredito] = useState(30);
  const [montoPago, setMontoPago] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [comprasData, stockData, provData, prodData] = await Promise.all([
        fetchCompras().catch(() => []),
        fetchBajoStock().catch(() => []),
        fetchProveedores().catch(() => []),
        fetchProductos().catch(() => []),
      ]);
      setCompras(Array.isArray(comprasData) ? comprasData : []);
      setBajoStock(Array.isArray(stockData) ? stockData : []);
      setProveedores(Array.isArray(provData) ? provData : []);
      setProductos(Array.isArray(prodData) ? prodData : []);
    } catch (error) {
      console.error('Error cargando datos de compras:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const resetWizard = () => {
    setPaso(1);
    setIdProveedor('');
    setNumeroFactura('');
    setFechaFactura(todayISO());
    setMoneda('Pesos (MXN)');
    setProdSearch('');
    setShowProdDropdown(false);
    setDesglosarImpuestos(false);
    setItems([]);
    setBonifPct(0);
    setBonifMonto(0);
    setFlete(0);
    setMiscelaneos(0);
    setFormaPago('Efectivo');
    setDiasCredito(30);
    setMontoPago('');
  };

  const abrirNuevaCompra = () => {
    resetWizard();
    setShowModal(true);
  };

  // Búsqueda instantánea de productos (máx 25 coincidencias)
  const prodMatches = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    if (!q) return productos.slice(0, 20);
    return productos
      .filter(
        (p) =>
          (p.nombre || '').toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.codigo_barras || '').toLowerCase().includes(q) ||
          (p.plu || '').toLowerCase().includes(q) ||
          (p.numero_parte || '').toLowerCase().includes(q)
      )
      .slice(0, 25);
  }, [productos, prodSearch]);

  const agregarProductoADetalle = (prod) => {
    const prodId = Number(prod.idproductos ?? prod.idProductos);
    const costo = Number(prod.precio_unitario || 0);
    const precioVenta = Number(prod.precio_venta || costo);
    const margen = costo > 0 ? round2(((precioVenta - costo) / costo) * 100) : 0;

    setItems((prev) => {
      const existe = prev.find((i) => i.productoId === prodId);
      if (existe) {
        return prev.map((i) => {
          if (i.productoId !== prodId) return i;
          const nuevaCant = Number(i.cantidad || 0) + 1;
          return { ...i, cantidad: nuevaCant, importe: round2(nuevaCant * i.costo) };
        });
      }
      return [
        ...prev,
        {
          productoId: prodId,
          nombre: prod.nombre,
          sku: prod.sku || '',
          existencia: Number(prod.stock_actual || 0),
          cantidad: 1,
          costo,
          importe: round2(costo),
          precio_venta: precioVenta,
          margen_pct: margen,
          precio_mayoreo: precioVenta,
          desc_mayoreo_pct: 0,
        },
      ];
    });
    setProdSearch('');
    setShowProdDropdown(false);
  };

  const actualizarItem = (productoId, field, rawValue) => {
    const val = Number(rawValue);
    const safeVal = Number.isNaN(val) ? 0 : val;

    setItems((prev) =>
      prev.map((item) => {
        if (item.productoId !== productoId) return item;
        const next = { ...item };

        if (field === 'cantidad') {
          next.cantidad = Math.max(1, safeVal);
          next.importe = round2(next.cantidad * next.costo);
        } else if (field === 'costo') {
          next.costo = Math.max(0, safeVal);
          next.importe = round2(next.cantidad * next.costo);
          next.margen_pct =
            next.costo > 0 ? round2(((next.precio_venta - next.costo) / next.costo) * 100) : 0;
        } else if (field === 'precio_venta') {
          next.precio_venta = Math.max(0, safeVal);
          next.margen_pct =
            next.costo > 0 ? round2(((next.precio_venta - next.costo) / next.costo) * 100) : 0;
          if (next.desc_mayoreo_pct > 0) {
            next.precio_mayoreo = round2(next.precio_venta * (1 - next.desc_mayoreo_pct / 100));
          }
        } else if (field === 'margen_pct') {
          next.margen_pct = safeVal;
          next.precio_venta = round2(next.costo * (1 + safeVal / 100));
        } else if (field === 'precio_mayoreo') {
          next.precio_mayoreo = Math.max(0, safeVal);
          next.desc_mayoreo_pct =
            next.precio_venta > 0
              ? round2(((next.precio_venta - next.precio_mayoreo) / next.precio_venta) * 100)
              : 0;
        } else if (field === 'desc_mayoreo_pct') {
          next.desc_mayoreo_pct = Math.max(0, safeVal);
          next.precio_mayoreo = round2(next.precio_venta * (1 - next.desc_mayoreo_pct / 100));
        }

        return next;
      })
    );
  };

  const quitarItem = (productoId) => {
    setItems((prev) => prev.filter((i) => i.productoId !== productoId));
  };

  // Totales del Paso 2 y Paso 3
  const totalArticulos = useMemo(
    () => items.reduce((acc, i) => acc + Number(i.cantidad || 0), 0),
    [items]
  );

  const subtotalCompra = useMemo(
    () => round2(items.reduce((acc, i) => acc + Number(i.importe || 0), 0)),
    [items]
  );

  const handleBonifPctChange = (val) => {
    const pct = Math.max(0, Number(val) || 0);
    setBonifPct(pct);
    setBonifMonto(round2((subtotalCompra * pct) / 100));
  };

  const handleBonifMontoChange = (val) => {
    const monto = Math.max(0, Number(val) || 0);
    setBonifMonto(monto);
    setBonifPct(subtotalCompra > 0 ? round2((monto / subtotalCompra) * 100) : 0);
  };

  const baseConGastos = useMemo(
    () =>
      Math.max(
        0,
        round2(
          subtotalCompra -
            Number(bonifMonto || 0) +
            Number(flete || 0) +
            Number(miscelaneos || 0)
        )
      ),
    [subtotalCompra, bonifMonto, flete, miscelaneos]
  );

  const impuestosCalculados = useMemo(() => {
    if (desglosarImpuestos) return round2(baseConGastos * 0.16);
    return round2(baseConGastos - baseConGastos / 1.16);
  }, [baseConGastos, desglosarImpuestos]);

  const totalAPagar = useMemo(
    () => (desglosarImpuestos ? round2(baseConGastos + impuestosCalculados) : baseConGastos),
    [baseConGastos, desglosarImpuestos, impuestosCalculados]
  );

  const montoIngresadoNum = montoPago === '' ? totalAPagar : Math.max(0, Number(montoPago) || 0);
  const saldoRestante = Math.max(0, round2(totalAPagar - montoIngresadoNum));

  const proveedorSeleccionado = useMemo(
    () => proveedores.find((p) => String(p.idproveedor) === String(idProveedor)) || null,
    [proveedores, idProveedor]
  );

  const irASiguientePaso = () => {
    if (paso === 1) {
      if (!idProveedor) {
        toast.error('Selecciona un proveedor para continuar.');
        return;
      }
      setPaso(2);
    } else if (paso === 2) {
      if (items.length === 0) {
        toast.error('Agrega al menos un producto en el detalle de la compra.');
        return;
      }
      setMontoPago(String(totalAPagar));
      setPaso(3);
    }
  };

  const fechaVencimientoCalculada = useMemo(() => {
    if (formaPago !== 'Crédito') return '';
    return calcularFechaVencimiento(fechaFactura || todayISO(), diasCredito);
  }, [formaPago, fechaFactura, diasCredito]);

  const handleFinalizarCompra = async () => {
    if (!idProveedor || items.length === 0) return;
    if (formaPago === 'Crédito' && (!diasCredito || Number(diasCredito) <= 0)) {
      toast.error('Indica cuántos días de crédito tiene esta factura.');
      return;
    }
    try {
      setSubmitting(true);
      const estadoPagoFinal =
        formaPago === 'Crédito' || saldoRestante > 0 ? 'Pendiente' : 'Pagado';

      await createCompra({
        idProveedor: Number(idProveedor),
        estado_compra: 'Recibido',
        estado_pago: estadoPagoFinal,
        total: totalAPagar,
        numero_factura: numeroFactura.trim() || null,
        fecha_factura: fechaFactura || null,
        moneda,
        forma_pago: formaPago,
        flete: Number(flete || 0),
        miscelaneos: Number(miscelaneos || 0),
        bonificacion: Number(bonifMonto || 0),
        impuestos: impuestosCalculados,
        dias_credito: formaPago === 'Crédito' ? Number(diasCredito) : 0,
        fecha_vencimiento: formaPago === 'Crédito' ? fechaVencimientoCalculada : null,
        productos: items.map((i) => ({
          productoId: i.productoId,
          cantidad: i.cantidad,
          costo: i.costo,
          total: i.importe,
          precio_venta: i.precio_venta,
        })),
      });

      toast.success('Compra registrada y stock actualizado correctamente');
      setShowModal(false);
      resetWizard();
      await loadData();
    } catch (err) {
      toast.error(err.message, 'Error al registrar la compra');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePagarFactura = async () => {
    if (!compraDetalle) return;
    try {
      setPagandoFactura(true);
      await pagarCompra(compraDetalle.numero_orden, { forma_pago: metodoLiquidacion });
      toast.success('Factura marcada como pagada');
      setCompraDetalle(null);
      await loadData();
    } catch (err) {
      toast.error(err.message, 'Error al registrar el pago');
    } finally {
      setPagandoFactura(false);
    }
  };

  const abrirNuevoProveedor = () => {
    setProvForm(EMPTY_PROV_FORM);
    setShowProvModal(true);
  };

  const handleCrearProveedor = async (e) => {
    e.preventDefault();
    if (!provForm.nombre.trim()) {
      toast.warning('Ingresa el nombre comercial del proveedor');
      return;
    }
    try {
      setSavingProv(true);
      const created = await createProveedor(provForm);
      const listaActualizada = await fetchProveedores().catch(() => []);
      setProveedores(Array.isArray(listaActualizada) ? listaActualizada : []);
      if (created?.idproveedor) {
        setIdProveedor(String(created.idproveedor));
      }
      toast.success(`Proveedor "${created?.nombre || provForm.nombre}" registrado correctamente`);
      setShowProvModal(false);
      setProvForm(EMPTY_PROV_FORM);
    } catch (err) {
      toast.error(err.message, 'Error al registrar proveedor');
    } finally {
      setSavingProv(false);
    }
  };

  const totalCompras = compras.reduce((acc, c) => acc + Number(c.total || 0), 0);
  const costoPendiente = bajoStock.reduce((acc, b) => acc + Number(b.costo_total || 0), 0);

  const comprasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return compras
      .filter((c) => {
        if (estadoPagoFiltro === 'todos') return true;
        return (c.estado_pago || '').toLowerCase() === estadoPagoFiltro;
      })
      .filter((c) => {
        if (!fechaFiltro) return true;
        const d = c.fecha ? new Date(c.fecha).toISOString().slice(0, 10) : '';
        return d === fechaFiltro;
      })
      .filter((c) => {
        if (!q) return true;
        return (
          String(c.numero_orden || '').includes(q) ||
          (c.numero_factura || '').toLowerCase().includes(q) ||
          (c.proveedor_nombre || '').toLowerCase().includes(q) ||
          (c.forma_pago || '').toLowerCase().includes(q)
        );
      });
  }, [compras, busqueda, estadoPagoFiltro, fechaFiltro]);

  const pasoSubtitulo =
    paso === 1
      ? 'Selecciona el proveedor y registra los datos de la factura.'
      : paso === 2
      ? 'Agrega los productos, costos, márgenes y gastos de la compra.'
      : 'Revisa el total a pagar y elige la forma de pago.';

  const modalMaxWidth = paso === 2 ? 'max-w-6xl' : paso === 3 ? 'max-w-3xl' : 'max-w-2xl';

  if (loading) {
    return (
      <AdminLayout activeTab="compras">
        <div className="p-8 flex justify-center text-sm text-slate-400">Cargando compras...</div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout activeTab="compras">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#101C3D] tracking-tight">Gestión de compras</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Administra las compras, facturas y proveedores del taller.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={abrirNuevoProveedor}
              className="flex-1 sm:flex-none bg-white hover:bg-slate-50 text-[#101C3D] border border-slate-200 px-4 py-2.5 rounded-md text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>+</span>
              <span>Nuevo proveedor</span>
            </button>
            <button
              type="button"
              onClick={abrirNuevaCompra}
              className="flex-1 sm:flex-none bg-[#1D64F2] hover:bg-blue-700 text-white px-5 py-2.5 rounded-md text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>+</span>
              <span>Nueva compra</span>
            </button>
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="text-xs font-medium text-slate-500">Compras registradas</div>
            <div className="text-2xl font-bold text-[#1D64F2] mt-2">{compras.length}</div>
            <div className="text-[11px] text-slate-400 mt-1">Compras en historial</div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="text-xs font-medium text-slate-500">Total en compras</div>
            <div className="text-2xl font-bold text-emerald-600 mt-2">
              ${totalCompras.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">Monto acumulado</div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="text-xs font-medium text-slate-500">Productos por ordenar</div>
            <div className="text-2xl font-bold text-amber-600 mt-2">{bajoStock.length}</div>
            <div className="text-[11px] text-slate-400 mt-1">Debajo del stock mínimo</div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="text-xs font-medium text-slate-500">Costo estimado pendiente</div>
            <div className="text-2xl font-bold text-[#1D64F2] mt-2">
              ${Math.round(costoPendiente).toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">Pendiente de compra</div>
          </div>
        </div>

        {/* Sección Compras recientes */}
        <div>
          <div className="mb-3.5">
            <h2 className="text-base font-bold text-[#101C3D]">Compras recientes</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Consulta el estado, forma de pago y detalle de cada compra.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            {/* Barra de filtros */}
            <div className="p-3.5 border-b border-slate-100 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="flex items-center gap-2 flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white focus-within:ring-2 focus-within:ring-[#1D64F2]/20 focus-within:border-[#1D64F2]">
                <svg
                  className="w-4 h-4 text-slate-400 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z"
                  />
                </svg>
                <input
                  type="text"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar por compra, factura o proveedor..."
                  className="w-full text-xs text-slate-700 placeholder-slate-400 outline-none bg-transparent"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <select
                  value={estadoPagoFiltro}
                  onChange={(e) => setEstadoPagoFiltro(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 outline-none"
                >
                  <option value="todos">Todos los pagos</option>
                  <option value="pagado">Pagado</option>
                  <option value="pendiente">Pendiente</option>
                </select>

                <input
                  type="date"
                  value={fechaFiltro}
                  onChange={(e) => setFechaFiltro(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 outline-none"
                />
              </div>
            </div>

            {/* Tabla de compras */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="px-5 py-3.5">FACTURA</th>
                    <th className="px-4 py-3.5">PROVEEDOR</th>
                    <th className="px-4 py-3.5">FECHA</th>
                    <th className="px-4 py-3.5">ESTADO</th>
                    <th className="px-4 py-3.5 text-right">TOTAL</th>
                    <th className="px-5 py-3.5 text-right">ACCIÓN</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {comprasFiltradas.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-12 text-center text-slate-400">
                        No hay compras registradas con los filtros actuales.
                      </td>
                    </tr>
                  ) : (
                    comprasFiltradas.map((compra) => {
                      const cantProds = Array.isArray(compra.productos)
                        ? compra.productos.length
                        : 0;
                      const estadoInfo = getEstadoFacturaInfo(compra);
                      return (
                        <tr
                          key={compra.numero_orden}
                          onClick={() => {
                            setMetodoLiquidacion('Efectivo');
                            setCompraDetalle(compra);
                          }}
                          className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                        >
                          <td className="px-5 py-4 whitespace-nowrap">
                            <div className="font-bold text-[#1D64F2]">
                              {compra.numero_factura
                                ? `Factura ${compra.numero_factura}`
                                : `Sin folio (#${compra.numero_orden})`}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {cantProds} {cantProds === 1 ? 'producto' : 'productos'}
                              {compra.moneda ? ` · ${compra.moneda}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-4 font-semibold text-[#101C3D]">
                            {compra.proveedor_nombre || 'Proveedor desconocido'}
                          </td>
                          <td className="px-4 py-4 text-slate-500 whitespace-nowrap">
                            {compra.fecha_factura
                              ? new Date(`${String(compra.fecha_factura).slice(0, 10)}T12:00:00`).toLocaleDateString('es-MX')
                              : compra.fecha
                              ? new Date(compra.fecha).toLocaleDateString('es-MX')
                              : '—'}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${estadoInfo.colorClass}`}
                            >
                              {estadoInfo.label}
                            </span>
                            {estadoInfo.sublabel && (
                              <div className="text-[10px] text-slate-400 mt-1">
                                {estadoInfo.sublabel}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-4 text-right font-bold text-[#101C3D] whitespace-nowrap">
                            ${Number(compra.total || 0).toLocaleString()}
                          </td>
                          <td className="px-5 py-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setMetodoLiquidacion('Efectivo');
                                setCompraDetalle(compra);
                              }}
                              className={`text-xs font-semibold hover:underline cursor-pointer ${
                                estadoInfo.isPendiente ? 'text-red-600' : 'text-[#1D64F2]'
                              }`}
                            >
                              {estadoInfo.isPendiente ? 'Pagar factura ›' : 'Ver detalle ›'}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Detalle de Factura / Pagar Factura a Crédito */}
      {compraDetalle && (() => {
        const estadoDet = getEstadoFacturaInfo(compraDetalle);
        return (
        <div className="fixed inset-0 bg-black/45 z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[#101C3D]">
                    {compraDetalle.numero_factura
                      ? `Factura ${compraDetalle.numero_factura}`
                      : `Compra #${compraDetalle.numero_orden}`}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${estadoDet.colorClass}`}
                  >
                    {estadoDet.label}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {compraDetalle.proveedor_nombre || 'Proveedor'} ·{' '}
                  {compraDetalle.fecha_factura
                    ? new Date(`${String(compraDetalle.fecha_factura).slice(0, 10)}T12:00:00`).toLocaleDateString('es-MX')
                    : compraDetalle.fecha
                    ? new Date(compraDetalle.fecha).toLocaleDateString('es-MX')
                    : '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompraDetalle(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-[#F8FAFC] rounded-xl p-3.5 border border-slate-200/70">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Factura</div>
                  <div className="font-semibold text-[#101C3D] mt-0.5">
                    {compraDetalle.numero_factura || 'Sin folio'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Moneda</div>
                  <div className="font-semibold text-[#101C3D] mt-0.5">
                    {compraDetalle.moneda || 'Pesos (MXN)'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Forma pago</div>
                  <div className="font-semibold text-[#1D64F2] mt-0.5">
                    {compraDetalle.forma_pago || '—'}
                  </div>
                </div>
                {Number(compraDetalle.dias_credito || 0) > 0 && (
                  <>
                    <div>
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Días de crédito
                      </div>
                      <div className="font-semibold text-[#101C3D] mt-0.5">
                        {compraDetalle.dias_credito} días
                      </div>
                    </div>
                    <div className="col-span-2">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Fecha de vencimiento
                      </div>
                      <div className="font-semibold text-[#101C3D] mt-0.5">
                        {compraDetalle.fecha_vencimiento
                          ? new Date(`${String(compraDetalle.fecha_vencimiento).slice(0, 10)}T12:00:00`).toLocaleDateString('es-MX')
                          : '—'}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Productos comprados
                </div>
                {(compraDetalle.productos || []).map((prod, idx) => (
                  <div
                    key={idx}
                    className="flex justify-between items-center py-2 border-b border-slate-100 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#101C3D]">
                        {prod.producto_nombre || 'Producto eliminado'}
                      </div>
                      <div className="text-slate-400">
                        {prod.cantidad} × ${Number(prod.precio_unitario || 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="font-bold text-[#101C3D]">
                      ${Number(prod.total || 0).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-sm font-bold text-[#101C3D]">Total de la factura</span>
                <span className="text-lg font-bold text-[#1D64F2]">
                  ${Number(compraDetalle.total || 0).toLocaleString()}
                </span>
              </div>

              {/* Opción para pagar factura si fue a crédito / pendiente */}
              {estadoDet.isPendiente && (
                <div className="rounded-xl border border-blue-200 bg-[#F0F5FF] p-4 space-y-3 mt-2">
                  <div className="text-xs font-bold text-[#101C3D]">
                    Liquidar factura a crédito
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {['Efectivo', 'Pago en terminal externa'].map((met) => (
                      <button
                        key={met}
                        type="button"
                        onClick={() => setMetodoLiquidacion(met)}
                        className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                          metodoLiquidacion === met
                            ? 'bg-white border-[#1D64F2] text-[#1D64F2]'
                            : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white'
                        }`}
                      >
                        {met}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={pagandoFactura}
                    onClick={handlePagarFactura}
                    className="w-full py-2.5 rounded-xl bg-[#1D64F2] hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                  >
                    {pagandoFactura
                      ? 'Registrando pago...'
                      : `Pagar factura ($${Number(compraDetalle.total || 0).toLocaleString()})`}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        );
      })()}

      {/* Modal Wizard 3 Pasos: Nueva compra (diseño formal ERP) */}
      {showModal && (
        <div className="fixed inset-0 bg-[#101C3D]/55 z-[100] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div
            className={`bg-white rounded-md border border-slate-200 shadow-xl w-full ${modalMaxWidth} overflow-hidden flex flex-col max-h-[92vh] transition-all text-left`}
          >
            {/* Header formal sin ícono flotante */}
            <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between gap-4 shrink-0">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Gestión comercial · Registro de compra
                </div>
                <h2 className="text-base sm:text-lg font-bold text-[#101C3D] leading-tight mt-0.5">
                  Nueva compra
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded hover:bg-slate-200/60 transition-colors cursor-pointer"
                title="Cerrar"
              >
                ✕
              </button>
            </div>

            {/* Pestañas formales de los 3 pasos */}
            <div className="flex items-center border-b border-slate-200 bg-white px-5 shrink-0">
              {[
                { num: 1, label: '1. Compra' },
                { num: 2, label: '2. Detalle' },
                { num: 3, label: '3. Pago' },
              ].map((step) => {
                const active = paso === step.num;
                const completed = paso > step.num;
                return (
                  <button
                    key={step.num}
                    type="button"
                    onClick={() => {
                      if (step.num < paso) setPaso(step.num);
                      else if (step.num === 2 && idProveedor) setPaso(2);
                      else if (step.num === 3 && idProveedor && items.length > 0) {
                        setMontoPago(String(totalAPagar));
                        setPaso(3);
                      }
                    }}
                    className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                      active
                        ? 'border-[#1D64F2] text-[#1D64F2]'
                        : completed
                        ? 'border-transparent text-[#101C3D] hover:text-[#1D64F2]'
                        : 'border-transparent text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    {completed && <span className="text-emerald-600 font-bold">✓</span>}
                    <span>{step.label}</span>
                  </button>
                );
              })}
              <span className="ml-auto text-[11px] text-slate-400 hidden sm:inline">
                {pasoSubtitulo}
              </span>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto flex-1 bg-white">
              {/* ================= PASO 1: COMPRA ================= */}
              {paso === 1 && (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-bold text-[#101C3D]">
                        Proveedor <span className="text-red-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={abrirNuevoProveedor}
                        className="text-[11px] font-semibold text-[#1D64F2] hover:underline cursor-pointer"
                      >
                        + Registrar proveedor nuevo
                      </button>
                    </div>
                    <select
                      required
                      value={idProveedor}
                      onChange={(e) => setIdProveedor(e.target.value)}
                      className="w-full px-3 py-2 rounded-md border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:border-[#1D64F2] focus:ring-1 focus:ring-[#1D64F2] outline-none"
                    >
                      <option value="">Seleccionar proveedor...</option>
                      {proveedores.map((prov) => (
                        <option key={prov.idproveedor} value={prov.idproveedor}>
                          {prov.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  <fieldset className="rounded-md border border-slate-200 bg-[#F8FAFC]/60 p-4">
                    <legend className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Datos de la factura
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Número de factura
                        </label>
                        <input
                          type="text"
                          value={numeroFactura}
                          onChange={(e) => setNumeroFactura(e.target.value)}
                          placeholder="Ej. F-004512"
                          className="w-full px-3 py-2 rounded-md border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:border-[#1D64F2] outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Fecha de factura
                        </label>
                        <input
                          type="date"
                          value={fechaFactura}
                          onChange={(e) => setFechaFactura(e.target.value)}
                          className="w-full px-3 py-2 rounded-md border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:border-[#1D64F2] outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Moneda
                        </label>
                        <select
                          value={moneda}
                          onChange={(e) => setMoneda(e.target.value)}
                          className="w-full px-3 py-2 rounded-md border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:border-[#1D64F2] outline-none"
                        >
                          {MONEDAS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </fieldset>
                </div>
              )}

              {/* ================= PASO 2: DETALLE ================= */}
              {paso === 2 && (
                <div className="space-y-4">
                  {/* Buscador de producto + Desglosar impuestos */}
                  <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
                    <div className="relative flex-1">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Agregar producto
                      </label>
                      <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus-within:ring-2 focus-within:ring-[#1D64F2]/20 focus-within:border-[#1D64F2]">
                        <svg
                          className="w-4 h-4 text-slate-400 shrink-0"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z"
                          />
                        </svg>
                        <input
                          type="text"
                          value={prodSearch}
                          onFocus={() => setShowProdDropdown(true)}
                          onBlur={() => setTimeout(() => setShowProdDropdown(false), 180)}
                          onChange={(e) => {
                            setProdSearch(e.target.value);
                            setShowProdDropdown(true);
                          }}
                          placeholder="Buscar por nombre, SKU, código de barras o PLU..."
                          className="w-full text-xs text-slate-700 placeholder-slate-400 outline-none bg-transparent"
                        />
                        {prodSearch && (
                          <button
                            type="button"
                            onClick={() => setProdSearch('')}
                            className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      {showProdDropdown && (
                        <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-64 overflow-y-auto z-40 divide-y divide-slate-100">
                          {prodMatches.length === 0 ? (
                            <div className="px-4 py-3 text-xs text-slate-400 text-center">
                              No se encontraron productos con &quot;{prodSearch}&quot;
                            </div>
                          ) : (
                            prodMatches.map((p) => {
                              const pId = p.idproductos ?? p.idProductos;
                              return (
                                <button
                                  key={pId}
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => agregarProductoADetalle(p)}
                                  className="w-full text-left px-4 py-2.5 hover:bg-[#F0F5FF] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-[#101C3D] truncate">
                                      {p.nombre}
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                      SKU: {p.sku || '—'} · Existencia: {p.stock_actual ?? 0}
                                      {p.plu ? ` · PLU: ${p.plu}` : ''}
                                    </div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className="text-xs font-bold text-[#1D64F2]">
                                      Costo: ${Number(p.precio_unitario || 0).toLocaleString()}
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                      Venta: ${Number(p.precio_venta || 0).toLocaleString()}
                                    </div>
                                  </div>
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-2 md:pt-5 whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={desglosarImpuestos}
                        onChange={(e) => setDesglosarImpuestos(e.target.checked)}
                        className="rounded border-slate-300 text-[#1D64F2]"
                      />
                      Desglosar impuestos (+16% IVA)
                    </label>
                  </div>

                  {/* Tabla editable */}
                  <div className="rounded-2xl border border-slate-200/80 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[940px]">
                        <thead>
                          <tr className="bg-[#F8FAFC] border-b border-slate-200/80 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            <th className="px-3 py-3 text-center">Existencia</th>
                            <th className="px-3 py-3 text-center">Cantidad</th>
                            <th className="px-3 py-3">Producto</th>
                            <th className="px-3 py-3 text-right">Costo ($)</th>
                            <th className="px-3 py-3 text-right">Importe ($)</th>
                            <th className="px-3 py-3 text-right">Precio venta ($)</th>
                            <th className="px-3 py-3 text-right">% Margen</th>
                            <th className="px-3 py-3 text-right">Precio mayoreo ($)</th>
                            <th className="px-3 py-3 text-right">% Desc. mayoreo</th>
                            <th className="px-3 py-3 text-center"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {items.length === 0 ? (
                            <tr>
                              <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                                Usa el buscador superior para agregar productos a esta compra.
                              </td>
                            </tr>
                          ) : (
                            items.map((item) => (
                              <tr key={item.productoId} className="hover:bg-slate-50/50">
                                <td className="px-3 py-2.5 text-center font-semibold text-slate-500">
                                  {item.existencia}
                                </td>
                                <td className="px-3 py-2.5 text-center">
                                  <input
                                    type="number"
                                    min="1"
                                    value={item.cantidad}
                                    onChange={(e) =>
                                      actualizarItem(item.productoId, 'cantidad', e.target.value)
                                    }
                                    className="w-16 px-2 py-1.5 border border-slate-200 rounded-lg text-center text-xs font-semibold outline-none focus:border-[#1D64F2]"
                                  />
                                </td>
                                <td className="px-3 py-2.5 max-w-[220px]">
                                  <div
                                    className="font-semibold text-[#101C3D] truncate"
                                    title={item.nombre}
                                  >
                                    {item.nombre}
                                  </div>
                                  {item.sku && (
                                    <div className="text-[10px] text-slate-400 font-mono">
                                      SKU: {item.sku}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2.5 text-right">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={item.costo}
                                    onChange={(e) =>
                                      actualizarItem(item.productoId, 'costo', e.target.value)
                                    }
                                    className="w-24 px-2 py-1.5 border border-slate-200 rounded-lg text-right text-xs outline-none focus:border-[#1D64F2]"
                                  />
                                </td>
                                <td className="px-3 py-2.5 text-right font-bold text-[#101C3D] whitespace-nowrap">
                                  $
                                  {item.importe.toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}
                                </td>
                                <td className="px-3 py-2.5 text-right">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={item.precio_venta}
                                    onChange={(e) =>
                                      actualizarItem(
                                        item.productoId,
                                        'precio_venta',
                                        e.target.value
                                      )
                                    }
                                    className="w-24 px-2 py-1.5 border border-slate-200 rounded-lg text-right text-xs font-semibold text-[#1D64F2] outline-none focus:border-[#1D64F2]"
                                  />
                                </td>
                                <td className="px-3 py-2.5 text-right">
                                  <input
                                    type="number"
                                    step="0.1"
                                    value={item.margen_pct}
                                    onChange={(e) =>
                                      actualizarItem(item.productoId, 'margen_pct', e.target.value)
                                    }
                                    className="w-20 px-2 py-1.5 border border-slate-200 rounded-lg text-right text-xs outline-none focus:border-[#1D64F2]"
                                  />
                                </td>
                                <td className="px-3 py-2.5 text-right">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={item.precio_mayoreo}
                                    onChange={(e) =>
                                      actualizarItem(
                                        item.productoId,
                                        'precio_mayoreo',
                                        e.target.value
                                      )
                                    }
                                    className="w-24 px-2 py-1.5 border border-slate-200 rounded-lg text-right text-xs outline-none focus:border-[#1D64F2]"
                                  />
                                </td>
                                <td className="px-3 py-2.5 text-right">
                                  <input
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    value={item.desc_mayoreo_pct}
                                    onChange={(e) =>
                                      actualizarItem(
                                        item.productoId,
                                        'desc_mayoreo_pct',
                                        e.target.value
                                      )
                                    }
                                    className="w-20 px-2 py-1.5 border border-slate-200 rounded-lg text-right text-xs outline-none focus:border-[#1D64F2]"
                                  />
                                </td>
                                <td className="px-3 py-2.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() => quitarItem(item.productoId)}
                                    className="text-slate-400 hover:text-red-600 p-1 rounded cursor-pointer"
                                  >
                                    ✕
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Resumen inferior */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-500">Total de artículos</span>
                        <span className="font-bold text-[#101C3D]">{totalArticulos}</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-500">Total compra</span>
                        <span className="font-bold text-[#101C3D]">
                          ${subtotalCompra.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-500">
                          {desglosarImpuestos ? 'Impuestos (+16%)' : 'Impuestos incluidos'}
                        </span>
                        <span className="font-semibold text-slate-600">
                          $
                          {impuestosCalculados.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-3">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Bonificación y Gastos
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                            Descuento %
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={bonifPct}
                            onChange={(e) => handleBonifPctChange(e.target.value)}
                            className="w-full px-2.5 py-1.5 border border-slate-200 bg-white rounded-lg text-xs text-right outline-none focus:border-[#1D64F2]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                            Descuento ($)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={bonifMonto}
                            onChange={(e) => handleBonifMontoChange(e.target.value)}
                            className="w-full px-2.5 py-1.5 border border-slate-200 bg-white rounded-lg text-xs text-right outline-none focus:border-[#1D64F2]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                            Flete ($)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={flete}
                            onChange={(e) => setFlete(Math.max(0, Number(e.target.value) || 0))}
                            className="w-full px-2.5 py-1.5 border border-slate-200 bg-white rounded-lg text-xs text-right outline-none focus:border-[#1D64F2]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                            Misceláneos ($)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={miscelaneos}
                            onChange={(e) =>
                              setMiscelaneos(Math.max(0, Number(e.target.value) || 0))
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-200 bg-white rounded-lg text-xs text-right outline-none focus:border-[#1D64F2]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#101C3D] text-white rounded-2xl p-5 flex flex-col justify-between">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                        Total ({desglosarImpuestos ? 'IVA desglosado' : 'Incluye impuestos'})
                      </div>
                      <div className="text-3xl font-bold tracking-tight mt-2">
                        ${totalAPagar.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-xs text-slate-300 mt-1">{moneda}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* ================= PASO 3: PAGO ================= */}
              {paso === 3 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Resumen */}
                  <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-5 space-y-4">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Resumen de compra
                      </div>
                      <h3 className="text-base font-bold text-[#101C3D] mt-1">
                        {proveedorSeleccionado?.nombre || 'Proveedor'}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Factura: {numeroFactura || 'Sin folio'} · {fechaFactura || '—'} · {moneda}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-200/70 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Total de artículos</span>
                        <span className="font-bold text-[#101C3D]">{totalArticulos}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Total de compra</span>
                        <span className="font-semibold text-[#101C3D]">
                          ${subtotalCompra.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Flete (+)</span>
                        <span className="font-semibold text-slate-700">
                          $
                          {Number(flete || 0).toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Misceláneos (+)</span>
                        <span className="font-semibold text-slate-700">
                          $
                          {Number(miscelaneos || 0).toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Bonificaciones (-)</span>
                        <span className="font-semibold text-emerald-600">
                          -$
                          {Number(bonifMonto || 0).toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-200/70">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-[#101C3D]">TOTAL A PAGAR</span>
                        <span className="text-2xl font-bold text-[#1D64F2]">
                          ${totalAPagar.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                        <span>Impuestos incluidos</span>
                        <span>
                          $
                          {impuestosCalculados.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Forma de pago */}
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-4">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Forma de pago
                      </div>
                      <h3 className="text-sm font-bold text-[#101C3D] mt-1">
                        Elige el método de pago
                      </h3>
                    </div>

                    <div className="space-y-2">
                      {FORMAS_PAGO.map((fp) => {
                        const active = formaPago === fp;
                        return (
                          <button
                            key={fp}
                            type="button"
                            onClick={() => {
                              setFormaPago(fp);
                              if (fp === 'Crédito') setMontoPago('0');
                              else setMontoPago(String(totalAPagar));
                            }}
                            className={`w-full text-left px-4 py-3 rounded-xl border transition-all flex items-center justify-between cursor-pointer ${
                              active
                                ? 'bg-[#F0F5FF] border-[#1D64F2] text-[#101C3D] font-bold'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 font-medium'
                            }`}
                          >
                            <span className="text-xs">{fp}</span>
                            <span
                              className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                                active ? 'border-[#1D64F2]' : 'border-slate-300'
                              }`}
                            >
                              {active && <span className="w-2 h-2 rounded-full bg-[#1D64F2]" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Días de crédito (solo cuando selecciona Crédito) */}
                    {formaPago === 'Crédito' && (
                      <div className="rounded-xl border border-blue-200 bg-[#F0F5FF]/70 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-[#101C3D]">
                            Días de crédito <span className="text-red-500">*</span>
                          </label>
                          <div className="flex gap-1">
                            {DIAS_CREDITO_RAPIDOS.map((d) => (
                              <button
                                key={d}
                                type="button"
                                onClick={() => setDiasCredito(d)}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                                  Number(diasCredito) === d
                                    ? 'bg-[#1D64F2] text-white'
                                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                {d}d
                              </button>
                            ))}
                          </div>
                        </div>
                        <input
                          type="number"
                          min="1"
                          required
                          value={diasCredito}
                          onChange={(e) => setDiasCredito(Math.max(0, Number(e.target.value)))}
                          placeholder="Ej. 30"
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#101C3D] outline-none focus:border-[#1D64F2]"
                        />
                        {fechaVencimientoCalculada && (
                          <div className="text-[11px] text-slate-600">
                            Fecha de vencimiento:{' '}
                            <strong className="text-[#101C3D]">
                              {new Date(`${fechaVencimientoCalculada}T12:00:00`).toLocaleDateString('es-MX')}
                            </strong>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Monto entregado ($)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={montoPago}
                          onChange={(e) => setMontoPago(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#101C3D] outline-none focus:border-[#1D64F2]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Saldo pendiente ($)
                        </label>
                        <div className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
                          ${saldoRestante.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer formal */}
            <div className="px-5 py-3.5 border-t border-slate-200 bg-[#F8FAFC] flex items-center justify-between gap-3 shrink-0">
              <div>
                {paso > 1 ? (
                  <button
                    type="button"
                    onClick={() => setPaso((p) => p - 1)}
                    className="px-4 py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    ← Anterior
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
              </div>

              <div>
                {paso < 3 ? (
                  <button
                    type="button"
                    onClick={irASiguientePaso}
                    className="px-5 py-2 rounded-md bg-[#1D64F2] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Siguiente →
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleFinalizarCompra}
                    className="px-5 py-2 rounded-md bg-[#1D64F2] hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    {submitting ? 'Guardando compra...' : 'Finalizar compra'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Formal: Alta de Nuevo Proveedor */}
      {showProvModal && (
        <div className="fixed inset-0 bg-[#101C3D]/55 z-[120] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <form
            onSubmit={handleCrearProveedor}
            className="bg-white rounded-md border border-slate-200 shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh] text-left"
          >
            {/* Header formal */}
            <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between gap-4 shrink-0">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Gestión comercial · Catálogo de proveedores
                </div>
                <h2 className="text-base sm:text-lg font-bold text-[#101C3D] leading-tight mt-0.5">
                  Alta de proveedor
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowProvModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded hover:bg-slate-200/60 transition-colors cursor-pointer"
                title="Cerrar"
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
              {/* 1. Datos generales y fiscales */}
              <fieldset className="border border-slate-200 rounded-md p-4">
                <legend className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Datos generales y fiscales
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Nombre comercial <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={provForm.nombre}
                      onChange={(e) => setProvForm({ ...provForm, nombre: e.target.value })}
                      placeholder="Ej. Refaccionaria del Norte"
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Razón social
                    </label>
                    <input
                      type="text"
                      value={provForm.razon_social}
                      onChange={(e) => setProvForm({ ...provForm, razon_social: e.target.value })}
                      placeholder="Ej. Refaccionaria del Norte S.A. de C.V."
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">RFC</label>
                    <input
                      type="text"
                      value={provForm.rfc}
                      onChange={(e) =>
                        setProvForm({ ...provForm, rfc: e.target.value.toUpperCase() })
                      }
                      placeholder="Ej. RDN010203ABC"
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 font-mono uppercase outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Giro / Categoría de suministro
                    </label>
                    <input
                      type="text"
                      value={provForm.categoria_suministro}
                      onChange={(e) =>
                        setProvForm({ ...provForm, categoria_suministro: e.target.value })
                      }
                      placeholder="Ej. Filtros, lubricantes, frenos, general"
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                </div>
              </fieldset>

              {/* 2. Contacto y domicilio */}
              <fieldset className="border border-slate-200 rounded-md p-4">
                <legend className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Contacto y domicilio
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Persona de contacto / Agente
                    </label>
                    <input
                      type="text"
                      value={provForm.contacto}
                      onChange={(e) => setProvForm({ ...provForm, contacto: e.target.value })}
                      placeholder="Ej. Ing. Carlos Mendoza"
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Teléfono</label>
                    <input
                      type="text"
                      value={provForm.telefono}
                      onChange={(e) => setProvForm({ ...provForm, telefono: e.target.value })}
                      placeholder="Ej. 844 123 4567"
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Correo electrónico
                    </label>
                    <input
                      type="email"
                      value={provForm.email}
                      onChange={(e) => setProvForm({ ...provForm, email: e.target.value })}
                      placeholder="ventas@proveedor.com"
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Domicilio</label>
                    <input
                      type="text"
                      value={provForm.direccion}
                      onChange={(e) => setProvForm({ ...provForm, direccion: e.target.value })}
                      placeholder="Calle, número, colonia y ciudad"
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                </div>
              </fieldset>

              {/* 3. Condiciones comerciales y datos bancarios */}
              <fieldset className="border border-slate-200 rounded-md p-4">
                <legend className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Condiciones comerciales y datos bancarios
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Condiciones de pago
                    </label>
                    <select
                      value={provForm.condiciones_pago}
                      onChange={(e) => {
                        const sel = CONDICIONES_PAGO_PROV.find((c) => c.label === e.target.value);
                        setProvForm({
                          ...provForm,
                          condiciones_pago: e.target.value,
                          dias_credito: sel ? sel.dias : provForm.dias_credito,
                        });
                      }}
                      className="w-full px-3 py-2 rounded-md border border-slate-200 bg-white text-slate-800 outline-none focus:border-[#1D64F2]"
                    >
                      {CONDICIONES_PAGO_PROV.map((c) => (
                        <option key={c.label} value={c.label}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Días de crédito
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={provForm.dias_credito}
                      onChange={(e) =>
                        setProvForm({
                          ...provForm,
                          dias_credito: Math.max(0, Number(e.target.value)),
                        })
                      }
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Banco</label>
                    <input
                      type="text"
                      value={provForm.banco}
                      onChange={(e) => setProvForm({ ...provForm, banco: e.target.value })}
                      placeholder="Ej. BBVA, Banorte, Santander"
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Cuenta / CLABE interbancaria
                    </label>
                    <input
                      type="text"
                      value={provForm.cuenta_clabe}
                      onChange={(e) => setProvForm({ ...provForm, cuenta_clabe: e.target.value })}
                      placeholder="18 dígitos CLABE o número de cuenta"
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 font-mono outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-600 mb-1">
                      Observaciones
                    </label>
                    <textarea
                      rows="2"
                      value={provForm.notas}
                      onChange={(e) => setProvForm({ ...provForm, notas: e.target.value })}
                      placeholder="Horarios de entrega, políticas de devolución o notas adicionales..."
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                </div>
              </fieldset>
            </div>

            {/* Footer formal */}
            <div className="px-5 py-3.5 border-t border-slate-200 bg-[#F8FAFC] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowProvModal(false)}
                className="px-4 py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingProv}
                className="px-5 py-2 rounded-md bg-[#1D64F2] hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {savingProv ? 'Guardando...' : 'Guardar proveedor'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
}
