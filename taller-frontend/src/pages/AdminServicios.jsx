import { useState, useEffect, useMemo } from 'react';
import AdminLayout from '../layouts/AdminLayout';
import {
  fetchServicios,
  createServicio,
  updateServicio,
  deleteServicio,
  fetchProductos,
  fetchMarcas,
  fetchModelosByMarca,
  fetchAnios,
  fetchCompatibilidadProducto,
  addCompatibilidad,
  deleteCompatibilidad,
} from '../utils/api';

const STORAGE_KEY = 'sanjorge_servicio_precios_v1';

const loadStoredPrices = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

export default function AdminServicios() {
  const [servicios, setServicios] = useState([]);
  const [productos, setProductos] = useState([]);
  const [marcas, setMarcas] = useState([]);
  const [anios, setAnios] = useState([]);
  const [vehiculosCatalogo, setVehiculosCatalogo] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [busqueda, setBusqueda] = useState('');

  const [selectedServiceId, setSelectedServiceId] = useState(null);

  // Precios por vehículo (persistidos por servicio)
  const [preciosPorServicio, setPreciosPorServicio] = useState(() => loadStoredPrices());
  const [assocForm, setAssocForm] = useState({
    vehiculoKey: '',
    anio: '',
    precio: '',
  });
  const [editingAssocId, setEditingAssocId] = useState(null);

  // Modal de Crear / Editar Servicio
  const [showModal, setShowModal] = useState(false);
  const [editando, setEditando] = useState(null);
  const [nuevo, setNuevo] = useState({
    nombre: '',
    categoria: '',
    manoObra: '',
    tiempoEstimado: '',
    descripcion: '',
    refacciones: [],
  });
  const [refaccionSeleccionada, setRefaccionSeleccionada] = useState('');
  const [cantidadRefaccion, setCantidadRefaccion] = useState(1);

  // Modal de Compatibilidad de Refacciones
  const [compatModal, setCompatModal] = useState(null);
  const [compatList, setCompatList] = useState([]);
  const [compatLoading, setCompatLoading] = useState(false);
  const [modelosModal, setModelosModal] = useState([]);
  const [compatForm, setCompatForm] = useState({ idMarcas: '', idModelos: '', cantidad: 1 });

  const mostrarToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const cargarServicios = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await fetchServicios();
      setServicios(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Error al cargar los servicios');
    } finally {
      setLoading(false);
    }
  };

  const cargarCatalogos = async () => {
    try {
      const [prods, marcs, anis] = await Promise.all([
        fetchProductos().catch(() => []),
        fetchMarcas().catch(() => []),
        fetchAnios().catch(() => []),
      ]);
      setProductos(Array.isArray(prods) ? prods : []);
      const marcasArr = Array.isArray(marcs) ? marcs : [];
      setMarcas(marcasArr);
      setAnios(Array.isArray(anis) ? anis : []);

      // Cargar combinaciones Marca + Modelo para el selector único "Marca y modelo"
      const combos = [];
      await Promise.all(
        marcasArr.map(async (m) => {
          const mId = m.idmarcas ?? m.idMarcas ?? m.id;
          if (!mId) return;
          try {
            const mods = await fetchModelosByMarca(mId);
            (Array.isArray(mods) ? mods : []).forEach((mod) => {
              const modId = mod.idmodelo ?? mod.idModelos ?? mod.id;
              combos.push({
                key: `${mId}-${modId}`,
                label: `${m.nombre} ${mod.nombre}`.trim(),
                idMarcas: mId,
                idModelos: modId,
              });
            });
          } catch {
            // ignorar marca sin modelos
          }
        })
      );
      combos.sort((a, b) => a.label.localeCompare(b.label, 'es'));
      setVehiculosCatalogo(combos);
    } catch {
      // mantener catálogos vacíos si falla
    }
  };

  useEffect(() => {
    cargarServicios();
    cargarCatalogos();
  }, []);

  const serviciosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return servicios;
    return servicios.filter(
      (s) =>
        (s.nombre || '').toLowerCase().includes(q) ||
        (s.categoria || '').toLowerCase().includes(q)
    );
  }, [servicios, busqueda]);

  const activeService = useMemo(() => {
    if (serviciosFiltrados.length === 0) return null;
    return (
      serviciosFiltrados.find((s) => (s.id ?? s.idServicios) === selectedServiceId) ||
      serviciosFiltrados[0]
    );
  }, [serviciosFiltrados, selectedServiceId]);

  const activeServiceId = activeService ? String(activeService.id ?? activeService.idServicios) : null;
  const asociacionesActuales = useMemo(() => {
    if (!activeServiceId) return [];
    return preciosPorServicio[activeServiceId] || [];
  }, [preciosPorServicio, activeServiceId]);

  const aniosOpciones = useMemo(() => {
    if (anios.length > 0) {
      return anios
        .map((a) => String(a.anio ?? a['año'] ?? a.nombre ?? ''))
        .filter(Boolean)
        .sort((a, b) => Number(b) - Number(a));
    }
    const list = [];
    for (let y = 2026; y >= 2000; y -= 1) list.push(String(y));
    return list;
  }, [anios]);

  // Asociar o actualizar precio de vehículo en el servicio seleccionado
  const handleAsociarVehiculo = (e) => {
    e.preventDefault();
    if (!activeServiceId) return;
    if (!assocForm.vehiculoKey || !assocForm.anio || !assocForm.precio) {
      setError('Selecciona vehículo, año y precio para asociar.');
      return;
    }
    const precioNum = Number(assocForm.precio);
    if (Number.isNaN(precioNum) || precioNum < 0) {
      setError('Ingresa un precio válido.');
      return;
    }
    const vehObj = vehiculosCatalogo.find((v) => v.key === assocForm.vehiculoKey);
    const label = vehObj ? vehObj.label : assocForm.vehiculoKey;

    setPreciosPorServicio((prev) => {
      const current = prev[activeServiceId] || [];
      let updated;
      if (editingAssocId) {
        updated = current.map((item) =>
          item.id === editingAssocId
            ? { ...item, vehiculoKey: assocForm.vehiculoKey, vehiculo: label, anio: assocForm.anio, precio: precioNum }
            : item
        );
      } else {
        updated = [
          ...current,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            vehiculoKey: assocForm.vehiculoKey,
            vehiculo: label,
            anio: assocForm.anio,
            precio: precioNum,
          },
        ];
      }
      return { ...prev, [activeServiceId]: updated };
    });

    setAssocForm({ vehiculoKey: '', anio: '', precio: '' });
    setEditingAssocId(null);
    setError('');
  };

  const handleEditarAsociacion = (item) => {
    setEditingAssocId(item.id);
    setAssocForm({
      vehiculoKey: item.vehiculoKey || '',
      anio: String(item.anio || ''),
      precio: String(item.precio ?? ''),
    });
  };

  const handleQuitarAsociacion = (id) => {
    if (!activeServiceId) return;
    setPreciosPorServicio((prev) => ({
      ...prev,
      [activeServiceId]: (prev[activeServiceId] || []).filter((item) => item.id !== id),
    }));
    if (editingAssocId === id) {
      setEditingAssocId(null);
      setAssocForm({ vehiculoKey: '', anio: '', precio: '' });
    }
  };

  const handleGuardarPrecios = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preciosPorServicio));
      mostrarToast('Precios por vehículo guardados correctamente');
    } catch {
      setError('No se pudieron guardar los cambios localmente.');
    }
  };

  // --- Lógica de Modal Crear / Editar Servicio ---
  const abrirNuevoModal = () => {
    setEditando(null);
    setNuevo({
      nombre: '',
      categoria: '',
      manoObra: '',
      tiempoEstimado: '',
      descripcion: '',
      refacciones: [],
    });
    setRefaccionSeleccionada('');
    setCantidadRefaccion(1);
    setShowModal(true);
  };

  const abrirEdicion = (servicio) => {
    setEditando(servicio.id ?? servicio.idServicios);
    setNuevo({
      nombre: servicio.nombre || '',
      categoria: servicio.categoria || '',
      manoObra: servicio.manoobra ?? servicio.manoObra ?? '',
      tiempoEstimado: servicio.tiempoestimado ?? servicio.tiempoEstimado ?? '',
      descripcion: servicio.descripcion || '',
      refacciones: Array.isArray(servicio.refacciones) ? servicio.refacciones : [],
    });
    setRefaccionSeleccionada('');
    setCantidadRefaccion(1);
    setShowModal(true);
  };

  const cerrarModal = () => {
    setShowModal(false);
    setEditando(null);
  };

  const agregarRefaccion = () => {
    if (!refaccionSeleccionada || cantidadRefaccion < 1) return;
    const prod = productos.find(
      (p) => String(p.idproductos || p.idProductos) === String(refaccionSeleccionada)
    );
    if (!prod) return;
    const prodId = prod.idproductos || prod.idProductos;
    const existente = nuevo.refacciones.find((r) => String(r.id) === String(prodId));
    if (existente) {
      setNuevo((prev) => ({
        ...prev,
        refacciones: prev.refacciones.map((r) =>
          String(r.id) === String(prodId)
            ? { ...r, cantidad: r.cantidad + Number(cantidadRefaccion) }
            : r
        ),
      }));
    } else {
      setNuevo((prev) => ({
        ...prev,
        refacciones: [
          ...prev.refacciones,
          {
            id: prodId,
            nombre: prod.nombre,
            precio_unitario: Number(prod.precio_unitario || 0),
            cantidad: Number(cantidadRefaccion),
          },
        ],
      }));
    }
    setRefaccionSeleccionada('');
    setCantidadRefaccion(1);
  };

  const eliminarRefaccion = (id) => {
    setNuevo((prev) => ({
      ...prev,
      refacciones: prev.refacciones.filter((r) => String(r.id) !== String(id)),
    }));
  };

  const totalRefacciones = useMemo(
    () =>
      nuevo.refacciones.reduce(
        (acc, r) => acc + Number(r.precio_unitario || 0) * Number(r.cantidad || 1),
        0
      ),
    [nuevo.refacciones]
  );

  const costoTotalCalculado = Number(nuevo.manoObra || 0) + totalRefacciones;

  const manejarEnvio = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        nombre: nuevo.nombre,
        categoria: nuevo.categoria || 'General',
        manoObra: Number(nuevo.manoObra || 0),
        tiempoEstimado: Number(nuevo.tiempoEstimado || 0),
        descripcion: nuevo.descripcion || '',
        costo: costoTotalCalculado,
        refaccionesEstimadas: totalRefacciones,
        refacciones: nuevo.refacciones.map((r) => ({ id: r.id, cantidad: r.cantidad })),
      };
      if (editando) {
        await updateServicio(editando, payload);
        mostrarToast('Servicio actualizado correctamente');
      } else {
        const created = await createServicio(payload);
        mostrarToast('Servicio creado correctamente');
        if (created?.id || created?.idServicios) {
          setSelectedServiceId(created.id ?? created.idServicios);
        }
      }
      cerrarModal();
      await cargarServicios();
    } catch (err) {
      setError(err.message || 'Error al guardar el servicio');
    }
  };

  const handleEliminarServicio = async (servicio) => {
    const id = servicio.id ?? servicio.idServicios;
    if (!window.confirm(`¿Eliminar el servicio "${servicio.nombre}"?`)) return;
    try {
      await deleteServicio(id);
      mostrarToast('Servicio eliminado');
      if (selectedServiceId === id) setSelectedServiceId(null);
      await cargarServicios();
    } catch (err) {
      setError(err.message || 'Error al eliminar el servicio');
    }
  };

  // --- Lógica de Modal Compatibilidad de Refacciones ---
  const abrirCompatModal = async (refaccion) => {
    setCompatModal(refaccion);
    setCompatForm({ idMarcas: '', idModelos: '', cantidad: 1 });
    setModelosModal([]);
    try {
      setCompatLoading(true);
      const data = await fetchCompatibilidadProducto(refaccion.id);
      setCompatList(Array.isArray(data) ? data : []);
    } catch {
      setCompatList([]);
    } finally {
      setCompatLoading(false);
    }
  };

  const handleCompatMarcaChange = async (idMarcas) => {
    setCompatForm((prev) => ({ ...prev, idMarcas, idModelos: '' }));
    if (idMarcas) {
      try {
        const mods = await fetchModelosByMarca(idMarcas);
        setModelosModal(Array.isArray(mods) ? mods : []);
      } catch {
        setModelosModal([]);
      }
    } else {
      setModelosModal([]);
    }
  };

  const handleAddCompat = async () => {
    if (!compatModal || !compatForm.idMarcas || !compatForm.idModelos) return;
    try {
      await addCompatibilidad(compatModal.id, {
        idMarcas: Number(compatForm.idMarcas),
        idModelos: Number(compatForm.idModelos),
        cantidad: Number(compatForm.cantidad || 1),
      });
      const updated = await fetchCompatibilidadProducto(compatModal.id);
      setCompatList(Array.isArray(updated) ? updated : []);
      setCompatForm({ idMarcas: '', idModelos: '', cantidad: 1 });
      setModelosModal([]);
    } catch (err) {
      setError(err.message || 'Error al agregar compatibilidad');
    }
  };

  const handleDeleteCompat = async (idCompat) => {
    try {
      await deleteCompatibilidad(idCompat);
      setCompatList((prev) => prev.filter((c) => c.id !== idCompat));
    } catch (err) {
      setError(err.message || 'Error al eliminar compatibilidad');
    }
  };

  return (
    <AdminLayout activeTab="servicios">
      <div className="space-y-5">
        {/* Encabezado */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#101C3D] tracking-tight">
              Gestión de servicios
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Administra los servicios y define un precio para cada vehículo compatible.
            </p>
          </div>
          <button
            type="button"
            onClick={abrirNuevoModal}
            className="inline-flex items-center gap-2 bg-[#1D64F2] hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-sm transition-colors cursor-pointer self-start sm:self-auto"
          >
            <span>+</span>
            <span>Nuevo servicio</span>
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

        {/* Contenido Maestro-Detalle */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-sm text-slate-400">
            Cargando servicios...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-start">
            {/* Columna izquierda: Lista de servicios */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
              <div className="mb-3.5">
                <h2 className="text-sm font-bold text-[#101C3D]">Servicios</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Selecciona un servicio para editar sus precios.
                </p>
              </div>

              {/* Buscador interno */}
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 bg-white mb-3.5">
                <svg
                  className="w-3.5 h-3.5 text-slate-400 shrink-0"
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
                  placeholder="Buscar servicio..."
                  className="w-full text-xs text-slate-700 placeholder-slate-400 outline-none bg-transparent"
                />
              </div>

              {serviciosFiltrados.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No se encontraron servicios.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-0.5">
                  {serviciosFiltrados.map((serv) => {
                    const sId = serv.id ?? serv.idServicios;
                    const isSelected = (activeService?.id ?? activeService?.idServicios) === sId;
                    const assocCount = (preciosPorServicio[String(sId)] || []).length;
                    return (
                      <button
                        key={sId}
                        type="button"
                        onClick={() => {
                          setSelectedServiceId(sId);
                          setEditingAssocId(null);
                          setAssocForm({ vehiculoKey: '', anio: '', precio: '' });
                        }}
                        className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#F0F5FF] border-[#BFDBFE]'
                            : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="text-sm font-bold text-[#101C3D] truncate">
                          {serv.nombre}
                        </div>
                        <div className="text-xs text-slate-500 mt-1 truncate">
                          {serv.categoria || 'General'} ·{' '}
                          {assocCount > 0
                            ? `${assocCount} ${
                                assocCount === 1 ? 'vehículo asociado' : 'vehículos asociados'
                              }`
                            : 'Consultar vehículos'}
                        </div>
                        {isSelected && (
                          <div className="text-xs font-semibold text-[#1D64F2] mt-2">
                            Editar precios ›
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Columna derecha: Detalle y precios por vehículo */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs min-h-[500px] flex flex-col justify-between">
              {!activeService ? (
                <div className="py-20 text-center">
                  <p className="text-sm font-semibold text-slate-600">Selecciona un servicio</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Aquí podrás configurar sus datos y precios por vehículo compatible.
                  </p>
                </div>
              ) : (
                <div>
                  {/* Cabecera del servicio */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-slate-100">
                    <div>
                      <h2 className="text-xl font-bold text-[#101C3D]">{activeService.nombre}</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Configura el servicio y sus precios por vehículo.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => abrirEdicion(activeService)}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        Editar servicio
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEliminarServicio(activeService)}
                        className="px-3 py-2 rounded-xl border border-red-100 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>

                  {/* Metadata de 3 columnas */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-5 border-b border-slate-100">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        CATEGORÍA
                      </div>
                      <div className="text-sm font-medium text-slate-800 mt-1">
                        {activeService.categoria || 'General'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        TIEMPO ESTIMADO
                      </div>
                      <div className="text-sm font-medium text-slate-800 mt-1">
                        {activeService.tiempoestimado ?? activeService.tiempoEstimado ?? 0} h
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        PRECIO
                      </div>
                      <div className="text-sm font-semibold text-[#1D64F2] mt-1">
                        {asociacionesActuales.length > 0
                          ? 'Según vehículo asociado'
                          : `$${Number(
                              activeService.costo ?? activeService.manoobra ?? 0
                            ).toLocaleString()} MXN`}
                      </div>
                    </div>
                  </div>

                  {/* Refacciones asociadas (si existen) */}
                  {Array.isArray(activeService.refacciones) &&
                    activeService.refacciones.length > 0 && (
                      <div className="py-4 border-b border-slate-100">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                          REFACCIONES BASE INCLUIDAS
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {activeService.refacciones.map((ref) => (
                            <button
                              key={ref.id}
                              type="button"
                              onClick={() => abrirCompatModal(ref)}
                              title="Gestionar compatibilidad de refacción"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 hover:border-[#1D64F2] hover:text-[#1D64F2] transition-colors cursor-pointer"
                            >
                              <span className="font-medium">{ref.nombre}</span>
                              <span className="text-slate-400">x{ref.cantidad}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                  {/* Sección: Vehículos y precios */}
                  <div className="pt-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#101C3D]">Vehículos y precios</h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Asocia un modelo y establece el precio específico para este servicio.
                        </p>
                      </div>
                    </div>

                    {/* Formulario inline de asociación */}
                    <form
                      onSubmit={handleAsociarVehiculo}
                      className="mt-4 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-[1fr_110px_170px_auto] gap-3 items-end">
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                            MARCA Y MODELO
                          </label>
                          <select
                            value={assocForm.vehiculoKey}
                            onChange={(e) =>
                              setAssocForm((prev) => ({ ...prev, vehiculoKey: e.target.value }))
                            }
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                          >
                            <option value="">Seleccionar vehículo</option>
                            {vehiculosCatalogo.map((v) => (
                              <option key={v.key} value={v.key}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                            AÑO
                          </label>
                          <select
                            value={assocForm.anio}
                            onChange={(e) =>
                              setAssocForm((prev) => ({ ...prev, anio: e.target.value }))
                            }
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                          >
                            <option value="">Año</option>
                            {aniosOpciones.map((a) => (
                              <option key={a} value={a}>
                                {a}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                            PRECIO DEL SERVICIO (MXN)
                          </label>
                          <div className="flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#1D64F2]/20 focus-within:border-[#1D64F2]">
                            <span className="text-xs text-slate-400 mr-1.5">$</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={assocForm.precio}
                              onChange={(e) =>
                                setAssocForm((prev) => ({ ...prev, precio: e.target.value }))
                              }
                              placeholder="0.00"
                              className="w-full text-xs text-slate-700 outline-none bg-transparent"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          className="inline-flex items-center justify-center gap-1.5 bg-[#1D64F2] hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <span>{editingAssocId ? 'Actualizar' : '+ Asociar'}</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-2.5">
                        El precio se aplicará al vehículo y servicio seleccionados.
                      </p>
                    </form>

                    {/* Tabla de vehículos asociados */}
                    <div className="mt-5 overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            <th className="pb-2.5 pr-4">VEHÍCULO ASOCIADO</th>
                            <th className="pb-2.5 px-4">AÑO</th>
                            <th className="pb-2.5 px-4">PRECIO DEL SERVICIO</th>
                            <th className="pb-2.5 pl-4 text-right">ACCIÓN</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {asociacionesActuales.length === 0 ? (
                            <tr>
                              <td
                                colSpan={4}
                                className="py-8 text-center text-xs text-slate-400"
                              >
                                No hay vehículos asociados aún. Agrega uno arriba para definir su
                                precio específico.
                              </td>
                            </tr>
                          ) : (
                            asociacionesActuales.map((item) => (
                              <tr key={item.id} className="hover:bg-slate-50/50">
                                <td className="py-3.5 pr-4 text-sm font-bold text-[#101C3D]">
                                  {item.vehiculo}
                                </td>
                                <td className="py-3.5 px-4 text-xs text-slate-600">{item.anio}</td>
                                <td className="py-3.5 px-4 text-sm font-bold text-[#1D64F2]">
                                  ${Number(item.precio || 0).toLocaleString()} MXN
                                </td>
                                <td className="py-3.5 pl-4 text-right text-xs text-slate-500">
                                  <button
                                    type="button"
                                    onClick={() => handleEditarAsociacion(item)}
                                    className="hover:text-[#1D64F2] font-medium cursor-pointer"
                                  >
                                    Editar
                                  </button>
                                  <span className="mx-1.5 text-slate-300">·</span>
                                  <button
                                    type="button"
                                    onClick={() => handleQuitarAsociacion(item.id)}
                                    className="hover:text-red-600 font-medium cursor-pointer"
                                  >
                                    Quitar
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>

                      <div className="mt-3 text-[11px] text-slate-400">
                        {asociacionesActuales.length}{' '}
                        {asociacionesActuales.length === 1
                          ? 'vehículo asociado'
                          : 'vehículos asociados'}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Pie con botón Guardar cambios */}
              {activeService && (
                <div className="mt-6 pt-4 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={handleGuardarPrecios}
                    className="bg-[#1D64F2] hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                  >
                    Guardar cambios
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal de Compatibilidad de Refacciones */}
      {compatModal && (
        <div className="fixed inset-0 bg-black/45 z-[110] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-[#101C3D]">
                  Compatibilidad de refacción
                </h3>
                <p className="text-xs text-slate-500">{compatModal.nombre}</p>
              </div>
              <button
                type="button"
                onClick={() => setCompatModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              {compatLoading ? (
                <p className="text-xs text-slate-400 text-center py-4">Cargando...</p>
              ) : compatList.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">
                  Sin modelos compatibles registrados.
                </p>
              ) : (
                <div className="space-y-2">
                  {compatList.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
                    >
                      <span className="font-semibold text-[#101C3D]">
                        {c.marca} {c.modelo}{' '}
                        <span className="text-slate-400 font-normal">· Cant: {c.cantidad}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteCompat(c.id)}
                        className="text-red-500 hover:underline font-medium cursor-pointer"
                      >
                        Quitar
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-4 space-y-3">
                <div className="text-xs font-bold text-[#101C3D]">Agregar compatibilidad</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={compatForm.idMarcas}
                    onChange={(e) => handleCompatMarcaChange(e.target.value)}
                    className="px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none"
                  >
                    <option value="">-- Marca --</option>
                    {marcas.map((m) => {
                      const mId = m.idmarcas ?? m.idMarcas ?? m.id;
                      return (
                        <option key={mId} value={mId}>
                          {m.nombre}
                        </option>
                      );
                    })}
                  </select>
                  <select
                    value={compatForm.idModelos}
                    onChange={(e) =>
                      setCompatForm((prev) => ({ ...prev, idModelos: e.target.value }))
                    }
                    disabled={!compatForm.idMarcas || modelosModal.length === 0}
                    className="px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white disabled:bg-slate-100 outline-none"
                  >
                    <option value="">-- Modelo --</option>
                    {modelosModal.map((m) => {
                      const mId = m.idmodelo ?? m.idModelos ?? m.id;
                      return (
                        <option key={mId} value={mId}>
                          {m.nombre}
                        </option>
                      );
                    })}
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={compatForm.cantidad}
                    onChange={(e) =>
                      setCompatForm((prev) => ({ ...prev, cantidad: e.target.value }))
                    }
                    className="px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddCompat}
                  disabled={!compatForm.idMarcas || !compatForm.idModelos}
                  className="px-4 py-2 bg-[#1D64F2] text-white rounded-xl text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  Agregar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Nuevo / Editar Servicio */}
      {showModal && (
        <div className="fixed inset-0 bg-black/45 z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col my-8">
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 shrink-0">
              <h2 className="text-lg font-bold text-[#101C3D]">
                {editando ? 'Editar servicio' : 'Nuevo servicio'}
              </h2>
              <button
                type="button"
                onClick={cerrarModal}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto max-h-[70vh]">
              <form id="servicioForm" onSubmit={manejarEnvio} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre del servicio <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={nuevo.nombre}
                    onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
                    placeholder="Cambio de aceite y filtro"
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Categoría
                    </label>
                    <input
                      type="text"
                      value={nuevo.categoria}
                      onChange={(e) => setNuevo({ ...nuevo, categoria: e.target.value })}
                      placeholder="Mantenimiento, Frenos..."
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mano de obra (MXN)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={nuevo.manoObra}
                      onChange={(e) => setNuevo({ ...nuevo, manoObra: e.target.value })}
                      placeholder="450"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tiempo estimado (horas)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={nuevo.tiempoEstimado}
                      onChange={(e) => setNuevo({ ...nuevo, tiempoEstimado: e.target.value })}
                      placeholder="1.5"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                    />
                  </div>
                </div>

                <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-4">
                  <h3 className="text-xs font-bold text-[#101C3D] mb-3">
                    Refacciones asociadas (Opcional)
                  </h3>

                  {nuevo.refacciones.length > 0 && (
                    <div className="mb-3 space-y-2">
                      {nuevo.refacciones.map((r) => (
                        <div
                          key={r.id}
                          className="flex justify-between items-center bg-white px-3 py-2 border border-slate-200 rounded-lg text-xs"
                        >
                          <div className="flex-1 truncate font-medium text-slate-800">
                            {r.nombre}
                          </div>
                          <div className="w-12 text-center text-slate-500">x{r.cantidad}</div>
                          <div className="w-24 text-right font-semibold text-[#101C3D]">
                            ${(Number(r.precio_unitario) * r.cantidad).toLocaleString()}
                          </div>
                          <button
                            type="button"
                            onClick={() => eliminarRefaccion(r.id)}
                            className="ml-2 text-red-500 hover:bg-red-50 px-1.5 py-0.5 rounded cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                      <div className="text-right text-xs font-bold text-slate-700">
                        Total refacciones: ${totalRefacciones.toLocaleString()} MXN
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={refaccionSeleccionada}
                      onChange={(e) => setRefaccionSeleccionada(e.target.value)}
                      className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none"
                    >
                      <option value="">-- Seleccionar refacción --</option>
                      {productos.map((p) => {
                        const pId = p.idproductos || p.idProductos;
                        return (
                          <option key={pId} value={pId}>
                            {p.nombre} (${p.precio_unitario})
                          </option>
                        );
                      })}
                    </select>
                    <input
                      type="number"
                      min="1"
                      value={cantidadRefaccion}
                      onChange={(e) => setCantidadRefaccion(Number(e.target.value))}
                      className="w-full sm:w-20 px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={agregarRefaccion}
                      className="px-4 py-2 bg-[#101C3D] text-white rounded-xl hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                    >
                      Añadir
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Descripción (opcional)
                  </label>
                  <textarea
                    rows="3"
                    value={nuevo.descripcion}
                    onChange={(e) => setNuevo({ ...nuevo, descripcion: e.target.value })}
                    placeholder="Breve descripción del servicio..."
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none resize-none"
                  />
                </div>
              </form>
            </div>

            <div className="px-6 py-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white">
              <div className="flex items-center gap-2 bg-[#F0F5FF] px-3.5 py-2 rounded-xl border border-[#BFDBFE]">
                <span className="text-xs font-semibold text-slate-600">Costo base</span>
                <span className="text-sm font-bold text-[#1D64F2]">
                  ${costoTotalCalculado.toLocaleString()} MXN
                </span>
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={cerrarModal}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form="servicioForm"
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#1D64F2] hover:bg-blue-700 rounded-xl cursor-pointer"
                >
                  {editando ? 'Guardar cambios' : 'Agregar servicio'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
