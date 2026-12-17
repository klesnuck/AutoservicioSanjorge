import { useState, useEffect, useMemo } from 'react';
import AdminLayout from '../layouts/AdminLayout';
import { useToast } from '../components/Toast';
import {
  fetchProductos,
  fetchCategoriasProducto,
  createProducto,
  updateProducto,
  deleteProducto,
  removeEquivalenciaProducto,
} from '../utils/api';

const PAGE_SIZE = 50;

export default function Productos() {
  const toast = useToast();
  const [productos, setProductos] = useState([]);
  const [categoriasCatalogo, setCategoriasCatalogo] = useState([]);
  const [loading, setLoading] = useState(true);

  const [busqueda, setBusqueda] = useState('');
  const [marcaFiltro, setMarcaFiltro] = useState('');
  const [stockFiltro, setStockFiltro] = useState('todos'); // todos | con_stock | bajo_stock | sin_stock
  const [categoriaPrincipalFiltro, setCategoriaPrincipalFiltro] = useState('Todas');
  const [subcategoriaFiltro, setSubcategoriaFiltro] = useState('');
  const [expandedCatCodigo, setExpandedCatCodigo] = useState(null);
  const [pagina, setPagina] = useState(1);

  const [nuevo, setNuevo] = useState({
    id: null,
    nombre: '',
    numero_parte: '',
    clave_sat: '',
    tipo_codigo: 'barras', // 'barras' | 'plu'
    codigo_barras: '',
    plu: '',
    marca: '',
    categoria: '',
    precio_unitario: '',
    precio_venta: '',
    stock_minimo: '',
    stock_actual: 0,
    cantidad_comprada: 0,
    sku: '',
    ubicacion_almacen: '',
  });
  const [editando, setEditando] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [ajustarStockProducto, setAjustarStockProducto] = useState(null);
  const [nuevoStockVal, setNuevoStockVal] = useState('');
  const [isNuevaCategoria, setIsNuevaCategoria] = useState(false);
  const [isNuevaMarca, setIsNuevaMarca] = useState(false);
  const [productoAEliminar, setProductoAEliminar] = useState(null);

  // Grupo de equivalencia (emparejamiento de números de parte entre marcas)
  const [equivalentesSeleccionados, setEquivalentesSeleccionados] = useState([]);
  const [equivSearch, setEquivSearch] = useState('');
  const [showEquivDropdown, setShowEquivDropdown] = useState(false);
  const [verEquivalentesProducto, setVerEquivalentesProducto] = useState(null);

  const loadProductos = async () => {
    try {
      const [data, cats] = await Promise.all([
        fetchProductos().catch(() => []),
        fetchCategoriasProducto().catch(() => []),
      ]);
      setProductos(Array.isArray(data) ? data : []);
      setCategoriasCatalogo(Array.isArray(cats) ? cats : []);
    } catch (err) {
      console.error('Error cargando productos:', err);
      setProductos([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProductos();
  }, []);

  const resetForm = () => {
    setIsNuevaCategoria(false);
    setIsNuevaMarca(false);
    setEquivalentesSeleccionados([]);
    setEquivSearch('');
    setShowEquivDropdown(false);
    setNuevo({
      id: null,
      nombre: '',
      numero_parte: '',
      clave_sat: '',
      tipo_codigo: 'barras',
      codigo_barras: '',
      plu: '',
      marca: '',
      categoria: '',
      precio_unitario: '',
      precio_venta: '',
      stock_minimo: '',
      stock_actual: 0,
      cantidad_comprada: 0,
      sku: '',
      ubicacion_almacen: '',
    });
  };

  // Validar si el PLU ya está usado por otro producto
  const pluEnUso = useMemo(() => {
    if (nuevo.tipo_codigo !== 'plu') return false;
    const clean = String(nuevo.plu || '').trim();
    if (!clean) return false;
    return productos.some(
      (p) =>
        p.plu &&
        String(p.plu).trim() === clean &&
        Number(p.idproductos) !== Number(nuevo.id)
    );
  }, [nuevo.tipo_codigo, nuevo.plu, nuevo.id, productos]);

  const sugerirPluLibre = () => {
    const usados = new Set(
      productos.map((p) => String(p.plu || '').trim()).filter((v) => /^\d+$/.test(v))
    );
    const usadosNum = new Set(Array.from(usados).map((v) => Number(v)));
    let candidato = 1;
    while (usados.has(String(candidato)) || usadosNum.has(candidato)) {
      candidato += 1;
    }
    setNuevo((prev) => ({ ...prev, tipo_codigo: 'plu', plu: String(candidato), codigo_barras: '' }));
  };

  const manejarEnvio = async (e) => {
    e.preventDefault();
    if (nuevo.tipo_codigo === 'plu') {
      const cleanPlu = String(nuevo.plu || '').trim();
      if (!cleanPlu) {
        toast.error('Ingresa un número PLU o usa "Sugerir PLU libre".');
        return;
      }
      if (!/^\d+$/.test(cleanPlu)) {
        toast.error('El PLU debe contener únicamente números.');
        return;
      }
      if (pluEnUso) {
        toast.error('Ese número PLU ya está asignado a otro producto. Cada PLU solo puede usarse una vez.');
        return;
      }
    }

    try {
      const payload = {
        nombre: nuevo.nombre,
        numero_parte: nuevo.numero_parte.trim() || null,
        clave_sat: nuevo.clave_sat.trim() || null,
        codigo_barras: nuevo.tipo_codigo === 'barras' ? nuevo.codigo_barras.trim() || null : null,
        plu: nuevo.tipo_codigo === 'plu' ? String(nuevo.plu || '').trim() || null : null,
        marca: nuevo.marca,
        categoria: nuevo.categoria,
        precio_venta: Number(nuevo.precio_venta) || 0,
        precio_unitario: Number(nuevo.precio_unitario || nuevo.precio_venta) || 0,
        stock_minimo: Number(nuevo.stock_minimo) || 0,
        stock_actual: editando ? Number(nuevo.stock_actual) || 0 : 0,
        cantidad_comprada: Number(nuevo.cantidad_comprada) || 0,
        sku: nuevo.sku || '',
        ubicacion_almacen: nuevo.ubicacion_almacen || '',
        equivalentes_ids: equivalentesSeleccionados.map((p) => Number(p.idproductos)),
      };

      if (editando) {
        await updateProducto(nuevo.id, payload);
        toast.success('Producto actualizado correctamente');
      } else {
        await createProducto(payload);
        toast.success('Producto agregado al catálogo');
      }
      await loadProductos();
      setShowModal(false);
      resetForm();
      setEditando(false);
    } catch (err) {
      toast.error(err.message, 'Error al guardar el producto');
    }
  };

  const prepararEdicion = (p) => {
    setIsNuevaCategoria(false);
    setIsNuevaMarca(false);
    setEquivSearch('');
    setShowEquivDropdown(false);
    if (p.grupo_equivalencia_id) {
      const actuales = productos.filter(
        (other) =>
          other.grupo_equivalencia_id === p.grupo_equivalencia_id &&
          Number(other.idproductos) !== Number(p.idproductos)
      );
      setEquivalentesSeleccionados(actuales);
    } else {
      setEquivalentesSeleccionados([]);
    }
    const usaPlu = Boolean(p.plu && !p.codigo_barras);
    setNuevo({
      id: p.idproductos,
      nombre: p.nombre || '',
      numero_parte: p.numero_parte || '',
      clave_sat: p.clave_sat || '',
      tipo_codigo: usaPlu ? 'plu' : 'barras',
      codigo_barras: p.codigo_barras || '',
      plu: p.plu || '',
      marca: p.marca || '',
      categoria: p.categoria || '',
      precio_unitario: p.precio_unitario ?? '',
      precio_venta: p.precio_venta ?? '',
      stock_minimo: p.stock_minimo ?? '',
      stock_actual: p.stock_actual || 0,
      cantidad_comprada: p.cantidad_comprada || 0,
      sku: p.sku || '',
      ubicacion_almacen: p.ubicacion_almacen || '',
    });
    setEditando(true);
    setShowModal(true);
  };

  const confirmarEliminar = async () => {
    if (!productoAEliminar) return;
    try {
      await deleteProducto(productoAEliminar);
      await loadProductos();
      toast.success('Producto eliminado');
    } catch (err) {
      toast.error(err.message, 'Error al eliminar');
    } finally {
      setProductoAEliminar(null);
    }
  };

  const handleAjustarStock = (p) => {
    setAjustarStockProducto(p);
    setNuevoStockVal(p.stock_actual ?? 0);
  };

  const confirmarAjusteStock = async (e) => {
    e.preventDefault();
    if (nuevoStockVal !== null && !isNaN(nuevoStockVal) && String(nuevoStockVal).trim() !== '') {
      try {
        await updateProducto(
          ajustarStockProducto.idproductos || ajustarStockProducto.idProductos || ajustarStockProducto.id,
          { ...ajustarStockProducto, stock_actual: Number(nuevoStockVal) }
        );
        await loadProductos();
        toast.success('Stock actualizado exitosamente');
        setAjustarStockProducto(null);
      } catch (err) {
        toast.error(err.message, 'Error al ajustar el stock');
      }
    }
  };

  // Stats generales
  const totalStock = useMemo(
    () => productos.reduce((acc, p) => acc + Number(p.stock_actual || 0), 0),
    [productos]
  );
  const totalValue = useMemo(
    () =>
      productos.reduce(
        (acc, p) => acc + Number(p.stock_actual || 0) * Number(p.precio_venta || 0),
        0
      ),
    [productos]
  );
  const lowStockCount = useMemo(
    () =>
      productos.filter(
        (p) => Number(p.stock_minimo || 0) > 0 && Number(p.stock_actual || 0) < Number(p.stock_minimo || 0)
      ).length,
    [productos]
  );

  // Listas de categorías y marcas para selects
  const categoriasUnicas = useMemo(() => {
    const set = new Set([
      ...categoriasCatalogo.map((c) => c.nombre).filter(Boolean),
      ...productos.map((p) => p.categoria).filter(Boolean),
    ]);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [categoriasCatalogo, productos]);

  const marcasUnicas = useMemo(() => {
    return [...new Set(productos.map((p) => p.marca).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, 'es')
    );
  }, [productos]);

  // Árbol jerárquico: Categorías principales (nivel 2) -> Subcategorías (nivel 3+)
  const arbolCategorias = useMemo(() => {
    const countByName = new Map();
    productos.forEach((p) => {
      if (p.categoria) {
        countByName.set(p.categoria, (countByName.get(p.categoria) || 0) + 1);
      }
    });

    const principales = categoriasCatalogo.filter((c) => Number(c.nivel) === 2);
    const subcategorias = categoriasCatalogo.filter((c) => Number(c.nivel) >= 3);

    return principales
      .map((parent) => {
        const subs = subcategorias
          .filter(
            (s) =>
              s.codigo_padre === parent.codigo ||
              (s.codigo && s.codigo.startsWith(`${parent.codigo}.`))
          )
          .map((s) => ({
            ...s,
            count: countByName.get(s.nombre) || 0,
          }))
          .filter((s) => s.count > 0)
          .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

        const ownCount = countByName.get(parent.nombre) || 0;
        const allowedNames = new Set([parent.nombre, ...subs.map((s) => s.nombre)]);
        let totalCount = ownCount;
        subs.forEach((s) => {
          if (s.nombre !== parent.nombre) totalCount += s.count;
        });

        return {
          ...parent,
          subcategorias: subs,
          allowedNames,
          totalCount,
        };
      })
      .filter((c) => c.totalCount > 0)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [categoriasCatalogo, productos]);

  const activeParentCategory = useMemo(
    () => arbolCategorias.find((c) => c.codigo === categoriaPrincipalFiltro) || null,
    [arbolCategorias, categoriaPrincipalFiltro]
  );

  // Mapa de grupos de equivalencia (grupo_equivalencia_id -> lista de productos)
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

  // Buscador de productos equivalentes dentro del modal (máx 20)
  const equivMatches = useMemo(() => {
    const q = equivSearch.trim().toLowerCase();
    const selectedIds = new Set(equivalentesSeleccionados.map((p) => Number(p.idproductos)));
    return productos
      .filter((p) => {
        const pid = Number(p.idproductos);
        if (pid === Number(nuevo.id) || selectedIds.has(pid)) return false;
        if (!q) return true;
        return (
          (p.nombre || '').toLowerCase().includes(q) ||
          (p.numero_parte || '').toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.marca || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 20);
  }, [productos, equivSearch, equivalentesSeleccionados, nuevo.id]);

  const handleSalirDeGrupo = async (prodId) => {
    try {
      await removeEquivalenciaProducto(prodId);
      toast.success('Producto desvinculado del grupo de equivalencia');
      setEquivalentesSeleccionados([]);
      setVerEquivalentesProducto(null);
      await loadProductos();
    } catch (err) {
      toast.error(err.message, 'No se pudo desvincular');
    }
  };

  const productosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();

    const base = productos
      .filter((p) => {
        if (subcategoriaFiltro) return p.categoria === subcategoriaFiltro;
        if (categoriaPrincipalFiltro !== 'Todas' && activeParentCategory) {
          return activeParentCategory.allowedNames.has(p.categoria);
        }
        return true;
      })
      .filter((p) => !marcaFiltro || p.marca === marcaFiltro)
      .filter((p) => {
        const stock = Number(p.stock_actual || 0);
        const min = Number(p.stock_minimo || 0);
        if (stockFiltro === 'con_stock') return stock > 0;
        if (stockFiltro === 'bajo_stock') return min > 0 && stock < min;
        if (stockFiltro === 'sin_stock') return stock <= 0;
        return true;
      });

    if (!q) return base;

    // 1) Coincidencia exacta por PLU o código de barras (ej. buscar "3" muestra solo PLU 3 o código de barras 3)
    const isNumeric = /^\d+$/.test(q);
    const qNum = isNumeric ? String(Number(q)) : null;

    const exactPlu = [];
    const exactBarcode = [];
    const exactSeen = new Set();

    base.forEach((p) => {
      const pId = p.idproductos ?? p.idProductos;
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

    // 2) Búsqueda general + equivalentes del mismo grupo
    const matchedGroups = new Set();
    base.forEach((p) => {
      const directMatch =
        (p.nombre || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.numero_parte || '').toLowerCase().includes(q) ||
        (p.clave_sat || '').toLowerCase().includes(q) ||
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
        (p.clave_sat || '').toLowerCase().includes(q) ||
        (p.codigo_barras || '').toLowerCase().includes(q) ||
        (p.plu || '').toLowerCase().includes(q) ||
        (p.marca || '').toLowerCase().includes(q) ||
        (p.ubicacion_almacen || '').toLowerCase().includes(q)
    );
  }, [
    productos,
    categoriaPrincipalFiltro,
    subcategoriaFiltro,
    activeParentCategory,
    marcaFiltro,
    stockFiltro,
    busqueda,
  ]);

  const totalPaginas = Math.max(1, Math.ceil(productosFiltrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const productosPaginados = useMemo(() => {
    const start = (paginaSegura - 1) * PAGE_SIZE;
    return productosFiltrados.slice(start, start + PAGE_SIZE);
  }, [productosFiltrados, paginaSegura]);

  // Exportar vista actual a CSV
  const exportarCSV = () => {
    const headers = [
      'SKU',
      'Nombre',
      'Numero de Parte',
      'Clave SAT',
      'Codigo de Barras',
      'PLU',
      'Marca',
      'Categoria',
      'Precio Compra',
      'Precio Venta',
      'Stock Actual',
      'Stock Minimo',
      'Cantidad Comprada',
      'Almacen',
    ];
    const rows = productosFiltrados.map((p) => [
      p.sku || '',
      `"${String(p.nombre || '').replace(/"/g, '""')}"`,
      `"${String(p.numero_parte || '').replace(/"/g, '""')}"`,
      `"${String(p.clave_sat || '').replace(/"/g, '""')}"`,
      `"${String(p.codigo_barras || '').replace(/"/g, '""')}"`,
      `"${String(p.plu || '').replace(/"/g, '""')}"`,
      `"${String(p.marca || '').replace(/"/g, '""')}"`,
      `"${String(p.categoria || '').replace(/"/g, '""')}"`,
      p.precio_unitario ?? 0,
      p.precio_venta ?? 0,
      p.stock_actual ?? 0,
      p.stock_minimo ?? 0,
      p.cantidad_comprada ?? 0,
      `"${String(p.ubicacion_almacen || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `catalogo_productos_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminLayout activeTab="productos">
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* Submenú lateral formal de Categorías y Subcategorías */}
        <aside className="w-full lg:w-60 shrink-0 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3.5 lg:sticky lg:top-2">
          <div className="px-2.5 pt-1 pb-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
            Categorías
          </div>

          <div className="space-y-0.5 max-h-[calc(100vh-200px)] overflow-y-auto pr-0.5">
            <button
              type="button"
              onClick={() => {
                setCategoriaPrincipalFiltro('Todas');
                setSubcategoriaFiltro('');
                setExpandedCatCodigo(null);
                setPagina(1);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                categoriaPrincipalFiltro === 'Todas' && !subcategoriaFiltro
                  ? 'bg-[#F0F5FF] text-[#1D64F2] font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-[#101C3D] font-medium'
              }`}
            >
              <span className="truncate">Todos los productos</span>
              <span className="text-[11px] text-slate-400 ml-2 shrink-0">
                {productos.length.toLocaleString()}
              </span>
            </button>

            {arbolCategorias.map((cat) => {
              const isExpanded = expandedCatCodigo === cat.codigo;
              const isActiveParent =
                categoriaPrincipalFiltro === cat.codigo && !subcategoriaFiltro;
              const hasSubs = cat.subcategorias.length > 0;

              return (
                <div key={cat.codigo}>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        isExpanded &&
                        categoriaPrincipalFiltro === cat.codigo &&
                        !subcategoriaFiltro
                      ) {
                        setExpandedCatCodigo(null);
                      } else {
                        setExpandedCatCodigo(cat.codigo);
                      }
                      setCategoriaPrincipalFiltro(cat.codigo);
                      setSubcategoriaFiltro('');
                      setPagina(1);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                      isActiveParent
                        ? 'bg-[#F0F5FF] text-[#1D64F2] font-semibold'
                        : categoriaPrincipalFiltro === cat.codigo
                        ? 'text-[#1D64F2] font-semibold hover:bg-[#F0F5FF]/60'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-[#101C3D] font-medium'
                    }`}
                  >
                    <span className="truncate text-left">{cat.nombre}</span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] text-slate-400">{cat.totalCount}</span>
                      {hasSubs && (
                        <svg
                          className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                            isExpanded ? 'rotate-180 text-[#1D64F2]' : ''
                          }`}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        </svg>
                      )}
                    </span>
                  </button>

                  {isExpanded && hasSubs && (
                    <div className="ml-3 pl-2.5 border-l border-slate-200 mt-1 mb-1.5 space-y-0.5">
                      {cat.subcategorias.map((sub) => {
                        const isActiveSub = subcategoriaFiltro === sub.nombre;
                        return (
                          <button
                            key={sub.codigo}
                            type="button"
                            onClick={() => {
                              setCategoriaPrincipalFiltro(cat.codigo);
                              setSubcategoriaFiltro(sub.nombre);
                              setPagina(1);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[11px] transition-colors cursor-pointer ${
                              isActiveSub
                                ? 'bg-[#F0F5FF] text-[#1D64F2] font-semibold'
                                : 'text-slate-500 hover:bg-slate-50 hover:text-[#101C3D]'
                            }`}
                          >
                            <span className="truncate text-left">{sub.nombre}</span>
                            <span className="text-[10px] text-slate-400 shrink-0">{sub.count}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* Contenido principal formal */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#101C3D] tracking-tight">Productos</h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Catálogo de refacciones, precios e inventario del taller.
              </p>
            </div>
            <div className="flex items-center gap-2.5 self-start sm:self-auto">
              <button
                type="button"
                onClick={exportarCSV}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#101C3D] shadow-xs transition-colors cursor-pointer"
              >
                <svg
                  className="w-4 h-4 text-slate-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V4"
                  />
                </svg>
                <span>Exportar CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setEditando(false);
                  setShowModal(true);
                }}
                className="inline-flex items-center gap-1.5 bg-[#1D64F2] hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <span>+</span>
                <span>Nuevo producto</span>
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3.5 shadow-xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Productos
              </div>
              <div className="text-xl font-bold text-[#101C3D] mt-1">
                {productos.length.toLocaleString()}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3.5 shadow-xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Unidades en stock
              </div>
              <div className="text-xl font-bold text-[#1D64F2] mt-1">
                {totalStock.toLocaleString()}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3.5 shadow-xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Bajo stock
              </div>
              <div
                className={`text-xl font-bold mt-1 ${
                  lowStockCount > 0 ? 'text-amber-600' : 'text-[#101C3D]'
                }`}
              >
                {lowStockCount.toLocaleString()}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-3.5 shadow-xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Valor inventario
              </div>
              <div className="text-xl font-bold text-[#101C3D] mt-1">
                ${Math.round(totalValue).toLocaleString()}
              </div>
            </div>
          </div>

          {/* Barra formal de búsqueda y filtros */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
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
                  onChange={(e) => {
                    setBusqueda(e.target.value);
                    setPagina(1);
                  }}
                  placeholder="Buscar por SKU, nombre, núm. parte, SAT, barras o PLU..."
                  className="w-full text-xs text-slate-700 placeholder-slate-400 outline-none bg-transparent"
                />
                {busqueda && (
                  <button
                    type="button"
                    onClick={() => {
                      setBusqueda('');
                      setPagina(1);
                    }}
                    className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>

              <select
                value={marcaFiltro}
                onChange={(e) => {
                  setMarcaFiltro(e.target.value);
                  setPagina(1);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 outline-none focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] sm:max-w-[180px]"
              >
                <option value="">Todas las marcas</option>
                {marcasUnicas.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                value={stockFiltro}
                onChange={(e) => {
                  setStockFiltro(e.target.value);
                  setPagina(1);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 outline-none focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2]"
              >
                <option value="todos">Todo el stock</option>
                <option value="con_stock">Con existencias</option>
                <option value="bajo_stock">Bajo stock</option>
                <option value="sin_stock">Sin stock (0)</option>
              </select>
            </div>

            <div className="flex items-center justify-between md:justify-end gap-3 px-1">
              {(activeParentCategory || subcategoriaFiltro) && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F0F5FF] text-[#1D64F2] text-[11px] font-semibold">
                  <span className="truncate max-w-[160px]">
                    {subcategoriaFiltro || activeParentCategory?.nombre}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoriaPrincipalFiltro('Todas');
                      setSubcategoriaFiltro('');
                      setExpandedCatCodigo(null);
                      setPagina(1);
                    }}
                    className="hover:text-blue-900 cursor-pointer"
                  >
                    ✕
                  </button>
                </span>
              )}
              <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                {productosFiltrados.length.toLocaleString()} productos
              </span>
            </div>
          </div>

          {/* Tabla formal de catálogo */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-slate-200/80 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-3.5">SKU</th>
                    <th className="px-4 py-3.5">NOMBRE</th>
                    <th className="px-4 py-3.5">MARCA</th>
                    <th className="px-4 py-3.5">ALMACÉN</th>
                    <th className="px-4 py-3.5 text-right">COMPRA / VENTA</th>
                    <th className="px-4 py-3.5 text-center">STOCK</th>
                    <th className="px-4 py-3.5 text-right">ACCIONES</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                        Cargando catálogo de productos...
                      </td>
                    </tr>
                  ) : productosPaginados.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                        No se encontraron productos con los filtros seleccionados.
                      </td>
                    </tr>
                  ) : (
                    productosPaginados.map((p) => {
                      const stockActual = Number(p.stock_actual || 0);
                      const stockMinimo = Number(p.stock_minimo || 0);
                      const cantComprada = Number(p.cantidad_comprada || 0);
                      const isLow = stockMinimo > 0 && stockActual < stockMinimo;
                      const grupoEquivs = p.grupo_equivalencia_id
                        ? (equivalentesPorGrupo.get(p.grupo_equivalencia_id) || []).filter(
                            (other) => Number(other.idproductos) !== Number(p.idproductos)
                          )
                        : [];

                      return (
                        <tr
                          key={p.idproductos}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <div className="font-mono text-[11px] font-semibold text-[#1D64F2]">
                              {p.sku || '—'}
                            </div>
                            {p.numero_parte && (
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                P/N: {p.numero_parte}
                              </div>
                            )}
                            {p.plu ? (
                              <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-semibold">
                                PLU: {p.plu}
                              </span>
                            ) : p.codigo_barras ? (
                              <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                                CB: {p.codigo_barras}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-4 py-3.5 max-w-xs">
                            <div className="font-semibold text-[#101C3D] truncate" title={p.nombre}>
                              {p.nombre}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400 mt-0.5">
                              {p.categoria && <span className="truncate">{p.categoria}</span>}
                              {p.clave_sat && (
                                <span className="text-[10px] text-slate-400">
                                  · SAT: {p.clave_sat}
                                </span>
                              )}
                              {grupoEquivs.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setVerEquivalentesProducto(p)}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[10px] font-semibold cursor-pointer"
                                  title="Ver números de parte equivalentes en otras marcas"
                                >
                                  ⇄ {grupoEquivs.length} equiv.
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-slate-600 font-medium uppercase text-[11px] whitespace-nowrap">
                            {p.marca || '—'}
                          </td>
                          <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap">
                            {p.ubicacion_almacen || '—'}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="font-bold text-[#101C3D]">
                              ${Number(p.precio_venta || 0).toLocaleString()} MXN
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Compra: ${Number(p.precio_unitario || 0).toLocaleString()}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                stockActual <= 0
                                  ? 'bg-slate-100 text-slate-500'
                                  : isLow
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {stockActual}
                            </span>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Mín: {stockMinimo} · Comp: {cantComprada}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleAjustarStock(p)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-[#F0F5FF] hover:border-[#BFDBFE] hover:text-[#1D64F2] text-[11px] font-semibold text-slate-600 transition-colors cursor-pointer"
                              >
                                Stock
                              </button>
                              <button
                                type="button"
                                onClick={() => prepararEdicion(p)}
                                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-[#1D64F2] hover:bg-slate-100 transition-colors cursor-pointer"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => setProductoAEliminar(p.idproductos)}
                                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                              >
                                Quitar
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer de paginación */}
            {productosFiltrados.length > 0 && (
              <div className="px-4 py-3 border-t border-slate-100 bg-[#F8FAFC]/60 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                <span>
                  Mostrando {(paginaSegura - 1) * PAGE_SIZE + 1}–
                  {Math.min(paginaSegura * PAGE_SIZE, productosFiltrados.length)} de{' '}
                  {productosFiltrados.length.toLocaleString()} productos
                </span>
                {totalPaginas > 1 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={paginaSegura <= 1}
                      onClick={() => setPagina((prev) => Math.max(1, prev - 1))}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-semibold text-slate-700 cursor-pointer"
                    >
                      Anterior
                    </button>
                    <span className="font-semibold text-[#101C3D]">
                      Página {paginaSegura} de {totalPaginas}
                    </span>
                    <button
                      type="button"
                      disabled={paginaSegura >= totalPaginas}
                      onClick={() => setPagina((prev) => Math.min(totalPaginas, prev + 1))}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-semibold text-slate-700 cursor-pointer"
                    >
                      Siguiente
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Agregar / Editar Producto */}
      {showModal && (
        <div className="fixed inset-0 bg-black/45 z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col my-8">
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 shrink-0">
              <h2 className="text-lg font-bold text-[#101C3D]">
                {editando ? 'Editar producto' : 'Nuevo producto'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowModal(false);
                  resetForm();
                  setEditando(false);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto max-h-[75vh]">
              <form id="productForm" onSubmit={manejarEnvio} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre del producto <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={nuevo.nombre}
                    onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
                    placeholder="Aceite sintético 5W-30"
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                  />
                </div>

                {/* Número de parte y Número del SAT */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Número de parte {!editando && <span className="text-red-500">*</span>}
                    </label>
                    <input
                      type="text"
                      required={!editando}
                      value={nuevo.numero_parte}
                      onChange={(e) => setNuevo({ ...nuevo, numero_parte: e.target.value })}
                      placeholder="Ej. PTVW073 / RA-0440"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Número del SAT {!editando && <span className="text-red-500">*</span>}
                    </label>
                    <input
                      type="text"
                      required={!editando}
                      value={nuevo.clave_sat}
                      onChange={(e) => setNuevo({ ...nuevo, clave_sat: e.target.value })}
                      placeholder="Ej. 25171500"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                    />
                  </div>
                </div>

                {/* Código de barras o PLU único */}
                <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[#101C3D]">
                      Identificación del producto
                    </label>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setNuevo((prev) => ({ ...prev, tipo_codigo: 'barras', plu: '' }))
                        }
                        className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          nuevo.tipo_codigo === 'barras'
                            ? 'bg-[#1D64F2] text-white'
                            : 'text-slate-600 hover:text-[#101C3D]'
                        }`}
                      >
                        Código de barras
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setNuevo((prev) => ({
                            ...prev,
                            tipo_codigo: 'plu',
                            codigo_barras: '',
                          }))
                        }
                        className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          nuevo.tipo_codigo === 'plu'
                            ? 'bg-[#1D64F2] text-white'
                            : 'text-slate-600 hover:text-[#101C3D]'
                        }`}
                      >
                        Sin código de barras (PLU)
                      </button>
                    </div>
                  </div>

                  {nuevo.tipo_codigo === 'barras' ? (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Código de barras (opcional)
                      </label>
                      <input
                        type="text"
                        value={nuevo.codigo_barras}
                        onChange={(e) => setNuevo({ ...nuevo, codigo_barras: e.target.value })}
                        placeholder="Escanea o escribe el código de barras (ej. 7501234567890)"
                        className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none font-mono"
                      />
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] font-semibold text-slate-600">
                          Número PLU (único por producto) <span className="text-red-500">*</span>
                        </label>
                        <button
                          type="button"
                          onClick={sugerirPluLibre}
                          className="text-[11px] font-semibold text-[#1D64F2] hover:underline cursor-pointer"
                        >
                          Sugerir PLU libre
                        </button>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={nuevo.plu}
                        onChange={(e) => {
                          const onlyDigits = e.target.value.replace(/\D/g, '');
                          setNuevo({ ...nuevo, plu: onlyDigits });
                        }}
                        placeholder="Ej. 1001"
                        className={`w-full px-3.5 py-2 border rounded-xl text-sm bg-white outline-none font-mono ${
                          pluEnUso
                            ? 'border-red-400 focus:ring-2 focus:ring-red-200'
                            : 'border-slate-200 focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2]'
                        }`}
                      />
                      {pluEnUso ? (
                        <p className="text-[11px] text-red-600 font-medium mt-1">
                          Este número PLU ya está en uso en otro producto. Cada PLU solo puede usarse una vez.
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-400 mt-1">
                          Solo números. Este PLU quedará reservado exclusivamente para este producto.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Categoría <span className="text-red-500">*</span>
                    </label>
                    {isNuevaCategoria ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          autoFocus
                          required
                          value={nuevo.categoria}
                          onChange={(e) => setNuevo({ ...nuevo, categoria: e.target.value })}
                          placeholder="Ej: Lubricantes..."
                          className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setIsNuevaCategoria(false);
                            setNuevo({ ...nuevo, categoria: '' });
                          }}
                          className="px-3 border border-slate-200 rounded-xl bg-slate-50 text-slate-500 hover:bg-slate-100 font-bold cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <select
                        required
                        value={nuevo.categoria}
                        onChange={(e) => {
                          if (e.target.value === 'NUEVA_CATEGORIA') {
                            setIsNuevaCategoria(true);
                            setNuevo({ ...nuevo, categoria: '' });
                          } else {
                            setNuevo({ ...nuevo, categoria: e.target.value });
                          }
                        }}
                        className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white outline-none"
                      >
                        <option value="" disabled>
                          Seleccione una...
                        </option>
                        {categoriasUnicas.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                        <option value="NUEVA_CATEGORIA">+ Agregar nueva categoría</option>
                      </select>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Marca</label>
                    {isNuevaMarca ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          autoFocus
                          value={nuevo.marca}
                          onChange={(e) => setNuevo({ ...nuevo, marca: e.target.value })}
                          placeholder="Ej: Castrol..."
                          className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setIsNuevaMarca(false);
                            setNuevo({ ...nuevo, marca: '' });
                          }}
                          className="px-3 border border-slate-200 rounded-xl bg-slate-50 text-slate-500 hover:bg-slate-100 font-bold cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <select
                        value={nuevo.marca}
                        onChange={(e) => {
                          if (e.target.value === 'NUEVA_MARCA') {
                            setIsNuevaMarca(true);
                            setNuevo({ ...nuevo, marca: '' });
                          } else {
                            setNuevo({ ...nuevo, marca: e.target.value });
                          }
                        }}
                        className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white outline-none"
                      >
                        <option value="">Sin marca</option>
                        {marcasUnicas.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                        <option value="NUEVA_MARCA">+ Agregar nueva marca</option>
                      </select>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      SKU <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={nuevo.sku}
                      onChange={(e) => setNuevo({ ...nuevo, sku: e.target.value })}
                      placeholder="ACE-5W30-001"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Stock mínimo
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={nuevo.stock_minimo}
                      onChange={(e) => setNuevo({ ...nuevo, stock_minimo: e.target.value })}
                      placeholder="5"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none"
                    />
                  </div>
                  {editando ? (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Stock actual
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={nuevo.stock_actual}
                        onChange={(e) => setNuevo({ ...nuevo, stock_actual: e.target.value })}
                        className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Cant. comprada
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={nuevo.cantidad_comprada}
                        onChange={(e) => setNuevo({ ...nuevo, cantidad_comprada: e.target.value })}
                        className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Precio de compra (MXN)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={nuevo.precio_unitario}
                      onChange={(e) => setNuevo({ ...nuevo, precio_unitario: e.target.value })}
                      placeholder="180.00"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Precio de venta (MXN) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={nuevo.precio_venta}
                      onChange={(e) => setNuevo({ ...nuevo, precio_venta: e.target.value })}
                      placeholder="250.00"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ubicación en almacén
                    </label>
                    <input
                      type="text"
                      value={nuevo.ubicacion_almacen}
                      onChange={(e) => setNuevo({ ...nuevo, ubicacion_almacen: e.target.value })}
                      placeholder="Tienda - 5D-1"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none"
                    />
                  </div>
                </div>

                {/* Grupo de equivalencia (emparejar números de parte entre marcas) */}
                <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[#101C3D]">
                        Grupo de equivalencia (otras marcas compatibles)
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Empareja este producto con filtros o piezas de otras marcas que le quedan a los mismos vehículos.
                      </p>
                    </div>
                    {editando && equivalentesSeleccionados.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSalirDeGrupo(nuevo.id)}
                        className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                      >
                        Salir de este grupo
                      </button>
                    )}
                  </div>

                  <div className="relative">
                    <input
                      type="text"
                      value={equivSearch}
                      onFocus={() => setShowEquivDropdown(true)}
                      onBlur={() => setTimeout(() => setShowEquivDropdown(false), 180)}
                      onChange={(e) => {
                        setEquivSearch(e.target.value);
                        setShowEquivDropdown(true);
                      }}
                      placeholder="Buscar pieza equivalente por nombre, núm. de parte, SKU o marca..."
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2]"
                    />
                    {showEquivDropdown && (
                      <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto z-30 divide-y divide-slate-100">
                        {equivMatches.length === 0 ? (
                          <div className="px-3 py-2.5 text-xs text-slate-400 text-center">
                            No se encontraron piezas
                          </div>
                        ) : (
                          equivMatches.map((m) => (
                            <button
                              key={m.idproductos}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                setEquivalentesSeleccionados((prev) => [...prev, m]);
                                setEquivSearch('');
                                setShowEquivDropdown(false);
                              }}
                              className="w-full text-left px-3.5 py-2 hover:bg-[#F0F5FF] flex items-center justify-between gap-2 text-xs cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-[#101C3D] truncate">
                                  {m.nombre}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {m.marca || 'Sin marca'}
                                  {m.numero_parte ? ` · P/N: ${m.numero_parte}` : ''}
                                  {m.sku ? ` · SKU: ${m.sku}` : ''}
                                </div>
                              </div>
                              <span className="text-[11px] font-bold text-[#1D64F2] shrink-0">
                                Stock: {m.stock_actual ?? 0}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {equivalentesSeleccionados.length > 0 && (
                    <div className="space-y-1.5">
                      {equivalentesSeleccionados.map((eq) => (
                        <div
                          key={eq.idproductos}
                          className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-indigo-100 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-[#101C3D]">{eq.nombre}</span>
                            <span className="text-[11px] text-slate-400 ml-2">
                              {eq.marca || 'Sin marca'}
                              {eq.numero_parte ? ` · P/N: ${eq.numero_parte}` : ''} · Stock:{' '}
                              {eq.stock_actual ?? 0}
                            </span>
                          </div>
                          {!editando && (
                            <button
                              type="button"
                              onClick={() =>
                                setEquivalentesSeleccionados((prev) =>
                                  prev.filter((item) => item.idproductos !== eq.idproductos)
                                )
                              }
                              className="text-red-500 hover:bg-red-50 px-1.5 py-0.5 rounded cursor-pointer"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </form>

              <div className="pt-5 mt-5 border-t border-slate-100 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    resetForm();
                    setEditando(false);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form="productForm"
                  disabled={pluEnUso}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#1D64F2] hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl cursor-pointer"
                >
                  {editando ? 'Guardar cambios' : 'Agregar producto'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Ajustar Stock */}
      {ajustarStockProducto && (
        <div className="fixed inset-0 bg-black/45 z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden">
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100">
              <h2 className="text-base font-bold text-[#101C3D]">Ajustar stock</h2>
              <button
                type="button"
                onClick={() => setAjustarStockProducto(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={confirmarAjusteStock} className="p-6 space-y-4">
              <p className="text-xs text-slate-500">
                Producto: <strong className="text-[#101C3D]">{ajustarStockProducto.nombre}</strong>
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nuevo stock actual
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  autoFocus
                  value={nuevoStockVal}
                  onChange={(e) => setNuevoStockVal(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2]"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAjustarStockProducto(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#1D64F2] hover:bg-blue-700 rounded-xl cursor-pointer"
                >
                  Actualizar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Ver Equivalentes del Producto */}
      {verEquivalentesProducto && (() => {
        const miembros = verEquivalentesProducto.grupo_equivalencia_id
          ? equivalentesPorGrupo.get(verEquivalentesProducto.grupo_equivalencia_id) || []
          : [];
        return (
          <div className="fixed inset-0 bg-black/45 z-[100] flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#101C3D]">
                    Piezas equivalentes (mismo grupo)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {verEquivalentesProducto.nombre}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVerEquivalentesProducto(null)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div className="p-6 space-y-2.5 max-h-[65vh] overflow-y-auto">
                {miembros.map((m) => {
                  const isCurrent = Number(m.idproductos) === Number(verEquivalentesProducto.idproductos);
                  return (
                    <div
                      key={m.idproductos}
                      className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                        isCurrent
                          ? 'bg-[#F0F5FF] border-[#BFDBFE]'
                          : 'bg-white border-slate-200/80'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#101C3D] truncate">
                          {m.nombre}
                          {isCurrent && (
                            <span className="ml-2 text-[10px] text-[#1D64F2] font-semibold">
                              (Seleccionado)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {m.marca || 'Sin marca'}
                          {m.numero_parte ? ` · P/N: ${m.numero_parte}` : ''}
                          {m.sku ? ` · SKU: ${m.sku}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-[#1D64F2]">
                          ${Number(m.precio_venta || 0).toLocaleString()} MXN
                        </div>
                        <div
                          className={`text-[11px] font-semibold ${
                            Number(m.stock_actual || 0) > 0
                              ? 'text-emerald-600'
                              : 'text-slate-400'
                          }`}
                        >
                          Stock: {m.stock_actual ?? 0}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal: Confirmar eliminación */}
      {productoAEliminar && (
        <div className="fixed inset-0 bg-black/45 z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-4">
            <h3 className="text-base font-bold text-[#101C3D]">Eliminar producto</h3>
            <p className="text-xs text-slate-500">
              ¿Estás seguro de que deseas eliminar este producto del catálogo? Esta acción no se puede deshacer.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setProductoAEliminar(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarEliminar}
                className="px-5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
