import React, { useState, useEffect, useContext, useMemo } from 'react';
import AdminLayout from '../layouts/AdminLayout';
import { useToast } from '../components/Toast';
import { AuthContext } from '../context/AuthContext';
import {
  fetchUsers,
  fetchVehiculos,
  fetchServicios,
  fetchProductos,
  fetchCitas,
  fetchMantenimientos,
  createMantenimiento,
  updateMantenimiento,
  updateMantenimientoEstado,
  updateCita,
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

const STEPS = [
  { num: 1, short: 'Recepción', title: 'Recepción de la unidad', desc: 'Identifica al cliente, vehículo y técnico emisor.' },
  { num: 2, short: 'Refacciones utilizadas', title: 'Refacciones y trabajos', desc: 'Registra las piezas utilizadas y mano de obra.' },
  { num: 3, short: 'Inspección y observaciones', title: 'Inspección y observaciones', desc: 'Completa la hoja de requisitos y observaciones de la unidad.' },
  { num: 4, short: 'Validación administrativa', title: 'Validación administrativa', desc: 'Revisa el resumen antes de emitir la orden.' },
];

export default function RemisionTecnico() {
  const toast = useToast();
  const { currentUser } = useContext(AuthContext);

  // Vista activa: 'nueva' (flujo de 4 pasos) | 'ordenes' (mantenimiento e inspección fusionado)
  const [activeView, setActiveView] = useState('ordenes');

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
  const [mantenimientos, setMantenimientos] = useState([]);

  // --- Estado: Nueva Orden de Servicio ---
  const [selectedCitaId, setSelectedCitaId] = useState('');
  const [clienteCorreo, setClienteCorreo] = useState('');
  const [idVehiculo, setIdVehiculo] = useState('');
  const [tecnicoNombre, setTecnicoNombre] = useState('');
  const [kilometraje, setKilometraje] = useState('');
  const [fecha, setFecha] = useState(new Date().toISOString().split('T')[0]);
  const [observaciones, setObservaciones] = useState('');
  const [checklistOrden, setChecklistOrden] = useState(() =>
    DEFAULT_CHECKLIST.map((item) => ({ ...item }))
  );
  const [nuevoItemOrden, setNuevoItemOrden] = useState('');

  const [modoServicio, setModoServicio] = useState('catalogo');
  const [modoRefaccion, setModoRefaccion] = useState('inventario');

  const [trabajos, setTrabajos] = useState([]);
  const [refacciones, setRefacciones] = useState([]);

  const [selectedServicioId, setSelectedServicioId] = useState('');
  const [servicioCustom, setServicioCustom] = useState({ nombre: '', precio: '' });

  // Buscador interactivo de refacciones (6,262+ productos)
  const [prodSearch, setProdSearch] = useState('');
  const [showProdDropdown, setShowProdDropdown] = useState(false);
  const [selectedProductoId, setSelectedProductoId] = useState('');
  const [cantProducto, setCantProducto] = useState(1);
  const [productoCustom, setProductoCustom] = useState({ nombre: '', precio: '', cantidad: 1 });

  // --- Estado: Gestión de Órdenes / Mantenimiento (fusionado) ---
  const [busquedaOrdenes, setBusquedaOrdenes] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [fechaFiltro, setFechaFiltro] = useState('');
  const [expandedMantId, setExpandedMantId] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 8;

  // --- Estado: Modal Hoja de Requisitos & Inspección ---
  const [showHojaModal, setShowHojaModal] = useState(false);
  const [mantActivo, setMantActivo] = useState(null);
  const [checklistHoja, setChecklistHoja] = useState([]);
  const [trabajosHoja, setTrabajosHoja] = useState([]);
  const [refaccionesHoja, setRefaccionesHoja] = useState([]);
  const [nuevoItemChecklist, setNuevoItemChecklist] = useState('');
  const [observacionesHoja, setObservacionesHoja] = useState('');
  const [estadoHoja, setEstadoHoja] = useState('En proceso');
  const [guardandoHoja, setGuardandoHoja] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const [uRes, vRes, sRes, pRes, cRes, mRes] = await Promise.all([
        fetchUsers().catch(() => []),
        fetchVehiculos().catch(() => []),
        fetchServicios().catch(() => []),
        fetchProductos().catch(() => []),
        fetchCitas().catch(() => []),
        fetchMantenimientos().catch(() => []),
      ]);

      const allUsers = Array.isArray(uRes) ? uRes : [];
      const clientesList = allUsers.filter((u) => u.role === 'Cliente');
      const tecnicosList = allUsers.filter((u) => u.role === 'Técnico');

      setClientes(clientesList);
      setTecnicos(tecnicosList);
      setVehiculosDb(Array.isArray(vRes) ? vRes : []);
      setServiciosDb(Array.isArray(sRes) ? sRes : []);
      setProductosDb(Array.isArray(pRes) ? pRes : []);
      setMantenimientos(Array.isArray(mRes) ? mRes : []);

      if (currentUser?.name) {
        setTecnicoNombre((prev) => prev || currentUser.name);
      } else if (tecnicosList.length > 0) {
        setTecnicoNombre((prev) => prev || tecnicosList[0].name);
      }

      if (Array.isArray(cRes)) {
        const pendientes = cRes.filter((c) => c.estado === 'Pendiente' || c.estado === 'Confirmada');
        const parsed = pendientes.map((cita) => {
          let extrCliente = cita.cliente || 'Cliente sin nombre';
          let extrEmail = cita.email || '';
          let extrVehiculo = cita.vehiculo || 'Vehículo no definido';
          let extrServicios = [];
          let extrNotas = '';

          if (cita.nota) {
            const parts = cita.nota.split(' | ');
            parts.forEach((p) => {
              if (p.startsWith('Cliente:')) {
                const cInfo = p.replace('Cliente:', '').split('-');
                extrCliente = cInfo[0].trim();
                if (cInfo[1] && cInfo[1].includes('@')) extrEmail = cInfo[1].trim();
              }
              if (p.startsWith('Vehículo:')) extrVehiculo = p.replace('Vehículo:', '').trim();
              if (p.startsWith('Servicios:')) {
                const srvStr = p.replace('Servicios:', '').trim();
                if (srvStr && srvStr !== 'Servicio no definido') {
                  extrServicios = srvStr.split(',').map((s) => s.trim());
                }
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
            parsedNotas: extrNotas,
          };
        });
        setCitasPendientes(parsed);
      }
    } catch (err) {
      console.error('Error cargando datos de Orden de Servicio:', err);
      toast.error('No se pudieron cargar los datos requeridos');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Lógica de Nueva Orden ---
  const vehiculosCliente = vehiculosDb.filter((v) => v.propietario_correo === clienteCorreo);
  const vehiculoSeleccionado = vehiculosDb.find((v) => String(v.idVehiculos) === String(idVehiculo));
  const clienteSeleccionado = clientes.find((c) => c.email === clienteCorreo);

  const prodMatches = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    if (!q) return productosDb.slice(0, 20);
    return productosDb
      .filter(
        (p) =>
          (p.nombre || '').toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.numero_parte || '').toLowerCase().includes(q) ||
          (p.codigo_barras || '').toLowerCase().includes(q) ||
          (p.plu || '').toLowerCase().includes(q) ||
          (p.marca || '').toLowerCase().includes(q)
      )
      .slice(0, 25);
  }, [productosDb, prodSearch]);

  // Helper: encuentra la configuración específica del vehículo (refacciones + tiempo) para un servicio
  const getVehiculoConfigServicio = (srv, vehObj, vehTexto = '') => {
    const vehConfigs = Array.isArray(srv?.vehiculos) ? srv.vehiculos : [];
    const norm = (s) => String(s || '').trim().toLowerCase();

    if (vehConfigs.length > 0 && (vehObj || vehTexto)) {
      const vMarca = norm(vehObj?.marca);
      const vModelo = norm(vehObj?.modelo);
      const vAnio = String(vehObj?.anio || '').trim();
      const vMotor = norm(vehObj?.motor || vehObj?.tipo_motor);
      const txt = norm(vehTexto);

      let bestMatch = null;
      let bestScore = -1;

      vehConfigs.forEach((cfg) => {
        const cMarca = norm(cfg.marca);
        const cModelo = norm(cfg.modelo);
        const cAnio = String(cfg.anio || '').trim();
        const cMotor = norm(cfg.motor);

        let score = 0;
        if (vehObj) {
          if (cMarca && vMarca && cMarca === vMarca) score += 10;
          else if (cMarca && vMarca) return;

          if (cModelo && vModelo && (cModelo === vModelo || vModelo.includes(cModelo) || cModelo.includes(vModelo))) {
            score += 10;
          } else if (cModelo && vModelo) {
            return;
          }

          if (cAnio && vAnio) {
            if (cAnio === vAnio) score += 5;
            else return;
          }
          if (cMotor && vMotor && cMotor === vMotor) score += 3;
        } else if (txt) {
          if (cMarca && txt.includes(cMarca)) score += 10;
          else return;
          if (cModelo && txt.includes(cModelo)) score += 10;
          else return;
          if (cAnio && txt.includes(cAnio)) score += 5;
        }

        if (score > bestScore) {
          bestScore = score;
          bestMatch = cfg;
        }
      });

      if (bestMatch) return bestMatch;
    }

    return null;
  };

  const getRefaccionesParaVehiculo = (srv, vehObj, vehTexto = '') => {
    const cfg = getVehiculoConfigServicio(srv, vehObj, vehTexto);
    if (cfg && Array.isArray(cfg.refacciones) && cfg.refacciones.length > 0) {
      return cfg.refacciones;
    }
    return Array.isArray(srv?.refacciones) ? srv.refacciones : [];
  };

  const getManoObraServicio = (srv, vehObj = null, vehTexto = '') => {
    const base = Number(srv?.manoobra ?? srv?.manoObra ?? srv?.mano_obra ?? srv?.costo ?? 0);
    const cfg = getVehiculoConfigServicio(srv, vehObj, vehTexto);
    if (cfg) {
      const factor = Number(cfg.tiempo ?? 1);
      return Number(cfg.manoObraTotal ?? (base * factor).toFixed(2));
    }
    return base;
  };

  const handleCitaSelect = (citaId) => {
    setSelectedCitaId(citaId);
    if (!citaId) return;

    const cita = citasPendientes.find((c) => String(c.id) === String(citaId));
    if (!cita) return;

    let emailEncontrado = clienteCorreo;
    if (cita.parsedEmail) {
      const match = clientes.find((c) => c.email.toLowerCase() === cita.parsedEmail.toLowerCase());
      if (match) emailEncontrado = match.email;
    } else if (cita.parsedCliente) {
      const match = clientes.find((c) => c.name.toLowerCase() === cita.parsedCliente.toLowerCase());
      if (match) emailEncontrado = match.email;
    }

    setClienteCorreo(emailEncontrado);

    // Auto-seleccionar el vehículo del cliente según la cita
    const vehsDelCliente = vehiculosDb.filter((v) => v.propietario_correo === emailEncontrado);
    let matchedVeh = null;
    if (vehsDelCliente.length > 0) {
      const txtVeh = String(cita.parsedVehiculo || '').toLowerCase();
      matchedVeh =
        vehsDelCliente.find((v) => {
          const m = String(v.marca || '').toLowerCase();
          const mo = String(v.modelo || '').toLowerCase();
          const an = String(v.anio || '');
          return m && txtVeh.includes(m) && (!mo || txtVeh.includes(mo)) && (!an || txtVeh.includes(an));
        }) ||
        vehsDelCliente.find((v) => {
          const m = String(v.marca || '').toLowerCase();
          return m && txtVeh.includes(m);
        }) ||
        (vehsDelCliente.length === 1 ? vehsDelCliente[0] : null);

      if (matchedVeh) {
        setIdVehiculo(String(matchedVeh.idVehiculos));
      }
    }

    if (cita.parsedNotas) setObservaciones(`[Cita agendada] ${cita.parsedNotas}`);

    let countRefs = 0;
    let countSrvs = 0;

    if (cita.parsedServicios && cita.parsedServicios.length > 0) {
      const matched = serviciosDb.filter((s) =>
        cita.parsedServicios.some((ps) => ps.toLowerCase() === s.nombre.toLowerCase())
      );
      if (matched.length > 0) {
        countSrvs = matched.length;
        setTrabajos(
          matched.map((srv) => ({
            id: srv.id,
            nombre: srv.nombre,
            precio: getManoObraServicio(srv, matchedVeh, cita.parsedVehiculo),
            descripcion: srv.descripcion || 'Servicio agendado en cita',
          }))
        );

        const refsAuto = [];
        matched.forEach((srv) => {
          const refsDelServicio = getRefaccionesParaVehiculo(srv, matchedVeh, cita.parsedVehiculo);
          refsDelServicio.forEach((sr) => {
            const existe = refsAuto.find((r) => Number(r.id) === Number(sr.id));
            if (existe) {
              existe.cantidad += Number(sr.cantidad || 1);
            } else {
              refsAuto.push({
                id: sr.id,
                nombre: sr.nombre,
                precio_unitario: Number(sr.precio_unitario || 0),
                cantidad: Number(sr.cantidad || 1),
                origen: srv.nombre,
              });
            }
          });
        });
        countRefs = refsAuto.length;
        setRefacciones(refsAuto);
      }
    }

    toast.info(
      `Cita precargada: ${countSrvs} ${countSrvs === 1 ? 'servicio' : 'servicios'} y ${countRefs} ${
        countRefs === 1 ? 'refacción' : 'refacciones'
      }`
    );
  };

  const agregarServicioCatalogo = () => {
    if (!selectedServicioId) return;
    const srv = serviciosDb.find((s) => s.id === Number(selectedServicioId));
    if (!srv) return;
    if (trabajos.some((t) => t.id === srv.id)) {
      toast.warning('Este servicio ya está en la orden');
      return;
    }
    setTrabajos((prev) => [
      ...prev,
      {
        id: srv.id,
        nombre: srv.nombre,
        precio: getManoObraServicio(srv, vehiculoSeleccionado),
        descripcion: srv.descripcion || '',
      },
    ]);
    const refsDelServicio = getRefaccionesParaVehiculo(srv, vehiculoSeleccionado);
    if (refsDelServicio.length > 0) {
      setRefacciones((prev) => {
        const copia = [...prev];
        refsDelServicio.forEach((sr) => {
          const existe = copia.find((r) => Number(r.id) === Number(sr.id));
          if (existe) existe.cantidad += Number(sr.cantidad || 1);
          else {
            copia.push({
              id: sr.id,
              nombre: sr.nombre,
              precio_unitario: Number(sr.precio_unitario || 0),
              cantidad: Number(sr.cantidad || 1),
              origen: srv.nombre,
            });
          }
        });
        return copia;
      });
    }
    setSelectedServicioId('');
    toast.info(
      refsDelServicio.length > 0
        ? `Servicio "${srv.nombre}" agregado con ${refsDelServicio.length} refacciones`
        : `Servicio "${srv.nombre}" agregado`
    );
  };

  const agregarServicioCustom = () => {
    if (!servicioCustom.nombre.trim() || !servicioCustom.precio) {
      toast.warning('Ingresa el nombre y costo del trabajo');
      return;
    }
    setTrabajos((prev) => [
      ...prev,
      {
        id: `custom_srv_${Date.now()}`,
        nombre: servicioCustom.nombre.trim(),
        precio: Number(servicioCustom.precio),
        descripcion: 'Trabajo técnico especializado',
      },
    ]);
    setServicioCustom({ nombre: '', precio: '' });
  };

  const eliminarTrabajo = (id) => setTrabajos((prev) => prev.filter((t) => t.id !== id));

  const agregarRefaccionCatalogo = () => {
    if (!selectedProductoId || cantProducto < 1) return;
    const prod = productosDb.find((p) => String(p.idproductos) === String(selectedProductoId));
    if (!prod) return;
    const precio = Number(prod.precio_venta || prod.precio_unitario || 0);

    setRefacciones((prev) => {
      const existe = prev.find((r) => r.id === prod.idproductos);
      if (existe) {
        return prev.map((r) =>
          r.id === prod.idproductos ? { ...r, cantidad: r.cantidad + Number(cantProducto) } : r
        );
      }
      return [
        ...prev,
        {
          id: prod.idproductos,
          nombre: prod.nombre,
          precio_unitario: precio,
          cantidad: Number(cantProducto),
        },
      ];
    });
    setSelectedProductoId('');
    setProdSearch('');
    setShowProdDropdown(false);
    setCantProducto(1);
  };

  const agregarRefaccionCustom = () => {
    if (!productoCustom.nombre.trim() || !productoCustom.precio || productoCustom.cantidad < 1) {
      toast.warning('Ingresa nombre, precio unitario y cantidad válida');
      return;
    }
    setRefacciones((prev) => [
      ...prev,
      {
        id: `custom_prod_${Date.now()}`,
        nombre: productoCustom.nombre.trim(),
        precio_unitario: Number(productoCustom.precio),
        cantidad: Number(productoCustom.cantidad),
      },
    ]);
    setProductoCustom({ nombre: '', precio: '', cantidad: 1 });
  };

  const eliminarRefaccion = (id) => setRefacciones((prev) => prev.filter((r) => r.id !== id));

  const updateRefaccionCantidad = (id, delta) => {
    setRefacciones((prev) =>
      prev.map((r) => (r.id === id ? { ...r, cantidad: Math.max(1, Number(r.cantidad || 1) + delta) } : r))
    );
  };

  const totalTrabajos = trabajos.reduce((acc, t) => acc + Number(t.precio || 0), 0);
  const totalRefacciones = refacciones.reduce(
    (acc, r) => acc + Number(r.cantidad || 1) * Number(r.precio_unitario || 0),
    0
  );
  const totalRemision = totalTrabajos + totalRefacciones;

  const appendQuickNote = (tag) => {
    setObservaciones((prev) => (prev ? `${prev} · ${tag}` : tag));
  };

  const updateChecklistOrdenItem = (id, field, val) => {
    setChecklistOrden((prev) => prev.map((c) => (c.id === id ? { ...c, [field]: val } : c)));
  };

  const addChecklistOrdenItem = () => {
    if (!nuevoItemOrden.trim()) return;
    setChecklistOrden((prev) => [
      ...prev,
      { id: `custom_${Date.now()}`, item: nuevoItemOrden.trim(), estado: 'Pendiente', nota: '' },
    ]);
    setNuevoItemOrden('');
  };

  const removeChecklistOrdenItem = (id) => {
    setChecklistOrden((prev) => prev.filter((c) => c.id !== id));
  };

  const itemsListosOrden = checklistOrden.filter(
    (c) => c.estado === 'OK' || c.estado === 'Cambiado'
  ).length;
  const itemsAtencionOrden = checklistOrden.filter((c) => c.estado === 'Atención').length;
  const porcentajeOrden =
    checklistOrden.length > 0 ? Math.round((itemsListosOrden / checklistOrden.length) * 100) : 0;

  const resetForm = () => {
    setClienteCorreo('');
    setIdVehiculo('');
    setKilometraje('');
    setObservaciones('');
    setChecklistOrden(DEFAULT_CHECKLIST.map((item) => ({ ...item })));
    setNuevoItemOrden('');
    setTrabajos([]);
    setRefacciones([]);
    setSelectedCitaId('');
    setSelectedServicioId('');
    setSelectedProductoId('');
    setProdSearch('');
    setCurrentStep(1);
  };

  const handleSubmitRemision = async (e) => {
    e.preventDefault();
    if (!idVehiculo) {
      toast.warning('Por favor selecciona un vehículo para emitir la orden');
      return;
    }
    if (trabajos.length === 0 && refacciones.length === 0) {
      toast.warning('Agrega al menos una refacción o servicio a la orden');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        idVehiculos: Number(idVehiculo),
        tecnico: tecnicoNombre || 'Técnico de taller',
        kilometraje: kilometraje || '0',
        estado: 'Pendiente de Aprobación',
        fecha,
        observaciones: observaciones || 'Orden de servicio registrada. Pendiente de validación administrativa.',
        costo_final: totalRemision,
        checklist: checklistOrden,
        servicios: trabajos.map((t) => ({
          id: t.id,
          nombre: t.nombre,
          precio: t.precio,
          descripcion: t.descripcion,
        })),
        productos: refacciones.map((r) => ({
          id: r.id,
          nombre: r.nombre,
          cantidad: r.cantidad,
          precio: r.precio_unitario,
        })),
      };

      await createMantenimiento(payload);

      if (selectedCitaId) {
        await updateCita(selectedCitaId, { estado: 'Atendida' });
      }

      toast.success('¡Orden de Servicio emitida con éxito!');
      resetForm();
      await loadData();
      setActiveView('ordenes');
    } catch (err) {
      console.error('Error al emitir orden de servicio:', err);
      toast.error(err.message || 'Error al emitir la Orden de Servicio');
    } finally {
      setSubmitting(false);
    }
  };

  // --- Lógica de Órdenes / Mantenimiento (fusionado) ---
  const totalPendientes = mantenimientos.filter((m) => m.estado === 'Pendiente de Aprobación').length;
  const totalEnProceso = mantenimientos.filter((m) => m.estado === 'En proceso').length;
  const totalCompletados = mantenimientos.filter((m) => m.estado === 'Completado').length;

  const mantenimientosFiltrados = useMemo(() => {
    const q = busquedaOrdenes.trim().toLowerCase();
    return mantenimientos.filter((m) => {
      const matchEstado = filtroEstado === 'Todos' || m.estado === filtroEstado;
      const fechaIso = m.fecha ? new Date(m.fecha).toISOString().slice(0, 10) : '';
      const matchFecha = !fechaFiltro || fechaIso === fechaFiltro;
      const servicioName =
        m.servicios && m.servicios.length > 0
          ? m.servicios.map((s) => s.nombre).join(' ')
          : 'Mantenimiento general';
      const matchQuery =
        !q ||
        servicioName.toLowerCase().includes(q) ||
        (m.vehiculo || '').toLowerCase().includes(q) ||
        (m.cliente_nombre || '').toLowerCase().includes(q) ||
        (m.tecnico || '').toLowerCase().includes(q) ||
        String(m.id || '').includes(q);
      return matchEstado && matchFecha && matchQuery;
    });
  }, [mantenimientos, filtroEstado, fechaFiltro, busquedaOrdenes]);

  const totalPages = Math.max(1, Math.ceil(mantenimientosFiltrados.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const mantenimientosPaginados = mantenimientosFiltrados.slice(startIndex, startIndex + PAGE_SIZE);

  const aprobarOrdenServicio = async (mId, nuevoEstado = 'En proceso') => {
    try {
      await updateMantenimientoEstado(mId, nuevoEstado);
      await loadData();
      toast.success(
        nuevoEstado === 'Completado'
          ? 'Orden aprobada y completada'
          : 'Orden aprobada y puesta en proceso'
      );
    } catch (err) {
      toast.error(err.message, 'Error al actualizar estado de la orden');
    }
  };

  // --- Lógica de Modal Hoja de Requisitos & Inspección ---
  const abrirHojaTrabajo = (mant) => {
    setMantActivo(mant);
    setChecklistHoja(mant.checklist && mant.checklist.length > 0 ? mant.checklist : DEFAULT_CHECKLIST);
    setTrabajosHoja(mant.servicios ? mant.servicios.map((s) => ({ ...s, precio: s.precio })) : []);
    setRefaccionesHoja(
      mant.productos
        ? mant.productos.map((p) => ({
            ...p,
            precio_unitario: p.precio_unitario || p.precio || 0,
          }))
        : []
    );
    setObservacionesHoja(mant.observaciones || '');
    setEstadoHoja(mant.estado || 'En proceso');
    setShowHojaModal(true);
  };

  const cerrarHojaTrabajo = () => {
    setShowHojaModal(false);
    setMantActivo(null);
    setNuevoItemChecklist('');
  };

  const calcularTotalHoja = () => {
    const tTrab = trabajosHoja.reduce((acc, t) => acc + Number(t.precio || 0), 0);
    const tRef = refaccionesHoja.reduce(
      (acc, r) => acc + Number(r.cantidad || 1) * Number(r.precio_unitario || r.precio || 0),
      0
    );
    return tTrab + tRef;
  };

  const handleSaveHoja = async (newChecklist, newEstado, newObs) => {
    if (!mantActivo) return;
    try {
      setGuardandoHoja(true);
      await updateMantenimiento(mantActivo.id, {
        checklist: newChecklist,
        estado: newEstado,
        observaciones: newObs,
        costo_final: calcularTotalHoja() || mantActivo.costo_final,
        servicios: trabajosHoja,
        productos: refaccionesHoja.map((r) => ({
          id: r.id,
          nombre: r.nombre,
          cantidad: r.cantidad,
          precio: r.precio_unitario || r.precio || 0,
        })),
      });
      await loadData();
    } catch (err) {
      toast.error(err.message, 'Error al guardar hoja de inspección');
    } finally {
      setGuardandoHoja(false);
    }
  };

  const updateChecklistItem = (id, field, val) => {
    const updated = checklistHoja.map((c) => (c.id === id ? { ...c, [field]: val } : c));
    setChecklistHoja(updated);
    handleSaveHoja(updated, estadoHoja, observacionesHoja);
  };

  const addChecklistItem = () => {
    if (!nuevoItemChecklist.trim()) return;
    const updated = [
      ...checklistHoja,
      { id: `custom_${Date.now()}`, item: nuevoItemChecklist.trim(), estado: 'Pendiente', nota: '' },
    ];
    setChecklistHoja(updated);
    setNuevoItemChecklist('');
    handleSaveHoja(updated, estadoHoja, observacionesHoja);
  };

  const itemsListosHoja = checklistHoja.filter(
    (c) => c.estado === 'OK' || c.estado === 'Cambiado'
  ).length;
  const porcentajeHoja =
    checklistHoja.length > 0 ? Math.round((itemsListosHoja / checklistHoja.length) * 100) : 0;

  const canContinueStep1 = Boolean(clienteCorreo && idVehiculo);

  return (
    <AdminLayout activeTab="remision">
      <div className="px-4 sm:px-8 py-7 max-w-[1240px] mx-auto w-full text-left min-w-0">
        {/* Encabezado unificado */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-[28px] font-bold text-[#101C3D] tracking-tight">
              Órdenes de servicio
            </h1>
            <p className="text-slate-500 text-xs sm:text-sm mt-1">
              Recepción de unidades, control de mantenimiento, refacciones utilizadas y validación administrativa.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {activeView === 'ordenes' ? (
              <>
                <span className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-lg bg-[#EEF4FF] text-[#1D64F2] text-[10px] font-bold uppercase tracking-wider">
                  Vista administrativa
                </span>
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setActiveView('nueva');
                  }}
                  className="bg-[#1D64F2] hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <span>+</span>
                  <span>Nueva orden de servicio</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setActiveView('ordenes')}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  ← Ver órdenes y mantenimiento
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Limpiar
                </button>
              </>
            )}
          </div>
        </div>

        {/* Pestañas superiores para cambiar rápido entre Mantenimiento y Nueva Orden */}
        <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200/80 shadow-xs gap-1 mb-6">
          <button
            type="button"
            onClick={() => setActiveView('ordenes')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2 ${
              activeView === 'ordenes'
                ? 'bg-[#1D64F2] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#101C3D]'
            }`}
          >
            <span>Órdenes y mantenimiento</span>
            {totalPendientes > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  activeView === 'ordenes'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-100 text-amber-700'
                }`}
              >
                {totalPendientes}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('nueva')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeView === 'nueva'
                ? 'bg-[#1D64F2] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#101C3D]'
            }`}
          >
            + Nueva orden de servicio
          </button>
        </div>

        {/* ===================================================================== */}
        {/* VISTA 1: ÓRDENES Y MANTENIMIENTO (TABLA PROFESIONAL FUSIONADA)        */}
        {/* ===================================================================== */}
        {activeView === 'ordenes' && (
          <div>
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
                <div className="text-[11px] text-slate-400 mt-1.5">Pendientes de validación</div>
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

            {/* Filters Card */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3 mb-4 shadow-xs flex flex-col sm:flex-row gap-3 min-w-0">
              <div className="flex-1 min-w-0 relative">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-4 h-4 absolute left-3.5 top-2.5 text-slate-400">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
                </svg>
                <input
                  type="text"
                  value={busquedaOrdenes}
                  onChange={(e) => { setBusquedaOrdenes(e.target.value); setCurrentPage(1); }}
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
                  Cargando órdenes de servicio...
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
                                    {m.kilometraje
                                      ? `Km: ${Number(m.kilometraje).toLocaleString()}`
                                      : 'Km no registrado'}
                                  </div>
                                </td>

                                <td className="px-4 py-4 whitespace-nowrap">
                                  <div className="font-medium text-slate-700">
                                    {m.tecnico || 'Sin asignar'}
                                  </div>
                                  <div className="text-[11px] text-slate-400 mt-0.5">
                                    {m.fecha
                                      ? new Date(m.fecha).toLocaleDateString('es-ES')
                                      : 'Sin fecha'}
                                  </div>
                                </td>

                                <td className="px-4 py-4 w-36">
                                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1">
                                    <span>
                                      {itemsListos}/{totalItemsChecklist}
                                    </span>
                                    <span className="text-slate-400">{porcentajeProgreso}%</span>
                                  </div>
                                  <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                    <div
                                      className={`h-1.5 rounded-full transition-all ${
                                        porcentajeProgreso === 100
                                          ? 'bg-emerald-500'
                                          : 'bg-[#1D64F2]'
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
        )}

        {/* ===================================================================== */}
        {/* VISTA 2: NUEVA ORDEN DE SERVICIO (4 PASOS ACTUALIZADOS)               */}
        {/* 1. Recepción -> 2. Refacciones utilizadas -> 3. Observaciones -> 4. Validación */}
        {/* ===================================================================== */}
        {activeView === 'nueva' && (
          <div>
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
                      className="flex items-center gap-2.5 text-left group cursor-pointer"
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
                        {isDone ? '✓' : st.num}
                      </span>
                      <span
                        className={`text-xs truncate transition-colors ${
                          isActive
                            ? 'font-bold text-[#101C3D]'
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

            <form
              onSubmit={handleSubmitRemision}
              className="grid grid-cols-1 lg:grid-cols-[1fr_290px] gap-6 items-start"
            >
              {/* COLUMNA IZQUIERDA */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-7 shadow-xs">
                {/* PASO 1: RECEPCIÓN DE LA UNIDAD */}
                {currentStep === 1 && (
                  <div>
                    <h2 className="text-lg font-bold text-[#101C3D]">Recepción de la unidad</h2>
                    <p className="text-xs text-slate-500 mt-0.5 mb-5">
                      Selecciona el cliente, el vehículo recibido y el técnico emisor.
                    </p>

                    <div className="bg-[#F0F5FF] border border-[#DBEAFE] rounded-xl p-4 mb-6">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-[#1D64F2]">¿Viene con cita?</span>
                        <span className="text-[11px] text-slate-400 font-medium">Opcional</span>
                      </div>
                      <select
                        value={selectedCitaId}
                        onChange={(e) => handleCitaSelect(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none focus:ring-2 focus:ring-[#1D64F2]/20"
                      >
                        <option value="">
                          {citasPendientes.length > 0
                            ? 'Seleccionar cita agendada...'
                            : 'No hay citas pendientes disponibles'}
                        </option>
                        {citasPendientes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.parsedCliente} • {c.parsedVehiculo} ({c.fecha})
                          </option>
                        ))}
                      </select>
                    </div>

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
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2]"
                        >
                          <option value="">Seleccionar cliente</option>
                          {clientes.map((c) => (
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
                          onChange={(e) => {
                            const newVehId = e.target.value;
                            setIdVehiculo(newVehId);
                            const vehObj = vehiculosDb.find(
                              (v) => String(v.idVehiculos) === String(newVehId)
                            );
                            if (vehObj && trabajos.length > 0) {
                              const refsAuto = [];
                              trabajos.forEach((t) => {
                                const srv = serviciosDb.find((s) => Number(s.id) === Number(t.id));
                                if (!srv) return;
                                getRefaccionesParaVehiculo(srv, vehObj).forEach((sr) => {
                                  const existe = refsAuto.find((r) => Number(r.id) === Number(sr.id));
                                  if (existe) existe.cantidad += Number(sr.cantidad || 1);
                                  else {
                                    refsAuto.push({
                                      id: sr.id,
                                      nombre: sr.nombre,
                                      precio_unitario: Number(sr.precio_unitario || 0),
                                      cantidad: Number(sr.cantidad || 1),
                                      origen: srv.nombre,
                                    });
                                  }
                                });
                              });
                              if (refsAuto.length > 0) {
                                setRefacciones((prev) => {
                                  const extras = prev.filter((r) => !r.origen);
                                  return [...refsAuto, ...extras];
                                });
                              }
                            }
                          }}
                          required
                          disabled={!clienteCorreo}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2] disabled:bg-slate-50 disabled:text-slate-400"
                        >
                          <option value="">
                            {!clienteCorreo
                              ? 'Selecciona primero el cliente'
                              : vehiculosCliente.length === 0
                              ? 'Sin vehículos registrados'
                              : 'Seleccionar vehículo'}
                          </option>
                          {vehiculosCliente.map((v) => (
                            <option key={v.idVehiculos} value={v.idVehiculos}>
                              {v.marca || ''} {v.modelo || ''} ({v.anio || 'S/D'}) • Placa:{' '}
                              {v.placa || 'S/N'}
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
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:ring-2 focus:ring-[#1D64F2]/20"
                        >
                          <option value="">Seleccionar técnico</option>
                          {tecnicos.map((t) => (
                            <option key={t.id || t.email} value={t.name}>
                              {t.name}
                            </option>
                          ))}
                          {currentUser?.name && !tecnicos.some((t) => t.name === currentUser.name) && (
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
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:ring-2 focus:ring-[#1D64F2]/20"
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
                            className="w-full px-3.5 py-2.5 pr-11 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:ring-2 focus:ring-[#1D64F2]/20"
                          />
                          <span className="absolute inset-y-0 right-3.5 flex items-center text-xs font-medium text-slate-400 pointer-events-none">
                            km
                          </span>
                        </div>
                      </div>
                    </div>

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
                            ? 'bg-[#1D64F2] hover:bg-blue-700 text-white shadow-sm cursor-pointer'
                            : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <span>Continuar a refacciones utilizadas</span>
                        <span>→</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* PASO 2: REFACCIONES UTILIZADAS (Y SERVICIOS / MANO DE OBRA) */}
                {currentStep === 2 && (
                  <div className="space-y-8">
                    {/* Bloque Refacciones utilizadas (primero y principal) */}
                    <div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                        <div>
                          <h2 className="text-lg font-bold text-[#101C3D]">
                            Refacciones utilizadas
                          </h2>
                          <p className="text-xs text-slate-500">
                            Busca y agrega las piezas utilizadas del inventario o solicita una pieza especial.
                          </p>
                        </div>
                        <span className="text-xs font-bold text-[#1D64F2]">
                          Subtotal: ${totalRefacciones.toLocaleString()} MXN
                        </span>
                      </div>

                      <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1 mb-3">
                        <button
                          type="button"
                          onClick={() => setModoRefaccion('inventario')}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            modoRefaccion === 'inventario'
                              ? 'bg-white text-[#1D64F2] shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Inventario de taller
                        </button>
                        <button
                          type="button"
                          onClick={() => setModoRefaccion('custom')}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            modoRefaccion === 'custom'
                              ? 'bg-white text-[#1D64F2] shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          + Pieza especial
                        </button>
                      </div>

                      <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 mb-4">
                        {modoRefaccion === 'inventario' ? (
                          <div className="flex flex-col sm:flex-row gap-2.5">
                            <div className="relative flex-1">
                              <input
                                type="text"
                                value={prodSearch}
                                onFocus={() => setShowProdDropdown(true)}
                                onBlur={() => setTimeout(() => setShowProdDropdown(false), 180)}
                                onChange={(e) => {
                                  setProdSearch(e.target.value);
                                  setSelectedProductoId('');
                                  setShowProdDropdown(true);
                                }}
                                placeholder="Buscar pieza por nombre, SKU, núm. parte, barras o PLU..."
                                className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none focus:ring-2 focus:ring-[#1D64F2]/20"
                              />
                              {showProdDropdown && (
                                <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto z-30 divide-y divide-slate-100">
                                  {prodMatches.length === 0 ? (
                                    <div className="px-3.5 py-3 text-xs text-slate-400 text-center">
                                      Sin resultados
                                    </div>
                                  ) : (
                                    prodMatches.map((p) => {
                                      const pPrice = Number(p.precio_venta || p.precio_unitario || 0);
                                      return (
                                        <button
                                          key={p.idproductos}
                                          type="button"
                                          onMouseDown={(e) => e.preventDefault()}
                                          onClick={() => {
                                            setSelectedProductoId(String(p.idproductos));
                                            setProdSearch(`${p.nombre} ($${pPrice.toLocaleString()})`);
                                            setShowProdDropdown(false);
                                          }}
                                          className="w-full text-left px-3.5 py-2 hover:bg-[#F0F5FF] flex items-center justify-between gap-2 text-xs cursor-pointer"
                                        >
                                          <div className="min-w-0">
                                            <div className="font-semibold text-[#101C3D] truncate">
                                              {p.nombre}
                                            </div>
                                            <div className="text-[10px] text-slate-400">
                                              SKU: {p.sku || '—'} · Stock: {p.stock_actual ?? 0}
                                            </div>
                                          </div>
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
                              value={cantProducto}
                              onChange={(e) => setCantProducto(Math.max(1, Number(e.target.value)))}
                              className="w-full sm:w-20 text-center px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 outline-none"
                            />
                            <button
                              type="button"
                              onClick={agregarRefaccionCatalogo}
                              disabled={!selectedProductoId}
                              className="px-4 py-2.5 bg-[#1D64F2] hover:bg-blue-700 disabled:opacity-40 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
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
                              onChange={(e) =>
                                setProductoCustom({ ...productoCustom, nombre: e.target.value })
                              }
                              className="flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none"
                            />
                            <input
                              type="number"
                              placeholder="Precio U."
                              value={productoCustom.precio}
                              onChange={(e) =>
                                setProductoCustom({ ...productoCustom, precio: e.target.value })
                              }
                              className="w-full sm:w-28 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none"
                            />
                            <input
                              type="number"
                              min="1"
                              value={productoCustom.cantidad}
                              onChange={(e) =>
                                setProductoCustom({
                                  ...productoCustom,
                                  cantidad: Math.max(1, Number(e.target.value)),
                                })
                              }
                              className="w-full sm:w-20 text-center px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none"
                            />
                            <button
                              type="button"
                              onClick={agregarRefaccionCustom}
                              className="px-4 py-2.5 bg-[#101C3D] hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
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
                                  <td className="py-2.5 px-3.5 font-semibold text-[#101C3D]">
                                    <div>{r.nombre}</div>
                                    {r.origen && (
                                      <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-[#EEF4FF] text-[#1D64F2] text-[10px] font-semibold">
                                        Incluida en: {r.origen}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3.5 text-center">
                                    <div className="inline-flex items-center gap-1.5 bg-slate-100 rounded-lg px-1.5 py-0.5">
                                      <button
                                        type="button"
                                        onClick={() => updateRefaccionCantidad(r.id, -1)}
                                        className="px-1 font-bold text-slate-600 cursor-pointer"
                                      >
                                        -
                                      </button>
                                      <span className="font-bold text-[#101C3D] min-w-[18px]">
                                        {r.cantidad}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => updateRefaccionCantidad(r.id, 1)}
                                        className="px-1 font-bold text-slate-600 cursor-pointer"
                                      >
                                        +
                                      </button>
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3.5 text-right font-bold text-[#101C3D]">
                                    ${(Number(r.cantidad) * Number(r.precio_unitario)).toLocaleString()} MXN
                                  </td>
                                  <td className="py-2.5 px-3.5 text-center">
                                    <button
                                      type="button"
                                      onClick={() => eliminarRefaccion(r.id)}
                                      className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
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
                          Sin refacciones agregadas todavía.
                        </p>
                      )}
                    </div>

                    {/* Bloque Mano de obra / Servicios */}
                    <div className="pt-6 border-t border-slate-100">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                        <div>
                          <h3 className="text-base font-bold text-[#101C3D]">
                            Servicios y mano de obra
                          </h3>
                          <p className="text-xs text-slate-500">
                            Agrega los servicios del taller o mano de obra aplicada.
                          </p>
                        </div>
                        <span className="text-xs font-bold text-[#1D64F2]">
                          Subtotal: ${totalTrabajos.toLocaleString()} MXN
                        </span>
                      </div>

                      <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1 mb-3">
                        <button
                          type="button"
                          onClick={() => setModoServicio('catalogo')}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            modoServicio === 'catalogo'
                              ? 'bg-white text-[#1D64F2] shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Catálogo de servicios
                        </button>
                        <button
                          type="button"
                          onClick={() => setModoServicio('custom')}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            modoServicio === 'custom'
                              ? 'bg-white text-[#1D64F2] shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          + Mano de obra personalizada
                        </button>
                      </div>

                      <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 mb-4">
                        {modoServicio === 'catalogo' ? (
                          <div className="flex flex-col sm:flex-row gap-2.5">
                            <select
                              value={selectedServicioId}
                              onChange={(e) => setSelectedServicioId(e.target.value)}
                              className="flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none"
                            >
                              <option value="">Selecciona un servicio del taller...</option>
                              {serviciosDb.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.nombre} — $
                                  {Number(s.manoObra || s.mano_obra || s.costo || 0).toLocaleString()} MXN
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={agregarServicioCatalogo}
                              disabled={!selectedServicioId}
                              className="px-4 py-2.5 bg-[#1D64F2] hover:bg-blue-700 disabled:opacity-40 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
                            >
                              + Agregar
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col sm:flex-row gap-2.5">
                            <input
                              type="text"
                              placeholder="Nombre del trabajo..."
                              value={servicioCustom.nombre}
                              onChange={(e) =>
                                setServicioCustom({ ...servicioCustom, nombre: e.target.value })
                              }
                              className="flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none"
                            />
                            <input
                              type="number"
                              placeholder="Costo MXN"
                              value={servicioCustom.precio}
                              onChange={(e) =>
                                setServicioCustom({ ...servicioCustom, precio: e.target.value })
                              }
                              className="w-full sm:w-32 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 outline-none"
                            />
                            <button
                              type="button"
                              onClick={agregarServicioCustom}
                              className="px-4 py-2.5 bg-[#101C3D] hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
                            >
                              + Añadir
                            </button>
                          </div>
                        )}
                      </div>

                      {trabajos.length > 0 && (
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
                                  <td className="py-2.5 px-3.5 font-semibold text-[#101C3D]">
                                    {t.nombre}
                                  </td>
                                  <td className="py-2.5 px-3.5 text-right font-bold text-[#101C3D]">
                                    ${Number(t.precio).toLocaleString()} MXN
                                  </td>
                                  <td className="py-2.5 px-3.5 text-center">
                                    <button
                                      type="button"
                                      onClick={() => eliminarTrabajo(t.id)}
                                      className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                                    >
                                      ✕
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    <div className="pt-5 border-t border-slate-100 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setCurrentStep(1)}
                        className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        ← Volver a recepción
                      </button>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(3)}
                        className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-[#1D64F2] hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer"
                      >
                        Continuar a inspección y observaciones →
                      </button>
                    </div>
                  </div>
                )}

                {/* PASO 3: HOJA DE REQUISITOS & INSPECCIÓN + OBSERVACIONES DE LA UNIDAD */}
                {currentStep === 3 && (
                  <div className="space-y-6">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#1D64F2]">
                            Orden de servicio / Inspección
                          </div>
                          <h2 className="text-lg font-bold text-[#101C3D] mt-0.5">
                            Hoja de Requisitos &amp; Inspección
                          </h2>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Evalúa cada punto de la unidad y registra observaciones generales.
                          </p>
                        </div>
                        <span className="px-3 py-1 rounded-full bg-[#EEF4FF] text-[#1D64F2] text-xs font-bold">
                          {itemsListosOrden} / {checklistOrden.length} verificados
                        </span>
                      </div>
                    </div>

                    {/* Lista de verificación de la unidad */}
                    <div className="space-y-3">
                      {checklistOrden.map((c, idx) => (
                        <div
                          key={c.id}
                          className="rounded-xl border border-slate-200/80 p-3.5 bg-[#F8FAFC]/60 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="px-2 py-0.5 rounded-md bg-[#EEF4FF] text-[#1D64F2] text-[10px] font-bold shrink-0">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <span className="text-xs font-bold text-[#101C3D]">{c.item}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {['OK', 'Atención', 'Cambiado'].map((st) => {
                                const active = c.estado === st;
                                return (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() => updateChecklistOrdenItem(c.id, 'estado', st)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                      active
                                        ? st === 'OK'
                                          ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                                          : st === 'Atención'
                                          ? 'bg-amber-50 border-amber-300 text-amber-700'
                                          : 'bg-[#EEF4FF] border-[#BFDBFE] text-[#1D64F2]'
                                        : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                                    }`}
                                  >
                                    {st}
                                  </button>
                                );
                              })}
                              {String(c.id).startsWith('custom_') && (
                                <button
                                  type="button"
                                  onClick={() => removeChecklistOrdenItem(c.id)}
                                  className="ml-1 text-slate-400 hover:text-red-600 px-1 text-xs cursor-pointer"
                                  title="Quitar punto"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          </div>
                          <input
                            type="text"
                            value={c.nota || ''}
                            onChange={(e) => updateChecklistOrdenItem(c.id, 'nota', e.target.value)}
                            placeholder="Añadir nota u observación del componente..."
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 outline-none focus:border-[#1D64F2]"
                          />
                        </div>
                      ))}

                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={nuevoItemOrden}
                          onChange={(e) => setNuevoItemOrden(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addChecklistOrdenItem();
                            }
                          }}
                          placeholder="Agregar punto de inspección adicional..."
                          className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-[#1D64F2]"
                        />
                        <button
                          type="button"
                          onClick={addChecklistOrdenItem}
                          className="px-4 py-2 rounded-xl bg-[#101C3D] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          + Añadir
                        </button>
                      </div>
                    </div>

                    {/* Observaciones generales de la unidad */}
                    <div className="pt-5 border-t border-slate-100 space-y-4">
                      <div>
                        <h3 className="text-sm font-bold text-[#101C3D]">
                          Observaciones generales de la unidad
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Agrega notas rápidas o recomendaciones para el cliente.
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {[
                          'Falla reportada por cliente',
                          'Fuga detectada en motor',
                          'Balatas al límite (15%)',
                          'Ruidos en suspensión delantera',
                          'Servicio preventivo completado',
                          'Requiere alineación y balanceo',
                        ].map((tag, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => appendQuickNote(tag)}
                            className="text-xs font-medium bg-slate-100 hover:bg-[#EEF4FF] hover:text-[#1D64F2] text-slate-700 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                          >
                            + {tag}
                          </button>
                        ))}
                      </div>

                      <div>
                        <textarea
                          rows="4"
                          placeholder="Escribe aquí las observaciones detectadas en la unidad, estado de entrega o recomendaciones para el cliente..."
                          value={observaciones}
                          onChange={(e) => setObservaciones(e.target.value)}
                          className="w-full p-3.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 outline-none focus:ring-2 focus:ring-[#1D64F2]/20 focus:border-[#1D64F2]"
                        />
                      </div>
                    </div>

                    <div className="pt-5 border-t border-slate-100 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setCurrentStep(2)}
                        className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        ← Volver a refacciones
                      </button>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(4)}
                        className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-[#1D64F2] hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer"
                      >
                        Continuar a validación →
                      </button>
                    </div>
                  </div>
                )}

                {/* PASO 4: VALIDACIÓN ADMINISTRATIVA */}
                {currentStep === 4 && (
                  <div>
                    <h2 className="text-lg font-bold text-[#101C3D]">Validación administrativa</h2>
                    <p className="text-xs text-slate-500 mt-0.5 mb-5">
                      Revisa la información completa antes de emitir la orden de servicio.
                    </p>

                    <div className="space-y-4 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                            Cliente
                          </span>
                          <span className="font-bold text-[#101C3D] text-sm">
                            {clienteSeleccionado?.name || clienteCorreo || 'No seleccionado'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                            Vehículo
                          </span>
                          <span className="font-bold text-[#101C3D] text-sm">
                            {vehiculoSeleccionado
                              ? `${vehiculoSeleccionado.marca || ''} ${vehiculoSeleccionado.modelo || ''} ${vehiculoSeleccionado.anio || ''}`.trim()
                              : 'No seleccionado'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                            Fecha / Odómetro
                          </span>
                          <span className="font-semibold text-slate-800">
                            {fecha} · {kilometraje ? `${kilometraje} km` : 'Sin lectura'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                            Técnico emisor
                          </span>
                          <span className="font-semibold text-slate-800">
                            {tecnicoNombre || 'Administrador'}
                          </span>
                        </div>
                      </div>

                      {observaciones && (
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block mb-1">
                            Observaciones de la unidad
                          </span>
                          <p className="text-slate-700 leading-relaxed">{observaciones}</p>
                        </div>
                      )}

                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                            Hoja de Requisitos &amp; Inspección
                          </span>
                          <span className="text-xs font-bold text-[#1D64F2]">
                            {itemsListosOrden} / {checklistOrden.length} verificados ({porcentajeOrden}%)
                          </span>
                        </div>
                        <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden mb-2.5">
                          <div
                            className={`h-1.5 rounded-full transition-all ${
                              porcentajeOrden === 100 ? 'bg-emerald-500' : 'bg-[#1D64F2]'
                            }`}
                            style={{ width: `${porcentajeOrden}%` }}
                          />
                        </div>
                        {itemsAtencionOrden > 0 && (
                          <p className="text-[11px] font-semibold text-amber-700">
                            {itemsAtencionOrden}{' '}
                            {itemsAtencionOrden === 1
                              ? 'punto marcado en Atención'
                              : 'puntos marcados en Atención'}
                          </p>
                        )}
                      </div>

                      <div className="p-5 rounded-xl bg-[#F4F7FE] border border-[#DBEAFE] space-y-2">
                        <div className="flex justify-between text-slate-600">
                          <span>Refacciones utilizadas ({refacciones.length} piezas)</span>
                          <span className="font-semibold text-[#101C3D]">
                            ${totalRefacciones.toLocaleString()} MXN
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>Mano de obra ({trabajos.length} trabajos)</span>
                          <span className="font-semibold text-[#101C3D]">
                            ${totalTrabajos.toLocaleString()} MXN
                          </span>
                        </div>
                        <div className="pt-3 mt-2 border-t border-blue-200/70 flex justify-between items-baseline">
                          <span className="font-bold text-[#101C3D] text-sm">Total estimado</span>
                          <span className="text-2xl font-extrabold text-[#1D64F2]">
                            ${totalRemision.toLocaleString()}{' '}
                            <span className="text-xs font-semibold text-slate-500">MXN</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-7 pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setCurrentStep(3)}
                        className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        ← Volver a observaciones
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full sm:w-auto px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-[#1D64F2] hover:bg-blue-700 text-white shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {submitting ? 'Emitiendo orden...' : 'Emitir orden de servicio →'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* COLUMNA DERECHA: Técnico a cargo + Progreso de inspección + Flujo de la orden */}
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

                {/* Progreso de inspección en tiempo real */}
                <div className="bg-[#101C3D] text-white rounded-2xl p-5 shadow-sm">
                  <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    Progreso de inspección
                  </div>
                  <div className="text-2xl font-extrabold text-white mt-1.5 tabular-nums">
                    {itemsListosOrden} / {checklistOrden.length}
                  </div>
                  <div className="w-full bg-white/15 rounded-full h-1.5 mt-2.5 overflow-hidden">
                    <div
                      className={`h-1.5 rounded-full transition-all ${
                        porcentajeOrden === 100 ? 'bg-emerald-400' : 'bg-[#1D64F2]'
                      }`}
                      style={{ width: `${porcentajeOrden}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-300 mt-2">
                    {itemsListosOrden} de {checklistOrden.length} requisitos verificados
                    {itemsAtencionOrden > 0 ? ` · ${itemsAtencionOrden} en atención` : ''}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
                  <h3 className="text-sm font-bold text-[#101C3D] mb-4">Flujo de la orden</h3>
                  <div className="space-y-4">
                    {STEPS.map((st) => {
                      const isActive = currentStep === st.num;
                      return (
                        <button
                          key={st.num}
                          type="button"
                          onClick={() => setCurrentStep(st.num)}
                          className="w-full flex items-start gap-3 text-left group cursor-pointer"
                        >
                          <span
                            className={`text-[11px] font-bold mt-0.5 ${
                              isActive ? 'text-[#1D64F2]' : 'text-slate-400'
                            }`}
                          >
                            {String(st.num).padStart(2, '0')}
                          </span>
                          <div>
                            <div
                              className={`text-xs font-bold transition-colors ${
                                isActive
                                  ? 'text-[#101C3D]'
                                  : 'text-slate-700 group-hover:text-[#1D64F2]'
                              }`}
                            >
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
                      <span className="font-bold text-[#1D64F2]">
                        ${totalRemision.toLocaleString()} MXN
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* MODAL: HOJA DE REQUISITOS & INSPECCIÓN */}
      {showHojaModal && mantActivo && (
        <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-[1px] z-[110] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[90vh] border border-slate-200/80 text-left">
            <div className="bg-white px-6 py-5 border-b border-slate-100 flex justify-between items-start shrink-0">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#1D64F2]">
                  Orden de servicio / Inspección
                </div>
                <h3 className="text-xl font-bold text-[#101C3D] mt-0.5">
                  Hoja de Requisitos &amp; Inspección
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {mantActivo.servicios?.[0]?.nombre || 'Mantenimiento General'} · Técnico:{' '}
                  {mantActivo.tecnico || 'Sin asignar'}
                  {guardandoHoja ? ' · Guardando...' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={cerrarHojaTrabajo}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 bg-[#F8FAFC]">
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_250px] gap-5 items-start">
                <div className="space-y-5">
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                    <h4 className="text-sm font-bold text-[#101C3D]">
                      Lista de verificación de la unidad
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5 mb-4">
                      Evalúa cada punto; los cambios se guardan automáticamente.
                    </p>

                    <div className="space-y-3 mb-4">
                      {checklistHoja.map((c, idx) => (
                        <div
                          key={c.id}
                          className="rounded-xl border border-slate-200/80 p-3.5 bg-[#F8FAFC]/50 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <span className="px-2 py-0.5 rounded-md bg-[#EEF4FF] text-[#1D64F2] text-[10px] font-bold">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <span className="text-xs font-bold text-[#101C3D]">{c.item}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {['OK', 'Atención', 'Cambiado'].map((st) => {
                                const active = c.estado === st;
                                return (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() => updateChecklistItem(c.id, 'estado', st)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                      active
                                        ? st === 'OK'
                                          ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                                          : st === 'Atención'
                                          ? 'bg-amber-50 border-amber-300 text-amber-700'
                                          : 'bg-[#EEF4FF] border-[#BFDBFE] text-[#1D64F2]'
                                        : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                                    }`}
                                  >
                                    {st}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <input
                            type="text"
                            value={c.nota || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setChecklistHoja((prev) =>
                                prev.map((item) => (item.id === c.id ? { ...item, nota: val } : item))
                              );
                            }}
                            onBlur={() => handleSaveHoja(checklistHoja, estadoHoja, observacionesHoja)}
                            placeholder="Añadir nota u observación del componente..."
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 outline-none focus:border-[#1D64F2]"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={nuevoItemChecklist}
                        onChange={(e) => setNuevoItemChecklist(e.target.value)}
                        placeholder="Agregar punto de inspección adicional..."
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-[#1D64F2]"
                      />
                      <button
                        type="button"
                        onClick={addChecklistItem}
                        className="px-4 py-2 rounded-xl bg-[#101C3D] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        + Añadir
                      </button>
                    </div>
                  </div>
                </div>

                {/* Columna derecha del modal */}
                <div className="space-y-4">
                  <div className="bg-[#101C3D] text-white rounded-2xl p-5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Progreso de inspección
                    </div>
                    <div className="text-3xl font-extrabold mt-2">
                      {itemsListosHoja} / {checklistHoja.length}
                    </div>
                    <div className="w-full bg-white/15 rounded-full h-1.5 mt-3 overflow-hidden">
                      <div
                        className="bg-[#1D64F2] h-1.5 rounded-full transition-all"
                        style={{ width: `${porcentajeHoja}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-300 mt-2">
                      {itemsListosHoja} de {checklistHoja.length} requisitos verificados
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Estado de la orden
                      </label>
                      <select
                        value={estadoHoja}
                        onChange={(e) => {
                          setEstadoHoja(e.target.value);
                          handleSaveHoja(checklistHoja, e.target.value, observacionesHoja);
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-[#FEF9E7] text-xs font-semibold text-amber-800 outline-none"
                      >
                        <option value="Pendiente de Aprobación">Pendiente de Aprobación</option>
                        <option value="En proceso">En proceso</option>
                        <option value="Completado">Completado</option>
                      </select>
                    </div>
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-xs text-slate-500">Total actualizado</span>
                      <span className="text-lg font-extrabold text-[#101C3D]">
                        ${Number(calcularTotalHoja() || mantActivo.costo_final || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-white flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Vehículo: {mantActivo.vehiculo || '—'}
              </span>
              <button
                type="button"
                onClick={cerrarHojaTrabajo}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#101C3D] cursor-pointer"
              >
                Volver a órdenes
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
