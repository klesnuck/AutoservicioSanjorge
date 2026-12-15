import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../layouts/AdminLayout';
import { fetchVentas, createVenta, fetchProductos, fetchCategoriasProducto } from '../utils/api';

const METODOS_PAGO = [
  { id: '1', label: 'Efectivo' },
  { id: '2', label: 'Tarjeta' },
  { id: '3', label: 'Transferencia' },
];

const getPrecioProducto = (p) => Number(p?.precio_venta ?? p?.precio_unitario ?? 0);

export default function Ventas() {
  const navigate = useNavigate();

  const [ventas, setVentas] = useState([]);
  const [productos, setProductos] = useState([]);
  const [categoriasCatalogo, setCategoriasCatalogo] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [busquedaProd, setBusquedaProd] = useState('');
  const [categoriaFiltro, setCategoriaFiltro] = useState('');
  const [limiteVisible, setLimiteVisible] = useState(60);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Modal de Historial de ventas
  const [showHistorial, setShowHistorial] = useState(false);
  const [busquedaHistorial, setBusquedaHistorial] = useState('');

  // Estado del Punto de Venta (carrito actual)
  const [metodoPago, setMetodoPago] = useState('1');
  const [carrito, setCarrito] = useState([]); // [{ idproductos, nombre, sku, precio_venta, stock_actual, cantidad, subtotal }]

  const mostrarToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const [v, p, cats] = await Promise.all([
        fetchVentas().catch(() => []),
        fetchProductos().catch(() => []),
        fetchCategoriasProducto().catch(() => []),
      ]);
      setVentas(Array.isArray(v) ? v : []);
      setProductos(Array.isArray(p) ? p : []);
      setCategoriasCatalogo(Array.isArray(cats) ? cats : []);
    } catch (err) {
      setError(err.message || 'Error al cargar datos de ventas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Categorías únicas de productos + catálogo BD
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

  // Mapa de grupos de equivalencia para buscar marcas alternas en Punto de Venta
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

  // Productos filtrados para el catálogo POS (incluye equivalentes del mismo grupo al buscar)
  const productosFiltrados = useMemo(() => {
    const q = busquedaProd.trim().toLowerCase();
    const matchedGroups = new Set();
    if (q) {
      productos.forEach((p) => {
        const directMatch =
          (p.nombre || '').toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.numero_parte || '').toLowerCase().includes(q) ||
          (p.codigo_barras || '').toLowerCase().includes(q) ||
          (p.plu || '').toLowerCase().includes(q) ||
          (p.marca || '').toLowerCase().includes(q);
        if (directMatch && p.grupo_equivalencia_id) {
          matchedGroups.add(p.grupo_equivalencia_id);
        }
      });
    }

    return productos.filter((p) => {
      const matchCat = !categoriaFiltro || (p.categoria || '') === categoriaFiltro;
      const matchQuery =
        !q ||
        (p.grupo_equivalencia_id && matchedGroups.has(p.grupo_equivalencia_id)) ||
        (p.nombre || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.numero_parte || '').toLowerCase().includes(q) ||
        (p.codigo_barras || '').toLowerCase().includes(q) ||
        (p.plu || '').toLowerCase().includes(q) ||
        (p.marca || '').toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [productos, busquedaProd, categoriaFiltro]);

  // Totales del carrito
  const totalArticulos = useMemo(
    () => carrito.reduce((acc, item) => acc + Number(item.cantidad || 0), 0),
    [carrito]
  );

  const subtotalVenta = useMemo(
    () => carrito.reduce((acc, item) => acc + Number(item.subtotal || 0), 0),
    [carrito]
  );

  // Operaciones del carrito
  const agregarAlCarrito = (prod) => {
    const prodId = prod.idproductos ?? prod.idProductos;
    const precio = getPrecioProducto(prod);
    const stock = Number(prod.stock_actual ?? 9999);

    setCarrito((prev) => {
      const existente = prev.find((item) => item.idproductos === prodId);
      if (existente) {
        const nuevaCant = existente.cantidad + 1;
        if (stock > 0 && nuevaCant > stock) {
          setError(`Stock máximo disponible para "${prod.nombre}": ${stock}`);
          return prev;
        }
        return prev.map((item) =>
          item.idproductos === prodId
            ? { ...item, cantidad: nuevaCant, subtotal: nuevaCant * item.precio_venta }
            : item
        );
      }
      if (stock <= 0) {
        setError(`"${prod.nombre}" no tiene stock disponible.`);
        return prev;
      }
      return [
        ...prev,
        {
          idproductos: prodId,
          nombre: prod.nombre,
          sku: prod.sku || '',
          precio_venta: precio,
          stock_actual: stock,
          cantidad: 1,
          subtotal: precio,
        },
      ];
    });
  };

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

  const handleCobrarVenta = async () => {
    if (carrito.length === 0) return;

    try {
      setSubmitting(true);
      setError('');
      const payload = {
        idUsuarios: null,
        metodo_pago: Number(metodoPago),
        total: subtotalVenta,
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
      mostrarToast('Venta registrada correctamente');
      await loadData();
    } catch (err) {
      setError(err.message || 'No se pudo completar la venta');
    } finally {
      setSubmitting(false);
    }
  };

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

  const getMetodoPagoLabel = (id) => {
    const found = METODOS_PAGO.find((m) => Number(m.id) === Number(id));
    return found ? found.label : 'Otro';
  };

  return (
    <AdminLayout activeTab="ventas">
      <div className="space-y-5">
        {/* Encabezado */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#101C3D] tracking-tight">Punto de venta</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Busca productos, prepara la venta y cobra en un solo lugar.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowHistorial(true)}
            className="inline-flex items-center justify-center bg-white hover:bg-slate-50 text-[#101C3D] border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
          >
            Ver historial de ventas
          </button>
        </div>

        {/* Toast & Error */}
        {toast && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 rounded-xl text-sm font-medium">
            {toast}
          </div>
        )}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-medium flex items-center justify-between">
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

        {/* Layout POS 2 columnas */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5 items-start">
          {/* Columna izquierda: Catálogo de Productos */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs min-h-[560px] flex flex-col">
            <div>
              <h2 className="text-base font-bold text-[#101C3D]">Productos</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Selecciona los artículos para añadirlos a la venta.
              </p>
            </div>

            {/* Buscador */}
            <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 bg-white focus-within:ring-2 focus-within:ring-[#1D64F2]/20 focus-within:border-[#1D64F2]">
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
                value={busquedaProd}
                onChange={(e) => setBusquedaProd(e.target.value)}
                placeholder="Buscar producto por nombre o SKU..."
                className="w-full text-sm text-slate-700 placeholder-slate-400 outline-none bg-transparent"
              />
              {busquedaProd && (
                <button
                  type="button"
                  onClick={() => setBusquedaProd('')}
                  className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Filtro de categorías */}
            <div className="mt-3">
              <select
                value={categoriaFiltro}
                onChange={(e) => setCategoriaFiltro(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-[#F0F5FF] text-xs font-semibold text-[#101C3D] border border-transparent focus:border-[#BFDBFE] outline-none cursor-pointer"
              >
                <option value="">Todas las categorías</option>
                {categorias.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="border-t border-slate-100 my-5" />

            {/* Lista / Grid de productos o Estado Vacío */}
            {loading ? (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
                Cargando catálogo de productos...
              </div>
            ) : productosFiltrados.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
                <div className="w-14 h-14 rounded-full bg-[#F0F5FF] text-[#1D64F2] flex items-center justify-center">
                  <svg
                    className="w-6 h-6"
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
                </div>
                <h3 className="text-sm font-bold text-[#101C3D] mt-4">
                  {productos.length === 0
                    ? 'No hay productos disponibles'
                    : 'No se encontraron productos'}
                </h3>
                <p className="text-xs text-slate-400 mt-1 max-w-xs">
                  {productos.length === 0
                    ? 'Agrega productos al inventario para comenzar a vender.'
                    : 'Intenta con otro término de búsqueda o cambia la categoría.'}
                </p>
                {productos.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => navigate('/admin/productos')}
                    className="mt-5 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#101C3D] transition-colors cursor-pointer"
                  >
                    Ir a productos
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setBusquedaProd('');
                      setCategoriaFiltro('');
                    }}
                    className="mt-5 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#101C3D] transition-colors cursor-pointer"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {productosFiltrados.slice(0, limiteVisible).map((p) => {
                  const pId = p.idproductos ?? p.idProductos;
                  const precio = getPrecioProducto(p);
                  const stock = Number(p.stock_actual ?? 0);
                  const enCarrito = carrito.find((item) => item.idproductos === pId);
                  const sinStock = stock <= 0;
                  const equivs = p.grupo_equivalencia_id
                    ? (equivalentesPorGrupo.get(p.grupo_equivalencia_id) || []).filter(
                        (other) => Number(other.idproductos ?? other.idProductos) !== Number(pId)
                      )
                    : [];
                  const tieneEquivEnStock = equivs.some((e) => Number(e.stock_actual ?? 0) > 0);

                  return (
                    <button
                      key={pId}
                      type="button"
                      disabled={sinStock}
                      onClick={() => agregarAlCarrito(p)}
                      className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                        sinStock
                          ? 'bg-slate-50 border-slate-200/70 opacity-60 cursor-not-allowed'
                          : enCarrito
                          ? 'bg-[#F0F5FF] border-[#BFDBFE] cursor-pointer'
                          : 'bg-white border-slate-200/80 hover:border-[#1D64F2]/50 hover:shadow-xs cursor-pointer'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-bold text-[#101C3D] leading-snug line-clamp-2">
                            {p.nombre}
                          </span>
                          {enCarrito && (
                            <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#1D64F2] text-white text-[10px] font-bold">
                              x{enCarrito.cantidad}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 truncate">
                          {p.sku ? `SKU: ${p.sku}` : 'Sin SKU'}
                          {p.numero_parte ? ` · P/N: ${p.numero_parte}` : ''}
                          {p.marca ? ` · ${p.marca}` : ''}
                        </div>
                        {equivs.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            <span className="inline-block px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                              ⇄ {equivs.length} equiv.
                            </span>
                            {sinStock && tieneEquivEnStock && (
                              <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                                Marca alterna en stock
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        <span className="text-sm font-bold text-[#1D64F2]">
                          ${precio.toLocaleString()} MXN
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            sinStock
                              ? 'text-red-500'
                              : stock <= Number(p.stock_minimo ?? 5)
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                          }`}
                        >
                          {sinStock ? 'Sin stock' : `Stock: ${stock}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              {productosFiltrados.length > limiteVisible && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
                  <span>
                    Mostrando {limiteVisible} de {productosFiltrados.length.toLocaleString()} productos
                  </span>
                  <button
                    type="button"
                    onClick={() => setLimiteVisible((n) => n + 60)}
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-[#101C3D] cursor-pointer"
                  >
                    Mostrar más
                  </button>
                </div>
              )}
              </div>
            )}
          </div>

          {/* Columna derecha: Venta actual */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs min-h-[560px] flex flex-col justify-between">
            <div className="flex flex-col flex-1">
              {/* Header Venta actual */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <h2 className="text-base font-bold text-[#101C3D]">Venta actual</h2>
                <span className="px-2.5 py-1 rounded-full bg-[#F0F5FF] text-[#1D64F2] text-[10px] font-bold uppercase tracking-wider">
                  {totalArticulos} {totalArticulos === 1 ? 'ARTÍCULO' : 'ARTÍCULOS'}
                </span>
              </div>

              {/* Lista de artículos o vacío */}
              <div className="flex-1 py-5 flex flex-col justify-center">
                {carrito.length === 0 ? (
                  <div className="text-center py-6">
                    <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={1.8}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z"
                        />
                      </svg>
                    </div>
                    <p className="text-sm font-bold text-[#101C3D] mt-3">Tu venta está vacía</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Selecciona productos del catálogo para añadirlos.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-0.5 self-stretch">
                    {carrito.map((item) => (
                      <div
                        key={item.idproductos}
                        className="p-3 rounded-xl border border-slate-200/80 bg-[#F8FAFC] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#101C3D] truncate">
                            {item.nombre}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            ${item.precio_venta.toLocaleString()} c/u
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => actualizarCantidad(item.idproductos, item.cantidad - 1)}
                            className="w-6 h-6 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 text-xs font-bold flex items-center justify-center cursor-pointer"
                          >
                            -
                          </button>
                          <span className="w-6 text-center text-xs font-bold text-[#101C3D]">
                            {item.cantidad}
                          </span>
                          <button
                            type="button"
                            onClick={() => actualizarCantidad(item.idproductos, item.cantidad + 1)}
                            className="w-6 h-6 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 text-xs font-bold flex items-center justify-center cursor-pointer"
                          >
                            +
                          </button>
                        </div>

                        <div className="text-right shrink-0 w-16">
                          <div className="text-xs font-bold text-[#101C3D]">
                            ${item.subtotal.toLocaleString()}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => eliminarDelCarrito(item.idproductos)}
                          className="text-slate-400 hover:text-red-500 text-xs px-1 cursor-pointer"
                          title="Quitar artículo"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Zona de pago y cobro */}
            <div className="pt-4 border-t border-slate-100 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Método de pago
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {METODOS_PAGO.map((m) => {
                    const active = metodoPago === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMetodoPago(m.id)}
                        className={`py-2 px-2 rounded-xl border text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#F0F5FF] border-[#BFDBFE] text-[#101C3D] font-semibold'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 font-medium'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Subtotal</span>
                  <span className="font-semibold text-[#101C3D]">
                    ${subtotalVenta.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#101C3D]">Total a cobrar</span>
                  <span className="text-lg font-bold text-[#1D64F2]">
                    ${subtotalVenta.toLocaleString()} MXN
                  </span>
                </div>
              </div>

              <div>
                <button
                  type="button"
                  disabled={carrito.length === 0 || submitting}
                  onClick={handleCobrarVenta}
                  className={`w-full py-3 rounded-xl text-sm font-semibold transition-colors ${
                    carrito.length === 0 || submitting
                      ? 'bg-slate-200/80 text-slate-400 cursor-not-allowed'
                      : 'bg-[#1D64F2] hover:bg-blue-700 text-white shadow-sm cursor-pointer'
                  }`}
                >
                  {submitting ? 'Procesando cobro...' : 'Cobrar venta'}
                </button>
                {carrito.length === 0 && (
                  <p className="text-[11px] text-slate-400 text-center mt-2">
                    Agrega productos para habilitar el cobro.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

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
              {/* KPIs rápidos */}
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

              {/* Buscador historial */}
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

              {/* Tabla de ventas */}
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
                        <tr key={v.id} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3 font-bold text-[#101C3D]">#{v.id}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#101C3D]">
                              {v.cliente || 'Público general'}
                            </div>
                            {v.cliente_correo && (
                              <div className="text-[11px] text-slate-400">{v.cliente_correo}</div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                            {v.producto_nombre || '—'}
                          </td>
                          <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                            {formatFecha(v.fecha)}
                          </td>
                          <td className="px-4 py-3">
                            <span className="px-2.5 py-1 rounded-full bg-[#F0F5FF] text-[#1D64F2] text-[10px] font-bold uppercase">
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
