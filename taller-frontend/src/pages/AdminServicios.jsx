import { useState, useEffect, useMemo } from 'react';
import AdminLayout from '../layouts/AdminLayout';
import {
  fetchServicios,
  createServicio,
  updateServicio,
  deleteServicio,
  addServicioVehiculo,
  updateServicioVehiculo,
  deleteServicioVehiculo,
  fetchProductos,
  fetchMarcas,
  fetchModelosByMarca,
  fetchAnios,
  fetchMotores,
  fetchCompatibilidadProducto,
  addCompatibilidad,
  deleteCompatibilidad,
} from '../utils/api';

export default function AdminServicios() {
  const [servicios, setServicios] = useState([]);
  const [productos, setProductos] = useState([]);
  const [marcas, setMarcas] = useState([]);
  const [anios, setAnios] = useState([]);
  const [motores, setMotores] = useState([]);
  const [modelosAssoc, setModelosAssoc] = useState([]);

  const [loading, setLoading] = useState(true);
  const [savingAssoc, setSavingAssoc] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [busqueda, setBusqueda] = useState('');

  const [selectedServiceId, setSelectedServiceId] = useState(null);

  // Formulario de asociación Vehículo (Marca + Modelo + Año + Motor + Tiempo) + Refacciones
  const [assocForm, setAssocForm] = useState({
    idMarcas: '',
    idModelos: '',
    idAnio: '',
    idMotores: '',
    tiempo: '1',
  });
  const [assocRefacciones, setAssocRefacciones] = useState([]);
  const [assocProdId, setAssocProdId] = useState('');
  const [assocProdSearch, setAssocProdSearch] = useState('');
  const [showAssocDropdown, setShowAssocDropdown] = useState(false);
  const [assocProdCant, setAssocProdCant] = useState(1);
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
  const [modalProdSearch, setModalProdSearch] = useState('');
  const [showModalProdDropdown, setShowModalProdDropdown] = useState(false);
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
      const [prods, marcs, anis, mots] = await Promise.all([
        fetchProductos().catch(() => []),
        fetchMarcas().catch(() => []),
        fetchAnios().catch(() => []),
        fetchMotores().catch(() => []),
      ]);
      setProductos(Array.isArray(prods) ? prods : []);
      const marcasArr = Array.isArray(marcs) ? marcs : [];
      setMarcas(marcasArr);
      setAnios(Array.isArray(anis) ? anis : []);
      setMotores(Array.isArray(mots) ? mots : []);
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

  const activeServiceId = activeService ? activeService.id ?? activeService.idServicios : null;
  const manoObraBase = Number(activeService?.manoobra ?? activeService?.manoObra ?? 0);
  const asociacionesActuales = useMemo(() => {
    return Array.isArray(activeService?.vehiculos) ? activeService.vehiculos : [];
  }, [activeService]);

  const subtotalAssocRefacciones = useMemo(
    () =>
      assocRefacciones.reduce(
        (acc, r) => acc + Number(r.precio_unitario || 0) * Number(r.cantidad || 1),
        0
      ),
    [assocRefacciones]
  );

  const tiempoAssoc = Math.max(0.1, Number(assocForm.tiempo || 1));
  const manoObraTotalAssoc = Number((manoObraBase * tiempoAssoc).toFixed(2));
  const precioCalculadoAssoc = Number((manoObraTotalAssoc + subtotalAssocRefacciones).toFixed(2));

  // Resultados filtrados para el buscador de refacciones del vehículo (máx 25)
  const assocProdMatches = useMemo(() => {
    const q = assocProdSearch.trim().toLowerCase();
    if (!q) return productos.slice(0, 20);
    return productos
      .filter(
        (p) =>
          (p.nombre || '').toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.marca || '').toLowerCase().includes(q)
      )
      .slice(0, 25);
  }, [productos, assocProdSearch]);

  // Resultados filtrados para el buscador de refacciones del modal de servicio (máx 25)
  const modalProdMatches = useMemo(() => {
    const q = modalProdSearch.trim().toLowerCase();
    if (!q) return productos.slice(0, 20);
    return productos
      .filter(
        (p) =>
          (p.nombre || '').toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.marca || '').toLowerCase().includes(q)
      )
      .slice(0, 25);
  }, [productos, modalProdSearch]);

  const resetAssocForm = () => {
    setAssocForm({ idMarcas: '', idModelos: '', idAnio: '', idMotores: '', tiempo: '1' });
    setModelosAssoc([]);
    setAssocRefacciones([]);
    setAssocProdId('');
    setAssocProdSearch('');
    setShowAssocDropdown(false);
    setAssocProdCant(1);
    setEditingAssocId(null);
  };

  const handleAssocMarcaChange = async (idMarcas) => {
    setAssocForm((prev) => ({ ...prev, idMarcas, idModelos: '' }));
    if (idMarcas) {
      try {
        const mods = await fetchModelosByMarca(idMarcas);
        setModelosAssoc(Array.isArray(mods) ? mods : []);
      } catch {
        setModelosAssoc([]);
      }
    } else {
      setModelosAssoc([]);
    }
  };

  // Añadir refacción al vehículo que se está asociando
  const handleAddAssocRefaccion = () => {
    if (!assocProdId || assocProdCant < 1) return;
    const prod = productos.find(
      (p) => String(p.idproductos ?? p.idProductos) === String(assocProdId)
    );
    if (!prod) return;
    const prodId = Number(prod.idproductos ?? prod.idProductos);
    const precioUnit = Number(prod.precio_venta || prod.precio_unitario || 0);

    setAssocRefacciones((prev) => {
      const exists = prev.find((r) => Number(r.id) === prodId);
      if (exists) {
        return prev.map((r) =>
          Number(r.id) === prodId
            ? { ...r, cantidad: Number(r.cantidad) + Number(assocProdCant) }
            : r
        );
      }
      return [
        ...prev,
        {
          id: prodId,
          nombre: prod.nombre,
          precio_unitario: precioUnit,
          cantidad: Number(assocProdCant),
        },
      ];
    });
    setAssocProdId('');
    setAssocProdSearch('');
    setShowAssocDropdown(false);
    setAssocProdCant(1);
  };

  const handleRemoveAssocRefaccion = (id) => {
    setAssocRefacciones((prev) => prev.filter((r) => Number(r.id) !== Number(id)));
  };

  // Guardar asociación Vehículo + Refacciones en Supabase
  const handleAsociarVehiculo = async (e) => {
    e.preventDefault();
    if (!activeServiceId) return;
    if (!assocForm.idMarcas || !assocForm.idModelos) {
      setError('Selecciona marca y modelo para asociar.');
      return;
    }
    if (!assocForm.idMotores) {
      setError('Debes seleccionar un motor específico.');
      return;
    }

    try {
      setSavingAssoc(true);
      setError('');
      const payload = {
        idMarcas: Number(assocForm.idMarcas),
        idModelos: Number(assocForm.idModelos),
        idAnio: assocForm.idAnio ? Number(assocForm.idAnio) : null,
        idMotores: Number(assocForm.idMotores),
        tiempo: Math.max(0.1, Number(assocForm.tiempo || 1)),
        refacciones: assocRefacciones.map((r) => ({ id: r.id, cantidad: r.cantidad })),
      };

      if (editingAssocId) {
        await updateServicioVehiculo(activeServiceId, editingAssocId, payload);
        mostrarToast('Vehículo y refacciones actualizados correctamente');
      } else {
        await addServicioVehiculo(activeServiceId, payload);
        mostrarToast('Vehículo asociado con precio calculado automáticamente');
      }

      resetAssocForm();
      await cargarServicios();
    } catch (err) {
      setError(err.message || 'No se pudo guardar la asociación del vehículo');
    } finally {
      setSavingAssoc(false);
    }
  };

  const handleEditarAsociacion = async (item) => {
    setEditingAssocId(item.id);
    const idMarca = item.idMarcas ? String(item.idMarcas) : '';
    if (idMarca) {
      try {
        const mods = await fetchModelosByMarca(idMarca);
        setModelosAssoc(Array.isArray(mods) ? mods : []);
      } catch {
        setModelosAssoc([]);
      }
    } else {
      setModelosAssoc([]);
    }
    setAssocForm({
      idMarcas: idMarca,
      idModelos: item.idModelos ? String(item.idModelos) : '',
      idAnio: item.idAnio ? String(item.idAnio) : '',
      idMotores: item.idMotores ? String(item.idMotores) : '',
      tiempo: String(item.tiempo ?? 1),
    });
    setAssocRefacciones(
      Array.isArray(item.refacciones)
        ? item.refacciones.map((r) => ({
            id: Number(r.id),
            nombre: r.nombre,
            precio_unitario: Number(r.precio_unitario || 0),
            cantidad: Number(r.cantidad || 1),
          }))
        : []
    );
  };

  const handleQuitarAsociacion = async (assocId) => {
    if (!activeServiceId) return;
    try {
      await deleteServicioVehiculo(activeServiceId, assocId);
      if (editingAssocId === assocId) resetAssocForm();
      mostrarToast('Vehículo desasociado del servicio');
      await cargarServicios();
    } catch (err) {
      setError(err.message || 'Error al quitar el vehículo asociado');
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
    setModalProdSearch('');
    setShowModalProdDropdown(false);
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
    setModalProdSearch('');
    setShowModalProdDropdown(false);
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
            precio_unitario: Number(prod.precio_venta || prod.precio_unitario || 0),
            cantidad: Number(cantidadRefaccion),
          },
        ],
      }));
    }
    setRefaccionSeleccionada('');
    setModalProdSearch('');
    setShowModalProdDropdown(false);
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
              Administra los servicios, sus refacciones por vehículo y el cálculo automático con mano de obra.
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
                  Selecciona un servicio para editar sus precios por vehículo.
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
                    const assocCount = Array.isArray(serv.vehiculos) ? serv.vehiculos.length : 0;
                    return (
                      <button
                        key={sId}
                        type="button"
                        onClick={() => {
                          setSelectedServiceId(sId);
                          resetAssocForm();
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
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs min-h-[500px]">
              {!activeService ? (
                <div className="py-20 text-center">
                  <p className="text-sm font-semibold text-slate-600">Selecciona un servicio</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Aquí podrás configurar sus refacciones y precios por vehículo compatible.
                  </p>
                </div>
              ) : (
                <div>
                  {/* Cabecera del servicio */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-slate-100">
                    <div>
                      <h2 className="text-xl font-bold text-[#101C3D]">{activeService.nombre}</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Configura las refacciones por vehículo; el precio total suma automáticamente la mano de obra base.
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

                  {/* Metadata de 4 columnas */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-b border-slate-100">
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
                        MANO DE OBRA BASE
                      </div>
                      <div className="text-sm font-bold text-[#101C3D] mt-1">
                        ${manoObraBase.toLocaleString()} MXN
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
                              activeService.costo ?? manoObraBase
                            ).toLocaleString()} MXN`}
                      </div>
                    </div>
                  </div>

                  {/* Refacciones base (si existen) */}
                  {Array.isArray(activeService.refacciones) &&
                    activeService.refacciones.length > 0 && (
                      <div className="py-4 border-b border-slate-100">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                          REFACCIONES GENERALES DEL SERVICIO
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
                    <div>
                      <h3 className="text-sm font-bold text-[#101C3D]">Vehículos y precios</h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Selecciona marca, modelo, año y motor, agrega sus refacciones y el precio se calculará sumando la mano de obra base.
                      </p>
                    </div>

                    {/* Formulario inline de asociación */}
                    <form
                      onSubmit={handleAsociarVehiculo}
                      className="mt-4 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-4"
                    >
                      {/* Fila 1: Marca, Modelo, Año, Motor y Tiempo */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                            MARCA *
                          </label>
                          <select
                            required
                            value={assocForm.idMarcas}
                            onChange={(e) => handleAssocMarcaChange(e.target.value)}
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                          >
                            <option value="">Seleccionar marca</option>
                            {marcas.map((m) => {
                              const id = m.idmarcas ?? m.idMarcas ?? m.id;
                              return (
                                <option key={id} value={id}>
                                  {m.nombre}
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                            MODELO *
                          </label>
                          <select
                            required
                            disabled={!assocForm.idMarcas}
                            value={assocForm.idModelos}
                            onChange={(e) =>
                              setAssocForm((prev) => ({ ...prev, idModelos: e.target.value }))
                            }
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white disabled:bg-slate-100 text-xs text-slate-700 focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                          >
                            <option value="">
                              {assocForm.idMarcas ? 'Seleccionar modelo' : 'Elige marca primero'}
                            </option>
                            {modelosAssoc.map((mod) => {
                              const id = mod.idmodelo ?? mod.idModelos ?? mod.idmodelos ?? mod.id;
                              return (
                                <option key={id} value={id}>
                                  {mod.nombre}
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                            AÑO
                          </label>
                          <select
                            value={assocForm.idAnio}
                            onChange={(e) =>
                              setAssocForm((prev) => ({ ...prev, idAnio: e.target.value }))
                            }
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                          >
                            <option value="">Todos los años</option>
                            {anios.map((a) => {
                              const id = a.idanio ?? a.idAnio ?? a.id;
                              return (
                                <option key={id} value={id}>
                                  {a.anio ?? a['año'] ?? a.nombre}
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                            MOTOR *
                          </label>
                          <select
                            required
                            value={assocForm.idMotores}
                            onChange={(e) =>
                              setAssocForm((prev) => ({ ...prev, idMotores: e.target.value }))
                            }
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                          >
                            <option value="">Seleccionar motor</option>
                            {motores.map((m) => {
                              const id = m.idmotores ?? m.idMotores ?? m.id;
                              return (
                                <option key={id} value={id}>
                                  {m.tipo_motor ?? m.nombre}
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                            TIEMPO (FACTOR MO) *
                          </label>
                          <input
                            type="number"
                            required
                            step="0.1"
                            min="0.1"
                            value={assocForm.tiempo}
                            onChange={(e) =>
                              setAssocForm((prev) => ({ ...prev, tiempo: e.target.value }))
                            }
                            placeholder="Ej. 1.3"
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#101C3D] focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                          />
                        </div>
                      </div>

                      {/* Fila 2: Refacciones específicas para este vehículo */}
                      <div className="pt-3 border-t border-slate-200/70">
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                          REFACCIONES PARA ESTE VEHÍCULO
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <div className="relative flex-1">
                            <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white focus-within:ring-2 focus-within:ring-[#1D64F2]/20 focus-within:border-[#1D64F2]">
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
                                value={assocProdSearch}
                                onFocus={() => setShowAssocDropdown(true)}
                                onBlur={() => setTimeout(() => setShowAssocDropdown(false), 180)}
                                onChange={(e) => {
                                  setAssocProdSearch(e.target.value);
                                  setAssocProdId('');
                                  setShowAssocDropdown(true);
                                }}
                                placeholder="Buscar pieza por nombre, SKU o marca..."
                                className="w-full text-xs text-slate-700 placeholder-slate-400 outline-none bg-transparent"
                              />
                              {assocProdSearch && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAssocProdSearch('');
                                    setAssocProdId('');
                                  }}
                                  className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                                >
                                  ✕
                                </button>
                              )}
                            </div>

                            {showAssocDropdown && (
                              <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto z-30 divide-y divide-slate-100">
                                {assocProdMatches.length === 0 ? (
                                  <div className="px-3.5 py-3 text-xs text-slate-400 text-center">
                                    No se encontraron piezas con &quot;{assocProdSearch}&quot;
                                  </div>
                                ) : (
                                  assocProdMatches.map((p) => {
                                    const pId = p.idproductos ?? p.idProductos;
                                    const pPrice = Number(p.precio_venta || p.precio_unitario || 0);
                                    return (
                                      <button
                                        key={pId}
                                        type="button"
                                        onMouseDown={(e) => e.preventDefault()}
                                        onClick={() => {
                                          setAssocProdId(String(pId));
                                          setAssocProdSearch(
                                            `${p.nombre} ($${pPrice.toLocaleString()} MXN)`
                                          );
                                          setShowAssocDropdown(false);
                                        }}
                                        className="w-full text-left px-3.5 py-2.5 hover:bg-[#F0F5FF] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                                      >
                                        <div className="min-w-0">
                                          <div className="text-xs font-semibold text-[#101C3D] truncate">
                                            {p.nombre}
                                          </div>
                                          <div className="text-[10px] text-slate-400 truncate">
                                            {p.sku ? `SKU: ${p.sku}` : 'Sin SKU'}
                                            {p.marca ? ` · ${p.marca}` : ''}
                                            {p.categoria ? ` · ${p.categoria}` : ''}
                                          </div>
                                        </div>
                                        <span className="text-xs font-bold text-[#1D64F2] shrink-0">
                                          ${pPrice.toLocaleString()}
                                        </span>
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            )}
                          </div>
                          <input
                            type="number"
                            min="1"
                            value={assocProdCant}
                            onChange={(e) => setAssocProdCant(Math.max(1, Number(e.target.value)))}
                            className="w-full sm:w-20 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 outline-none text-center"
                            title="Cantidad"
                          />
                          <button
                            type="button"
                            onClick={handleAddAssocRefaccion}
                            disabled={!assocProdId}
                            className="px-4 py-2 rounded-xl bg-[#101C3D] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            + Añadir refacción
                          </button>
                        </div>

                        {/* Lista de refacciones agregadas al vehículo */}
                        {assocRefacciones.length > 0 && (
                          <div className="mt-3 space-y-1.5">
                            {assocRefacciones.map((r) => (
                              <div
                                key={r.id}
                                className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200/80 text-xs"
                              >
                                <span className="font-medium text-[#101C3D] truncate flex-1">
                                  {r.nombre}
                                </span>
                                <span className="text-slate-500 px-2">
                                  x{r.cantidad} (${Number(r.precio_unitario).toLocaleString()} c/u)
                                </span>
                                <span className="font-semibold text-[#101C3D] w-20 text-right">
                                  ${(Number(r.precio_unitario) * Number(r.cantidad)).toLocaleString()}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAssocRefaccion(r.id)}
                                  className="ml-2 text-red-500 hover:bg-red-50 px-1.5 py-0.5 rounded cursor-pointer"
                                >
                                  ✕
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Fila 3: Desglose automático + Botón Asociar */}
                      <div className="pt-3 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <span className="text-slate-500">
                            Mano de obra:{' '}
                            <strong className="text-[#101C3D]">
                              ${manoObraBase.toLocaleString()} × {tiempoAssoc} = $
                              {manoObraTotalAssoc.toLocaleString()}
                            </strong>
                          </span>
                          <span className="text-slate-300">+</span>
                          <span className="text-slate-500">
                            Refacciones:{' '}
                            <strong className="text-[#101C3D]">
                              ${subtotalAssocRefacciones.toLocaleString()}
                            </strong>
                          </span>
                          <span className="text-slate-300">=</span>
                          <span className="px-2.5 py-1 rounded-lg bg-[#F0F5FF] border border-[#BFDBFE] font-bold text-[#1D64F2]">
                            Total: ${precioCalculadoAssoc.toLocaleString()} MXN
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {editingAssocId && (
                            <button
                              type="button"
                              onClick={resetAssocForm}
                              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                            >
                              Cancelar
                            </button>
                          )}
                          <button
                            type="submit"
                            disabled={
                              savingAssoc ||
                              !assocForm.idMarcas ||
                              !assocForm.idModelos ||
                              !assocForm.idMotores
                            }
                            className="inline-flex items-center justify-center gap-1.5 bg-[#1D64F2] hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            <span>
                              {savingAssoc
                                ? 'Guardando...'
                                : editingAssocId
                                ? 'Guardar cambios'
                                : '+ Asociar vehículo'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </form>

                    {/* Tabla de vehículos asociados */}
                    <div className="mt-5 overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            <th className="pb-2.5 pr-4">VEHÍCULO ASOCIADO</th>
                            <th className="pb-2.5 px-4">AÑO / MOTOR</th>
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
                                No hay vehículos asociados aún. Selecciona uno arriba y agrega sus refacciones para calcular su precio.
                              </td>
                            </tr>
                          ) : (
                            asociacionesActuales.map((item) => (
                              <tr key={item.id} className="hover:bg-slate-50/50 align-top">
                                <td className="py-3.5 pr-4">
                                  <div className="text-sm font-bold text-[#101C3D]">
                                    {item.marca} {item.modelo}
                                  </div>
                                  {Array.isArray(item.refacciones) &&
                                  item.refacciones.length > 0 ? (
                                    <div className="flex flex-wrap gap-1 mt-1.5">
                                      {item.refacciones.map((r) => (
                                        <span
                                          key={r.id}
                                          className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-[11px] text-slate-600"
                                        >
                                          {r.nombre} x{r.cantidad}
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <div className="text-[11px] text-slate-400 mt-0.5">
                                      Solo mano de obra base
                                    </div>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                                  <div>{item.anio || 'Todos los años'}</div>
                                  <div className="text-[11px] text-slate-400 mt-0.5">
                                    {item.motor || 'Cualquier motor'}
                                  </div>
                                </td>
                                <td className="py-3.5 px-4 whitespace-nowrap">
                                  <div className="text-sm font-bold text-[#1D64F2]">
                                    ${Number(item.precioTotal || 0).toLocaleString()} MXN
                                  </div>
                                  <div className="text-[11px] text-slate-400 mt-0.5">
                                    MO ${Number(item.manoObra || 0).toLocaleString()} ×{' '}
                                    {Number(item.tiempo ?? 1)} = $
                                    {Number(
                                      item.manoObraTotal ??
                                        Number(item.manoObra || 0) * Number(item.tiempo ?? 1)
                                    ).toLocaleString()}{' '}
                                    + Ref ${Number(item.subtotalRefacciones || 0).toLocaleString()}
                                  </div>
                                </td>
                                <td className="py-3.5 pl-4 text-right text-xs text-slate-500 whitespace-nowrap">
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
                        {c.marca_nombre || c.marca} {c.modelo_nombre || c.modelo}{' '}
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
                      const mId = m.idmodelo ?? m.idModelos ?? m.idmodelos ?? m.id;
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
                    Refacciones generales (Opcional)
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
                    <div className="relative flex-1">
                      <input
                        type="text"
                        value={modalProdSearch}
                        onFocus={() => setShowModalProdDropdown(true)}
                        onBlur={() => setTimeout(() => setShowModalProdDropdown(false), 180)}
                        onChange={(e) => {
                          setModalProdSearch(e.target.value);
                          setRefaccionSeleccionada('');
                          setShowModalProdDropdown(true);
                        }}
                        placeholder="Buscar pieza por nombre, SKU o marca..."
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2]"
                      />
                      {showModalProdDropdown && (
                        <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto z-30 divide-y divide-slate-100">
                          {modalProdMatches.length === 0 ? (
                            <div className="px-3 py-2.5 text-xs text-slate-400 text-center">
                              Sin resultados
                            </div>
                          ) : (
                            modalProdMatches.map((p) => {
                              const pId = p.idproductos || p.idProductos;
                              const pPrice = Number(p.precio_venta || p.precio_unitario || 0);
                              return (
                                <button
                                  key={pId}
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => {
                                    setRefaccionSeleccionada(String(pId));
                                    setModalProdSearch(`${p.nombre} ($${pPrice.toLocaleString()})`);
                                    setShowModalProdDropdown(false);
                                  }}
                                  className="w-full text-left px-3 py-2 hover:bg-[#F0F5FF] flex items-center justify-between gap-2 text-xs cursor-pointer"
                                >
                                  <span className="truncate font-medium text-[#101C3D]">
                                    {p.nombre}
                                  </span>
                                  <span className="font-bold text-[#1D64F2] shrink-0">
                                    ${pPrice.toLocaleString()}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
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
                      disabled={!refaccionSeleccionada}
                      className="px-4 py-2 bg-[#101C3D] text-white rounded-xl hover:bg-slate-800 disabled:opacity-40 text-xs font-semibold cursor-pointer"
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
