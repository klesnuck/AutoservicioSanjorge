import { useState, useEffect, useMemo, useContext } from 'react';
import AdminLayout from '../layouts/AdminLayout';
import { AuthContext } from '../context/AuthContext';
import {
  fetchVehiculos,
  createVehiculo,
  updateVehiculo,
  deleteVehiculo,
  fetchMarcas,
  fetchModelosByMarca,
  fetchAnios,
  fetchMotores,
  fetchUsers,
  fetchMantenimientos,
  fetchCitas,
} from '../utils/api';

const formatFecha = (raw) => {
  if (!raw) return 'Sin fecha';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const getStatusBadgeStyle = (estado) => {
  const s = (estado || '').toLowerCase();
  if (s.includes('complet') || s.includes('confirm')) return 'text-emerald-600';
  if (s.includes('proceso') || s.includes('progreso')) return 'text-[#1D64F2]';
  if (s.includes('cancel')) return 'text-red-500';
  return 'text-amber-600';
};

export default function Vehiculos() {
  const { saveUser } = useContext(AuthContext) || {};

  const [vehiculos, setVehiculos] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [mantenimientos, setMantenimientos] = useState([]);
  const [citas, setCitas] = useState([]);
  const [marcas, setMarcas] = useState([]);
  const [modelos, setModelos] = useState([]);
  const [anios, setAnios] = useState([]);
  const [motores, setMotores] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [busqueda, setBusqueda] = useState('');

  const [selectedClientId, setSelectedClientId] = useState(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState(null);

  // Modal de Vehículo
  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [editVehicleId, setEditVehicleId] = useState(null);
  const [savingVehicle, setSavingVehicle] = useState(false);
  const [vehicleForm, setVehicleForm] = useState({
    idusuarios: '',
    idmarcas: '',
    idmodelos: '',
    idanio: '',
    idmotores: '',
    placa: '',
    vin: '',
    color: '',
    kilometraje: '',
  });

  // Modal de Cliente
  const [showClientModal, setShowClientModal] = useState(false);
  const [editClientId, setEditClientId] = useState(null);
  const [savingClient, setSavingClient] = useState(false);
  const [clientError, setClientError] = useState('');
  const [clientForm, setClientForm] = useState({
    name: '',
    lastname: '',
    email: '',
    phone: '',
    password: '',
  });

  const mostrarToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      setError('');
      const [vehData, usrData, marData, aniData, motData, mantData, citData] = await Promise.all([
        fetchVehiculos().catch(() => []),
        fetchUsers().catch(() => []),
        fetchMarcas().catch(() => []),
        fetchAnios().catch(() => []),
        fetchMotores().catch(() => []),
        fetchMantenimientos().catch(() => []),
        fetchCitas().catch(() => []),
      ]);
      setVehiculos(Array.isArray(vehData) ? vehData : []);
      setUsuarios(Array.isArray(usrData) ? usrData : []);
      setMarcas(Array.isArray(marData) ? marData : []);
      setAnios(Array.isArray(aniData) ? aniData : []);
      setMotores(Array.isArray(motData) ? motData : []);
      setMantenimientos(Array.isArray(mantData) ? mantData : []);
      setCitas(Array.isArray(citData) ? citData : []);
    } catch (err) {
      setError(err.message || 'Error al cargar los clientes y vehículos');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Construir lista de clientes con sus vehículos asociados
  const clientes = useMemo(() => {
    const vehiclesByUser = new Map();
    vehiculos.forEach((v) => {
      const uid = Number(v.idusuarios ?? v.idUsuarios);
      if (!Number.isNaN(uid) && uid > 0) {
        if (!vehiclesByUser.has(uid)) vehiclesByUser.set(uid, []);
        vehiclesByUser.get(uid).push(v);
      }
    });

    const list = usuarios
      .filter((u) => {
        const isCliente = (u.role || '').toLowerCase() === 'cliente';
        const hasVehicles = vehiclesByUser.has(Number(u.id));
        return isCliente || hasVehicles;
      })
      .map((u) => {
        const uid = Number(u.id);
        const fullName = `${u.name || ''} ${u.lastname || ''}`.trim() || u.email || 'Cliente sin nombre';
        return {
          ...u,
          id: uid,
          fullName,
          vehiculos: vehiclesByUser.get(uid) || [],
        };
      });

    // Ordenar: primero los que tienen vehículos, luego alfabéticamente
    return list.sort((a, b) => {
      if (b.vehiculos.length !== a.vehiculos.length) return b.vehiculos.length - a.vehiculos.length;
      return a.fullName.localeCompare(b.fullName, 'es');
    });
  }, [usuarios, vehiculos]);

  const clientesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return clientes;
    return clientes.filter((c) => {
      const matchClient =
        c.fullName.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q);
      const matchVehicle = c.vehiculos.some((v) =>
        `${v.marca || ''} ${v.modelo || ''} ${v.placa || ''} ${v.vin || ''} ${v.anio || v['año'] || ''}`
          .toLowerCase()
          .includes(q)
      );
      return matchClient || matchVehicle;
    });
  }, [clientes, busqueda]);

  // Cliente actualmente seleccionado
  const activeClient = useMemo(() => {
    if (clientesFiltrados.length === 0) return null;
    return clientesFiltrados.find((c) => c.id === selectedClientId) || clientesFiltrados[0];
  }, [clientesFiltrados, selectedClientId]);

  // Vehículo actualmente seleccionado del cliente activo
  const activeVehicle = useMemo(() => {
    if (!activeClient || activeClient.vehiculos.length === 0) return null;
    return (
      activeClient.vehiculos.find((v) => (v.id ?? v.idVehiculos) === selectedVehicleId) ||
      activeClient.vehiculos[0]
    );
  }, [activeClient, selectedVehicleId]);

  // Historial de servicios (mantenimientos + citas) del vehículo seleccionado
  const historialServicios = useMemo(() => {
    if (!activeClient || !activeVehicle) return [];
    const vId = Number(activeVehicle.id ?? activeVehicle.idVehiculos);
    const vMarca = (activeVehicle.marca || '').toLowerCase().trim();
    const vModelo = (activeVehicle.modelo || '').toLowerCase().trim();
    const vLabel = `${vMarca} ${vModelo}`.trim();
    const cEmail = (activeClient.email || '').toLowerCase().trim();
    const cName = activeClient.fullName.toLowerCase().trim();

    const items = [];

    mantenimientos.forEach((m) => {
      const mVehId = Number(m.idVehiculos ?? m.idvehiculos ?? m.vehiculo_id);
      const mVehText = (m.vehiculo || m.vehiculo_info || '').toLowerCase();
      const mClientEmail = (m.cliente_email || m.correo || '').toLowerCase().trim();
      const mClientName = (m.cliente || m.cliente_nombre || '').toLowerCase().trim();

      const matchesById = vId && mVehId && vId === mVehId;
      const matchesByText =
        vLabel &&
        mVehText.includes(vMarca) &&
        mVehText.includes(vModelo) &&
        (!mClientEmail || !cEmail || mClientEmail === cEmail || (mClientName && cName.includes(mClientName)));

      if (matchesById || matchesByText) {
        items.push({
          key: `mant-${m.id ?? m.idMantenimiento}`,
          titulo: m.servicio || m.tipo_servicio || 'Mantenimiento general',
          subtitulo: `Servicio realizado · ${formatFecha(m.fecha || m.created_at)}`,
          descripcion: m.observaciones || m.notas || 'Revisión y mantenimiento general',
          estado: m.estado || 'Completado',
          fechaSort: new Date(m.fecha || m.created_at || 0).getTime(),
        });
      }
    });

    citas.forEach((c) => {
      const cVehText = (c.vehiculo || `${c.marca || ''} ${c.modelo || ''}`).toLowerCase();
      const citaEmail = (c.correo || c.email || c.cliente_email || '').toLowerCase().trim();
      const citaName = (c.cliente || c.nombre || '').toLowerCase().trim();

      const matchesClient =
        (citaEmail && cEmail && citaEmail === cEmail) ||
        (citaName && cName && (cName.includes(citaName) || citaName.includes(cName)));
      const matchesVeh = vMarca && vModelo && cVehText.includes(vMarca) && cVehText.includes(vModelo);

      if (matchesClient && matchesVeh) {
        items.push({
          key: `cita-${c.id ?? c.idCitas}`,
          titulo: c.servicio || c.servicio_nombre || 'Servicio programado',
          subtitulo: `Cita agendada · ${formatFecha(c.fecha)}`,
          descripcion: c.observaciones || c.comentarios || 'Revisión y mantenimiento general',
          estado: c.estado || 'Confirmada',
          fechaSort: new Date(c.fecha || 0).getTime(),
        });
      }
    });

    return items.sort((a, b) => b.fechaSort - a.fechaSort);
  }, [activeClient, activeVehicle, mantenimientos, citas]);

  // Cargar modelos cuando cambia la marca en el modal de vehículo
  const handleMarcaChange = async (idMarca) => {
    setVehicleForm((prev) => ({ ...prev, idmarcas: idMarca, idmodelos: '' }));
    if (idMarca) {
      try {
        const modData = await fetchModelosByMarca(idMarca);
        setModelos(Array.isArray(modData) ? modData : []);
      } catch {
        setModelos([]);
      }
    } else {
      setModelos([]);
    }
  };

  // Abrir modal para nuevo vehículo (preseleccionando al cliente actual)
  const openNewVehicleModal = () => {
    setEditVehicleId(null);
    setModelos([]);
    setVehicleForm({
      idusuarios: activeClient ? String(activeClient.id) : '',
      idmarcas: '',
      idmodelos: '',
      idanio: '',
      idmotores: '',
      placa: '',
      vin: '',
      color: '',
      kilometraje: '',
    });
    setShowVehicleModal(true);
  };

  const openEditVehicleModal = async (v) => {
    const idVeh = v.id ?? v.idVehiculos;
    setEditVehicleId(idVeh);
    const idMarca = v.idmarcas ?? v.idMarcas ?? '';
    if (idMarca) {
      try {
        const modData = await fetchModelosByMarca(idMarca);
        setModelos(Array.isArray(modData) ? modData : []);
      } catch {
        setModelos([]);
      }
    } else {
      setModelos([]);
    }
    setVehicleForm({
      idusuarios: String(v.idusuarios ?? v.idUsuarios ?? ''),
      idmarcas: String(idMarca),
      idmodelos: String(v.idmodelos ?? v.idModelos ?? ''),
      idanio: String(v.idanio ?? v.idAnio ?? ''),
      idmotores: String(v.idmotores ?? v.idMotores ?? ''),
      placa: v.placa || '',
      vin: v.vin || '',
      color: v.color || '',
      kilometraje: v.kilometraje ? String(v.kilometraje) : '',
    });
    setShowVehicleModal(true);
  };

  const handleSaveVehicle = async (e) => {
    e.preventDefault();
    try {
      setSavingVehicle(true);
      const payload = {
        idUsuarios: Number(vehicleForm.idusuarios),
        idMarcas: Number(vehicleForm.idmarcas),
        idModelos: Number(vehicleForm.idmodelos),
        idAnio: Number(vehicleForm.idanio),
        idMotores: vehicleForm.idmotores ? Number(vehicleForm.idmotores) : null,
        placa: vehicleForm.placa.trim(),
        vin: vehicleForm.vin.trim(),
        color: vehicleForm.color.trim(),
        kilometraje: vehicleForm.kilometraje ? Number(vehicleForm.kilometraje) : null,
      };
      if (editVehicleId) {
        await updateVehiculo(editVehicleId, payload);
        mostrarToast('Vehículo actualizado correctamente');
      } else {
        await createVehiculo(payload);
        mostrarToast('Vehículo registrado correctamente');
      }
      setShowVehicleModal(false);
      await loadData();
    } catch (err) {
      setError(err.message || 'No se pudo guardar el vehículo');
    } finally {
      setSavingVehicle(false);
    }
  };

  const handleDeleteVehicle = async (v) => {
    const idVeh = v.id ?? v.idVehiculos;
    if (!window.confirm(`¿Eliminar el vehículo ${v.marca || ''} ${v.modelo || ''}?`)) return;
    try {
      await deleteVehiculo(idVeh);
      mostrarToast('Vehículo eliminado');
      if (selectedVehicleId === idVeh) setSelectedVehicleId(null);
      await loadData();
    } catch (err) {
      setError(err.message || 'Error al eliminar el vehículo');
    }
  };

  // Modal de cliente: abrir nuevo / editar
  const openNewClientModal = () => {
    setEditClientId(null);
    setClientError('');
    setClientForm({ name: '', lastname: '', email: '', phone: '', password: '' });
    setShowClientModal(true);
  };

  const openEditClientModal = () => {
    if (!activeClient) return;
    setEditClientId(activeClient.id);
    setClientError('');
    setClientForm({
      name: activeClient.name || '',
      lastname: activeClient.lastname || '',
      email: activeClient.email || '',
      phone: activeClient.phone || '',
      password: '',
    });
    setShowClientModal(true);
  };

  const handleSaveClient = async (e) => {
    e.preventDefault();
    setClientError('');

    const nameTrim = clientForm.name.trim();
    const emailTrim = clientForm.email.trim().toLowerCase();

    if (!nameTrim || !emailTrim) {
      setClientError('Nombre y correo electrónico son obligatorios.');
      return;
    }

    const duplicateEmail = usuarios.find(
      (u) => (u.email || '').toLowerCase() === emailTrim && Number(u.id) !== Number(editClientId)
    );
    if (duplicateEmail) {
      setClientError('Ya existe un usuario registrado con este correo electrónico.');
      return;
    }

    if (!editClientId && clientForm.password.trim().length < 6) {
      setClientError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    try {
      setSavingClient(true);
      const res = await saveUser({
        id: editClientId || undefined,
        name: nameTrim,
        lastname: clientForm.lastname.trim(),
        email: emailTrim,
        phone: clientForm.phone.trim(),
        password: clientForm.password.trim() || undefined,
        role: editClientId ? activeClient?.role || 'Cliente' : 'Cliente',
      });

      if (!res?.success) {
        setClientError(res?.error || 'No se pudo guardar el cliente');
        return;
      }

      setShowClientModal(false);
      mostrarToast(editClientId ? 'Cliente actualizado correctamente' : 'Cliente registrado correctamente');
      await loadData();
      if (res.user?.id) setSelectedClientId(Number(res.user.id));
    } catch (err) {
      setClientError(err.message || 'No se pudo guardar el cliente');
    } finally {
      setSavingClient(false);
    }
  };

  return (
    <AdminLayout activeTab="vehiculos">
      <div className="space-y-5">
        {/* Encabezado */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#101C3D] tracking-tight">Clientes</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Consulta clientes, sus vehículos y el historial de atención de cada unidad.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={openNewClientModal}
              className="inline-flex items-center gap-2 bg-[#1D64F2] hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <span>+</span>
              <span>Nuevo cliente</span>
            </button>
          </div>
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
            <button type="button" onClick={() => setError('')} className="text-xs font-bold underline">
              Cerrar
            </button>
          </div>
        )}

        {/* Buscador */}
        <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-2.5 shadow-xs flex items-center gap-3">
          <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z" />
          </svg>
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por cliente, teléfono, correo o placa..."
            className="w-full text-sm text-slate-700 placeholder-slate-400 outline-none bg-transparent"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda('')}
              className="text-xs text-slate-400 hover:text-slate-600 font-medium"
            >
              Limpiar
            </button>
          )}
        </div>

        {/* Contenido Maestro-Detalle */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-sm text-slate-400">
            Cargando clientes y vehículos...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-start">
            {/* Columna izquierda: Lista de clientes */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
              <div className="mb-4">
                <h2 className="text-sm font-bold text-[#101C3D]">Clientes</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {clientesFiltrados.length}{' '}
                  {clientesFiltrados.length === 1 ? 'cliente visible' : 'clientes visibles'}
                </p>
              </div>

              {clientesFiltrados.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No se encontraron clientes con ese criterio.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-0.5">
                  {clientesFiltrados.map((cliente) => {
                    const isSelected = activeClient?.id === cliente.id;
                    const count = cliente.vehiculos.length;
                    return (
                      <button
                        key={cliente.id}
                        type="button"
                        onClick={() => {
                          setSelectedClientId(cliente.id);
                          setSelectedVehicleId(
                            cliente.vehiculos[0]?.id ?? cliente.vehiculos[0]?.idVehiculos ?? null
                          );
                        }}
                        className={`w-full text-left p-4 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                          isSelected
                            ? 'bg-[#F0F5FF] border-[#BFDBFE]'
                            : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#101C3D] truncate">
                            {cliente.fullName}
                          </div>
                          <div className="text-xs text-slate-500 truncate mt-0.5">
                            {cliente.email || 'Sin correo'}
                          </div>
                          <div
                            className={`text-xs font-semibold mt-2 ${
                              isSelected ? 'text-[#1D64F2]' : 'text-slate-500'
                            }`}
                          >
                            {count} {count === 1 ? 'vehículo registrado' : 'vehículos registrados'}
                          </div>
                        </div>
                        <span
                          className={`text-base font-semibold shrink-0 ${
                            isSelected ? 'text-[#1D64F2]' : 'text-slate-400'
                          }`}
                        >
                          ›
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Columna derecha: Detalle del cliente y sus vehículos */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs min-h-[480px]">
              {!activeClient ? (
                <div className="h-full flex flex-col items-center justify-center py-20 text-center">
                  <p className="text-sm font-semibold text-slate-600">Selecciona un cliente</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Aquí verás sus unidades registradas y el historial de servicios.
                  </p>
                </div>
              ) : (
                <div>
                  {/* Cabecera del cliente */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-slate-100">
                    <div>
                      <h2 className="text-xl font-bold text-[#101C3D]">{activeClient.fullName}</h2>
                      <p className="text-xs text-slate-500 mt-1">
                        {activeClient.email || 'Sin correo registrado'}
                        {activeClient.phone ? ` · ${activeClient.phone}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={openNewVehicleModal}
                        className="px-3.5 py-2 rounded-xl border border-blue-200 bg-[#F0F5FF] text-xs font-semibold text-[#1D64F2] hover:bg-blue-100/70 transition-colors cursor-pointer"
                      >
                        + Agregar vehículo
                      </button>
                      <button
                        type="button"
                        onClick={openEditClientModal}
                        className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        Editar cliente
                      </button>
                    </div>
                  </div>

                  {/* Vehículos registrados */}
                  <div className="pt-5">
                    <h3 className="text-sm font-bold text-[#101C3D]">Vehículos registrados</h3>
                    <p className="text-xs text-slate-400 mt-0.5 mb-3.5">
                      Selecciona una unidad para consultar su historial.
                    </p>

                    {activeClient.vehiculos.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
                        <p className="text-sm text-slate-500">
                          Este cliente aún no tiene vehículos registrados.
                        </p>
                        <button
                          type="button"
                          onClick={openNewVehicleModal}
                          className="mt-3 px-4 py-2 rounded-lg bg-[#1D64F2] text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
                        >
                          + Registrar primer vehículo
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {activeClient.vehiculos.map((v) => {
                          const vId = v.id ?? v.idVehiculos;
                          const isVehSelected = (activeVehicle?.id ?? activeVehicle?.idVehiculos) === vId;
                          const anioVal = v.anio || v['año'] || 'Sin año';
                          return (
                            <div
                              key={vId}
                              onClick={() => setSelectedVehicleId(vId)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') setSelectedVehicleId(vId);
                              }}
                              className={`p-4 rounded-xl border transition-all cursor-pointer ${
                                isVehSelected
                                  ? 'bg-[#F0F5FF] border-[#BFDBFE]'
                                  : 'bg-white border-slate-200/80 hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-sm font-bold text-[#101C3D] uppercase">
                                  {v.marca || 'Sin marca'} {v.modelo || ''}
                                </div>
                                <div
                                  className="flex items-center gap-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    onClick={() => openEditVehicleModal(v)}
                                    title="Editar vehículo"
                                    className="text-[11px] font-medium text-slate-500 hover:text-[#1D64F2] px-1.5 py-0.5 rounded hover:bg-white/80 cursor-pointer"
                                  >
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteVehicle(v)}
                                    title="Eliminar vehículo"
                                    className="text-[11px] font-medium text-slate-400 hover:text-red-600 px-1.5 py-0.5 rounded hover:bg-white/80 cursor-pointer"
                                  >
                                    Quitar
                                  </button>
                                </div>
                              </div>
                              <div className="text-xs text-slate-500 mt-1">
                                {anioVal} · {v.placa ? `Placa ${v.placa}` : 'Placa no registrada'}
                              </div>
                              <div className="text-xs font-semibold text-[#1D64F2] mt-3">
                                {isVehSelected ? 'Seleccionado' : 'Ver historial ›'}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Información del vehículo */}
                  {activeVehicle && (
                    <>
                      <div className="pt-6 mt-6 border-t border-slate-100">
                        <h3 className="text-sm font-bold text-[#101C3D] mb-3.5">
                          Información del vehículo
                        </h3>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-6 border-b border-slate-100">
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              PLACA
                            </div>
                            <div className="text-sm font-medium text-slate-700 mt-1">
                              {activeVehicle.placa || 'No registrada'}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              VIN
                            </div>
                            <div className="text-sm font-medium text-slate-700 mt-1 break-all">
                              {activeVehicle.vin || 'No registrado'}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              COLOR
                            </div>
                            <div className="text-sm font-medium text-slate-700 mt-1">
                              {activeVehicle.color || 'No registrado'}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              KILOMETRAJE
                            </div>
                            <div className="text-sm font-medium text-slate-700 mt-1">
                              {activeVehicle.kilometraje
                                ? `${Number(activeVehicle.kilometraje).toLocaleString()} km`
                                : 'No registrado'}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Historial de servicios */}
                      <div className="pt-6">
                        <div className="flex items-start justify-between gap-2 mb-4">
                          <div>
                            <h3 className="text-sm font-bold text-[#101C3D]">Historial de servicios</h3>
                            <p className="text-xs text-slate-400 mt-0.5 uppercase">
                              {activeVehicle.marca || ''} {activeVehicle.modelo || ''} ·{' '}
                              {activeVehicle.anio || activeVehicle['año'] || 'Sin año'}
                            </p>
                          </div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {historialServicios.length}{' '}
                            {historialServicios.length === 1 ? 'registro' : 'registros'}
                          </span>
                        </div>

                        {historialServicios.length === 0 ? (
                          <div className="rounded-xl border border-slate-200/80 p-5 text-center text-xs text-slate-400">
                            Aún no hay servicios ni citas registradas para esta unidad.
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {historialServicios.map((item) => (
                              <div
                                key={item.key}
                                className="rounded-xl border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                              >
                                <div>
                                  <div className="text-sm font-bold text-[#101C3D]">
                                    {item.titulo}
                                  </div>
                                  <div className="text-xs text-slate-400 mt-0.5">
                                    {item.subtitulo}
                                  </div>
                                  <div className="text-xs text-slate-600 mt-2">
                                    {item.descripcion}
                                  </div>
                                </div>
                                <span
                                  className={`text-xs font-semibold shrink-0 ${getStatusBadgeStyle(
                                    item.estado
                                  )}`}
                                >
                                  {item.estado}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal: Nuevo / Editar Cliente */}
      {showClientModal && (
        <div className="fixed inset-0 bg-black/45 z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="text-lg font-bold text-[#101C3D]">
                {editClientId ? 'Editar cliente' : 'Nuevo cliente'}
              </h3>
              <button
                type="button"
                onClick={() => setShowClientModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveClient} className="p-6 space-y-4">
              {clientError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs font-medium">
                  {clientError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre *
                  </label>
                  <input
                    type="text"
                    required
                    value={clientForm.name}
                    onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                    placeholder="Ej. Sofía"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Apellidos
                  </label>
                  <input
                    type="text"
                    value={clientForm.lastname}
                    onChange={(e) => setClientForm({ ...clientForm, lastname: e.target.value })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                    placeholder="Ej. Padilla"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Correo electrónico *
                </label>
                <input
                  type="email"
                  required
                  value={clientForm.email}
                  onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                  placeholder="cliente@correo.com"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Teléfono
                </label>
                <input
                  type="tel"
                  value={clientForm.phone}
                  onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                  placeholder="8611283892"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {editClientId ? 'Nueva contraseña (opcional)' : 'Contraseña *'}
                </label>
                <input
                  type="password"
                  required={!editClientId}
                  value={clientForm.password}
                  onChange={(e) => setClientForm({ ...clientForm, password: e.target.value })}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                  placeholder={editClientId ? 'Dejar vacío para mantener' : 'Mínimo 6 caracteres'}
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowClientModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingClient}
                  className="px-5 py-2 rounded-xl bg-[#1D64F2] hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingClient ? 'Guardando...' : editClientId ? 'Guardar cambios' : 'Crear cliente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Nuevo / Editar Vehículo */}
      {showVehicleModal && (
        <div className="fixed inset-0 bg-black/45 z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="text-lg font-bold text-[#101C3D]">
                {editVehicleId ? 'Editar vehículo' : 'Registrar vehículo'}
              </h3>
              <button
                type="button"
                onClick={() => setShowVehicleModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveVehicle} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Propietario *
                </label>
                <select
                  required
                  value={vehicleForm.idusuarios}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, idusuarios: e.target.value })}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                >
                  <option value="">-- Seleccionar cliente --</option>
                  {usuarios.map((u) => (
                    <option key={u.id} value={u.id}>
                      {`${u.name || ''} ${u.lastname || ''}`.trim() || u.email} ({u.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Marca *</label>
                  <select
                    required
                    value={vehicleForm.idmarcas}
                    onChange={(e) => handleMarcaChange(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                  >
                    <option value="">-- Marca --</option>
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Modelo *</label>
                  <select
                    required
                    disabled={!vehicleForm.idmarcas}
                    value={vehicleForm.idmodelos}
                    onChange={(e) => setVehicleForm({ ...vehicleForm, idmodelos: e.target.value })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white disabled:bg-slate-50 focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                  >
                    <option value="">-- Modelo --</option>
                    {modelos.map((m) => {
                      const id = m.idmodelo ?? m.idModelos ?? m.id;
                      return (
                        <option key={id} value={id}>
                          {m.nombre}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Año *</label>
                  <select
                    required
                    value={vehicleForm.idanio}
                    onChange={(e) => setVehicleForm({ ...vehicleForm, idanio: e.target.value })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                  >
                    <option value="">-- Año --</option>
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Motor</label>
                  <select
                    value={vehicleForm.idmotores}
                    onChange={(e) => setVehicleForm({ ...vehicleForm, idmotores: e.target.value })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                  >
                    <option value="">-- Opcional --</option>
                    {motores.map((m) => {
                      const id = m.idmotores ?? m.idMotores ?? m.id;
                      return (
                        <option key={id} value={id}>
                          {m.nombre}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Placa</label>
                  <input
                    type="text"
                    value={vehicleForm.placa}
                    onChange={(e) => setVehicleForm({ ...vehicleForm, placa: e.target.value })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                    placeholder="Ej. ABC-123-D"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">VIN</label>
                  <input
                    type="text"
                    value={vehicleForm.vin}
                    onChange={(e) => setVehicleForm({ ...vehicleForm, vin: e.target.value })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                    placeholder="17 caracteres"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Color</label>
                  <input
                    type="text"
                    value={vehicleForm.color}
                    onChange={(e) => setVehicleForm({ ...vehicleForm, color: e.target.value })}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                    placeholder="Ej. Gris metálico"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kilometraje
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={vehicleForm.kilometraje}
                    onChange={(e) =>
                      setVehicleForm({ ...vehicleForm, kilometraje: e.target.value })
                    }
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
                    placeholder="Ej. 64250"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowVehicleModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingVehicle}
                  className="px-5 py-2 rounded-xl bg-[#1D64F2] hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingVehicle
                    ? 'Guardando...'
                    : editVehicleId
                    ? 'Guardar cambios'
                    : 'Registrar vehículo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
