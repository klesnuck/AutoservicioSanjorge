import { useState, useEffect, useMemo } from 'react';
import AdminLayout from '../layouts/AdminLayout';
import {
  fetchClientesCredito,
  createClienteCredito,
  updateClienteCredito,
  deleteClienteCredito,
  fetchHistorialClienteCredito,
  registrarAbonoClienteCredito,
} from '../utils/api';

const EMPTY_FORM = {
  id: null,
  tarjeta: '',
  nombres: '',
  apellido_paterno: '',
  apellido_materno: '',
  nombre_corto: '',
  fecha_nacimiento: '',
  sexo: 'Masculino',
  rfc: '',
  estado_civil: 'Soltero',
  aniversario: '',
  hijos: 0,
  pregunta_secreta: '',
  respuesta_secreta: '',
  calle_numero: '',
  senas: '',
  colonia: '',
  email: '',
  telefono_oficina: '',
  telefono_casa: '',
  telefono_movil: '',
  limite_credito: 10000,
  dias_credito: 30,
  saldo_actual: 0,
  credito_activo: true,
  notas_credito: '',
};

const ESTADOS_CIVILES = ['Casado', 'Soltero', 'Viudo', 'Divorciado', 'Unión libre'];

const formatMoney = (v) =>
  Number(v || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const toDateInput = (val) => {
  if (!val) return '';
  return String(val).slice(0, 10);
};

const getNombreCompleto = (c) =>
  [c?.nombres, c?.apellido_paterno, c?.apellido_materno].filter(Boolean).join(' ').trim();

export default function ClienteCredito() {
  const [clientes, setClientes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Pestaña activa: 'cliente' | 'credito' | 'historial'
  const [activeTab, setActiveTab] = useState('cliente');

  // Búsqueda y cliente seleccionado
  const [busqueda, setBusqueda] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [clienteActual, setClienteActual] = useState(null);
  const [editarPreguntaSecreta, setEditarPreguntaSecreta] = useState(false);

  // Historial de pagos y abonos
  const [historial, setHistorial] = useState([]);
  const [loadingHistorial, setLoadingHistorial] = useState(false);
  const [abonoMonto, setAbonoMonto] = useState('');
  const [abonoMetodo, setAbonoMetodo] = useState('Efectivo');
  const [abonoRef, setAbonoRef] = useState('');
  const [abonoNotas, setAbonoNotas] = useState('');
  const [registrandoAbono, setRegistrandoAbono] = useState(false);

  // Mensajes
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const mapClienteToForm = (c) => ({
    id: c.id,
    tarjeta: c.tarjeta || '',
    nombres: c.nombres || '',
    apellido_paterno: c.apellido_paterno || '',
    apellido_materno: c.apellido_materno || '',
    nombre_corto: c.nombre_corto || '',
    fecha_nacimiento: toDateInput(c.fecha_nacimiento),
    sexo: c.sexo || 'Masculino',
    rfc: c.rfc || '',
    estado_civil: c.estado_civil || 'Soltero',
    aniversario: toDateInput(c.aniversario),
    hijos: Number(c.hijos || 0),
    pregunta_secreta: c.pregunta_secreta || '',
    respuesta_secreta: c.respuesta_secreta || '',
    calle_numero: c.calle_numero || '',
    senas: c.senas || '',
    colonia: c.colonia || '',
    email: c.email || '',
    telefono_oficina: c.telefono_oficina || '',
    telefono_casa: c.telefono_casa || '',
    telefono_movil: c.telefono_movil || '',
    limite_credito: Number(c.limite_credito ?? 10000),
    dias_credito: Number(c.dias_credito ?? 30),
    saldo_actual: Number(c.saldo_actual ?? 0),
    credito_activo: c.credito_activo !== false,
    notas_credito: c.notas_credito || '',
  });

  const cargarHistorial = async (clienteId) => {
    if (!clienteId) {
      setHistorial([]);
      return;
    }
    try {
      setLoadingHistorial(true);
      const rows = await fetchHistorialClienteCredito(clienteId);
      setHistorial(Array.isArray(rows) ? rows : []);
    } catch {
      setHistorial([]);
    } finally {
      setLoadingHistorial(false);
    }
  };

  const seleccionarCliente = (c) => {
    setClienteActual(c);
    setForm(mapClienteToForm(c));
    setBusqueda(getNombreCompleto(c).toUpperCase());
    setShowDropdown(false);
    setEditarPreguntaSecreta(false);
    setError('');
    cargarHistorial(c.id);
  };

  const loadClientes = async (selectId = null) => {
    try {
      setLoading(true);
      const data = await fetchClientesCredito();
      const list = Array.isArray(data) ? data : [];
      setClientes(list);

      if (selectId) {
        const found = list.find((c) => Number(c.id) === Number(selectId));
        if (found) {
          seleccionarCliente(found);
          return;
        }
      }
      if (list.length > 0 && !clienteActual) {
        seleccionarCliente(list[0]);
      }
    } catch (err) {
      setError(err.message || 'No se pudieron cargar los clientes de crédito');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClientes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resultadosBusqueda = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return clientes;
    return clientes.filter((c) => {
      const full = getNombreCompleto(c).toLowerCase();
      return (
        full.includes(q) ||
        (c.tarjeta || '').toLowerCase().includes(q) ||
        (c.nombre_corto || '').toLowerCase().includes(q) ||
        (c.rfc || '').toLowerCase().includes(q) ||
        (c.telefono_movil || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q)
      );
    });
  }, [clientes, busqueda]);

  const handleLimpiar = () => {
    setClienteActual(null);
    setForm(EMPTY_FORM);
    setBusqueda('');
    setHistorial([]);
    setEditarPreguntaSecreta(false);
    setError('');
    setActiveTab('cliente');
  };

  const handleGuardar = async (e) => {
    if (e) e.preventDefault();
    if (!form.nombres.trim()) {
      setError('El campo Nombres es obligatorio.');
      setActiveTab('cliente');
      return;
    }

    try {
      setSaving(true);
      setError('');
      let saved;
      if (form.id) {
        saved = await updateClienteCredito(form.id, form);
        showToast('Cliente de crédito actualizado correctamente');
      } else {
        saved = await createClienteCredito(form);
        showToast(`Cliente de crédito registrado (Tarjeta ${saved.tarjeta || ''})`);
      }
      await loadClientes(saved.id);
    } catch (err) {
      setError(err.message || 'Error al guardar cliente de crédito');
    } finally {
      setSaving(false);
    }
  };

  const handleEliminar = async () => {
    if (!form.id) return;
    if (!window.confirm(`¿Eliminar al cliente de crédito "${getNombreCompleto(form)}"?`)) return;
    try {
      await deleteClienteCredito(form.id);
      showToast('Cliente de crédito eliminado');
      handleLimpiar();
      await loadClientes();
    } catch (err) {
      setError(err.message || 'No se pudo eliminar el cliente');
    }
  };

  const handleRegistrarAbono = async (e) => {
    e.preventDefault();
    if (!form.id) return;
    const monto = Number(abonoMonto);
    if (!monto || monto <= 0) {
      setError('Ingresa un monto de abono válido.');
      return;
    }

    try {
      setRegistrandoAbono(true);
      setError('');
      await registrarAbonoClienteCredito(form.id, {
        monto,
        metodo_pago: abonoMetodo,
        referencia: abonoRef,
        notas: abonoNotas,
      });
      setAbonoMonto('');
      setAbonoRef('');
      setAbonoNotas('');
      showToast(`Abono de $${formatMoney(monto)} MXN registrado`);
      await loadClientes(form.id);
      await cargarHistorial(form.id);
    } catch (err) {
      setError(err.message || 'No se pudo registrar el abono');
    } finally {
      setRegistrandoAbono(false);
    }
  };

  const currentIdx = clientes.findIndex((c) => Number(c.id) === Number(form.id));
  const handleAnterior = () => {
    if (clientes.length === 0) return;
    const idx = currentIdx <= 0 ? clientes.length - 1 : currentIdx - 1;
    seleccionarCliente(clientes[idx]);
  };
  const handleSiguiente = () => {
    if (clientes.length === 0) return;
    const idx = currentIdx < 0 || currentIdx >= clientes.length - 1 ? 0 : currentIdx + 1;
    seleccionarCliente(clientes[idx]);
  };

  const limiteNum = Number(form.limite_credito || 0);
  const saldoNum = Number(form.saldo_actual || 0);
  const disponibleNum = Math.max(0, limiteNum - saldoNum);

  return (
    <AdminLayout activeTab="cliente-credito">
      <div className="px-4 sm:px-6 py-5 w-full text-left space-y-4">
        {/* Encabezado */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#101C3D] tracking-tight">
              Cliente crédito
            </h1>
            <p className="text-slate-500 text-xs mt-0.5">
              Expediente de clientes autorizados con línea de crédito, límite disponible e historial de pagos.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">
              {clientes.length} {clientes.length === 1 ? 'cliente registrado' : 'clientes registrados'}
            </span>
            <button
              type="button"
              onClick={handleLimpiar}
              className="px-3.5 py-2 rounded-md bg-[#1D64F2] hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              + Nuevo cliente crédito
            </button>
          </div>
        </div>

        {/* Mensajes */}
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

        {/* Contenedor principal unificado (estilo formal ERP) */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          {/* Pestañas superiores: Cliente | Crédito | Historial de pagos */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-[#F8FAFC] px-4">
            <div className="flex items-center">
              {[
                { id: 'cliente', label: 'Cliente' },
                { id: 'credito', label: 'Crédito' },
                { id: 'historial', label: 'Historial de pagos' },
              ].map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-4 py-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1D64F2] text-[#1D64F2] bg-white'
                        : 'border-transparent text-slate-500 hover:text-[#101C3D]'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {form.id && (
              <div className="hidden sm:flex items-center gap-2 text-xs">
                <span className="px-2 py-0.5 rounded bg-[#EEF4FF] text-[#1D64F2] font-bold">
                  Tarjeta {form.tarjeta || '—'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded font-semibold ${
                    form.credito_activo
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                      : 'bg-red-50 text-red-600 border border-red-200/70'
                  }`}
                >
                  {form.credito_activo ? 'Crédito activo' : 'Suspendido'}
                </span>
              </div>
            )}
          </div>

          {/* Barra de búsqueda de cliente (igual al campo "Búsqueda:" superior) */}
          <div className="px-4 py-3 border-b border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center gap-2.5">
            <label className="text-xs font-bold text-[#101C3D] shrink-0">Búsqueda:</label>
            <div className="relative flex-1">
              <input
                type="text"
                value={busqueda}
                onFocus={() => setShowDropdown(true)}
                onBlur={() => setTimeout(() => setShowDropdown(false), 180)}
                onChange={(e) => {
                  setBusqueda(e.target.value);
                  setShowDropdown(true);
                }}
                placeholder="Buscar por nombre, tarjeta, nombre corto, RFC o teléfono..."
                className="w-full px-3 py-1.5 rounded-md border border-slate-200 text-xs sm:text-sm text-[#101C3D] font-medium uppercase outline-none focus:border-[#1D64F2] focus:ring-1 focus:ring-[#1D64F2]"
              />
              {showDropdown && (
                <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-md shadow-lg max-h-60 overflow-y-auto z-30 divide-y divide-slate-100">
                  {loading ? (
                    <div className="px-3 py-3 text-xs text-slate-400 text-center">Cargando...</div>
                  ) : resultadosBusqueda.length === 0 ? (
                    <div className="px-3 py-3 text-xs text-slate-400 text-center">
                      Sin clientes encontrados · Usa "+ Nuevo cliente crédito" para registrar uno.
                    </div>
                  ) : (
                    resultadosBusqueda.map((c) => {
                      const disp = Math.max(
                        0,
                        Number(c.limite_credito || 0) - Number(c.saldo_actual || 0)
                      );
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => seleccionarCliente(c)}
                          className="w-full px-3 py-2 text-left hover:bg-[#F0F5FF] flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#101C3D] truncate">
                              {c.tarjeta ? `[${c.tarjeta}] ` : ''}
                              {getNombreCompleto(c)}
                              {c.nombre_corto ? ` · ${c.nombre_corto}` : ''}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              RFC: {c.rfc || '—'} · Tel: {c.telefono_movil || c.telefono_oficina || '—'}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-bold text-emerald-700">
                              Disp: ${formatMoney(disp)}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              Saldo: ${formatMoney(c.saldo_actual)}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          {/* ================================================================= */}
          {/* PESTAÑA 1: CLIENTE (Datos personales + Contacto + Visitas)        */}
          {/* ================================================================= */}
          {activeTab === 'cliente' && (
            <form onSubmit={handleGuardar} className="p-4 sm:p-5 space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Columna izquierda: Datos personales */}
                <fieldset className="border border-slate-200 rounded-md p-4 space-y-3">
                  <legend className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#101C3D]">
                    Datos personales
                  </legend>

                  <div className="grid grid-cols-[130px_1fr] items-center gap-2.5 text-xs">
                    <label className="font-semibold text-slate-600">Tarjeta</label>
                    <input
                      type="text"
                      value={form.tarjeta}
                      onChange={(e) => setForm({ ...form, tarjeta: e.target.value })}
                      placeholder="Auto (ej. 0001)"
                      className="px-2.5 py-1.5 rounded border border-amber-300 bg-amber-50/50 text-[#101C3D] font-bold outline-none focus:border-[#1D64F2] max-w-[180px]"
                    />

                    <label className="font-semibold text-slate-600">
                      Nombres <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={form.nombres}
                      onChange={(e) => setForm({ ...form, nombres: e.target.value })}
                      placeholder="Ej. Rogelio Felipe"
                      className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />

                    <label className="font-semibold text-slate-600">Apellido paterno</label>
                    <input
                      type="text"
                      value={form.apellido_paterno}
                      onChange={(e) => setForm({ ...form, apellido_paterno: e.target.value })}
                      placeholder="Ej. García"
                      className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />

                    <label className="font-semibold text-slate-600">Apellido materno</label>
                    <input
                      type="text"
                      value={form.apellido_materno}
                      onChange={(e) => setForm({ ...form, apellido_materno: e.target.value })}
                      placeholder="Ej. Carmona"
                      className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />

                    <label className="font-semibold text-slate-600">Nombre corto</label>
                    <input
                      type="text"
                      value={form.nombre_corto}
                      onChange={(e) => setForm({ ...form, nombre_corto: e.target.value })}
                      placeholder="Ej. Taller San Jorge"
                      className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                    />

                    <label className="font-semibold text-slate-600">Fecha de nacimiento</label>
                    <input
                      type="date"
                      value={form.fecha_nacimiento}
                      onChange={(e) => setForm({ ...form, fecha_nacimiento: e.target.value })}
                      className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2] max-w-[180px]"
                    />

                    <label className="font-semibold text-slate-600">Sexo</label>
                    <div className="flex items-center gap-4">
                      {['Masculino', 'Femenino'].map((sx) => (
                        <label key={sx} className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                          <input
                            type="radio"
                            name="sexo"
                            checked={form.sexo === sx}
                            onChange={() => setForm({ ...form, sexo: sx })}
                            className="accent-[#1D64F2]"
                          />
                          <span>{sx}</span>
                        </label>
                      ))}
                    </div>

                    <label className="font-semibold text-slate-600">RFC</label>
                    <input
                      type="text"
                      value={form.rfc}
                      onChange={(e) => setForm({ ...form, rfc: e.target.value.toUpperCase() })}
                      placeholder="Ej. GACR590526S98"
                      className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 font-mono uppercase outline-none focus:border-[#1D64F2]"
                    />
                  </div>

                  {/* Estado civil, Aniversario e Hijos */}
                  <div className="pt-2 border-t border-slate-100">
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                      Estado civil
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="space-y-1.5">
                        {ESTADOS_CIVILES.map((ec) => (
                          <label key={ec} className="flex items-center gap-2 cursor-pointer text-slate-700">
                            <input
                              type="radio"
                              name="estado_civil"
                              checked={form.estado_civil === ec}
                              onChange={() => setForm({ ...form, estado_civil: ec })}
                              className="accent-[#1D64F2]"
                            />
                            <span>{ec}</span>
                          </label>
                        ))}
                      </div>
                      <div className="space-y-2.5">
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">Aniversario</label>
                          <input
                            type="date"
                            value={form.aniversario}
                            onChange={(e) => setForm({ ...form, aniversario: e.target.value })}
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">Hijos</label>
                          <input
                            type="number"
                            min="0"
                            value={form.hijos}
                            onChange={(e) =>
                              setForm({ ...form, hijos: Math.max(0, Number(e.target.value)) })
                            }
                            className="w-24 px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </fieldset>

                {/* Columna derecha: Pregunta secreta + Dirección/Contacto + Historial de visitas */}
                <div className="space-y-4">
                  {/* Pregunta secreta */}
                  <fieldset className="border border-slate-200 rounded-md p-3.5">
                    <legend className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#101C3D]">
                      Pregunta secreta
                    </legend>
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setEditarPreguntaSecreta((prev) => !prev)}
                        className="px-3 py-1.5 rounded border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 text-xs font-semibold text-[#101C3D] cursor-pointer"
                      >
                        {editarPreguntaSecreta ? 'Ocultar pregunta secreta' : 'Configurar pregunta secreta'}
                      </button>
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editarPreguntaSecreta}
                          onChange={(e) => setEditarPreguntaSecreta(e.target.checked)}
                          className="accent-[#1D64F2]"
                        />
                        <span>Cambiar</span>
                      </label>
                    </div>
                    {editarPreguntaSecreta && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3 text-xs">
                        <input
                          type="text"
                          value={form.pregunta_secreta}
                          onChange={(e) => setForm({ ...form, pregunta_secreta: e.target.value })}
                          placeholder="Pregunta secreta..."
                          className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                        />
                        <input
                          type="text"
                          value={form.respuesta_secreta}
                          onChange={(e) => setForm({ ...form, respuesta_secreta: e.target.value })}
                          placeholder="Respuesta..."
                          className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                        />
                      </div>
                    )}
                  </fieldset>

                  {/* Dirección y contacto */}
                  <fieldset className="border border-slate-200 rounded-md p-4">
                    <legend className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#101C3D]">
                      Domicilio y contacto
                    </legend>
                    <div className="grid grid-cols-[120px_1fr] items-center gap-2 text-xs">
                      <label className="font-semibold text-slate-600">Calle y número</label>
                      <input
                        type="text"
                        value={form.calle_numero}
                        onChange={(e) => setForm({ ...form, calle_numero: e.target.value })}
                        placeholder="Calle y número exterior/interior"
                        className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                      />

                      <label className="font-semibold text-slate-600">Señas</label>
                      <input
                        type="text"
                        value={form.senas}
                        onChange={(e) => setForm({ ...form, senas: e.target.value })}
                        placeholder="Referencias de ubicación"
                        className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                      />

                      <label className="font-semibold text-slate-600">Colonia</label>
                      <input
                        type="text"
                        value={form.colonia}
                        onChange={(e) => setForm({ ...form, colonia: e.target.value })}
                        placeholder="Ej. Fraccionamiento Burócratas"
                        className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                      />

                      <label className="font-semibold text-slate-600">E-MAIL</label>
                      <input
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="correo@ejemplo.com"
                        className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                      />

                      <label className="font-semibold text-slate-600">Teléfono oficina</label>
                      <input
                        type="text"
                        value={form.telefono_oficina}
                        onChange={(e) => setForm({ ...form, telefono_oficina: e.target.value })}
                        placeholder="Ej. 1357586"
                        className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                      />

                      <label className="font-semibold text-slate-600">Teléfono casa</label>
                      <input
                        type="text"
                        value={form.telefono_casa}
                        onChange={(e) => setForm({ ...form, telefono_casa: e.target.value })}
                        className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                      />

                      <label className="font-semibold text-slate-600">Teléfono móvil</label>
                      <input
                        type="text"
                        value={form.telefono_movil}
                        onChange={(e) => setForm({ ...form, telefono_movil: e.target.value })}
                        placeholder="Ej. 8442555508"
                        className="px-2.5 py-1.5 rounded border border-slate-200 text-slate-800 outline-none focus:border-[#1D64F2]"
                      />
                    </div>
                  </fieldset>

                  {/* Historial de visitas (últimos 3 meses) */}
                  <fieldset className="border border-slate-200 rounded-md p-3.5">
                    <legend className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#101C3D]">
                      Historial de visitas
                    </legend>
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-400">
                          <th className="py-1.5 text-left">Periodo</th>
                          <th className="py-1.5 text-right">Núm. Visitas</th>
                          <th className="py-1.5 text-right">Total de compra</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr>
                          <td className="py-1.5 font-medium text-slate-700">Mes en curso</td>
                          <td className="py-1.5 text-right font-semibold text-[#101C3D] tabular-nums">
                            {clienteActual?.visitas_mes_actual ?? 0}
                          </td>
                          <td className="py-1.5 text-right font-bold text-[#101C3D] tabular-nums">
                            ${formatMoney(clienteActual?.total_mes_actual)}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-1.5 font-medium text-slate-700">Mes anterior</td>
                          <td className="py-1.5 text-right font-semibold text-[#101C3D] tabular-nums">
                            {clienteActual?.visitas_mes_anterior ?? 0}
                          </td>
                          <td className="py-1.5 text-right font-bold text-[#101C3D] tabular-nums">
                            ${formatMoney(clienteActual?.total_mes_anterior)}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-1.5 font-medium text-slate-700">2 meses atrás</td>
                          <td className="py-1.5 text-right font-semibold text-[#101C3D] tabular-nums">
                            {clienteActual?.visitas_hace_2_meses ?? 0}
                          </td>
                          <td className="py-1.5 text-right font-bold text-[#101C3D] tabular-nums">
                            ${formatMoney(clienteActual?.total_hace_2_meses)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </fieldset>
                </div>
              </div>
            </form>
          )}

          {/* ================================================================= */}
          {/* PESTAÑA 2: CRÉDITO (Límite, días de crédito, saldo y estado)      */}
          {/* ================================================================= */}
          {activeTab === 'credito' && (
            <div className="p-4 sm:p-5 space-y-5">
              {/* Resumen de línea de crédito */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="border border-slate-200 rounded-md p-3.5 bg-[#F8FAFC]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Límite autorizado
                  </div>
                  <div className="text-xl font-extrabold text-[#101C3D] mt-1 tabular-nums">
                    ${formatMoney(limiteNum)} MXN
                  </div>
                </div>
                <div className="border border-slate-200 rounded-md p-3.5 bg-[#F8FAFC]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Saldo actual (adeudo)
                  </div>
                  <div
                    className={`text-xl font-extrabold mt-1 tabular-nums ${
                      saldoNum > 0 ? 'text-red-600' : 'text-slate-700'
                    }`}
                  >
                    ${formatMoney(saldoNum)} MXN
                  </div>
                </div>
                <div className="border border-slate-200 rounded-md p-3.5 bg-[#F8FAFC]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Crédito disponible
                  </div>
                  <div className="text-xl font-extrabold text-emerald-700 mt-1 tabular-nums">
                    ${formatMoney(disponibleNum)} MXN
                  </div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-md p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    Límite de crédito (MXN)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.limite_credito}
                    onChange={(e) => setForm({ ...form, limite_credito: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-slate-200 text-sm font-bold text-[#101C3D] outline-none focus:border-[#1D64F2]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    Días de crédito (plazo)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={form.dias_credito}
                    onChange={(e) => setForm({ ...form, dias_credito: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-slate-200 text-sm font-bold text-[#101C3D] outline-none focus:border-[#1D64F2]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    Estado de la línea
                  </label>
                  <select
                    value={form.credito_activo ? 'activo' : 'suspendido'}
                    onChange={(e) =>
                      setForm({ ...form, credito_activo: e.target.value === 'activo' })
                    }
                    className="w-full px-3 py-2 rounded border border-slate-200 text-sm font-semibold text-[#101C3D] outline-none focus:border-[#1D64F2] bg-white"
                  >
                    <option value="activo">Crédito activo (autorizado en POS)</option>
                    <option value="suspendido">Suspendido (bloqueado en POS)</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-semibold text-slate-600 mb-1">
                    Notas / condiciones de crédito
                  </label>
                  <textarea
                    rows="3"
                    value={form.notas_credito}
                    onChange={(e) => setForm({ ...form, notas_credito: e.target.value })}
                    placeholder="Condiciones de pago, autorizaciones especiales o comentarios..."
                    className="w-full px-3 py-2 rounded border border-slate-200 text-xs text-slate-800 outline-none focus:border-[#1D64F2]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* PESTAÑA 3: HISTORIAL DE PAGOS (Cargos de ventas + Abonos)         */}
          {/* ================================================================= */}
          {activeTab === 'historial' && (
            <div className="p-4 sm:p-5 space-y-4">
              {!form.id ? (
                <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-md">
                  Guarda o selecciona un cliente de crédito para consultar su historial de pagos y registrar abonos.
                </div>
              ) : (
                <>
                  {/* Formulario rápido de abono */}
                  <form
                    onSubmit={handleRegistrarAbono}
                    className="border border-slate-200 rounded-md p-3.5 bg-[#F8FAFC] grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end text-xs"
                  >
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        Monto abono (MXN)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={abonoMonto}
                        onChange={(e) => setAbonoMonto(e.target.value)}
                        placeholder={saldoNum > 0 ? saldoNum.toFixed(2) : '0.00'}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white font-bold text-[#101C3D] outline-none focus:border-[#1D64F2]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Método</label>
                      <select
                        value={abonoMetodo}
                        onChange={(e) => setAbonoMetodo(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white text-slate-700 outline-none"
                      >
                        <option value="Efectivo">Efectivo</option>
                        <option value="Tarjeta">Tarjeta</option>
                        <option value="Transferencia">Transferencia</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Referencia</label>
                      <input
                        type="text"
                        value={abonoRef}
                        onChange={(e) => setAbonoRef(e.target.value)}
                        placeholder="Recibo / folio..."
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white text-slate-700 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Notas</label>
                      <input
                        type="text"
                        value={abonoNotas}
                        onChange={(e) => setAbonoNotas(e.target.value)}
                        placeholder="Observación..."
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white text-slate-700 outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={registrandoAbono}
                      className="px-3.5 py-1.5 rounded-md bg-[#1D64F2] hover:bg-blue-700 disabled:opacity-50 text-white font-semibold cursor-pointer h-[32px]"
                    >
                      {registrandoAbono ? 'Guardando...' : '+ Registrar abono'}
                    </button>
                  </form>

                  {/* Tabla de movimientos */}
                  <div className="border border-slate-200 rounded-md overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#F8FAFC] border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="py-2.5 px-3">Fecha</th>
                          <th className="py-2.5 px-3">Movimiento</th>
                          <th className="py-2.5 px-3">Referencia</th>
                          <th className="py-2.5 px-3">Método</th>
                          <th className="py-2.5 px-3">Notas</th>
                          <th className="py-2.5 px-3 text-right">Monto</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {loadingHistorial ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400">
                              Cargando historial...
                            </td>
                          </tr>
                        ) : historial.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400">
                              Sin cargos ni abonos registrados para este cliente.
                            </td>
                          </tr>
                        ) : (
                          historial.map((h) => (
                            <tr key={h.id} className="hover:bg-slate-50">
                              <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                                {h.fecha
                                  ? new Date(h.fecha).toLocaleString('es-MX', {
                                      day: '2-digit',
                                      month: '2-digit',
                                      year: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : '—'}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                    h.tipo === 'abono'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200/70'
                                  }`}
                                >
                                  {h.tipo === 'abono' ? 'Abono' : 'Cargo (Venta)'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-medium text-[#101C3D]">
                                {h.referencia || (h.id_venta ? `Venta #${h.id_venta}` : '—')}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">{h.metodo_pago || '—'}</td>
                              <td className="py-2.5 px-3 text-slate-500">{h.notas || '—'}</td>
                              <td
                                className={`py-2.5 px-3 text-right font-bold tabular-nums ${
                                  h.tipo === 'abono' ? 'text-emerald-700' : 'text-red-600'
                                }`}
                              >
                                {h.tipo === 'abono' ? '-' : '+'}${formatMoney(h.monto)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Barra inferior de acciones (Anterior / Siguiente · Limpiar / Guardar) */}
          <div className="px-4 py-3 border-t border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={clientes.length <= 1}
                onClick={handleAnterior}
                className="px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold text-[#101C3D] cursor-pointer"
              >
                ← Anterior
              </button>
              <button
                type="button"
                disabled={clientes.length <= 1}
                onClick={handleSiguiente}
                className="px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold text-[#101C3D] cursor-pointer"
              >
                Siguiente →
              </button>
            </div>

            <div className="flex items-center gap-2">
              {form.id && (
                <button
                  type="button"
                  onClick={handleEliminar}
                  className="px-3 py-1.5 rounded-md border border-red-200 bg-white hover:bg-red-50 text-xs font-semibold text-red-600 cursor-pointer"
                >
                  Eliminar
                </button>
              )}
              <button
                type="button"
                onClick={handleLimpiar}
                className="px-3.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Limpiar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleGuardar}
                className="px-4 py-1.5 rounded-md bg-[#1D64F2] hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
