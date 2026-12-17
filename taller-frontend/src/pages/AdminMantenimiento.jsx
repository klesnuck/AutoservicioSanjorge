import React, { useState, useEffect } from 'react';
import AdminLayout from '../layouts/AdminLayout';
import { useToast } from '../components/Toast';
import {
  fetchUsers,
  fetchVehiculos,
  fetchServicios,
  fetchProductos,
  fetchMantenimientos,
  createMantenimiento,
  updateMantenimiento,
  updateMantenimientoEstado,
  fetchCitas,
  updateCita,
  fetchProductosCompatibles
} from '../utils/api';

const DEFAULT_CHECKLIST = [
  { id: 'aceite', item: 'Nivel y calidad de aceite de motor', estado: 'Pendiente', nota: '' },
  { id: 'frenos', item: 'Estado de balatas y discos de freno', estado: 'Pendiente', nota: '' },
  { id: 'llantas', item: 'Presión y desgaste de neumáticos', estado: 'Pendiente', nota: '' },
  { id: 'bateria', item: 'Voltaje y limpieza de bornes de batería', estado: 'Pendiente', nota: '' },
  { id: 'refrigerante', item: 'Nivel de anticongelante y fuga de mangueras', estado: 'Pendiente', nota: '' },
  { id: 'filtros', item: 'Filtro de aire y filtro de cabina', estado: 'Pendiente', nota: '' },
  { id: 'luces', item: 'Sistema de luces (Altas, Bajas, Intermitentes, Stop)', estado: 'Pendiente', nota: '' },
  { id: 'suspension', item: 'Amortiguadores y bujes de suspensión', estado: 'Pendiente', nota: '' },
];

export default function AdminMantenimiento() {
  const toast = useToast();
  const [mantenimientos, setMantenimientos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [citasPendientes, setCitasPendientes] = useState([]);
  const [selectedCitaId, setSelectedCitaId] = useState('');

  // Catálogos
  const [clientes, setClientes] = useState([]);
  const [vehiculosDb, setVehiculosDb] = useState([]);
  const [serviciosDb, setServiciosDb] = useState([]);
  const [productosDb, setProductosDb] = useState([]);
  const [tecnicos, setTecnicos] = useState([]);

  const [showModal, setShowModal] = useState(false);
  
  // Estado del formulario de alta
  const [nuevo, setNuevo] = useState({
    clienteCorreo: '',
    idVehiculos: '',
    kilometraje: '',
    tecnico: '',
    estado: 'En proceso',
    fecha: new Date().toISOString().split('T')[0],
    observaciones: '',
  });

  const [trabajos, setTrabajos] = useState([]);
  const [nuevoTrabajoId, setNuevoTrabajoId] = useState('');
  
  const [refacciones, setRefacciones] = useState([]);
  const [nuevaRefaccion, setNuevaRefaccion] = useState({ id: '', cantidad: 1 });

  // ---------------------------------------------------------------------------
  // Estado para Hoja de Requisitos e Inspección en Tiempo Real
  // ---------------------------------------------------------------------------
  const [showHojaModal, setShowHojaModal] = useState(false);
  const [mantActivo, setMantActivo] = useState(null);
  const [checklistHoja, setChecklistHoja] = useState([]);
  const [trabajosHoja, setTrabajosHoja] = useState([]);
  const [refaccionesHoja, setRefaccionesHoja] = useState([]);
  const [nuevoItemChecklist, setNuevoItemChecklist] = useState('');
  const [observacionesHoja, setObservacionesHoja] = useState('');
  const [estadoHoja, setEstadoHoja] = useState('En proceso');
  const [guardandoHoja, setGuardandoHoja] = useState(false);

  // Filtros, tabla expandible y paginación
  const [busqueda, setBusqueda] = useState('');
  const [fechaFiltro, setFechaFiltro] = useState('');
  const [expandedMantId, setExpandedMantId] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 8;

  const loadData = async () => {
    try {
      const [uRes, vRes, sRes, pRes, mRes, cRes] = await Promise.all([
        fetchUsers(),
        fetchVehiculos(),
        fetchServicios(),
        fetchProductos(),
        fetchMantenimientos(),
        fetchCitas()
      ]);
      
      const allUsers = uRes || [];
      setClientes(allUsers.filter(u => u.role === 'Cliente'));
      setTecnicos(allUsers.filter(u => u.role === 'Técnico'));
      setVehiculosDb(vRes || []);
      setServiciosDb(sRes || []);
      setProductosDb(pRes || []);
      setMantenimientos(mRes || []);

      if (cRes) {
        const pendientes = cRes.filter(c => c.estado === 'Pendiente' || c.estado === 'Confirmada');
        const parsedCitas = pendientes.map(cita => {
          let extrCliente = cita.cliente || 'Cliente sin nombre';
          let extrEmail = cita.email || '';
          let extrVehiculo = cita.vehiculo || 'Vehículo no definido';
          let extrServicios = [];
          let extrNotas = '';

          if (cita.nota) {
             const parts = cita.nota.split(' | ');
             parts.forEach(p => {
               if (p.startsWith('Cliente:')) {
                 const cInfo = p.replace('Cliente:', '').split('-');
                 extrCliente = cInfo[0].trim();
                 if (cInfo[1] && cInfo[1].includes('@')) extrEmail = cInfo[1].trim();
               }
               if (p.startsWith('Vehículo:')) {
                 extrVehiculo = p.replace('Vehículo:', '').trim();
               }
               if (p.startsWith('Servicios:')) {
                 const srvStr = p.replace('Servicios:', '').trim();
                 if (srvStr && srvStr !== 'Servicio no definido') {
                    extrServicios = srvStr.split(',').map(s => s.trim());
                 }
               }
               if (p.startsWith('Notas:')) {
                 extrNotas = p.replace('Notas:', '').trim();
               }
             });
          }

          return {
            ...cita,
            parsedCliente: extrCliente,
            parsedEmail: extrEmail,
            parsedVehiculo: extrVehiculo,
            parsedServicios: extrServicios,
            parsedNotas: extrNotas
          };
        });
        setCitasPendientes(parsedCitas);
      }
    } catch (err) {
      console.error('Error loading mantenimiento data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const vehiculosCliente = vehiculosDb.filter(v => v.propietario_correo === nuevo.clienteCorreo);

  const handleServicioChange = (e) => {
    setNuevoTrabajoId(e.target.value);
  };

  const agregarTrabajo = () => {
    if (!nuevoTrabajoId) return;
    const srv = serviciosDb.find(s => s.id === Number(nuevoTrabajoId));
    if (srv) {
      if (trabajos.find(t => t.id === srv.id)) {
        toast.warning('Este servicio ya fue agregado.');
        return;
      }

      setTrabajos([...trabajos, { 
        id: srv.id, 
        nombre: srv.nombre, 
        precio: srv.manoObra || srv.mano_obra || srv.manoobra || srv.costo || 0, 
        descripcion: srv.descripcion 
      }]);
      setNuevoTrabajoId('');

      if (srv.refacciones && Array.isArray(srv.refacciones)) {
        const refsActuales = [...refacciones];
        srv.refacciones.forEach(sr => {
          const existe = refsActuales.find(r => r.id === sr.id);
          if (existe) {
            existe.cantidad += sr.cantidad;
          } else {
            refsActuales.push({
              id: sr.id,
              nombre: sr.nombre,
              precio_unitario: sr.precio_unitario,
              cantidad: sr.cantidad
            });
          }
        });
        setRefacciones(refsActuales);
      }
    }
  };

  const handleCitaSelect = (citaId) => {
    setSelectedCitaId(citaId);
    if (!citaId) return;

    const cita = citasPendientes.find(c => String(c.id) === String(citaId));
    if (!cita) return;

    let clienteEmail = nuevo.clienteCorreo;
    
    if (cita.parsedEmail) {
      const match = clientes.find(c => c.email.toLowerCase() === cita.parsedEmail.toLowerCase());
      if (match) clienteEmail = match.email;
    } else {
      const match = clientes.find(c => c.name.toLowerCase() === cita.parsedCliente.toLowerCase());
      if (match) clienteEmail = match.email;
    }

    setNuevo(prev => ({
      ...prev,
      clienteCorreo: clienteEmail,
      observaciones: cita.parsedNotas ? `Notas de la cita: ${cita.parsedNotas}` : ''
    }));

    if (cita.parsedServicios.length > 0) {
       const matchedServicios = serviciosDb.filter(s => cita.parsedServicios.some(ps => ps.toLowerCase() === s.nombre.toLowerCase()));
       if (matchedServicios.length > 0) {
            const nuevosTrabajos = matchedServicios.map(srv => ({ 
              id: srv.id, 
              nombre: srv.nombre, 
              precio: srv.manoObra || srv.mano_obra || srv.manoobra || srv.costo || 0, 
              descripcion: srv.descripcion 
            }));
           setTrabajos(nuevosTrabajos);
           
           let refsActuales = [];
           matchedServicios.forEach(srv => {
               if (srv.refacciones && Array.isArray(srv.refacciones)) {
                   srv.refacciones.forEach(sr => {
                      const existe = refsActuales.find(r => r.id === sr.id);
                      if (existe) existe.cantidad += sr.cantidad;
                      else refsActuales.push({ id: sr.id, nombre: sr.nombre, precio_unitario: sr.precio_unitario, cantidad: sr.cantidad });
                   });
               }
           });
           setRefacciones(refsActuales);
       }
    }
  };

  const eliminarTrabajo = (id) => {
    setTrabajos(trabajos.filter(t => t.id !== id));
  };

  const agregarRefaccion = () => {
    if (!nuevaRefaccion.id || nuevaRefaccion.cantidad < 1) return;
    const prod = productosDb.find(p => p.idproductos === Number(nuevaRefaccion.id));
    if (prod) {
      const existe = refacciones.find(r => r.id === prod.idproductos);
      if (existe) {
        setRefacciones(refacciones.map(r => r.id === prod.idproductos ? { ...r, cantidad: r.cantidad + nuevaRefaccion.cantidad } : r));
      } else {
        setRefacciones([...refacciones, { id: prod.idproductos, nombre: prod.nombre, precio_unitario: prod.precio_unitario, cantidad: nuevaRefaccion.cantidad }]);
      }
      setNuevaRefaccion({ id: '', cantidad: 1 });
    }
  };

  const eliminarRefaccion = (id) => {
    setRefacciones(refacciones.filter(r => r.id !== id));
  };

  const calcularTotal = () => {
    let totalAct = trabajos.reduce((acc, t) => acc + Number(t.precio), 0);
    totalAct += refacciones.reduce((acc, r) => acc + (Number(r.cantidad) * Number(r.precio_unitario || r.precio || 0)), 0);
    return totalAct;
  };

  const manejarEnvio = async (e) => {
    e.preventDefault();
    if (!nuevo.idVehiculos) {
      toast.warning('Selecciona un vehículo antes de continuar.');
      return;
    }

    try {
      const payload = {
        idVehiculos: nuevo.idVehiculos,
        tecnico: nuevo.tecnico,
        kilometraje: nuevo.kilometraje,
        estado: nuevo.estado,
        fecha: nuevo.fecha,
        observaciones: nuevo.observaciones,
        costo_final: calcularTotal(),
        checklist: DEFAULT_CHECKLIST,
        servicios: trabajos.map(t => ({ id: t.id, precio: t.precio, descripcion: t.descripcion })),
        productos: refacciones.map(r => ({ id: r.id, cantidad: r.cantidad, precio: r.precio_unitario || r.precio }))
      };

      await createMantenimiento(payload);

      if (selectedCitaId) {
        await updateCita(selectedCitaId, { estado: 'Atendida' });
      }

      await loadData();
      cerrarModal();
      toast.success('Orden de mantenimiento registrada correctamente');
    } catch (err) {
      toast.error(err.message, 'Error al crear la orden');
    }
  };

  const cerrarModal = () => {
    setShowModal(false);
    setNuevo({ clienteCorreo: '', idVehiculos: '', kilometraje: '', tecnico: '', estado: 'En proceso', fecha: new Date().toISOString().split('T')[0], observaciones: '' });
    setTrabajos([]);
    setRefacciones([]);
    setNuevoTrabajoId('');
    setNuevaRefaccion({ id: '', cantidad: 1 });
    setSelectedCitaId('');
  };

  // ---------------------------------------------------------------------------
  // Lógica de Hoja de Trabajo e Inspección en Tiempo Real
  // ---------------------------------------------------------------------------
  const abrirHojaTrabajo = (mant) => {
    setMantActivo(mant);
    const initialChecklist = mant.checklist && mant.checklist.length > 0 ? mant.checklist : DEFAULT_CHECKLIST;
    setChecklistHoja(initialChecklist);
    setTrabajosHoja(mant.servicios ? mant.servicios.map(s => ({ ...s, precio: s.precio })) : []);
    setRefaccionesHoja(mant.productos ? mant.productos.map(p => ({ ...p, precio_unitario: p.precio })) : []);
    setObservacionesHoja(mant.observaciones || '');
    setEstadoHoja(mant.estado || 'En proceso');
    setShowHojaModal(true);
  };

  const cerrarHojaTrabajo = () => {
    setShowHojaModal(false);
    setMantActivo(null);
    setChecklistHoja([]);
    setTrabajosHoja([]);
    setRefaccionesHoja([]);
    setObservacionesHoja('');
    setNuevoItemChecklist('');
  };

  const updateChecklistItem = (id, field, value) => {
    setChecklistHoja(prev => prev.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const agregarItemChecklistPersonalizado = () => {
    if (!nuevoItemChecklist.trim()) return;
    const newItem = {
      id: `custom_${Date.now()}`,
      item: nuevoItemChecklist.trim(),
      estado: 'Pendiente',
      nota: ''
    };
    setChecklistHoja(prev => [...prev, newItem]);
    setNuevoItemChecklist('');
    toast.info('Punto de revisión agregado');
  };

  const agregarServicioAHoja = (srvId) => {
    if (!srvId) return;
    const srv = serviciosDb.find(s => s.id === Number(srvId));
    if (srv) {
      if (trabajosHoja.some(t => t.id === srv.id)) {
        toast.warning('Servicio ya incluido en la orden');
        return;
      }
      setTrabajosHoja(prev => [...prev, {
        id: srv.id,
        nombre: srv.nombre,
        precio: srv.manoObra || srv.mano_obra || srv.costo || 0,
        descripcion: srv.descripcion
      }]);
    }
  };

  const agregarRefaccionAHoja = (prodId, cantidad) => {
    if (!prodId || cantidad < 1) return;
    const prod = productosDb.find(p => p.idproductos === Number(prodId));
    if (prod) {
      setRefaccionesHoja(prev => {
        const existe = prev.find(r => r.id === prod.idproductos);
        if (existe) {
          return prev.map(r => r.id === prod.idproductos ? { ...r, cantidad: r.cantidad + cantidad } : r);
        }
        return [...prev, {
          id: prod.idproductos,
          nombre: prod.nombre,
          precio_unitario: Number(prod.precio_unitario || prod.precio || 0),
          cantidad
        }];
      });
    }
  };

  const calcularTotalHoja = () => {
    let total = trabajosHoja.reduce((acc, t) => acc + Number(t.precio || 0), 0);
    total += refaccionesHoja.reduce((acc, r) => acc + (Number(r.cantidad || 1) * Number(r.precio_unitario || r.precio || 0)), 0);
    return total;
  };

  const guardarHojaTrabajo = async (nuevoEstado = null) => {
    if (!mantActivo) return;
    setGuardandoHoja(true);
    try {
      const estadoFinal = nuevoEstado || estadoHoja;
      const payload = {
        tecnico: mantActivo.tecnico,
        kilometraje: mantActivo.kilometraje,
        estado: estadoFinal,
        observaciones: observacionesHoja,
        costo_final: calcularTotalHoja(),
        checklist: checklistHoja,
        servicios: trabajosHoja.map(t => ({ id: t.id, precio: t.precio, descripcion: t.descripcion })),
        productos: refaccionesHoja.map(r => ({ id: r.id, cantidad: r.cantidad, precio: r.precio_unitario }))
      };

      await updateMantenimiento(mantActivo.id, payload);
      await loadData();
      toast.success(nuevoEstado === 'Completado' ? '¡Mantenimiento completado exitosamente!' : 'Hoja de trabajo guardada en tiempo real');
      if (nuevoEstado === 'Completado') {
        cerrarHojaTrabajo();
      }
    } catch (err) {
      toast.error(err.message, 'Error al guardar hoja de trabajo');
    } finally {
      setGuardandoHoja(false);
    }
  };

  const [filtroEstado, setFiltroEstado] = useState('Todos');

  const totalPendientes = mantenimientos.filter(m => m.estado === 'Pendiente de Aprobación').length;
  const totalCompletados = mantenimientos.filter(m => m.estado === 'Completado').length;
  const totalEnProceso = mantenimientos.filter(m => m.estado === 'En proceso').length;

  const mantenimientosFiltrados = mantenimientos.filter((m) => {
    const matchEstado = filtroEstado === 'Todos' || m.estado === filtroEstado;
    const fechaIso = m.fecha ? new Date(m.fecha).toISOString().slice(0, 10) : '';
    const matchFecha = !fechaFiltro || fechaIso === fechaFiltro;
    const q = busqueda.trim().toLowerCase();
    const servicioName = m.servicios && m.servicios.length > 0 ? m.servicios.map((s) => s.nombre).join(' ') : 'Mantenimiento general';
    const matchQuery =
      !q ||
      servicioName.toLowerCase().includes(q) ||
      (m.vehiculo || '').toLowerCase().includes(q) ||
      (m.cliente_nombre || '').toLowerCase().includes(q) ||
      (m.tecnico || '').toLowerCase().includes(q) ||
      String(m.id || '').includes(q);
    return matchEstado && matchFecha && matchQuery;
  });

  const totalPages = Math.max(1, Math.ceil(mantenimientosFiltrados.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const mantenimientosPaginados = mantenimientosFiltrados.slice(startIndex, startIndex + PAGE_SIZE);

  const aprobarOrdenServicio = async (mId, nuevoEstado = 'En proceso') => {
    try {
      await updateMantenimientoEstado(mId, nuevoEstado);
      await loadData();
      toast.success(nuevoEstado === 'Completado' ? 'Orden de Servicio aprobada y completada' : 'Orden de Servicio aprobada y puesta en proceso');
    } catch (err) {
      toast.error(err.message, 'Error al aprobar Orden de Servicio');
    }
  };

  const itemsListosHoja = checklistHoja.filter(c => c.estado === 'OK' || c.estado === 'Cambiado').length;
  const porcentajeHoja = checklistHoja.length > 0 ? Math.round((itemsListosHoja / checklistHoja.length) * 100) : 0;

  return (
    <AdminLayout activeTab="mantenimiento">
      <div className="px-4 sm:px-8 py-7 max-w-[1240px] mx-auto w-full text-left min-w-0">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-[28px] font-bold text-[#101C3D] tracking-tight">
              Gestión de mantenimiento
            </h1>
            <p className="text-slate-500 text-xs sm:text-sm mt-1">
              Supervisa las órdenes de servicio, aprueba trabajos y gestiona la hoja de inspección.
            </p>
          </div>
          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <span className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-lg bg-[#EEF4FF] text-[#1D64F2] text-[10px] font-bold uppercase tracking-wider">
              Vista administrativa
            </span>
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="w-full sm:w-auto bg-[#1D64F2] hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-3.5 h-3.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              Nueva orden
            </button>
          </div>
        </div>

        {/* 4 KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 px-5 py-4 shadow-xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Órdenes registradas
            </div>
            <div className="text-2xl sm:text-[28px] font-extrabold text-[#101C3D] tabular-nums mt-1.5 leading-none">
              {String(mantenimientos.length).padStart(2, '0')}
            </div>
            <div className="text-[11px] text-slate-400 mt-1.5">Total en historial</div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 px-5 py-4 shadow-xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Por aprobar
            </div>
            <div className="text-2xl sm:text-[28px] font-extrabold text-amber-600 tabular-nums mt-1.5 leading-none">
              {String(totalPendientes).padStart(2, '0')}
            </div>
            <div className="text-[11px] text-slate-400 mt-1.5">Pendientes de autorización</div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 px-5 py-4 shadow-xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              En proceso
            </div>
            <div className="text-2xl sm:text-[28px] font-extrabold text-[#1D64F2] tabular-nums mt-1.5 leading-none">
              {String(totalEnProceso).padStart(2, '0')}
            </div>
            <div className="text-[11px] text-slate-400 mt-1.5">Unidades en taller</div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 px-5 py-4 shadow-xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Completadas
            </div>
            <div className="text-2xl sm:text-[28px] font-extrabold text-emerald-600 tabular-nums mt-1.5 leading-none">
              {String(totalCompletados).padStart(2, '0')}
            </div>
            <div className="text-[11px] text-slate-400 mt-1.5">Servicios finalizados</div>
          </div>
        </div>

        {/* Section title */}
        <div className="mb-3">
          <h2 className="text-base font-bold text-[#101C3D]">Órdenes de servicio</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Revisa el estado de inspección, aprueba órdenes y consulta el detalle de cada unidad.
          </p>
        </div>

        {/* Filters Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3 mb-4 shadow-xs flex flex-col sm:flex-row gap-3 min-w-0">
          <div className="flex-1 min-w-0 relative">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-4 h-4 absolute left-3.5 top-2.5 text-slate-400">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
            <input
              type="text"
              value={busqueda}
              onChange={(e) => { setBusqueda(e.target.value); setCurrentPage(1); }}
              placeholder="Buscar por servicio, cliente, vehículo o técnico..."
              className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200/90 rounded-xl text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
            />
          </div>
          <div className="w-full sm:w-56 relative">
            <select
              value={filtroEstado}
              onChange={(e) => { setFiltroEstado(e.target.value); setCurrentPage(1); }}
              className="w-full pl-3.5 pr-8 py-2 bg-white border border-slate-200/90 rounded-xl text-xs sm:text-sm text-slate-700 font-medium focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none appearance-none"
            >
              <option value="Todos">Todos los estados</option>
              <option value="Pendiente de Aprobación">Por aprobar ({totalPendientes})</option>
              <option value="En proceso">En proceso</option>
              <option value="Completado">Completado</option>
            </select>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5 absolute right-3 top-3 text-slate-400 pointer-events-none">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </div>
          <div className="w-full sm:w-44">
            <input
              type="date"
              value={fechaFiltro}
              onChange={(e) => { setFechaFiltro(e.target.value); setCurrentPage(1); }}
              className="w-full px-3.5 py-2 bg-white border border-slate-200/90 rounded-xl text-xs sm:text-sm text-slate-700 focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] outline-none"
            />
          </div>
        </div>

        {/* Table Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-slate-400 text-sm">
              Cargando órdenes de mantenimiento...
            </div>
          ) : mantenimientosFiltrados.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-sm">
              No se encontraron órdenes con los filtros seleccionados.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[860px]">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="px-5 py-3.5">Servicio / Orden</th>
                      <th className="px-4 py-3.5">Vehículo &amp; Cliente</th>
                      <th className="px-4 py-3.5">Técnico / Fecha</th>
                      <th className="px-4 py-3.5">Inspección</th>
                      <th className="px-4 py-3.5">Estado</th>
                      <th className="px-4 py-3.5 text-right">Total</th>
                      <th className="px-5 py-3.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {mantenimientosPaginados.map((m) => {
                      const servicioBaseName =
                        m.servicios && m.servicios.length > 0
                          ? m.servicios[0].nombre
                          : 'Mantenimiento General';
                      const extraServicios =
                        m.servicios && m.servicios.length > 1 ? m.servicios.length - 1 : 0;
                      const partesArray = m.productos
                        ? m.productos.map((p) => `${p.nombre} x${p.cantidad}`)
                        : [];
                      const totalItemsChecklist =
                        m.checklist && m.checklist.length > 0 ? m.checklist.length : 8;
                      const itemsListos = m.checklist
                        ? m.checklist.filter(
                            (c) => c.estado === 'OK' || c.estado === 'Cambiado'
                          ).length
                        : 0;
                      const porcentajeProgreso = Math.round(
                        (itemsListos / totalItemsChecklist) * 100
                      );
                      const esPendienteRemision = m.estado === 'Pendiente de Aprobación';
                      const isExpanded = expandedMantId === m.id;
                      const vehiculoLimpio = (m.vehiculo || '').replace(/^[\s·-]+$/, '').trim();
                      const clienteLimpio = (m.cliente_nombre || '').replace(/^[\s·-]+$/, '').trim();

                      return (
                        <React.Fragment key={m.id}>
                          <tr className="hover:bg-slate-50/60 transition-colors">
                            <td className="px-5 py-4">
                              <div className="font-bold text-[#101C3D] text-sm leading-tight">
                                {servicioBaseName}
                                {extraServicios > 0 && (
                                  <span className="ml-1.5 text-[11px] font-semibold text-[#1D64F2]">
                                    +{extraServicios}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                Orden #{m.id} ·{' '}
                                {partesArray.length > 0
                                  ? `${partesArray.length} refacciones`
                                  : 'Sin refacciones'}
                              </div>
                            </td>

                            <td className="px-4 py-4">
                              <div className="font-bold text-[#101C3D]">
                                {vehiculoLimpio || 'Unidad registrada'}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                {clienteLimpio ? `${clienteLimpio} · ` : ''}
                                {m.kilometraje ? `Km: ${Number(m.kilometraje).toLocaleString()}` : 'Km no registrado'}
                              </div>
                            </td>

                            <td className="px-4 py-4 whitespace-nowrap">
                              <div className="font-medium text-slate-700">
                                {m.tecnico || 'Sin asignar'}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                {m.fecha ? new Date(m.fecha).toLocaleDateString('es-ES') : 'Sin fecha'}
                              </div>
                            </td>

                            <td className="px-4 py-4 w-40">
                              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1">
                                <span>
                                  {itemsListos}/{totalItemsChecklist}
                                </span>
                                <span className="text-slate-400">{porcentajeProgreso}%</span>
                              </div>
                              <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className={`h-1.5 rounded-full transition-all ${
                                    porcentajeProgreso === 100 ? 'bg-emerald-500' : 'bg-[#1D64F2]'
                                  }`}
                                  style={{ width: `${porcentajeProgreso}%` }}
                                />
                              </div>
                            </td>

                            <td className="px-4 py-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold ${
                                  m.estado === 'Completado'
                                    ? 'bg-[#d1fae5] text-[#065f46]'
                                    : esPendienteRemision
                                    ? 'bg-[#fef3c7] text-[#92400e]'
                                    : 'bg-[#EEF4FF] text-[#1D64F2]'
                                }`}
                              >
                                {m.estado === 'Completado' && (
                                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                  </svg>
                                )}
                                {m.estado}
                              </span>
                            </td>

                            <td className="px-4 py-4 text-right font-bold text-[#101C3D] whitespace-nowrap">
                              ${Number(m.costo_final || 0).toLocaleString()} MXN
                            </td>

                            <td className="px-5 py-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => abrirHojaTrabajo(m)}
                                  className="text-xs font-semibold text-[#1D64F2] hover:underline cursor-pointer"
                                >
                                  Hoja de requisitos
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setExpandedMantId(isExpanded ? null : m.id)}
                                  title={isExpanded ? 'Ocultar acciones' : 'Mostrar acciones'}
                                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                                    isExpanded
                                      ? 'bg-[#EEF4FF] text-[#1D64F2]'
                                      : 'bg-white border border-slate-200 text-slate-500 hover:bg-slate-50'
                                  }`}
                                >
                                  <svg
                                    className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    strokeWidth={2}
                                  >
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                                  </svg>
                                </button>
                              </div>
                            </td>
                          </tr>

                          {/* Fila expandible de acciones y refacciones */}
                          {isExpanded && (
                            <tr className="bg-[#F8FAFC]/80">
                              <td colSpan={7} className="px-5 py-3.5">
                                <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                                      Refacciones:
                                    </span>
                                    {partesArray.length > 0 ? (
                                      partesArray.map((p, i) => (
                                        <span
                                          key={i}
                                          className="bg-white text-slate-700 border border-slate-200 text-[11px] font-medium px-2 py-0.5 rounded-md"
                                        >
                                          {p}
                                        </span>
                                      ))
                                    ) : (
                                      <span className="text-xs text-slate-400">
                                        Sin refacciones cargadas
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    {esPendienteRemision ? (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => aprobarOrdenServicio(m.id, 'En proceso')}
                                          className="px-3.5 py-1.5 rounded-lg bg-[#1D64F2] hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                                        >
                                          Aprobar orden
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => aprobarOrdenServicio(m.id, 'Completado')}
                                          className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-[#101C3D] border border-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                                        >
                                          Aprobar y completar
                                        </button>
                                      </>
                                    ) : m.estado !== 'Completado' ? (
                                      <button
                                        type="button"
                                        onClick={() => aprobarOrdenServicio(m.id, 'Completado')}
                                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                                      >
                                        Marcar como completado
                                      </button>
                                    ) : (
                                      <span className="text-[11px] text-emerald-700 font-semibold">
                                        Orden finalizada
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                <span>
                  Mostrando {startIndex + 1}–
                  {Math.min(startIndex + PAGE_SIZE, mantenimientosFiltrados.length)} de{' '}
                  {mantenimientosFiltrados.length}{' '}
                  {mantenimientosFiltrados.length === 1 ? 'orden' : 'órdenes'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center text-slate-600 cursor-pointer"
                  >
                    ‹
                  </button>
                  <span className="text-xs font-medium text-slate-600 px-1">
                    Página {safePage} de {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center text-slate-600 cursor-pointer"
                  >
                    ›
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* --------------------------------------------------------------------------- */}
      {/* MODAL: HOJA DE REQUISITOS E INSPECCIÓN EN TIEMPO REAL                       */}
      {/* --------------------------------------------------------------------------- */}
      {showHojaModal && mantActivo && (
        <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs z-[110] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[90vh] border border-slate-200/80 text-left">

            {/* Header Modal limpio */}
            <div className="bg-white px-6 py-5 border-b border-slate-100 flex justify-between items-start shrink-0">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#1D64F2]">
                  Mantenimiento / Inspección
                </div>
                <h3 className="text-xl font-bold text-slate-900 mt-0.5">
                  Hoja de Requisitos &amp; Inspección en Tiempo Real
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {mantActivo.servicios?.[0]?.nombre || 'Mantenimiento General'} · Técnico: {mantActivo.tecnico || 'Sin asignar'}
                </p>
              </div>

              <button
                type="button"
                onClick={cerrarHojaTrabajo}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors"
                title="Cerrar"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Body 2 columnas */}
            <div className="p-6 overflow-y-auto flex-1 bg-[#F8FAFC]">
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_250px] gap-5 items-start">

                {/* Columna Izquierda: Checklist + Servicios + Refacciones + Observaciones */}
                <div className="space-y-5">
                  {/* Lista de Verificación */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                    <h4 className="text-sm font-bold text-slate-900">
                      Lista de Verificación y Requisitos del Vehículo
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5 mb-4">
                      Precargado automáticamente. El técnico puede evaluar cada punto en tiempo real.
                    </p>

                    <div className="space-y-3 mb-4">
                      {checklistHoja.map((chk, idx) => (
                        <div key={chk.id} className="p-4 bg-[#F8FAFC] border border-slate-200/80 rounded-xl">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5">
                              <span className="px-2 py-0.5 rounded-md bg-[#EEF4FF] text-[#1D64F2] text-[11px] font-bold tabular-nums">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <span className="text-xs sm:text-sm font-bold text-slate-800">{chk.item}</span>
                            </div>

                            {/* Botones de estado */}
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateChecklistItem(chk.id, 'estado', 'OK')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition flex items-center gap-1.5 border ${
                                  chk.estado === 'OK'
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${chk.estado === 'OK' ? 'bg-white' : 'bg-emerald-500'}`} />
                                OK
                              </button>
                              <button
                                type="button"
                                onClick={() => updateChecklistItem(chk.id, 'estado', 'Atención')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition flex items-center gap-1.5 border ${
                                  chk.estado === 'Atención'
                                    ? 'bg-amber-500 text-white border-amber-500'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-amber-300'
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${chk.estado === 'Atención' ? 'bg-white' : 'bg-amber-500'}`} />
                                Atención
                              </button>
                              <button
                                type="button"
                                onClick={() => updateChecklistItem(chk.id, 'estado', 'Cambiado')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition flex items-center gap-1.5 border ${
                                  chk.estado === 'Cambiado'
                                    ? 'bg-[#1D64F2] text-white border-[#1D64F2]'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${chk.estado === 'Cambiado' ? 'bg-white' : 'bg-[#1D64F2]'}`} />
                                Cambiado
                              </button>
                            </div>
                          </div>

                          <input
                            type="text"
                            placeholder="Añadir nota u observación del componente..."
                            value={chk.nota || ''}
                            onChange={(e) => updateChecklistItem(chk.id, 'nota', e.target.value)}
                            className="w-full mt-3 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>
                      ))}
                    </div>

                    {/* Añadir punto personalizado */}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="+ Agregar nuevo punto de revisión..."
                        value={nuevoItemChecklist}
                        onChange={(e) => setNuevoItemChecklist(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), agregarItemChecklistPersonalizado())}
                        className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <button
                        type="button"
                        onClick={agregarItemChecklistPersonalizado}
                        className="px-3.5 py-2 bg-[#1D64F2] hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition whitespace-nowrap"
                      >
                        + Agregar
                      </button>
                    </div>
                  </div>

                  {/* Servicios adicionales */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                    <h4 className="text-sm font-bold text-slate-900 mb-3">Servicios y Mano de Obra</h4>
                    <div className="space-y-2 mb-3">
                      {trabajosHoja.map((t, idx) => (
                        <div key={idx} className="flex justify-between items-center p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-xs">
                          <div>
                            <strong className="text-slate-800">{t.nombre}</strong>
                            {t.descripcion && <span className="text-slate-400 block text-[11px]">{t.descripcion}</span>}
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-slate-900">${Number(t.precio || 0).toLocaleString()} MXN</span>
                            <button
                              type="button"
                              onClick={() => setTrabajosHoja(trabajosHoja.filter((_, i) => i !== idx))}
                              className="text-slate-400 hover:text-red-600 font-bold"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <select
                      onChange={(e) => {
                        agregarServicioAHoja(e.target.value);
                        e.target.value = '';
                      }}
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">+ Añadir servicio adicional del catálogo...</option>
                      {serviciosDb.map(s => (
                        <option key={s.id} value={s.id}>{s.nombre} (${s.manoObra || s.mano_obra || s.costo} MXN)</option>
                      ))}
                    </select>
                  </div>

                  {/* Refacciones */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                    <h4 className="text-sm font-bold text-slate-900 mb-3">Refacciones y Repuestos</h4>
                    <div className="space-y-2 mb-3">
                      {refaccionesHoja.map((r, idx) => (
                        <div key={idx} className="flex justify-between items-center p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-xs">
                          <div>
                            <strong className="text-slate-800">{r.nombre}</strong>
                            <span className="text-slate-400 block text-[11px]">Cantidad: x{r.cantidad}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-slate-900">${(Number(r.precio_unitario || r.precio || 0) * r.cantidad).toLocaleString()} MXN</span>
                            <button
                              type="button"
                              onClick={() => setRefaccionesHoja(refaccionesHoja.filter((_, i) => i !== idx))}
                              className="text-slate-400 hover:text-red-600 font-bold"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <select
                        id="selectRefaccionHoja"
                        className="flex-1 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">+ Seleccionar refacción del inventario...</option>
                        {productosDb.map(p => (
                          <option key={p.idproductos} value={p.idproductos}>{p.nombre} (${p.precio_unitario} - Stock: {p.stock_actual})</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          const sel = document.getElementById('selectRefaccionHoja');
                          if (sel && sel.value) {
                            agregarRefaccionAHoja(sel.value, 1);
                            sel.value = '';
                          }
                        }}
                        className="px-3.5 py-2 bg-[#1D64F2] hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition"
                      >
                        + Añadir
                      </button>
                    </div>
                  </div>

                  {/* Observaciones finales */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                    <label className="block text-xs font-bold text-slate-700 mb-2">
                      Observaciones finales del técnico
                    </label>
                    <textarea
                      rows="3"
                      value={observacionesHoja}
                      onChange={(e) => setObservacionesHoja(e.target.value)}
                      placeholder="Detalles sobre pruebas de ruta, fallas encontradas o recomendaciones para el cliente..."
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                {/* Columna Derecha: Progreso (oscuro) + Estado y Total */}
                <div className="space-y-4 lg:sticky lg:top-0">
                  <div className="bg-[#101C3D] text-white rounded-2xl p-5 shadow-sm">
                    <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                      Progreso de inspección
                    </div>
                    <div className="text-3xl font-extrabold text-white mt-1 tabular-nums">
                      {itemsListosHoja} / {checklistHoja.length}
                    </div>
                    <div className="w-full bg-white/15 rounded-full h-1.5 overflow-hidden my-3">
                      <div
                        className="bg-[#1D64F2] h-1.5 rounded-full transition-all duration-300"
                        style={{ width: `${porcentajeHoja}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-300">
                      {itemsListosHoja} de {checklistHoja.length} requisitos verificados
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                      Estado del mantenimiento
                    </label>
                    <select
                      value={estadoHoja}
                      onChange={(e) => setEstadoHoja(e.target.value)}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-semibold outline-none border ${
                        estadoHoja === 'Completado'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : estadoHoja === 'Pendiente de Aprobación'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-[#EEF4FF] text-[#1D64F2] border-blue-200'
                      }`}
                    >
                      <option value="Pendiente de Aprobación">Pendiente de Aprobación</option>
                      <option value="En proceso">En proceso</option>
                      <option value="Completado">Completado</option>
                    </select>

                    <div className="border-t border-slate-100 mt-4 pt-4 flex items-baseline justify-between">
                      <span className="text-xs text-slate-500">Total actualizado</span>
                      <span className="text-lg font-extrabold text-slate-900 tabular-nums">
                        ${calcularTotalHoja().toLocaleString()}
                      </span>
                    </div>

                    <div className="mt-4 space-y-2">
                      <button
                        type="button"
                        disabled={guardandoHoja}
                        onClick={() => guardarHojaTrabajo()}
                        className="w-full py-2.5 bg-[#1D64F2] hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition disabled:opacity-50"
                      >
                        {guardandoHoja ? 'Guardando...' : 'Guardar avance'}
                      </button>
                      <button
                        type="button"
                        disabled={guardandoHoja}
                        onClick={() => guardarHojaTrabajo('Completado')}
                        className="w-full py-2.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold rounded-xl transition disabled:opacity-50"
                      >
                        Completar mantenimiento
                      </button>
                    </div>
                  </div>
                </div>

              </div>
            </div>

            {/* Footer Modal */}
            <div className="px-6 py-4 bg-white border-t border-slate-100 flex items-center justify-between gap-3 shrink-0">
              <span className="text-xs text-slate-400">
                Vehículo: <strong className="text-slate-600">{mantActivo.vehiculo || '—'}</strong>
              </span>
              <button
                type="button"
                onClick={cerrarHojaTrabajo}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
              >
                Volver a mantenimiento
              </button>
            </div>

          </div>
        </div>
      )}

      {/* MODAL ORIGINAL NUEVO REGISTRO */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl overflow-hidden flex flex-col my-8 max-h-[90vh]">

            <div className="flex justify-between items-center p-6 border-b border-gray-100 shrink-0">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Nueva Orden de Mantenimiento</h2>
                <p className="text-sm text-gray-500 mt-1">Registra todos los detalles del servicio</p>
              </div>
              <button type="button" onClick={cerrarModal} className="text-gray-400 hover:text-gray-600 hover:bg-gray-100 p-2 rounded-lg transition-colors">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 text-left space-y-6">
              <form id="mantenimientoForm" onSubmit={manejarEnvio}>

                {citasPendientes.length > 0 && (
                  <div className="bg-purple-50/50 border border-purple-100 rounded-xl p-6 mb-6">
                    <h3 className="text-sm font-bold text-purple-900 flex items-center gap-2 mb-4">
                      Vincular con Cita Pendiente
                    </h3>
                    <select className="w-full px-4 py-2.5 border border-purple-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                      value={selectedCitaId} onChange={(e) => handleCitaSelect(e.target.value)}>
                      <option value="">-- Opcional: Selecciona una cita para autocompletar --</option>
                      {citasPendientes.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.parsedCliente} - {c.parsedVehiculo} (Fecha: {c.fecha || 'N/A'})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="bg-blue-50/30 border border-blue-50 rounded-xl p-6 mb-6">
                  <h3 className="text-sm font-bold text-blue-900 flex items-center gap-2 mb-4">
                    Información del Cliente y Vehículo
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-4">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1.5">Correo del Cliente *</label>
                      <select required className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                        value={nuevo.clienteCorreo} onChange={e => setNuevo({ ...nuevo, clienteCorreo: e.target.value, idVehiculos: '' })}>
                        <option value="">-- Selecciona un cliente --</option>
                        {clientes.map(c => <option key={c.email} value={c.email}>{c.name} ({c.email})</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1.5">Vehículo Asociado *</label>
                      <select required disabled={!nuevo.clienteCorreo} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none disabled:bg-gray-100 disabled:cursor-not-allowed"
                        value={nuevo.idVehiculos}
                        onChange={async (e) => {
                          const vehiculoId = e.target.value;
                          setNuevo(prev => ({ ...prev, idVehiculos: vehiculoId }));

                          if (vehiculoId) {
                            const vehiculo = vehiculosDb.find(v => String(v.id) === String(vehiculoId));
                            if (vehiculo && vehiculo.idmodelos) {
                              try {
                                const compatibles = await fetchProductosCompatibles(vehiculo.idmodelos);
                                if (compatibles && compatibles.length > 0) {
                                  setRefacciones(compatibles.map(cp => ({
                                    id: cp.idproductos,
                                    nombre: cp.nombre,
                                    precio_unitario: Number(cp.precio_unitario),
                                    cantidad: cp.cantidad
                                  })));
                                }
                              } catch (err) {
                                console.error('Error cargando refacciones compatibles:', err);
                              }
                            }
                          }
                        }}>
                        <option value="">-- Selecciona el vehículo --</option>
                        {vehiculosCliente.map(v => <option key={v.id} value={v.id}>{v.marca} {v.modelo} • {v.placa}</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1.5">Kilometraje Actual *</label>
                    <input required type="text" className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                      value={nuevo.kilometraje} onChange={e => setNuevo({ ...nuevo, kilometraje: e.target.value })} placeholder="Ej: 45,230 km" />
                  </div>
                </div>

                <div className="border border-gray-100 rounded-xl p-6 mb-6 shadow-sm">
                  <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2 mb-4">
                    Detalles del Servicio
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-4">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1.5">Fecha del Servicio *</label>
                      <input required type="date" className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        value={nuevo.fecha} onChange={e => setNuevo({ ...nuevo, fecha: e.target.value })} />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1.5">Técnico Responsable *</label>
                      <select required className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                        value={nuevo.tecnico} onChange={e => setNuevo({ ...nuevo, tecnico: e.target.value })}>
                        <option value="">-- Selecciona un técnico --</option>
                        {tecnicos.map(t => <option key={t.name} value={t.name}>{t.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1.5">Estado</label>
                      <select className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                        value={nuevo.estado} onChange={e => setNuevo({ ...nuevo, estado: e.target.value })}>
                        <option value="En proceso">En proceso</option>
                        <option value="Completado">Completado</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="bg-green-50/50 border border-green-100 rounded-xl p-6 mb-6">
                  <h3 className="text-sm font-bold text-green-800 flex items-center gap-2 mb-4">
                    Trabajos Realizados (Servicios)
                  </h3>

                  {trabajos.map(t => (
                    <div key={t.id} className="flex gap-2 mb-3 items-center">
                      <div className="w-1/3 px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm truncate font-medium">{t.nombre}</div>
                      <div className="flex-1 px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm truncate text-gray-500">{t.descripcion || '-'}</div>
                      <div className="w-32 px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-bold text-gray-900">${t.precio}</div>
                      <button type="button" onClick={() => eliminarTrabajo(t.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                        ✕
                      </button>
                    </div>
                  ))}

                  <div className="flex flex-col md:flex-row gap-3 items-start md:items-end">
                    <div className="flex-1 w-full">
                      <select className="w-full px-4 py-2.5 border border-green-200 rounded-lg text-sm focus:ring-2 focus:ring-green-500 outline-none bg-white"
                        value={nuevoTrabajoId} onChange={handleServicioChange}>
                        <option value="">Seleccione un servicio del catálogo</option>
                        {serviciosDb.map(s => (
                          <option key={s.id} value={s.id}>
                            {s.nombre} (Mano de obra: ${s.manoObra || s.mano_obra || s.costo})
                          </option>
                        ))}
                      </select>
                    </div>
                    <button type="button" onClick={agregarTrabajo} className="px-4 py-2.5 bg-green-700 text-white rounded-lg hover:bg-green-800 transition font-bold whitespace-nowrap">
                      Agregar Servicio
                    </button>
                  </div>
                </div>

                <div className="bg-yellow-50/50 border border-yellow-100 rounded-xl p-6 mb-6">
                  <h3 className="text-sm font-bold text-yellow-800 flex items-center gap-2 mb-4">
                    Partes y Refacciones Utilizadas
                  </h3>

                  {refacciones.map(r => (
                    <div key={r.id} className="flex gap-2 mb-3 items-center">
                      <div className="flex-1 px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm truncate">{r.nombre}</div>
                      <div className="w-20 px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-center">x{r.cantidad}</div>
                      <div className="w-32 px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-right">${(Number(r.precio_unitario || r.precio || 0) * r.cantidad).toLocaleString()}</div>
                      <button type="button" onClick={() => eliminarRefaccion(r.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                        ✕
                      </button>
                    </div>
                  ))}

                  <div className="flex flex-col md:flex-row gap-3 items-start md:items-end">
                    <div className="flex-1 w-full">
                      <select className="w-full px-4 py-2.5 border border-yellow-200 rounded-lg text-sm focus:ring-2 focus:ring-yellow-500 outline-none bg-white"
                        value={nuevaRefaccion.id} onChange={e => setNuevaRefaccion({ ...nuevaRefaccion, id: e.target.value })}>
                        <option value="">Seleccione una refacción del inventario</option>
                        {productosDb.map(p => <option key={p.idproductos} value={p.idproductos}>{p.nombre} (${p.precio_unitario} - Stock: {p.stock_actual})</option>)}
                      </select>
                    </div>
                    <div className="w-full md:w-20">
                      <input type="number" min="1" className="w-full px-4 py-2.5 border border-yellow-200 rounded-lg text-sm focus:ring-2 focus:ring-yellow-500 outline-none"
                        value={nuevaRefaccion.cantidad} onChange={e => setNuevaRefaccion({ ...nuevaRefaccion, cantidad: Number(e.target.value) })} placeholder="Cant." />
                    </div>
                    <button type="button" onClick={agregarRefaccion} className="px-4 py-2.5 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition font-bold whitespace-nowrap">
                      Añadir Parte
                    </button>
                  </div>
                </div>

                <div className="mb-6">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Observaciones y Notas</label>
                  <textarea className="w-full px-4 py-3 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none" rows="4"
                    value={nuevo.observaciones} onChange={e => setNuevo({ ...nuevo, observaciones: e.target.value })} placeholder="Escribe cualquier observación importante sobre el trabajo realizado..."></textarea>
                </div>

                <div className="bg-[#1a56db] rounded-xl p-6 text-white flex justify-between items-center mb-6">
                  <div>
                    <div className="text-sm text-blue-200 mb-1">Total del Servicio</div>
                    <div className="text-3xl font-bold">${calcularTotal().toLocaleString()} MXN</div>
                  </div>
                </div>
              </form>
            </div>

            <div className="p-6 border-t border-gray-100 flex justify-end gap-3 shrink-0 bg-white">
              <button type="button" onClick={cerrarModal} className="px-6 py-2.5 text-sm font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors">
                Cancelar
              </button>
              <button type="submit" form="mantenimientoForm" className="px-6 py-2.5 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={!nuevo.idVehiculos || trabajos.length === 0}>
                Crear Orden
              </button>
            </div>

          </div>
        </div>
      )}
    </AdminLayout>
  );
}
