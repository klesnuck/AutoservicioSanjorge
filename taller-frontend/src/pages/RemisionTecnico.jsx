import React, { useState, useEffect, useContext } from 'react';
import AdminLayout from '../layouts/AdminLayout';
import { useToast } from '../components/Toast';
import { AuthContext } from '../context/AuthContext';
import {
  fetchUsers,
  fetchVehiculos,
  fetchServicios,
  fetchProductos,
  fetchCitas,
  createMantenimiento,
  updateCita
} from '../utils/api';

export default function RemisionTecnico() {
  const toast = useToast();
  const { currentUser } = useContext(AuthContext);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);

  // Catálogos y datos
  const [clientes, setClientes] = useState([]);
  const [tecnicos, setTecnicos] = useState([]);
  const [vehiculosDb, setVehiculosDb] = useState([]);
  const [serviciosDb, setServiciosDb] = useState([]);
  const [productosDb, setProductosDb] = useState([]);
  const [citasPendientes, setCitasPendientes] = useState([]);

  // Cita seleccionada para precargar datos
  const [selectedCitaId, setSelectedCitaId] = useState('');

  // Datos principales de la remisión
  const [clienteCorreo, setClienteCorreo] = useState('');
  const [idVehiculo, setIdVehiculo] = useState('');
  const [tecnicoNombre, setTecnicoNombre] = useState('');
  const [kilometraje, setKilometraje] = useState('');
  const [fecha, setFecha] = useState(new Date().toISOString().split('T')[0]);
  const [observaciones, setObservaciones] = useState('');

  // Pestañas auxiliares para alternar entre catálogo y personalizado
  const [modoServicio, setModoServicio] = useState('catalogo'); // 'catalogo' | 'custom'
  const [modoRefaccion, setModoRefaccion] = useState('inventario'); // 'inventario' | 'custom'

  // Listas dinámicas de trabajos y refacciones
  const [trabajos, setTrabajos] = useState([]);
  const [refacciones, setRefacciones] = useState([]);

  // Inputs para agregar nuevos ítems sobre la marcha
  const [selectedServicioId, setSelectedServicioId] = useState('');
  const [servicioCustom, setServicioCustom] = useState({ nombre: '', precio: '' });
  
  const [selectedProductoId, setSelectedProductoId] = useState('');
  const [cantProducto, setCantProducto] = useState(1);
  const [productoCustom, setProductoCustom] = useState({ nombre: '', precio: '', cantidad: 1 });

  const loadData = async () => {
    try {
      setLoading(true);
      const [uRes, vRes, sRes, pRes, cRes] = await Promise.all([
        fetchUsers(),
        fetchVehiculos(),
        fetchServicios(),
        fetchProductos(),
        fetchCitas()
      ]);

      const allUsers = uRes || [];
      const clientesList = allUsers.filter(u => u.role === 'Cliente');
      const tecnicosList = allUsers.filter(u => u.role === 'Técnico');
      
      setClientes(clientesList);
      setTecnicos(tecnicosList);
      setVehiculosDb(vRes || []);
      setServiciosDb(sRes || []);
      setProductosDb(pRes || []);

      if (currentUser?.name) {
        setTecnicoNombre(currentUser.name);
      } else if (tecnicosList.length > 0) {
        setTecnicoNombre(tecnicosList[0].name);
      }

      if (cRes) {
        const pendientes = cRes.filter(c => c.estado === 'Pendiente' || c.estado === 'Confirmada');
        const parsed = pendientes.map(cita => {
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
              if (p.startsWith('Vehículo:')) extrVehiculo = p.replace('Vehículo:', '').trim();
              if (p.startsWith('Servicios:')) {
                const srvStr = p.replace('Servicios:', '').trim();
                if (srvStr && srvStr !== 'Servicio no definido') extrServicios = srvStr.split(',').map(s => s.trim());
              }
              if (p.startsWith('Notas:')) extrNotas = p.replace('Notas:', '').trim();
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
        setCitasPendientes(parsed);
      }
    } catch (err) {
      console.error('Error cargando datos para Remisión:', err);
      toast.error('No se pudieron cargar los datos requeridos');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Filtrar vehículos del cliente seleccionado
  const vehiculosCliente = vehiculosDb.filter(v => v.propietario_correo === clienteCorreo);
  const vehiculoSeleccionado = vehiculosDb.find(v => String(v.idVehiculos) === String(idVehiculo));
  const clienteSeleccionado = clientes.find(c => c.email === clienteCorreo);

  // Manejar selección de Cita Pendiente
  const handleCitaSelect = (citaId) => {
    setSelectedCitaId(citaId);
    if (!citaId) return;

    const cita = citasPendientes.find(c => String(c.id) === String(citaId));
    if (!cita) return;

    let emailEncontrado = clienteCorreo;
    if (cita.parsedEmail) {
      const match = clientes.find(c => c.email.toLowerCase() === cita.parsedEmail.toLowerCase());
      if (match) emailEncontrado = match.email;
    } else if (cita.parsedCliente) {
      const match = clientes.find(c => c.name.toLowerCase() === cita.parsedCliente.toLowerCase());
      if (match) emailEncontrado = match.email;
    }

    setClienteCorreo(emailEncontrado);

    if (cita.parsedNotas) {
      setObservaciones(`[Cita agendada] ${cita.parsedNotas}`);
    }

    if (cita.parsedServicios && cita.parsedServicios.length > 0) {
      const matched = serviciosDb.filter(s => cita.parsedServicios.some(ps => ps.toLowerCase() === s.nombre.toLowerCase()));
      if (matched.length > 0) {
        const nuevosTrabajos = matched.map(srv => ({
          id: srv.id,
          nombre: srv.nombre,
          precio: Number(srv.manoObra || srv.mano_obra || srv.costo || 0),
          descripcion: srv.descripcion || 'Servicio agendado en cita'
        }));
        setTrabajos(nuevosTrabajos);

        let refsAuto = [];
        matched.forEach(srv => {
          if (srv.refacciones && Array.isArray(srv.refacciones)) {
            srv.refacciones.forEach(sr => {
              const existe = refsAuto.find(r => r.id === sr.id);
              if (existe) {
                existe.cantidad += sr.cantidad;
              } else {
                refsAuto.push({
                  id: sr.id,
                  nombre: sr.nombre,
                  precio_unitario: Number(sr.precio_unitario || 0),
                  cantidad: Number(sr.cantidad || 1)
                });
              }
            });
          }
        });
        setRefacciones(refsAuto);
      }
    }
    toast.info(`Datos precargados desde la cita de ${cita.parsedCliente}`);
  };

  // Agregar trabajo/servicio desde catálogo
  const agregarServicioCatalogo = () => {
    if (!selectedServicioId) return;
    const srv = serviciosDb.find(s => s.id === Number(selectedServicioId));
    if (!srv) return;

    if (trabajos.some(t => t.id === srv.id)) {
      toast.warning('Este servicio ya está en la remisión');
      return;
    }

    setTrabajos(prev => [
      ...prev,
      {
        id: srv.id,
        nombre: srv.nombre,
        precio: Number(srv.manoObra || srv.mano_obra || srv.costo || 0),
        descripcion: srv.descripcion || ''
      }
    ]);

    if (srv.refacciones && Array.isArray(srv.refacciones)) {
      setRefacciones(prev => {
        const copia = [...prev];
        srv.refacciones.forEach(sr => {
          const existe = copia.find(r => r.id === sr.id);
          if (existe) {
            existe.cantidad += sr.cantidad;
          } else {
            copia.push({
              id: sr.id,
              nombre: sr.nombre,
              precio_unitario: Number(sr.precio_unitario || 0),
              cantidad: Number(sr.cantidad || 1)
            });
          }
        });
        return copia;
      });
    }

    setSelectedServicioId('');
    toast.info(`Servicio "${srv.nombre}" agregado`);
  };

  // Agregar trabajo personalizado si no existe en catálogo
  const agregarServicioCustom = () => {
    if (!servicioCustom.nombre.trim() || !servicioCustom.precio) {
      toast.warning('Ingresa el nombre y costo del servicio');
      return;
    }
    const customId = `custom_srv_${Date.now()}`;
    setTrabajos(prev => [
      ...prev,
      {
        id: customId,
        nombre: servicioCustom.nombre.trim(),
        precio: Number(servicioCustom.precio),
        descripcion: 'Servicio técnico especializado fuera de catálogo'
      }
    ]);
    setServicioCustom({ nombre: '', precio: '' });
    toast.info('Servicio personalizado añadido');
  };

  const eliminarTrabajo = (id) => {
    setTrabajos(prev => prev.filter(t => t.id !== id));
  };

  // Agregar refacción desde inventario (refaccionaria)
  const agregarRefaccionCatalogo = () => {
    if (!selectedProductoId || cantProducto < 1) return;
    const prod = productosDb.find(p => p.idproductos === Number(selectedProductoId));
    if (!prod) return;

    setRefacciones(prev => {
      const existe = prev.find(r => r.id === prod.idproductos);
      if (existe) {
        return prev.map(r => r.id === prod.idproductos ? { ...r, cantidad: r.cantidad + Number(cantProducto) } : r);
      }
      return [
        ...prev,
        {
          id: prod.idproductos,
          nombre: prod.nombre,
          precio_unitario: Number(prod.precio_unitario || prod.precio || 0),
          cantidad: Number(cantProducto)
        }
      ];
    });

    setSelectedProductoId('');
    setCantProducto(1);
    toast.info(`Refacción "${prod.nombre}" añadida`);
  };

  // Agregar refacción personalizada (solicitud especial a refaccionaria)
  const agregarRefaccionCustom = () => {
    if (!productoCustom.nombre.trim() || !productoCustom.precio || productoCustom.cantidad < 1) {
      toast.warning('Ingresa nombre, precio unitario y cantidad válida');
      return;
    }
    const customId = `custom_prod_${Date.now()}`;
    setRefacciones(prev => [
      ...prev,
      {
        id: customId,
        nombre: productoCustom.nombre.trim(),
        precio_unitario: Number(productoCustom.precio),
        cantidad: Number(productoCustom.cantidad)
      }
    ]);
    setProductoCustom({ nombre: '', precio: '', cantidad: 1 });
    toast.info('Pieza especial solicitada a refaccionaria');
  };

  const eliminarRefaccion = (id) => {
    setRefacciones(prev => prev.filter(r => r.id !== id));
  };

  const updateRefaccionCantidad = (id, delta) => {
    setRefacciones(prev =>
      prev.map(r => {
        if (r.id === id) {
          const nueva = Math.max(1, Number(r.cantidad || 1) + delta);
          return { ...r, cantidad: nueva };
        }
        return r;
      })
    );
  };

  // Totales
  const totalTrabajos = trabajos.reduce((acc, t) => acc + Number(t.precio || 0), 0);
  const totalRefacciones = refacciones.reduce((acc, r) => acc + (Number(r.cantidad || 1) * Number(r.precio_unitario || 0)), 0);
  const totalRemision = totalTrabajos + totalRefacciones;

  // Atajos de notas rápidas
  const appendQuickNote = (tag) => {
    setObservaciones(prev => prev ? `${prev} · ${tag}` : tag);
  };

  // Enviar / Emitir Remisión
  const handleSubmitRemision = async (e) => {
    e.preventDefault();
    if (!idVehiculo) {
      toast.warning('Por favor selecciona un vehículo para emitir la orden');
      return;
    }
    if (trabajos.length === 0 && refacciones.length === 0) {
      toast.warning('Agrega al menos un servicio o refacción a la orden');
      return;
    }

    try {
      setSubmitting(true);

      const checklistPredeterminado = [
        { id: 'aceite', item: 'Nivel y calidad de aceite de motor', estado: 'Pendiente', nota: '' },
        { id: 'frenos', item: 'Estado de balatas y discos de freno', estado: 'Pendiente', nota: '' },
        { id: 'llantas', item: 'Presión y desgaste de neumáticos', estado: 'Pendiente', nota: '' },
        { id: 'bateria', item: 'Voltaje y limpieza de bornes de batería', estado: 'Pendiente', nota: '' },
        { id: 'refrigerante', item: 'Nivel de anticongelante y fuga de mangueras', estado: 'Pendiente', nota: '' },
        { id: 'filtros', item: 'Filtro de aire y filtro de cabina', estado: 'Pendiente', nota: '' },
        { id: 'luces', item: 'Sistema de luces (Altas, Bajas, Intermitentes, Stop)', estado: 'Pendiente', nota: '' },
        { id: 'suspension', item: 'Amortiguadores y bujes de suspensión', estado: 'Pendiente', nota: '' },
      ];

      const serviciosPayload = trabajos.map(t => ({
        id: t.id,
        nombre: t.nombre,
        precio: t.precio,
        descripcion: t.descripcion
      }));

      const productosPayload = refacciones.map(r => ({
        id: r.id,
        nombre: r.nombre,
        cantidad: r.cantidad,
        precio: r.precio_unitario
      }));

      const payload = {
        idVehiculos: Number(idVehiculo),
        tecnico: tecnicoNombre || 'Técnico de taller',
        kilometraje: kilometraje || '0',
        estado: 'Pendiente de Aprobación',
        fecha: fecha,
        observaciones: observaciones || 'Orden de servicio generada en estación técnica. Pendiente de aprobación.',
        costo_final: totalRemision,
        checklist: checklistPredeterminado,
        servicios: serviciosPayload,
        productos: productosPayload
      };

      await createMantenimiento(payload);

      if (selectedCitaId) {
        await updateCita(selectedCitaId, { estado: 'Atendida' });
      }

      toast.success('¡Orden de Servicio emitida con éxito! Enviada a Mantenimiento para aprobación.');
      resetForm();
    } catch (err) {
      console.error('Error al emitir orden de servicio:', err);
      toast.error(err.message || 'Error al emitir la Orden de Servicio');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setClienteCorreo('');
    setIdVehiculo('');
    setKilometraje('');
    setObservaciones('');
    setTrabajos([]);
    setRefacciones([]);
    setSelectedCitaId('');
    setSelectedServicioId('');
    setSelectedProductoId('');
    setCurrentStep(1);
  };

  const STEPS = [
    { num: 1, short: 'Recepción', title: 'Recepción de la unidad', desc: 'Identifica al cliente, vehículo y técnico emisor.' },
    { num: 2, short: 'Diagnóstico técnico', title: 'Diagnóstico técnico', desc: 'Documenta la inspección de la unidad.' },
    { num: 3, short: 'Mano de obra y refacciones', title: 'Estimación y repuestos', desc: 'Prepara mano de obra y requisición de refacciones.' },
    { num: 4, short: 'Validación administrativa', title: 'Validación administrativa', desc: 'Revisa la información antes de autorizar.' },
  ];

  const canContinueStep1 = Boolean(clienteCorreo && idVehiculo);

  return (
    <AdminLayout activeTab="remision">
      <div className="px-4 sm:px-8 py-7 max-w-[1240px] mx-auto w-full text-left">

        {/* Encabezado limpio */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
                Orden de servicio
              </h1>
              <span className="px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200/80 text-xs font-semibold">
                Preliminar
              </span>
            </div>
            <p className="text-slate-500 text-xs sm:text-sm mt-1">
              Recepción, diagnóstico técnico y estimación para validación administrativa.
            </p>
          </div>

          <button
            type="button"
            onClick={resetForm}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition border border-slate-200 shadow-xs w-fit"
          >
            <svg className="w-3.5 h-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Limpiar
          </button>
        </div>

        {/* Barra de 4 pasos */}
        <div className="bg-white rounded-2xl border border-slate-200/80 px-5 py-4 mb-6 shadow-xs">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {STEPS.map((st) => {
              const isActive = currentStep === st.num;
              const isDone = currentStep > st.num;
              return (
                <button
                  key={st.num}
                  type="button"
                  onClick={() => setCurrentStep(st.num)}
                  className="flex items-center gap-2.5 text-left group"
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                      isActive
                        ? 'bg-[#1D64F2] text-white'
                        : isDone
                          ? 'bg-[#DCE8FF] text-[#1D64F2]'
                          : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200'
                    }`}
                  >
                    {isDone ? (
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      st.num
                    )}
                  </span>
                  <span
                    className={`text-xs truncate transition-colors ${
                      isActive
                        ? 'font-bold text-slate-900'
                        : isDone
                          ? 'font-semibold text-slate-700'
                          : 'font-medium text-slate-400 group-hover:text-slate-600'
                    }`}
                  >
                    {st.short}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl p-16 text-center shadow-xs border border-slate-200/80">
            <div className="inline-block animate-spin rounded-full h-9 w-9 border-4 border-[#1D64F2] border-t-transparent mb-4" />
            <p className="text-slate-500 font-medium text-sm">Cargando inventarios, vehículos y catálogos...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmitRemision} className="grid grid-cols-1 lg:grid-cols-[1fr_290px] gap-6 items-start">

            {/* COLUMNA IZQUIERDA: Contenido del paso activo */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-7 shadow-xs">

              {/* PASO 1: RECEPCIÓN */}
              {currentStep === 1 && (
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Datos de recepción y unidad</h2>
                  <p className="text-xs text-slate-500 mt-0.5 mb-5">
                    Selecciona el cliente y el vehículo a inspeccionar.
                  </p>

                  {/* Caja opcional de cita agendada */}
                  <div className="bg-[#F0F5FF] border border-[#DBEAFE] rounded-xl p-4 mb-6">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-[#1D64F2]">¿Viene con cita?</span>
                      <span className="text-[11px] text-slate-400 font-medium">Opcional</span>
                    </div>
                    <select
                      value={selectedCitaId}
                      onChange={(e) => handleCitaSelect(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">
                        {citasPendientes.length > 0 ? 'Seleccionar cita agendada...' : 'No hay citas pendientes disponibles'}
                      </option>
                      {citasPendientes.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.parsedCliente} • {c.parsedVehiculo} ({c.fecha})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Grid de 2 columnas */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Cliente registrado <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={clienteCorreo}
                        onChange={(e) => {
                          setClienteCorreo(e.target.value);
                          setIdVehiculo('');
                        }}
                        required
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="">Seleccionar cliente</option>
                        {clientes.map(c => (
                          <option key={c.id || c.email} value={c.email}>
                            {c.name || c.nombre} ({c.email})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Vehículo en taller <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={idVehiculo}
                        onChange={(e) => setIdVehiculo(e.target.value)}
                        required
                        disabled={!clienteCorreo}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-50 disabled:text-slate-400"
                      >
                        <option value="">
                          {!clienteCorreo
                            ? 'Selecciona primero el cliente'
                            : vehiculosCliente.length === 0
                              ? 'Sin vehículos registrados'
                              : 'Seleccionar vehículo'}
                        </option>
                        {vehiculosCliente.map(v => (
                          <option key={v.idVehiculos} value={v.idVehiculos}>
                            {v.marca || ''} {v.modelo || ''} ({v.anio || 'S/D'}) • Placa: {v.placa || 'S/N'}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Técnico emisor
                      </label>
                      <select
                        value={tecnicoNombre}
                        onChange={(e) => setTecnicoNombre(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="">Seleccionar técnico</option>
                        {tecnicos.map(t => (
                          <option key={t.id || t.email} value={t.name}>
                            {t.name}
                          </option>
                        ))}
                        {currentUser?.name && !tecnicos.some(t => t.name === currentUser.name) && (
                          <option value={currentUser.name}>{currentUser.name}</option>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Fecha de entrada
                      </label>
                      <input
                        type="date"
                        value={fecha}
                        onChange={(e) => setFecha(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Kilometraje actual (odómetro)
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          placeholder="Ej. 64250"
                          value={kilometraje}
                          onChange={(e) => setKilometraje(e.target.value)}
                          className="w-full px-3.5 py-2.5 pr-11 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                        <span className="absolute inset-y-0 right-3.5 flex items-center text-xs font-medium text-slate-400 pointer-events-none">
                          km
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1.5">
                        Registra la lectura actual del odómetro.
                      </p>
                    </div>

                    <div className="flex items-start sm:pt-7">
                      <span className="text-[11px] text-slate-400">* Campos obligatorios</span>
                    </div>
                  </div>

                  {/* Ficha resumida del vehículo seleccionado */}
                  {vehiculoSeleccionado && (
                    <div className="mt-5 p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-bold tracking-wider text-slate-900">
                          {vehiculoSeleccionado.placa || 'S/N'}
                        </span>
                        <div>
                          <div className="text-sm font-bold text-slate-900">
                            {vehiculoSeleccionado.marca} {vehiculoSeleccionado.modelo} {vehiculoSeleccionado.anio || ''}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {vehiculoSeleccionado.color ? `Color: ${vehiculoSeleccionado.color}` : 'Unidad seleccionada'}
                            {vehiculoSeleccionado.vin ? ` · VIN: ${vehiculoSeleccionado.vin}` : ''}
                          </div>
                        </div>
                      </div>
                      {clienteSeleccionado && (
                        <div className="text-xs text-slate-600">
                          <span className="font-semibold text-slate-900">{clienteSeleccionado.name}</span>
                          {clienteSeleccionado.phone ? ` · ${clienteSeleccionado.phone}` : ''}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Footer del paso 1 */}
                  <div className="mt-7 pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <span className="text-xs text-slate-400">
                      {canContinueStep1
                        ? 'Datos de recepción completos.'
                        : 'Selecciona cliente y vehículo para continuar.'}
                    </span>
                    <button
                      type="button"
                      disabled={!canContinueStep1}
                      onClick={() => setCurrentStep(2)}
                      className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 ${
                        canContinueStep1
                          ? 'bg-[#1D64F2] hover:bg-blue-700 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <span>Continuar a diagnóstico</span>
                      <span>→</span>
                    </button>
                  </div>
                </div>
              )}

              {/* PASO 2: DIAGNÓSTICO TÉCNICO */}
              {currentStep === 2 && (
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Diagnóstico técnico</h2>
                  <p className="text-xs text-slate-500 mt-0.5 mb-5">
                    Documenta las observaciones, hallazgos y notas de inspección de la unidad.
                  </p>

                  <div className="space-y-4">
                    <div>
                      <span className="block text-xs font-semibold text-slate-700 mb-2">
                        Insertar nota rápida
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {[
                          'Falla reportada por cliente',
                          'Fuga detectada en motor',
                          'Balatas al límite (15%)',
                          'Ruidos en suspensión delantera',
                          'Servicio preventivo completado',
                          'Requiere alineación y balanceo'
                        ].map((tag, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => appendQuickNote(tag)}
                            className="text-xs font-medium bg-slate-100 hover:bg-[#EEF4FF] hover:text-[#1D64F2] text-slate-700 px-3 py-1.5 rounded-lg transition-colors"
                          >
                            + {tag}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Observaciones y hallazgos del técnico
                      </label>
                      <textarea
                        rows="5"
                        placeholder="Escribe aquí las observaciones técnicas del vehículo, recomendaciones para el cliente o detalles para la refaccionaria..."
                        value={observaciones}
                        onChange={(e) => setObservaciones(e.target.value)}
                        className="w-full p-3.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                      <p className="text-[11px] text-slate-400 mt-1.5">
                        Estas notas quedarán registradas en el historial del expediente automotriz.
                      </p>
                    </div>
                  </div>

                  <div className="mt-7 pt-5 border-t border-slate-100 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition-colors"
                    >
                      ← Volver a recepción
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(3)}
                      className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-[#1D64F2] hover:bg-blue-700 text-white shadow-sm transition-colors"
                    >
                      Continuar a mano de obra →
                    </button>
                  </div>
                </div>
              )}

              {/* PASO 3: MANO DE OBRA Y REFACCIONES */}
              {currentStep === 3 && (
                <div className="space-y-8">
                  {/* Bloque Servicios / Mano de Obra */}
                  <div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">Mano de obra y servicios</h2>
                        <p className="text-xs text-slate-500">Define los trabajos técnicos asignados a la unidad.</p>
                      </div>
                      <span className="text-xs font-bold text-[#1D64F2]">
                        Subtotal: ${totalTrabajos.toLocaleString()} MXN
                      </span>
                    </div>

                    <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1 mb-3">
                      <button
                        type="button"
                        onClick={() => setModoServicio('catalogo')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${modoServicio === 'catalogo' ? 'bg-white text-[#1D64F2] shadow-xs' : 'text-slate-600'}`}
                      >
                        Catálogo de servicios
                      </button>
                      <button
                        type="button"
                        onClick={() => setModoServicio('custom')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${modoServicio === 'custom' ? 'bg-white text-[#1D64F2] shadow-xs' : 'text-slate-600'}`}
                      >
                        + Labor personalizada
                      </button>
                    </div>

                    <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 mb-4">
                      {modoServicio === 'catalogo' ? (
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <select
                            value={selectedServicioId}
                            onChange={(e) => setSelectedServicioId(e.target.value)}
                            className="flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            <option value="">Selecciona un servicio del taller...</option>
                            {serviciosDb.map(s => (
                              <option key={s.id} value={s.id}>
                                {s.nombre} — ${Number(s.manoObra || s.mano_obra || s.costo || 0).toLocaleString()} MXN
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={agregarServicioCatalogo}
                            disabled={!selectedServicioId}
                            className="px-4 py-2.5 bg-[#1D64F2] hover:bg-blue-700 disabled:opacity-40 text-white font-semibold text-xs rounded-xl transition"
                          >
                            + Agregar
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            type="text"
                            placeholder="Nombre del trabajo o diagnóstico..."
                            value={servicioCustom.nombre}
                            onChange={(e) => setServicioCustom({ ...servicioCustom, nombre: e.target.value })}
                            className="flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <input
                            type="number"
                            placeholder="Costo MXN"
                            value={servicioCustom.precio}
                            onChange={(e) => setServicioCustom({ ...servicioCustom, precio: e.target.value })}
                            className="w-full sm:w-32 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <button
                            type="button"
                            onClick={agregarServicioCustom}
                            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition"
                          >
                            + Añadir
                          </button>
                        </div>
                      )}
                    </div>

                    {trabajos.length > 0 ? (
                      <div className="overflow-hidden border border-slate-200/80 rounded-xl">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-3.5">Servicio</th>
                              <th className="py-2.5 px-3.5 text-right">Costo</th>
                              <th className="py-2.5 px-3.5 text-center w-14">Quitar</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {trabajos.map((t, idx) => (
                              <tr key={idx}>
                                <td className="py-2.5 px-3.5 font-semibold text-slate-800">{t.nombre}</td>
                                <td className="py-2.5 px-3.5 text-right font-bold text-slate-900">
                                  ${Number(t.precio).toLocaleString()} MXN
                                </td>
                                <td className="py-2.5 px-3.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() => eliminarTrabajo(t.id)}
                                    className="text-slate-400 hover:text-red-600 p-1"
                                  >
                                    ✕
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 text-center py-4 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
                        Sin servicios agregados todavía.
                      </p>
                    )}
                  </div>

                  {/* Bloque Refacciones */}
                  <div className="pt-6 border-t border-slate-100">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                      <div>
                        <h3 className="text-base font-bold text-slate-900">Refacciones y materiales</h3>
                        <p className="text-xs text-slate-500">Repuestos de almacén o compra especial.</p>
                      </div>
                      <span className="text-xs font-bold text-[#1D64F2]">
                        Subtotal: ${totalRefacciones.toLocaleString()} MXN
                      </span>
                    </div>

                    <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1 mb-3">
                      <button
                        type="button"
                        onClick={() => setModoRefaccion('inventario')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${modoRefaccion === 'inventario' ? 'bg-white text-[#1D64F2] shadow-xs' : 'text-slate-600'}`}
                      >
                        Inventario de taller
                      </button>
                      <button
                        type="button"
                        onClick={() => setModoRefaccion('custom')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${modoRefaccion === 'custom' ? 'bg-white text-[#1D64F2] shadow-xs' : 'text-slate-600'}`}
                      >
                        + Pieza especial
                      </button>
                    </div>

                    <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 mb-4">
                      {modoRefaccion === 'inventario' ? (
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <select
                            value={selectedProductoId}
                            onChange={(e) => setSelectedProductoId(e.target.value)}
                            className="flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            <option value="">Seleccionar refacción del almacén...</option>
                            {productosDb.map(p => (
                              <option key={p.idproductos} value={p.idproductos}>
                                {p.nombre} — ${Number(p.precio_unitario || 0).toLocaleString()} MXN (Stock: {p.stock_actual ?? '0'})
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min="1"
                            value={cantProducto}
                            onChange={(e) => setCantProducto(Math.max(1, Number(e.target.value)))}
                            className="w-full sm:w-20 text-center px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 outline-none"
                          />
                          <button
                            type="button"
                            onClick={agregarRefaccionCatalogo}
                            disabled={!selectedProductoId}
                            className="px-4 py-2.5 bg-[#1D64F2] hover:bg-blue-700 disabled:opacity-40 text-white font-semibold text-xs rounded-xl transition"
                          >
                            + Agregar
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            type="text"
                            placeholder="Nombre de la refacción..."
                            value={productoCustom.nombre}
                            onChange={(e) => setProductoCustom({ ...productoCustom, nombre: e.target.value })}
                            className="flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none"
                          />
                          <input
                            type="number"
                            placeholder="Precio U."
                            value={productoCustom.precio}
                            onChange={(e) => setProductoCustom({ ...productoCustom, precio: e.target.value })}
                            className="w-full sm:w-28 px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none"
                          />
                          <input
                            type="number"
                            min="1"
                            value={productoCustom.cantidad}
                            onChange={(e) => setProductoCustom({ ...productoCustom, cantidad: Math.max(1, Number(e.target.value)) })}
                            className="w-full sm:w-20 text-center px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none"
                          />
                          <button
                            type="button"
                            onClick={agregarRefaccionCustom}
                            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition"
                          >
                            + Pedir
                          </button>
                        </div>
                      )}
                    </div>

                    {refacciones.length > 0 ? (
                      <div className="overflow-hidden border border-slate-200/80 rounded-xl">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-3.5">Refacción</th>
                              <th className="py-2.5 px-3.5 text-center">Cant.</th>
                              <th className="py-2.5 px-3.5 text-right">Importe</th>
                              <th className="py-2.5 px-3.5 text-center w-14">Quitar</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {refacciones.map((r, idx) => (
                              <tr key={idx}>
                                <td className="py-2.5 px-3.5 font-semibold text-slate-800">{r.nombre}</td>
                                <td className="py-2.5 px-3.5 text-center">
                                  <div className="inline-flex items-center gap-1.5 bg-slate-100 rounded-lg px-1.5 py-0.5">
                                    <button type="button" onClick={() => updateRefaccionCantidad(r.id, -1)} className="px-1 font-bold text-slate-600">-</button>
                                    <span className="font-bold text-slate-900 min-w-[18px]">{r.cantidad}</span>
                                    <button type="button" onClick={() => updateRefaccionCantidad(r.id, 1)} className="px-1 font-bold text-slate-600">+</button>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-bold text-slate-900">
                                  ${(Number(r.cantidad) * Number(r.precio_unitario)).toLocaleString()} MXN
                                </td>
                                <td className="py-2.5 px-3.5 text-center">
                                  <button type="button" onClick={() => eliminarRefaccion(r.id)} className="text-slate-400 hover:text-red-600 p-1">✕</button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 text-center py-4 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
                        Sin refacciones agregadas (opcional).
                      </p>
                    )}
                  </div>

                  <div className="pt-5 border-t border-slate-100 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(2)}
                      className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition-colors"
                    >
                      ← Volver a diagnóstico
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(4)}
                      className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-[#1D64F2] hover:bg-blue-700 text-white shadow-sm transition-colors"
                    >
                      Continuar a validación →
                    </button>
                  </div>
                </div>
              )}

              {/* PASO 4: VALIDACIÓN ADMINISTRATIVA */}
              {currentStep === 4 && (
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Validación administrativa</h2>
                  <p className="text-xs text-slate-500 mt-0.5 mb-5">
                    Revisa toda la información antes de emitir la orden de servicio a Mantenimiento.
                  </p>

                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">Cliente</span>
                        <span className="font-bold text-slate-900 text-sm">{clienteSeleccionado?.name || clienteCorreo || 'No seleccionado'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">Vehículo</span>
                        <span className="font-bold text-slate-900 text-sm">
                          {vehiculoSeleccionado
                            ? `${vehiculoSeleccionado.marca || ''} ${vehiculoSeleccionado.modelo || ''} ${vehiculoSeleccionado.anio || ''}`.trim()
                            : 'No seleccionado'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">Fecha / Odómetro</span>
                        <span className="font-semibold text-slate-800">{fecha} · {kilometraje ? `${kilometraje} km` : 'Sin lectura'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">Técnico emisor</span>
                        <span className="font-semibold text-slate-800">{tecnicoNombre || 'Administrador'}</span>
                      </div>
                    </div>

                    {observaciones && (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block mb-1">Diagnóstico y observaciones</span>
                        <p className="text-slate-700 leading-relaxed">{observaciones}</p>
                      </div>
                    )}

                    <div className="p-5 rounded-xl bg-[#F4F7FE] border border-[#DBEAFE] space-y-2">
                      <div className="flex justify-between text-slate-600">
                        <span>Mano de obra ({trabajos.length} trabajos)</span>
                        <span className="font-semibold text-slate-900">${totalTrabajos.toLocaleString()} MXN</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Refacciones ({refacciones.length} piezas)</span>
                        <span className="font-semibold text-slate-900">${totalRefacciones.toLocaleString()} MXN</span>
                      </div>
                      <div className="pt-3 mt-2 border-t border-blue-200/70 flex justify-between items-baseline">
                        <span className="font-bold text-slate-800 text-sm">Total estimado</span>
                        <span className="text-2xl font-extrabold text-[#1D64F2]">
                          ${totalRemision.toLocaleString()} <span className="text-xs font-semibold text-slate-500">MXN</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-7 pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(3)}
                      className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition-colors"
                    >
                      ← Volver a estimación
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full sm:w-auto px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-[#1D64F2] hover:bg-blue-700 text-white shadow-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {submitting ? 'Emitiendo orden...' : 'Emitir orden de servicio →'}
                    </button>
                  </div>
                </div>
              )}

            </div>

            {/* COLUMNA DERECHA: Técnico a cargo + Flujo de la orden */}
            <div className="space-y-4">
              <div className="bg-[#101C3D] text-white rounded-2xl p-5 shadow-sm">
                <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                  Técnico a cargo
                </div>
                <div className="text-lg font-bold text-white mt-1 truncate">
                  {tecnicoNombre || currentUser?.name || 'Administrador'}
                </div>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                  Estación de trabajo técnica y refaccionaria.
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900 mb-4">Flujo de la orden</h3>
                <div className="space-y-4">
                  {STEPS.map((st) => {
                    const isActive = currentStep === st.num;
                    return (
                      <button
                        key={st.num}
                        type="button"
                        onClick={() => setCurrentStep(st.num)}
                        className="w-full flex items-start gap-3 text-left group"
                      >
                        <span className={`text-[11px] font-bold mt-0.5 ${isActive ? 'text-[#1D64F2]' : 'text-slate-400'}`}>
                          {String(st.num).padStart(2, '0')}
                        </span>
                        <div>
                          <div className={`text-xs font-bold transition-colors ${isActive ? 'text-slate-900' : 'text-slate-700 group-hover:text-[#1D64F2]'}`}>
                            {st.title}
                          </div>
                          <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
                            {st.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {totalRemision > 0 && (
                  <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium">Total estimado</span>
                    <span className="font-bold text-[#1D64F2]">${totalRemision.toLocaleString()} MXN</span>
                  </div>
                )}
              </div>
            </div>

          </form>
        )}

      </div>
    </AdminLayout>
  );
}
