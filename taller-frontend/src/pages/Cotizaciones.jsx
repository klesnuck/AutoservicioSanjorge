import { useState, useEffect, useMemo } from 'react';
import AdminLayout from '../layouts/AdminLayout';
import { useToast } from '../components/Toast';
import {
  fetchCotizaciones,
  createCotizacion,
  fetchServicios,
  fetchVehiculos,
  deleteCotizacion,
} from '../utils/api';

const PAGE_SIZE = 10;

const formatMoney = (v) =>
  Number(v || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function Cotizaciones() {
  const toast = useToast();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [cotizaciones, setCotizaciones] = useState([]);
  const [serviciosList, setServiciosList] = useState([]);
  const [loadingQuotes, setLoadingQuotes] = useState(true);
  const [detalleModal, setDetalleModal] = useState(null);
  const [vehiculosTodos, setVehiculosTodos] = useState([]);
  const [vehiculosCliente, setVehiculosCliente] = useState([]);

  // Filtros y pestañas
  const [estadoTab, setEstadoTab] = useState('Todas'); // 'Todas' | 'Pendiente' | 'Aceptada' | 'Enviada'
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);

  // Estado Modal Nueva Cotización
  const [newQuoteForm, setNewQuoteForm] = useState({
    cliente: '',
    email: '',
    vehiculo: '',
    idVehiculos: '',
    servicios: [],
    manoObra: '',
    refacciones: '',
    validaHasta: new Date().toISOString().slice(0, 10),
  });

  const loadCotizaciones = async () => {
    setLoadingQuotes(true);
    try {
      const data = await fetchCotizaciones();
      const mapped = (Array.isArray(data) ? data : []).map((item) => {
        let extrCliente = item.cliente;
        let extrVehiculo = item.vehiculo;
        let extrServicio = item.servicio;
        let extrEmail = item.email;

        if (item.detalles && item.detalles.includes('Cliente:')) {
          const parts = item.detalles.split(' | ');
          parts.forEach((p) => {
            if (p.startsWith('Cliente:')) {
              const cInfo = p.replace('Cliente:', '').split('-');
              extrCliente = cInfo[0].trim();
              if (cInfo[1]) extrEmail = cInfo[1].trim();
            }
            if (p.startsWith('Vehículo:')) {
              extrVehiculo = p.replace('Vehículo:', '').trim();
            }
            if (p.startsWith('Servicios:')) {
              extrServicio = p.replace('Servicios:', '').trim();
            }
          });
        }

        const finalCliente =
          extrCliente && extrCliente.trim() !== '' ? extrCliente : 'Cliente sin registro';

        return {
          ...item,
          id: item.id,
          cliente: finalCliente,
          email: extrEmail || '',
          servicio: extrServicio || 'Servicio no asignado',
          vehiculo: extrVehiculo || 'Vehículo no asignado',
          estado: item.estado || 'Pendiente',
          fecha: item.fecha ? new Date(item.fecha).toLocaleDateString('es-MX') : 'Sin fecha',
          validaHasta: item.fecha ? new Date(item.fecha).toLocaleDateString('es-MX') : 'Sin fecha',
          manoObra: Number(item.totalEstimado || 0),
          refacciones: 0,
          total: Number(item.totalEstimado || 0),
        };
      });
      setCotizaciones(mapped);
    } catch (error) {
      console.error('Error cargando cotizaciones:', error);
      setCotizaciones([]);
    } finally {
      setLoadingQuotes(false);
    }
  };

  useEffect(() => {
    loadCotizaciones();
    fetchServicios()
      .then((data) => {
        const mapped = (Array.isArray(data) ? data : []).map((s) => {
          const id = s.id ?? s.idservicios ?? s.idServicios;
          const manoObra = Number(s.manoObra ?? s.manoobra ?? s.mano_obra ?? s.costo ?? 0);
          const refacciones = Number(
            s.refaccionesEstimadas ?? s.refaccionesestimadas ?? s.refacciones_estimadas ?? 0
          );
          return {
            id,
            nombre: s.nombre,
            manoObra,
            refacciones,
            total: manoObra + refacciones,
          };
        });
        setServiciosList(mapped);
      })
      .catch(console.error);
    fetchVehiculos()
      .then((data) => setVehiculosTodos(Array.isArray(data) ? data : []))
      .catch(console.error);
  }, []);

  const stats = useMemo(() => {
    const activas = cotizaciones.length;
    const aceptadas = cotizaciones.filter((c) => c.estado === 'Aceptada').length;
    const pendientes = cotizaciones.filter(
      (c) => c.estado === 'Pendiente' || c.estado === 'Enviada'
    ).length;
    const valorTotal = cotizaciones.reduce((sum, c) => sum + Number(c.total || 0), 0);
    return { activas, aceptadas, pendientes, valorTotal };
  }, [cotizaciones]);

  const cotizacionesFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return cotizaciones.filter((c) => {
      const matchEstado = estadoTab === 'Todas' || c.estado === estadoTab;
      const matchQuery =
        !q ||
        String(c.id || '').includes(q) ||
        (c.cliente || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.vehiculo || '').toLowerCase().includes(q) ||
        (c.servicio || '').toLowerCase().includes(q);
      return matchEstado && matchQuery;
    });
  }, [cotizaciones, estadoTab, busqueda]);

  const totalPaginas = Math.max(1, Math.ceil(cotizacionesFiltradas.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const cotizacionesPaginadas = cotizacionesFiltradas.slice(
    (paginaSegura - 1) * PAGE_SIZE,
    paginaSegura * PAGE_SIZE
  );

  const handleNewQuoteChange = (field, value) => {
    setNewQuoteForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleEmailChange = (email) => {
    handleNewQuoteChange('email', email);
    handleNewQuoteChange('vehiculo', '');
    handleNewQuoteChange('idVehiculos', '');
    if (email) {
      const matches = vehiculosTodos.filter(
        (v) => (v.propietario_correo || '').toLowerCase() === email.toLowerCase()
      );
      setVehiculosCliente(matches);
    } else {
      setVehiculosCliente([]);
    }
  };

  const handleCreateQuote = async (e) => {
    if (e) e.preventDefault();
    if (!newQuoteForm.cliente.trim()) {
      toast.warning('Ingresa el nombre del cliente.');
      return;
    }

    const totalEstimado =
      Number(newQuoteForm.manoObra || 0) + Number(newQuoteForm.refacciones || 0);
    const sNombres =
      serviciosList
        .filter((s) => newQuoteForm.servicios.includes(s.id))
        .map((s) => s.nombre)
        .join(', ') || 'Cotización General';
    const vehiculoLabel = newQuoteForm.vehiculo || 'No especificado';
    const detallesStr = `Cliente: ${newQuoteForm.cliente} - ${newQuoteForm.email} | Vehículo: ${vehiculoLabel} | Servicios: ${sNombres}`;

    try {
      await createCotizacion({
        idUsuarios: null,
        idVehiculos: newQuoteForm.idVehiculos || null,
        idServicios: null,
        idProductos: null,
        total_estimado: totalEstimado,
        fecha: newQuoteForm.validaHasta || new Date().toISOString().slice(0, 10),
        detalles: detallesStr,
        estado: 'Pendiente',
      });
      setIsModalOpen(false);
      setNewQuoteForm({
        cliente: '',
        email: '',
        vehiculo: '',
        idVehiculos: '',
        servicios: [],
        manoObra: '',
        refacciones: '',
        validaHasta: new Date().toISOString().slice(0, 10),
      });
      setVehiculosCliente([]);
      loadCotizaciones();
      toast.success('Cotización creada correctamente.');
    } catch (error) {
      console.error('No se pudo crear la cotización:', error);
      toast.error('Error al crear la cotización. Intenta de nuevo.');
    }
  };

  const handleDeleteQuote = async (id) => {
    if (!window.confirm('¿Estás seguro de que deseas eliminar esta cotización?')) return;
    try {
      await deleteCotizacion(id);
      loadCotizaciones();
      setDetalleModal(null);
      toast.success('Cotización eliminada correctamente.');
    } catch (error) {
      console.error('Error al eliminar cotización:', error);
      toast.error(error.message || 'Error desconocido', 'No se pudo eliminar');
    }
  };

  const getStatusClass = (status) => {
    switch (status) {
      case 'Aceptada':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-200/70';
      case 'Enviada':
        return 'bg-[#EEF4FF] text-[#1D64F2] border border-[#BFDBFE]';
      default:
        return 'bg-amber-50 text-amber-800 border border-amber-200/70';
    }
  };

  return (
    <AdminLayout activeTab="cotizaciones">
      <div className="px-4 sm:px-6 py-5 w-full text-left space-y-5">
        {/* Encabezado formal */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#101C3D] tracking-tight">
              Cotizaciones
            </h1>
            <p className="text-slate-500 text-xs mt-0.5">
              Consulta, crea y administra presupuestos emitidos para los clientes del taller.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="self-start sm:self-auto px-4 py-2 rounded-md bg-[#1D64F2] hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            + Nueva cotización
          </button>
        </div>

        {/* 4 KPIs formales */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Cotizaciones registradas
            </div>
            <div className="text-2xl font-extrabold text-[#101C3D] mt-1 tabular-nums">
              {stats.activas}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Aceptadas
            </div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
              {stats.aceptadas}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Pendientes
            </div>
            <div className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
              {stats.pendientes}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-md p-4">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Valor total cotizado
            </div>
            <div className="text-2xl font-extrabold text-[#1D64F2] mt-1 tabular-nums">
              ${Math.round(stats.valorTotal).toLocaleString('es-MX')}
            </div>
          </div>
        </div>

        {/* Contenedor principal con pestañas de estado + buscador + tabla formal */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          {/* Pestañas de estado */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#F8FAFC] px-4">
            <div className="flex items-center">
              {['Todas', 'Pendiente', 'Aceptada', 'Enviada'].map((st) => {
                const active = estadoTab === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setEstadoTab(st);
                      setPagina(1);
                    }}
                    className={`px-3.5 py-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1D64F2] text-[#1D64F2] bg-white'
                        : 'border-transparent text-slate-500 hover:text-[#101C3D]'
                    }`}
                  >
                    {st === 'Todas' ? 'Todas' : `${st}s`}
                  </button>
                );
              })}
            </div>

            <div className="py-2 w-full sm:w-72">
              <input
                type="text"
                value={busqueda}
                onChange={(e) => {
                  setBusqueda(e.target.value);
                  setPagina(1);
                }}
                placeholder="Buscar por folio, cliente, vehículo o servicio..."
                className="w-full px-3 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-800 outline-none focus:border-[#1D64F2]"
              />
            </div>
          </div>

          {/* Tabla formal */}
          {loadingQuotes ? (
            <div className="p-12 text-center text-xs text-slate-400">
              Cargando cotizaciones...
            </div>
          ) : cotizacionesFiltradas.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-400">
              No se encontraron cotizaciones con los filtros seleccionados.
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[780px]">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="py-2.5 px-4">Folio</th>
                      <th className="py-2.5 px-3">Cliente</th>
                      <th className="py-2.5 px-3">Vehículo</th>
                      <th className="py-2.5 px-3">Servicios</th>
                      <th className="py-2.5 px-3">Fecha</th>
                      <th className="py-2.5 px-3">Estado</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                      <th className="py-2.5 px-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cotizacionesPaginadas.map((cot) => (
                      <tr key={cot.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-bold text-[#1D64F2] whitespace-nowrap">
                          #{cot.id}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#101C3D]">{cot.cliente}</div>
                          {cot.email && (
                            <div className="text-[11px] text-slate-400 truncate max-w-[190px]">
                              {cot.email}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-700 whitespace-nowrap">
                          {cot.vehiculo}
                        </td>
                        <td className="py-3 px-3 text-slate-600 max-w-[220px]">
                          <div className="truncate" title={cot.servicio}>
                            {cot.servicio}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-500 whitespace-nowrap">{cot.fecha}</td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${getStatusClass(cot.estado)}`}
                          >
                            {cot.estado}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-[#101C3D] tabular-nums whitespace-nowrap">
                          ${formatMoney(cot.total)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setDetalleModal(cot)}
                              className="text-xs font-semibold text-[#1D64F2] hover:underline cursor-pointer"
                            >
                              Ver detalles
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteQuote(cot.id)}
                              className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                            >
                              Eliminar
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Paginación */}
              <div className="px-4 py-3 border-t border-slate-200 bg-[#F8FAFC] flex items-center justify-between text-xs text-slate-500">
                <span>
                  Mostrando {(paginaSegura - 1) * PAGE_SIZE + 1}–
                  {Math.min(paginaSegura * PAGE_SIZE, cotizacionesFiltradas.length)} de{' '}
                  {cotizacionesFiltradas.length} cotizaciones
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={paginaSegura <= 1}
                    onClick={() => setPagina((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    ‹ Anterior
                  </button>
                  <span className="font-medium text-slate-600">
                    Página {paginaSegura} de {totalPaginas}
                  </span>
                  <button
                    type="button"
                    disabled={paginaSegura >= totalPaginas}
                    onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                    className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Siguiente ›
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Modal: Detalle de Cotización (estilo formal ERP) */}
      {detalleModal && (
        <div className="fixed inset-0 bg-black/50 z-[150] flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-xl w-full max-w-lg overflow-hidden border border-slate-200 text-left">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Cotización · Folio #{detalleModal.id}
                </div>
                <h2 className="text-base font-bold text-[#101C3D] mt-0.5">
                  Detalle de cotización
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetalleModal(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded hover:bg-slate-200/60 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="border border-slate-200 rounded-md p-3.5 grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Cliente</div>
                  <div className="font-semibold text-[#101C3D] mt-0.5">{detalleModal.cliente}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Correo</div>
                  <div className="font-medium text-slate-700 mt-0.5 break-all">
                    {detalleModal.email || 'No registrado'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Vehículo</div>
                  <div className="font-semibold text-[#101C3D] mt-0.5">{detalleModal.vehiculo}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Estado</div>
                  <span
                    className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[11px] font-semibold ${getStatusClass(detalleModal.estado)}`}
                  >
                    {detalleModal.estado}
                  </span>
                </div>
                <div className="col-span-2">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Servicio(s)</div>
                  <div className="font-medium text-slate-800 mt-0.5">{detalleModal.servicio}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Fecha emisión</div>
                  <div className="font-medium text-slate-700 mt-0.5">{detalleModal.fecha}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Válida hasta</div>
                  <div className="font-medium text-slate-700 mt-0.5">{detalleModal.validaHasta}</div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-md p-3.5 bg-[#F8FAFC] space-y-1.5">
                <div className="flex justify-between text-slate-600">
                  <span>Mano de obra</span>
                  <span className="font-semibold text-[#101C3D] tabular-nums">
                    ${formatMoney(detalleModal.manoObra)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600 pb-2 border-b border-slate-200">
                  <span>Refacciones</span>
                  <span className="font-semibold text-[#101C3D] tabular-nums">
                    ${formatMoney(detalleModal.refacciones)}
                  </span>
                </div>
                <div className="flex justify-between items-baseline pt-1">
                  <span className="font-bold text-[#101C3D]">Total estimado</span>
                  <span className="text-base font-extrabold text-[#1D64F2] tabular-nums">
                    ${formatMoney(detalleModal.total)} MXN
                  </span>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-[#F8FAFC] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => handleDeleteQuote(detalleModal.id)}
                className="px-3.5 py-2 rounded-md border border-red-200 bg-white hover:bg-red-50 text-red-600 text-xs font-semibold cursor-pointer"
              >
                Eliminar
              </button>
              <button
                type="button"
                onClick={() => setDetalleModal(null)}
                className="px-4 py-2 rounded-md bg-[#1D64F2] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Nueva Cotización (estilo formal ERP) */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex justify-center items-center z-50 p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateQuote}
            className="bg-white rounded-md shadow-xl w-full max-w-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh] text-left"
          >
            {/* Header formal */}
            <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between shrink-0">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Gestión comercial · Presupuesto
                </div>
                <h3 className="text-base font-bold text-[#101C3D] mt-0.5">Nueva cotización</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded hover:bg-slate-200/60 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <fieldset className="border border-slate-200 rounded-md p-3.5">
                <legend className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Datos del cliente
                </legend>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Nombre del cliente <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Juan Pérez García"
                      value={newQuoteForm.cliente}
                      onChange={(e) => handleNewQuoteChange('cliente', e.target.value)}
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Correo electrónico
                    </label>
                    <input
                      type="email"
                      placeholder="juan@email.com"
                      value={newQuoteForm.email}
                      onChange={(e) => handleEmailChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                </div>
              </fieldset>

              <fieldset className="border border-slate-200 rounded-md p-3.5 space-y-3">
                <legend className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Vehículo y servicios
                </legend>

                {vehiculosCliente.length > 0 ? (
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Vehículo del cliente
                    </label>
                    <select
                      value={newQuoteForm.idVehiculos || ''}
                      onChange={(e) => {
                        const v = vehiculosCliente.find(
                          (x) => String(x.idVehiculos ?? x.id) === String(e.target.value)
                        );
                        handleNewQuoteChange('idVehiculos', e.target.value);
                        handleNewQuoteChange(
                          'vehiculo',
                          v
                            ? `${v.marca || ''} ${v.modelo || ''} ${v.placa ? `· ${v.placa}` : ''}`.trim()
                            : ''
                        );
                      }}
                      className="w-full px-3 py-2 rounded-md border border-slate-200 bg-white text-slate-800 outline-none focus:border-[#1D64F2]"
                    >
                      <option value="">Seleccionar vehículo...</option>
                      {vehiculosCliente.map((v) => {
                        const vid = v.idVehiculos ?? v.id;
                        return (
                          <option key={vid} value={vid}>
                            {v.marca || ''} {v.modelo || ''}
                            {v.placa ? ` · ${v.placa}` : ''}
                            {v.anio ? ` (${v.anio})` : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Vehículo</label>
                    <input
                      type="text"
                      placeholder="Ej. Nissan Versa 2020"
                      value={newQuoteForm.vehiculo}
                      onChange={(e) => handleNewQuoteChange('vehiculo', e.target.value)}
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-600 mb-1.5">Servicios</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                    {serviciosList.map((s) => {
                      const isSelected = newQuoteForm.servicios?.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          className={`flex items-start gap-2 p-2.5 border rounded-md cursor-pointer transition-colors ${
                            isSelected
                              ? 'border-[#1D64F2] bg-[#EEF4FF]/60'
                              : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5 accent-[#1D64F2]"
                            checked={isSelected || false}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setNewQuoteForm((prev) => {
                                const current = prev.servicios || [];
                                const newServicios = checked
                                  ? [...current, s.id]
                                  : current.filter((id) => id !== s.id);
                                const selectedItems = serviciosList.filter((item) =>
                                  newServicios.includes(item.id)
                                );
                                const totalManoObra = selectedItems.reduce(
                                  (acc, item) => acc + item.manoObra,
                                  0
                                );
                                const totalRefacciones = selectedItems.reduce(
                                  (acc, item) => acc + item.refacciones,
                                  0
                                );
                                return {
                                  ...prev,
                                  servicios: newServicios,
                                  manoObra: totalManoObra || '',
                                  refacciones: totalRefacciones || '',
                                };
                              });
                            }}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#101C3D] leading-tight">
                              {s.nombre}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              ${formatMoney(s.total)} MXN
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Mano de obra (MXN)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      value={newQuoteForm.manoObra}
                      onChange={(e) => handleNewQuoteChange('manoObra', e.target.value)}
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Refacciones (MXN)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      value={newQuoteForm.refacciones}
                      onChange={(e) => handleNewQuoteChange('refacciones', e.target.value)}
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Válida hasta</label>
                    <input
                      type="date"
                      value={newQuoteForm.validaHasta}
                      onChange={(e) => handleNewQuoteChange('validaHasta', e.target.value)}
                      className="w-full px-3 py-2 rounded-md border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />
                  </div>
                </div>
              </fieldset>

              {/* Resumen */}
              <div className="border border-slate-200 rounded-md p-3.5 bg-[#F8FAFC] flex items-center justify-between">
                <div className="text-slate-600">
                  Mano de obra: <strong>${formatMoney(newQuoteForm.manoObra)}</strong> · Refacciones:{' '}
                  <strong>${formatMoney(newQuoteForm.refacciones)}</strong>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Total estimado
                  </span>
                  <span className="text-lg font-extrabold text-[#1D64F2] tabular-nums">
                    ${formatMoney(Number(newQuoteForm.manoObra || 0) + Number(newQuoteForm.refacciones || 0))} MXN
                  </span>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-slate-200 bg-[#F8FAFC] flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-md bg-[#1D64F2] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Crear cotización
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
}
