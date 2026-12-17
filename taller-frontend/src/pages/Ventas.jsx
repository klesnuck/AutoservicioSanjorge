import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../layouts/AdminLayout';
import useBarcodeScanner from '../hooks/useBarcodeScanner';
import {
  fetchVentas,
  createVenta,
  fetchProductos,
  fetchCategoriasProducto,
  fetchClientesCredito,
} from '../utils/api';

const METODOS_PAGO = [
  { id: '1', label: 'Efectivo' },
  { id: '2', label: 'Tarjeta' },
  { id: '3', label: 'Crédito' },
];

const getPrecioProducto = (p) => Number(p?.precio_venta ?? p?.precio_unitario ?? 0);
const getProdId = (p) => p?.idproductos ?? p?.idProductos;
const formatMoney = (val) =>
  Number(val || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function Ventas() {
  const navigate = useNavigate();
  const searchInputRef = useRef(null);

  const [ventas, setVentas] = useState([]);
  const [productos, setProductos] = useState([]);
  const [categoriasCatalogo, setCategoriasCatalogo] = useState([]);
  const [clientesCredito, setClientesCredito] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Selección de cliente de crédito y descuento al elegir método "Crédito"
  const [clienteCreditoSeleccionado, setClienteCreditoSeleccionado] = useState(null);
  const [descuentoPorcentaje, setDescuentoPorcentaje] = useState(0);
  const [showModalClienteCredito, setShowModalClienteCredito] = useState(false);
  const [busquedaClienteCredito, setBusquedaClienteCredito] = useState('');
  const [draftClienteCredito, setDraftClienteCredito] = useState(null);
  const [draftDescuento, setDraftDescuento] = useState('0');

  // Filtros POS
  const [busquedaProd, setBusquedaProd] = useState('');
  const [marcaFiltro, setMarcaFiltro] = useState('');
  const [almacenFiltro, setAlmacenFiltro] = useState('');
  const [categoriaFiltro, setCategoriaFiltro] = useState('');
  const [stockFiltro, setStockFiltro] = useState('');
  const [limiteVisible, setLimiteVisible] = useState(50);

  // Producto seleccionado para la barra de detalle inferior
  const [selectedProdId, setSelectedProdId] = useState(null);
  const [modalEquivProd, setModalEquivProd] = useState(null);

  // Feedback
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Modal de Historial de ventas
  const [showHistorial, setShowHistorial] = useState(false);
  const [busquedaHistorial, setBusquedaHistorial] = useState('');

  // Estado del Ticket actual y Tickets en espera (F8)
  const [ticketNumero, setTicketNumero] = useState(1);
  const [metodoPago, setMetodoPago] = useState('1');
  const [carrito, setCarrito] = useState([]);
  const [ticketsEnEspera, setTicketsEnEspera] = useState([]);

  const mostrarToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [v, p, cats, cc] = await Promise.all([
        fetchVentas().catch(() => []),
        fetchProductos().catch(() => []),
        fetchCategoriasProducto().catch(() => []),
        fetchClientesCredito().catch(() => []),
      ]);
      const prodList = Array.isArray(p) ? p : [];
      setVentas(Array.isArray(v) ? v : []);
      setProductos(prodList);
      setCategoriasCatalogo(Array.isArray(cats) ? cats : []);
      setClientesCredito(Array.isArray(cc) ? cc : []);
      if (prodList.length > 0) {
        setSelectedProdId((prev) => prev ?? getProdId(prodList[0]));
      }
    } catch (err) {
      setError(err.message || 'Error al cargar datos de ventas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Listas de filtros
  const categorias = useMemo(() => {
    const set = new Set();
    categoriasCatalogo.forEach((c) => {
      if (c.nombre && String(c.nombre).trim()) set.add(String(c.nombre).trim());
    });
    productos.forEach((p) => {
      if (p.categoria && String(p.categoria).trim()) set.add(String(p.categoria).trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [categoriasCatalogo, productos]);

  const marcas = useMemo(() => {
    const set = new Set();
    productos.forEach((p) => {
      if (p.marca && String(p.marca).trim()) set.add(String(p.marca).trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [productos]);

  const almacenes = useMemo(() => {
    const set = new Set();
    productos.forEach((p) => {
      if (p.ubicacion_almacen && String(p.ubicacion_almacen).trim()) {
        set.add(String(p.ubicacion_almacen).trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [productos]);

  // Mapa de grupos de equivalencia
  const equivalentesPorGrupo = useMemo(() => {
    const map = new Map();
    productos.forEach((p) => {
      if (p.grupo_equivalencia_id) {
        if (!map.has(p.grupo_equivalencia_id)) map.set(p.grupo_equivalencia_id, []);
        map.get(p.grupo_equivalencia_id).push(p);
      }
    });
    return map;
  }, [productos]);

  const getEquivalentes = useCallback(
    (prod) => {
      if (!prod?.grupo_equivalencia_id) return [];
      const pid = Number(getProdId(prod));
      return (equivalentesPorGrupo.get(prod.grupo_equivalencia_id) || []).filter(
        (other) => Number(getProdId(other)) !== pid
      );
    },
    [equivalentesPorGrupo]
  );

  // Productos filtrados:
  // 1) Coincidencia exacta por PLU o código de barras
  // 2) Si no hay coincidencia exacta, búsqueda general + equivalentes
  const productosFiltrados = useMemo(() => {
    const q = busquedaProd.trim().toLowerCase();
    const base = productos.filter((p) => {
      if (categoriaFiltro && (p.categoria || '') !== categoriaFiltro) return false;
      if (marcaFiltro && (p.marca || '') !== marcaFiltro) return false;
      if (almacenFiltro && (p.ubicacion_almacen || '') !== almacenFiltro) return false;
      const stock = Number(p.stock_actual ?? 0);
      const min = Number(p.stock_minimo ?? 0);
      if (stockFiltro === 'con_stock' && stock <= 0) return false;
      if (stockFiltro === 'bajo_stock' && !(stock > 0 && min > 0 && stock <= min)) return false;
      if (stockFiltro === 'sin_stock' && stock > 0) return false;
      return true;
    });

    if (!q) return base;

    const isNumeric = /^\d+$/.test(q);
    const qNum = isNumeric ? String(Number(q)) : null;

    const exactPlu = [];
    const exactBarcode = [];
    const exactSeen = new Set();

    base.forEach((p) => {
      const pId = getProdId(p);
      const plu = String(p.plu ?? '').trim().toLowerCase();
      const cb = String(p.codigo_barras ?? '').trim().toLowerCase();

      const matchPlu =
        Boolean(plu) &&
        (plu === q || (isNumeric && /^\d+$/.test(plu) && String(Number(plu)) === qNum));
      const matchCb = Boolean(cb) && cb === q;

      if (matchPlu && !exactSeen.has(pId)) {
        exactSeen.add(pId);
        exactPlu.push(p);
      } else if (matchCb && !exactSeen.has(pId)) {
        exactSeen.add(pId);
        exactBarcode.push(p);
      }
    });

    if (exactPlu.length > 0 || exactBarcode.length > 0) {
      return [...exactPlu, ...exactBarcode];
    }

    const matchedGroups = new Set();
    base.forEach((p) => {
      const directMatch =
        (p.nombre || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.numero_parte || '').toLowerCase().includes(q) ||
        (p.codigo_barras || '').toLowerCase().includes(q) ||
        (p.plu || '').toLowerCase().includes(q) ||
        (p.marca || '').toLowerCase().includes(q) ||
        (p.ubicacion_almacen || '').toLowerCase().includes(q);
      if (directMatch && p.grupo_equivalencia_id) {
        matchedGroups.add(p.grupo_equivalencia_id);
      }
    });

    return base.filter(
      (p) =>
        (p.grupo_equivalencia_id && matchedGroups.has(p.grupo_equivalencia_id)) ||
        (p.nombre || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.numero_parte || '').toLowerCase().includes(q) ||
        (p.codigo_barras || '').toLowerCase().includes(q) ||
        (p.plu || '').toLowerCase().includes(q) ||
        (p.marca || '').toLowerCase().includes(q) ||
        (p.ubicacion_almacen || '').toLowerCase().includes(q)
    );
  }, [productos, busquedaProd, categoriaFiltro, marcaFiltro, almacenFiltro, stockFiltro]);

  const selectedProd = useMemo(() => {
    if (selectedProdId != null) {
      const found = productos.find((p) => Number(getProdId(p)) === Number(selectedProdId));
      if (found) return found;
    }
    return productosFiltrados[0] || null;
  }, [productos, productosFiltrados, selectedProdId]);

  // Totales del ticket (precios ya incluyen IVA; aplica descuento de cliente cuando es Crédito)
  const totalArticulos = useMemo(
    () => carrito.reduce((acc, item) => acc + Number(item.cantidad || 0), 0),
    [carrito]
  );

  const totalBruto = useMemo(
    () => carrito.reduce((acc, item) => acc + Number(item.subtotal || 0), 0),
    [carrito]
  );

  const descuentoActivo = useMemo(
    () => (metodoPago === '3' ? Math.min(100, Math.max(0, Number(descuentoPorcentaje || 0))) : 0),
    [metodoPago, descuentoPorcentaje]
  );

  const montoDescuento = useMemo(
    () => Number(((totalBruto * descuentoActivo) / 100).toFixed(2)),
    [totalBruto, descuentoActivo]
  );

  const totalVenta = useMemo(
    () => Math.max(0, Number((totalBruto - montoDescuento).toFixed(2))),
    [totalBruto, montoDescuento]
  );

  const subtotalSinIva = useMemo(() => totalVenta / 1.16, [totalVenta]);
  const ivaIncluido = useMemo(() => totalVenta - subtotalSinIva, [totalVenta, subtotalSinIva]);

  // Operaciones del carrito
  const agregarAlCarrito = useCallback(
    (prod) => {
      if (!prod) return;
      const prodId = getProdId(prod);
      const precio = getPrecioProducto(prod);
      const stock = Number(prod.stock_actual ?? 0);

      setSelectedProdId(prodId);
      setError('');

      if (stock <= 0) {
        setError(`"${prod.nombre}" no tiene stock disponible.`);
        return;
      }

      setCarrito((prev) => {
        const existente = prev.find((item) => item.idproductos === prodId);
        if (existente) {
          const nuevaCant = existente.cantidad + 1;
          if (nuevaCant > stock) {
            setError(`Stock máximo disponible para "${prod.nombre}": ${stock}`);
            return prev;
          }
          return prev.map((item) =>
            item.idproductos === prodId
              ? { ...item, cantidad: nuevaCant, subtotal: nuevaCant * item.precio_venta }
              : item
          );
        }
        return [
          ...prev,
          {
            idproductos: prodId,
            codigo: prod.numero_parte || prod.plu || prod.sku || `#${prodId}`,
            nombre: prod.nombre,
            sku: prod.sku || '',
            precio_venta: precio,
            stock_actual: stock,
            cantidad: 1,
            subtotal: precio,
          },
        ];
      });
    },
    []
  );

  const actualizarCantidad = (prodId, nuevaCant) => {
    const cant = Number(nuevaCant);
    if (cant <= 0) {
      setCarrito((prev) => prev.filter((item) => item.idproductos !== prodId));
      return;
    }
    setCarrito((prev) =>
      prev.map((item) => {
        if (item.idproductos !== prodId) return item;
        const maxStock = item.stock_actual > 0 ? item.stock_actual : cant;
        const finalCant = Math.min(cant, maxStock);
        return {
          ...item,
          cantidad: finalCant,
          subtotal: finalCant * item.precio_venta,
        };
      })
    );
  };

  const eliminarDelCarrito = (prodId) => {
    setCarrito((prev) => prev.filter((item) => item.idproductos !== prodId));
  };

  // Escaneo por pistola USB (funciona en cualquier parte de la pantalla)
  const handleBarcodeScan = useCallback(
    (code) => {
      const q = String(code || '').trim().toLowerCase();
      if (!q) return;
      const isNumeric = /^\d+$/.test(q);
      const qNum = isNumeric ? String(Number(q)) : null;

      const found =
        productos.find((p) => String(p.codigo_barras ?? '').trim().toLowerCase() === q) ||
        productos.find((p) => {
          const plu = String(p.plu ?? '').trim().toLowerCase();
          return (
            Boolean(plu) &&
            (plu === q || (isNumeric && /^\d+$/.test(plu) && String(Number(plu)) === qNum))
          );
        }) ||
        productos.find((p) => String(p.sku ?? '').trim().toLowerCase() === q) ||
        productos.find((p) => String(p.numero_parte ?? '').trim().toLowerCase() === q);

      if (found) {
        agregarAlCarrito(found);
        mostrarToast(`Escaneado: ${found.nombre}`);
      } else {
        setError(`Código "${code}" no encontrado en el catálogo.`);
      }
    },
    [productos, agregarAlCarrito, mostrarToast]
  );

  useBarcodeScanner(handleBarcodeScan, {
    enabled: !showHistorial && !modalEquivProd && !showModalClienteCredito,
  });

  // Guardar ticket en espera (F8)
  const handleGuardarEnEspera = useCallback(() => {
    if (carrito.length === 0) {
      mostrarToast('No hay artículos en el ticket para guardar en espera');
      return;
    }
    setTicketsEnEspera((prev) => [
      ...prev,
      {
        id: Date.now(),
        numero: ticketNumero,
        items: carrito,
        metodoPago,
        total: totalVenta,
        hora: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setCarrito([]);
    setMetodoPago('1');
    setTicketNumero((n) => n + 1);
    mostrarToast(`Ticket Venta ${ticketNumero} guardado en espera`);
  }, [carrito, ticketNumero, metodoPago, totalVenta, mostrarToast]);

  const handleRecuperarTicket = (ticket) => {
    if (carrito.length > 0) {
      setTicketsEnEspera((prev) => [
        ...prev.filter((t) => t.id !== ticket.id),
        {
          id: Date.now(),
          numero: ticketNumero,
          items: carrito,
          metodoPago,
          total: totalVenta,
          hora: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } else {
      setTicketsEnEspera((prev) => prev.filter((t) => t.id !== ticket.id));
    }
    setTicketNumero(ticket.numero);
    setCarrito(ticket.items);
    setMetodoPago(ticket.metodoPago || '1');
    mostrarToast(`Ticket Venta ${ticket.numero} retomado`);
  };

  const handleCobrarVenta = useCallback(async () => {
    if (carrito.length === 0 || submitting) return;

    if (metodoPago === '3' && !clienteCreditoSeleccionado) {
      setShowModalClienteCredito(true);
      setError('Selecciona el cliente de crédito que adquirirá esta venta.');
      return;
    }

    if (metodoPago === '3' && clienteCreditoSeleccionado) {
      const disp =
        Number(clienteCreditoSeleccionado.limite_credito || 0) -
        Number(clienteCreditoSeleccionado.saldo_actual || 0);
      if (totalVenta > disp) {
        setError(
          `Crédito insuficiente para ${clienteCreditoSeleccionado.nombres}. Disponible: $${formatMoney(disp)} MXN.`
        );
        return;
      }
    }

    try {
      setSubmitting(true);
      setError('');
      const payload = {
        idUsuarios: null,
        id_cliente_credito: metodoPago === '3' ? clienteCreditoSeleccionado?.id : null,
        metodo_pago: Number(metodoPago),
        total: totalVenta,
        productos: carrito.map((p) => ({
          idproductos: p.idproductos,
          cantidad: p.cantidad,
          precio_venta: p.precio_venta,
          subtotal: p.subtotal,
        })),
      };

      await createVenta(payload);
      setCarrito([]);
      setMetodoPago('1');
      setClienteCreditoSeleccionado(null);
      setDescuentoPorcentaje(0);
      setTicketNumero((n) => n + 1);
      mostrarToast(
        metodoPago === '3'
          ? 'Venta a crédito registrada correctamente'
          : 'Venta cobrada y registrada correctamente'
      );
      await loadData();
    } catch (err) {
      setError(err.message || 'No se pudo completar la venta');
    } finally {
      setSubmitting(false);
    }
  }, [carrito, submitting, metodoPago, clienteCreditoSeleccionado, totalVenta, mostrarToast]);

  // Atajos de teclado POS: Ctrl+K, F8, F9
  useEffect(() => {
    const handleShortcuts = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        handleGuardarEnEspera();
        return;
      }
      if (e.key === 'F9') {
        e.preventDefault();
        handleCobrarVenta();
      }
    };
    window.addEventListener('keydown', handleShortcuts);
    return () => window.removeEventListener('keydown', handleShortcuts);
  }, [handleGuardarEnEspera, handleCobrarVenta]);

  // Estadísticas y filtro del historial
  const totalHistorico = useMemo(
    () => ventas.reduce((acc, v) => acc + Number(v.total || 0), 0),
    [ventas]
  );

  const ventasHoy = useMemo(() => {
    const hoy = new Date().toLocaleDateString();
    return ventas.filter((v) => v.fecha && new Date(v.fecha).toLocaleDateString() === hoy).length;
  }, [ventas]);

  const ventasFiltradas = useMemo(() => {
    const q = busquedaHistorial.trim().toLowerCase();
    if (!q) return ventas;
    return ventas.filter(
      (v) =>
        (v.cliente || '').toLowerCase().includes(q) ||
        (v.producto_nombre || '').toLowerCase().includes(q) ||
        String(v.id || '').includes(q)
    );
  }, [ventas, busquedaHistorial]);

  const formatFecha = (f) => {
    if (!f) return '';
    return new Date(f).toLocaleString('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const clientesCreditoFiltrados = useMemo(() => {
    const q = busquedaClienteCredito.trim().toLowerCase();
    if (!q) return clientesCredito;
    return clientesCredito.filter((c) => {
      const full = [c.nombres, c.apellido_paterno, c.apellido_materno].filter(Boolean).join(' ').toLowerCase();
      return (
        full.includes(q) ||
        (c.tarjeta || '').toLowerCase().includes(q) ||
        (c.nombre_corto || '').toLowerCase().includes(q) ||
        (c.rfc || '').toLowerCase().includes(q) ||
        (c.telefono_movil || '').toLowerCase().includes(q)
      );
    });
  }, [clientesCredito, busquedaClienteCredito]);

  const getMetodoPagoLabel = (id) => {
    const found = METODOS_PAGO.find((m) => Number(m.id) === Number(id));
    return found ? found.label : 'Otro';
  };

  const hayFiltros = Boolean(
    busquedaProd || marcaFiltro || almacenFiltro || categoriaFiltro || stockFiltro
  );

  const limpiarFiltros = () => {
    setBusquedaProd('');
    setMarcaFiltro('');
    setAlmacenFiltro('');
    setCategoriaFiltro('');
    setStockFiltro('');
    setLimiteVisible(50);
  };

  return (
    <AdminLayout activeTab="ventas">
      <div className="px-4 sm:px-6 py-5 w-full text-left space-y-4">
        {/* Encabezado limpio y formal */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-[#101C3D] tracking-tight">
                Punto de venta
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-slate-200 bg-white text-slate-600 text-[11px] font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Escáner USB
              </span>
            </div>
            <p className="text-slate-500 text-xs mt-0.5">
              Mostrador de refacciones · Búsqueda por PLU, código de barras o descripción.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {ticketsEnEspera.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {ticketsEnEspera.map((tk) => (
                  <button
                    key={tk.id}
                    type="button"
                    onClick={() => handleRecuperarTicket(tk)}
                    className="px-2.5 py-1.5 rounded-md bg-[#EEF4FF] border border-[#BFDBFE] text-[#1D64F2] hover:bg-blue-100/70 text-xs font-semibold transition-colors cursor-pointer"
                    title={`Retomar Venta ${tk.numero} (${tk.hora})`}
                  >
                    En espera #{tk.numero} · ${formatMoney(tk.total)}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowHistorial(true)}
              className="inline-flex items-center justify-center bg-white hover:bg-slate-50 text-[#101C3D] border border-slate-200 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer"
            >
              Ver historial de ventas
            </button>
          </div>
        </div>

        {/* Toast & Error */}
        {toast && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-3.5 py-2 rounded-md text-xs font-medium">
            {toast}
          </div>
        )}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2 rounded-md text-xs font-medium flex items-center justify-between">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError('')}
              className="text-xs font-bold underline cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Contenedor único integrado (sin tarjetas flotantes separadas ni bordes curvos) */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden grid grid-cols-1 xl:grid-cols-[1fr_340px]">
          {/* PANEL IZQUIERDO: Buscador + Filtros + Tabla de catálogo + Barra detalle inferior */}
          <div className="flex flex-col min-w-0">
            {/* Buscador + Filtros */}
            <div className="p-3.5 border-b border-slate-200 bg-[#F8FAFC]/70 space-y-2.5">
              <div className="flex items-center gap-2 rounded-md border border-slate-200 focus-within:border-[#1D64F2] focus-within:ring-1 focus-within:ring-[#1D64F2] px-3 py-2 bg-white transition-all">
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
                  ref={searchInputRef}
                  type="text"
                  value={busquedaProd}
                  onChange={(e) => {
                    setBusquedaProd(e.target.value);
                    setLimiteVisible(50);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && busquedaProd.trim()) {
                      e.preventDefault();
                      if (productosFiltrados.length === 1) {
                        agregarAlCarrito(productosFiltrados[0]);
                        mostrarToast(`Agregado: ${productosFiltrados[0].nombre}`);
                        setBusquedaProd('');
                      } else {
                        handleBarcodeScan(busquedaProd.trim());
                        setBusquedaProd('');
                      }
                    }
                  }}
                  placeholder="Buscar por PLU, código de barras, SKU, núm. parte o descripción..."
                  className="w-full text-xs sm:text-sm text-slate-800 placeholder-slate-400 outline-none bg-transparent"
                />
                {busquedaProd ? (
                  <button
                    type="button"
                    onClick={() => setBusquedaProd('')}
                    className="text-xs text-slate-400 hover:text-slate-600 px-1 cursor-pointer"
                  >
                    ✕
                  </button>
                ) : (
                  <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-400 shrink-0">
                    Ctrl K
                  </kbd>
                )}
              </div>

              {/* Fila de filtros compactos */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={marcaFiltro}
                  onChange={(e) => {
                    setMarcaFiltro(e.target.value);
                    setLimiteVisible(50);
                  }}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700 font-medium outline-none focus:border-[#1D64F2] cursor-pointer max-w-[155px]"
                >
                  <option value="">Marca: Todas</option>
                  {marcas.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>

                <select
                  value={almacenFiltro}
                  onChange={(e) => {
                    setAlmacenFiltro(e.target.value);
                    setLimiteVisible(50);
                  }}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700 font-medium outline-none focus:border-[#1D64F2] cursor-pointer max-w-[155px]"
                >
                  <option value="">Almacén: Todos</option>
                  {almacenes.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>

                <select
                  value={categoriaFiltro}
                  onChange={(e) => {
                    setCategoriaFiltro(e.target.value);
                    setLimiteVisible(50);
                  }}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700 font-medium outline-none focus:border-[#1D64F2] cursor-pointer max-w-[175px]"
                >
                  <option value="">Categoría: Todas</option>
                  {categorias.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <select
                  value={stockFiltro}
                  onChange={(e) => {
                    setStockFiltro(e.target.value);
                    setLimiteVisible(50);
                  }}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700 font-medium outline-none focus:border-[#1D64F2] cursor-pointer"
                >
                  <option value="">Stock: Todos</option>
                  <option value="con_stock">Con stock</option>
                  <option value="bajo_stock">Stock bajo</option>
                  <option value="sin_stock">Agotados</option>
                </select>

                {hayFiltros && (
                  <button
                    type="button"
                    onClick={limpiarFiltros}
                    className="px-2 py-1 rounded text-xs font-semibold text-[#1D64F2] hover:bg-[#EEF4FF] transition-colors cursor-pointer"
                  >
                    Limpiar
                  </button>
                )}

                <span className="ml-auto text-[11px] font-medium text-slate-400">
                  {productosFiltrados.length.toLocaleString()} productos
                </span>
              </div>
            </div>

            {/* Tabla formal sin desbordamiento */}
            {loading ? (
              <div className="p-12 text-center text-sm text-slate-400">
                Cargando catálogo de productos...
              </div>
            ) : productosFiltrados.length === 0 ? (
              <div className="p-12 text-center">
                <p className="text-sm font-bold text-[#101C3D]">
                  {productos.length === 0
                    ? 'No hay productos registrados'
                    : 'No se encontraron productos con ese criterio'}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  {productos.length === 0
                    ? 'Registra productos en el inventario para empezar a vender.'
                    : 'Prueba con otro PLU, código de barras o limpia los filtros.'}
                </p>
                <div className="mt-4">
                  {productos.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => navigate('/admin/productos')}
                      className="px-3.5 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-[#101C3D] hover:bg-slate-50 cursor-pointer"
                    >
                      Ir a productos
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={limpiarFiltros}
                      className="px-3.5 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-[#101C3D] hover:bg-slate-50 cursor-pointer"
                    >
                      Limpiar filtros
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto max-h-[480px] overflow-y-auto flex-1">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="py-2.5 px-3">Código / PLU</th>
                        <th className="py-2.5 px-2.5">Descripción</th>
                        <th className="py-2.5 px-2.5">Marca / Almacén</th>
                        <th className="py-2.5 px-2.5 text-center">Stock</th>
                        <th className="py-2.5 px-2.5 text-right">Precio</th>
                        <th className="py-2.5 px-3 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {productosFiltrados.slice(0, limiteVisible).map((p) => {
                        const pId = getProdId(p);
                        const precio = getPrecioProducto(p);
                        const stock = Number(p.stock_actual ?? 0);
                        const minStock = Number(p.stock_minimo ?? 3);
                        const sinStock = stock <= 0;
                        const bajoStock = !sinStock && stock <= Math.max(2, minStock);
                        const isSelected = selectedProd && Number(getProdId(selectedProd)) === Number(pId);
                        const enCarrito = carrito.find((item) => item.idproductos === pId);
                        const equivs = getEquivalentes(p);

                        return (
                          <tr
                            key={pId}
                            onClick={() => setSelectedProdId(pId)}
                            onDoubleClick={() => {
                              if (!sinStock) agregarAlCarrito(p);
                            }}
                            className={`transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#F0F5FF]/80 border-l-2 border-l-[#1D64F2]'
                                : 'hover:bg-slate-50 border-l-2 border-l-transparent'
                            }`}
                          >
                            <td className="py-2.5 px-3 whitespace-nowrap align-top">
                              <div className="font-semibold text-[#1D64F2]">
                                {p.numero_parte || p.sku || `#${pId}`}
                              </div>
                              <div className="mt-0.5 flex items-center gap-1">
                                {p.plu && (
                                  <span className="px-1.5 py-0.2 rounded bg-amber-50 border border-amber-200/80 text-amber-800 text-[10px] font-semibold">
                                    PLU: {p.plu}
                                  </span>
                                )}
                                {!p.plu && p.codigo_barras && (
                                  <span className="text-[10px] text-slate-400 font-mono truncate max-w-[100px]">
                                    {p.codigo_barras}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-2.5 px-2.5 align-top">
                              <div className="font-semibold text-[#101C3D] leading-snug">
                                {p.nombre}
                              </div>
                              {p.categoria && (
                                <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[240px]">
                                  {p.categoria}
                                </div>
                              )}
                            </td>

                            <td className="py-2.5 px-2.5 whitespace-nowrap align-top">
                              <div className="font-medium text-slate-700">{p.marca || '—'}</div>
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                {p.ubicacion_almacen || 'Tienda'}
                              </div>
                            </td>

                            <td className="py-2.5 px-2.5 text-center whitespace-nowrap align-top">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                                  sinStock
                                    ? 'bg-red-50 text-red-600 border border-red-200/70'
                                    : bajoStock
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200/70'
                                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                                }`}
                              >
                                {sinStock ? 'Agotado' : `${stock}`}
                              </span>
                            </td>

                            <td className="py-2.5 px-2.5 text-right whitespace-nowrap align-top">
                              <div className="font-bold text-[#101C3D] tabular-nums">
                                ${formatMoney(precio)}
                              </div>
                            </td>

                            <td className="py-2.5 px-3 text-right whitespace-nowrap align-top">
                              <div className="inline-flex items-center gap-1.5">
                                {equivs.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setModalEquivProd(p);
                                    }}
                                    className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-600 cursor-pointer"
                                  >
                                    Equiv. ({equivs.length})
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={sinStock}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    agregarAlCarrito(p);
                                  }}
                                  className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                                    sinStock
                                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                      : enCarrito
                                      ? 'bg-[#1D64F2] text-white hover:bg-blue-700 cursor-pointer'
                                      : 'border border-slate-200 bg-white text-[#101C3D] hover:border-[#1D64F2] hover:text-[#1D64F2] cursor-pointer'
                                  }`}
                                >
                                  {enCarrito ? `+1 (x${enCarrito.cantidad})` : '+ Agregar'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {productosFiltrados.length > limiteVisible && (
                  <div className="px-3.5 py-2 border-t border-slate-200 bg-[#F8FAFC] flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Mostrando {limiteVisible} de {productosFiltrados.length.toLocaleString()} productos
                    </span>
                    <button
                      type="button"
                      onClick={() => setLimiteVisible((n) => n + 50)}
                      className="px-3 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-[#101C3D] cursor-pointer"
                    >
                      Mostrar más
                    </button>
                  </div>
                )}

                {/* Barra de detalle inferior del producto seleccionado */}
                {selectedProd && (
                  <div className="px-3.5 py-2.5 border-t border-slate-200 bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap text-xs">
                        <span className="font-bold text-[#101C3D]">
                          {selectedProd.numero_parte || selectedProd.sku || `#${getProdId(selectedProd)}`}
                        </span>
                        <span className="text-slate-600 truncate">— {selectedProd.nombre}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                        {selectedProd.plu && <span>PLU: {selectedProd.plu}</span>}
                        {selectedProd.codigo_barras && (
                          <span>| Barras: {selectedProd.codigo_barras}</span>
                        )}
                        {selectedProd.clave_sat && <span>| SAT: {selectedProd.clave_sat}</span>}
                        <span>| Almacén: {selectedProd.ubicacion_almacen || 'Tienda'}</span>
                      </div>
                      {getEquivalentes(selectedProd).length > 0 && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-500">
                            Equivalentes:
                          </span>
                          {getEquivalentes(selectedProd).map((eq) => {
                            const eqStock = Number(eq.stock_actual ?? 0);
                            return (
                              <button
                                key={getProdId(eq)}
                                type="button"
                                disabled={eqStock <= 0}
                                onClick={() => agregarAlCarrito(eq)}
                                className={`px-2 py-0.5 rounded border text-[11px] font-medium transition-colors ${
                                  eqStock > 0
                                    ? 'bg-white border-slate-300 text-[#101C3D] hover:border-[#1D64F2] hover:text-[#1D64F2] cursor-pointer'
                                    : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                                }`}
                              >
                                {eq.marca || 'Alterna'} {eq.numero_parte || eq.sku} ({eqStock})
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={Number(selectedProd.stock_actual ?? 0) <= 0}
                      onClick={() => agregarAlCarrito(selectedProd)}
                      className="shrink-0 px-3 py-1.5 rounded-md bg-[#101C3D] hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      + Añadir al ticket
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* PANEL DERECHO: TICKET ACTUAL integrado con divisor vertical de 1px */}
          <div className="border-t xl:border-t-0 xl:border-l border-slate-200 bg-white flex flex-col">
            {/* Header Ticket limpio y formal */}
            <div className="px-4 py-3 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#101C3D]">
                  Ticket actual — Venta #{ticketNumero}
                </h2>
              </div>
              <span className="px-2 py-0.5 rounded bg-[#EEF4FF] text-[#1D64F2] text-[11px] font-bold">
                {totalArticulos} {totalArticulos === 1 ? 'pza' : 'pzas'}
              </span>
            </div>

            {/* Lista numerada de artículos */}
            <div className="p-3.5 flex-1 min-h-[260px] max-h-[360px] overflow-y-auto">
              {carrito.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-10">
                  <p className="text-xs font-bold text-[#101C3D]">Ticket sin artículos</p>
                  <p className="text-[11px] text-slate-400 mt-1 max-w-[220px]">
                    Escanea un código de barras o selecciona una refacción del catálogo.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {carrito.map((item, idx) => (
                    <div key={item.idproductos} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-start gap-2">
                        <span className="w-5 h-5 rounded bg-[#EEF4FF] text-[#1D64F2] text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold text-[#101C3D] leading-snug">
                              {item.codigo} - {item.nombre}
                            </span>
                            <button
                              type="button"
                              onClick={() => eliminarDelCarrito(item.idproductos)}
                              className="text-slate-300 hover:text-red-500 text-xs shrink-0 cursor-pointer"
                              title="Quitar"
                            >
                              ✕
                            </button>
                          </div>

                          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  actualizarCantidad(item.idproductos, item.cantidad - 1)
                                }
                                className="w-5 h-5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold flex items-center justify-center cursor-pointer"
                              >
                                -
                              </button>
                              <span className="font-bold text-[#101C3D] min-w-[18px] text-center">
                                {item.cantidad}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  actualizarCantidad(item.idproductos, item.cantidad + 1)
                                }
                                className="w-5 h-5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold flex items-center justify-center cursor-pointer"
                              >
                                +
                              </button>
                              <span className="text-slate-300 mx-1">×</span>
                              <span>${formatMoney(item.precio_venta)}</span>
                            </div>
                            <span className="font-bold text-[#101C3D] tabular-nums">
                              ${formatMoney(item.subtotal)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Zona de pago y cobro */}
            <div className="p-3.5 border-t border-slate-200 bg-[#F8FAFC] space-y-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Método de pago
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {METODOS_PAGO.map((m) => {
                    const active = metodoPago === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setMetodoPago(m.id);
                          if (m.id === '3') {
                            setDraftClienteCredito(clienteCreditoSeleccionado);
                            setDraftDescuento(
                              String(
                                descuentoPorcentaje ||
                                  clienteCreditoSeleccionado?.descuento_porcentaje ||
                                  0
                              )
                            );
                            setShowModalClienteCredito(true);
                          } else {
                            setDescuentoPorcentaje(0);
                          }
                        }}
                        className={`py-1.5 px-2 rounded-md border text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#EEF4FF] border-[#1D64F2] text-[#1D64F2] font-semibold'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 font-medium'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                {metodoPago === '3' && (
                  <div className="mt-2 p-2.5 rounded-md border border-[#BFDBFE] bg-[#EEF4FF]/60 flex items-center justify-between gap-2 text-xs">
                    {clienteCreditoSeleccionado ? (
                      <div className="min-w-0">
                        <div className="font-bold text-[#101C3D] truncate">
                          {clienteCreditoSeleccionado.tarjeta
                            ? `[${clienteCreditoSeleccionado.tarjeta}] `
                            : ''}
                          {[
                            clienteCreditoSeleccionado.nombres,
                            clienteCreditoSeleccionado.apellido_paterno,
                          ]
                            .filter(Boolean)
                            .join(' ')}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Disp: $
                          {formatMoney(
                            Math.max(
                              0,
                              Number(clienteCreditoSeleccionado.limite_credito || 0) -
                                Number(clienteCreditoSeleccionado.saldo_actual || 0)
                            )
                          )}{' '}
                          MXN
                          {descuentoActivo > 0 ? ` · Desc: ${descuentoActivo}%` : ''}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[11px] font-medium text-amber-800">
                        Sin cliente seleccionado
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setDraftClienteCredito(clienteCreditoSeleccionado);
                        setDraftDescuento(String(descuentoPorcentaje || 0));
                        setShowModalClienteCredito(true);
                      }}
                      className="shrink-0 px-2.5 py-1 rounded border border-[#1D64F2]/40 bg-white text-[#1D64F2] hover:bg-[#1D64F2] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      {clienteCreditoSeleccionado ? 'Cambiar' : 'Seleccionar'}
                    </button>
                  </div>
                )}
              </div>

              <div className="border-t border-slate-200 pt-2.5 space-y-1 text-xs">
                {montoDescuento > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Descuento cliente ({descuentoActivo}%)</span>
                    <span className="tabular-nums">-${formatMoney(montoDescuento)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal</span>
                  <span className="font-medium text-slate-700 tabular-nums">
                    ${formatMoney(subtotalSinIva)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>IVA (16% incluido)</span>
                  <span className="font-medium text-slate-700 tabular-nums">
                    ${formatMoney(ivaIncluido)}
                  </span>
                </div>
                <div className="pt-2 mt-1 border-t border-slate-200 flex items-baseline justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#101C3D]">
                    Total
                  </span>
                  <span className="text-lg font-extrabold text-[#101C3D] tabular-nums">
                    ${formatMoney(totalVenta)}{' '}
                    <span className="text-[11px] font-semibold text-slate-500">MXN</span>
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <button
                  type="button"
                  disabled={carrito.length === 0}
                  onClick={handleGuardarEnEspera}
                  className="w-full py-2 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed text-[#101C3D] text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-500">
                    F8
                  </kbd>
                  <span>Guardar en espera</span>
                </button>

                <button
                  type="button"
                  disabled={carrito.length === 0 || submitting}
                  onClick={handleCobrarVenta}
                  className={`w-full py-2.5 px-3 rounded-md text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-2 ${
                    carrito.length === 0 || submitting
                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      : 'bg-[#1D64F2] hover:bg-blue-700 text-white cursor-pointer'
                  }`}
                >
                  <kbd
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      carrito.length === 0 || submitting
                        ? 'bg-slate-300/70 text-slate-500'
                        : 'bg-white/20 text-white'
                    }`}
                  >
                    F9
                  </kbd>
                  <span>
                    {submitting
                      ? 'Procesando cobro...'
                      : `Cobrar $${formatMoney(totalVenta)} MXN`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal: Seleccionar cliente con crédito y descuento */}
      {showModalClienteCredito && (
        <div className="fixed inset-0 bg-black/45 z-[110] flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-xl w-full max-w-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[88vh]">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#101C3D]">
                  Seleccionar cliente de crédito y descuento
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Busca un cliente registrado en Cliente crédito y elige el descuento para esta venta.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModalClienteCredito(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                autoFocus
                value={busquedaClienteCredito}
                onChange={(e) => setBusquedaClienteCredito(e.target.value)}
                placeholder="Buscar por nombre, tarjeta, nombre corto, RFC o teléfono..."
                className="flex-1 px-3 py-2 rounded-md border border-slate-200 text-xs sm:text-sm text-slate-800 outline-none focus:border-[#1D64F2]"
              />
              <button
                type="button"
                onClick={() => {
                  setShowModalClienteCredito(false);
                  navigate('/admin/cliente-credito');
                }}
                className="px-3.5 py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#101C3D] cursor-pointer whitespace-nowrap"
              >
                + Administrar clientes crédito
              </button>
            </div>

            <div className="overflow-y-auto flex-1 max-h-[290px]">
              {clientesCreditoFiltrados.length === 0 ? (
                <div className="p-10 text-center">
                  <p className="text-xs font-bold text-[#101C3D]">
                    {clientesCredito.length === 0
                      ? 'Aún no hay clientes con crédito registrados'
                      : 'Sin coincidencias para esa búsqueda'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Registra clientes autorizados en el módulo "Cliente crédito".
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowModalClienteCredito(false);
                      navigate('/admin/cliente-credito');
                    }}
                    className="mt-3 px-4 py-2 rounded-md bg-[#1D64F2] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Ir a Cliente crédito
                  </button>
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#F8FAFC] border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="py-2.5 px-3.5">Tarjeta</th>
                      <th className="py-2.5 px-3">Cliente</th>
                      <th className="py-2.5 px-3 text-center">Desc.</th>
                      <th className="py-2.5 px-3 text-right">Saldo</th>
                      <th className="py-2.5 px-3.5 text-right">Disponible</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {clientesCreditoFiltrados.map((c) => {
                      const disp = Math.max(
                        0,
                        Number(c.limite_credito || 0) - Number(c.saldo_actual || 0)
                      );
                      const activo = c.credito_activo !== false;
                      const isSel = draftClienteCredito && Number(draftClienteCredito.id) === Number(c.id);
                      const fullName = [c.nombres, c.apellido_paterno, c.apellido_materno]
                        .filter(Boolean)
                        .join(' ');
                      return (
                        <tr
                          key={c.id}
                          onClick={() => {
                            if (!activo) return;
                            setDraftClienteCredito(c);
                            setDraftDescuento(String(Number(c.descuento_porcentaje || 0)));
                          }}
                          className={`transition-colors ${
                            !activo
                              ? 'opacity-50 cursor-not-allowed bg-slate-50'
                              : isSel
                              ? 'bg-[#EEF4FF] cursor-pointer'
                              : 'hover:bg-slate-50 cursor-pointer'
                          }`}
                        >
                          <td className="py-2.5 px-3.5 font-bold text-[#1D64F2] whitespace-nowrap">
                            {c.tarjeta || `#${c.id}`}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-[#101C3D]">{fullName}</div>
                            <div className="text-[10px] text-slate-400">
                              {c.nombre_corto ? `${c.nombre_corto} · ` : ''}
                              {c.telefono_movil || c.telefono_oficina || c.rfc || 'Sin contacto'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-semibold text-slate-600 whitespace-nowrap">
                            {Number(c.descuento_porcentaje || 0)}%
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums whitespace-nowrap">
                            ${formatMoney(c.saldo_actual)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                            <span
                              className={`font-bold tabular-nums ${
                                !activo ? 'text-slate-400' : 'text-emerald-700'
                              }`}
                            >
                              {activo ? `$${formatMoney(disp)}` : 'Suspendido'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Selector de descuento y confirmación */}
            {(() => {
              const pct = Math.min(100, Math.max(0, Number(draftDescuento || 0)));
              const descAmt = Number(((totalBruto * pct) / 100).toFixed(2));
              const totalPreview = Math.max(0, Number((totalBruto - descAmt).toFixed(2)));
              const dispDraft = draftClienteCredito
                ? Math.max(
                    0,
                    Number(draftClienteCredito.limite_credito || 0) -
                      Number(draftClienteCredito.saldo_actual || 0)
                  )
                : 0;
              const alcanza = Boolean(draftClienteCredito) && dispDraft >= totalPreview;

              return (
                <div className="p-4 border-t border-slate-200 bg-[#F8FAFC] space-y-3 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <label className="block font-bold text-[#101C3D] mb-1.5">
                        Descuento para este cliente (%)
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[0, 5, 10, 15, 20].map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setDraftDescuento(String(v))}
                            className={`px-2.5 py-1 rounded border text-xs font-semibold cursor-pointer ${
                              Number(draftDescuento) === v
                                ? 'bg-[#1D64F2] border-[#1D64F2] text-white'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {v}%
                          </button>
                        ))}
                        <div className="flex items-center gap-1 ml-1">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.5"
                            value={draftDescuento}
                            onChange={(e) => setDraftDescuento(e.target.value)}
                            className="w-20 px-2 py-1 rounded border border-slate-200 bg-white text-right font-bold text-[#101C3D] outline-none focus:border-[#1D64F2]"
                          />
                          <span className="font-semibold text-slate-500">%</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[11px] text-slate-500">
                        Total ticket: ${formatMoney(totalBruto)}
                        {descAmt > 0 ? ` · Desc: -$${formatMoney(descAmt)}` : ''}
                      </div>
                      <div className="text-base font-extrabold text-[#101C3D] tabular-nums">
                        A cargar: ${formatMoney(totalPreview)} MXN
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                    <span className="text-[11px] text-slate-500 truncate">
                      {draftClienteCredito
                        ? alcanza
                          ? `Seleccionado: ${draftClienteCredito.nombres} ${draftClienteCredito.apellido_paterno || ''}`
                          : `Crédito insuficiente (Disponible: $${formatMoney(dispDraft)} MXN)`
                        : 'Haz clic en un cliente de la lista para seleccionarlo.'}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowModalClienteCredito(false)}
                        className="px-3.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={!alcanza}
                        onClick={() => {
                          setClienteCreditoSeleccionado(draftClienteCredito);
                          setDescuentoPorcentaje(pct);
                          setShowModalClienteCredito(false);
                          setBusquedaClienteCredito('');
                          setError('');
                        }}
                        className="px-4 py-1.5 rounded-md bg-[#1D64F2] hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold cursor-pointer"
                      >
                        Confirmar cliente y descuento
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Modal rápido de Equivalentes */}
      {modalEquivProd && (
        <div className="fixed inset-0 bg-black/45 z-[105] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#101C3D]">
                  Equivalentes de {modalEquivProd.numero_parte || modalEquivProd.sku}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 truncate max-w-sm">
                  {modalEquivProd.nombre}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalEquivProd(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-4 divide-y divide-slate-100 max-h-[60vh] overflow-y-auto">
              {getEquivalentes(modalEquivProd).map((eq) => {
                const eqStock = Number(eq.stock_actual ?? 0);
                return (
                  <div
                    key={getProdId(eq)}
                    className="py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#101C3D] truncate">{eq.nombre}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {eq.marca || 'Marca alterna'} · P/N: {eq.numero_parte || eq.sku || '—'} ·{' '}
                        {eq.ubicacion_almacen || 'Tienda'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right">
                        <div className="font-bold text-[#101C3D]">
                          ${formatMoney(getPrecioProducto(eq))}
                        </div>
                        <div
                          className={`text-[10px] font-bold ${
                            eqStock > 0 ? 'text-emerald-600' : 'text-red-500'
                          }`}
                        >
                          {eqStock > 0 ? `${eqStock} disp.` : 'Agotado'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={eqStock <= 0}
                        onClick={() => {
                          agregarAlCarrito(eq);
                          setModalEquivProd(null);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#1D64F2] hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold cursor-pointer"
                      >
                        + Agregar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Historial de ventas */}
      {showHistorial && (
        <div className="fixed inset-0 bg-black/45 z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-5xl overflow-hidden my-8 flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-lg font-bold text-[#101C3D]">Historial de ventas</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Consulta todas las transacciones registradas en el punto de venta.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowHistorial(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200/80 p-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    TOTAL HISTÓRICO
                  </div>
                  <div className="text-xl font-bold text-[#101C3D] mt-1">
                    ${totalHistorico.toLocaleString()} MXN
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 p-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    VENTAS HOY
                  </div>
                  <div className="text-xl font-bold text-[#1D64F2] mt-1">{ventasHoy}</div>
                </div>
                <div className="rounded-xl border border-slate-200/80 p-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    TICKET PROMEDIO
                  </div>
                  <div className="text-xl font-bold text-[#101C3D] mt-1">
                    $
                    {ventas.length
                      ? Math.round(totalHistorico / ventas.length).toLocaleString()
                      : 0}{' '}
                    MXN
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 max-w-md">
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
                  value={busquedaHistorial}
                  onChange={(e) => setBusquedaHistorial(e.target.value)}
                  placeholder="Buscar por cliente, producto o folio..."
                  className="w-full text-xs text-slate-700 placeholder-slate-400 outline-none bg-transparent"
                />
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="px-4 py-3">FOLIO</th>
                      <th className="px-4 py-3">CLIENTE</th>
                      <th className="px-4 py-3">PRODUCTO(S)</th>
                      <th className="px-4 py-3">FECHA</th>
                      <th className="px-4 py-3">MÉTODO</th>
                      <th className="px-4 py-3 text-right">TOTAL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {ventasFiltradas.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          No hay ventas registradas.
                        </td>
                      </tr>
                    ) : (
                      ventasFiltradas.map((v) => (
                        <tr key={v.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-bold text-[#101C3D]">#{v.id}</td>
                          <td className="px-4 py-3 text-slate-700">{v.cliente || 'Mostrador'}</td>
                          <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                            {v.producto_nombre || 'Artículos varios'}
                          </td>
                          <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                            {formatFecha(v.fecha)}
                          </td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium">
                              {getMetodoPagoLabel(v.metodo_pago)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-[#101C3D] whitespace-nowrap">
                            ${Number(v.total || 0).toLocaleString()} MXN
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
