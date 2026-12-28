import { useState, useEffect, useContext } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AuthContext } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import {
  createCitaCompleta,
  fetchMarcas, fetchModelosByMarca, fetchAnios, fetchMotores,
  fetchServicios, fetchProductosCompatibles, fetchFechasNoDisponibles
} from '../utils/api';
import { exportCotizacionPdf } from '../utils/exportCotizacionPdf';

const generateFechas = () => {
  const fechas = [];
  const diasSemana = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  const mesesAbrev = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  let d = new Date();
  d.setDate(d.getDate() + 1); // Empezar desde mañana

  while (fechas.length < 8) {
    if (d.getDay() !== 0) { // Omitir domingos
      fechas.push({
        diaSemana: diasSemana[d.getDay()],
        dia: String(d.getDate()),
        mes: mesesAbrev[d.getMonth()],
        year: d.getFullYear()
      });
    }
    d.setDate(d.getDate() + 1);
  }
  return fechas;
};

const fechasDisponibles = generateFechas();

function FormularioCarro() {
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser } = useContext(AuthContext);
  const toast = useToast();


  const initialServicios = Array.isArray(location.state?.servicios)
    ? location.state.servicios
    : location.state?.servicio
      ? [location.state.servicio]
      : [];

  const [form, setForm] = useState({
    nombre: "",
    apellido: "",
    correo: "",
    telefono: "",
    servicios: initialServicios,
    kilometraje: "",
    idmarca: "",
    idmodelo: "",
    idanio: "",
    idmotor: "",
  });

  const [marca, setMarca] = useState([]);
  const [modelos, setModelos] = useState([]);
  const [anio, setAnio] = useState([]);
  const [motores, setMotores] = useState([]);
  const [serviciosDisponibles, setServiciosDisponibles] = useState([]);
  const [productosCompatibles, setProductosCompatibles] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalStep, setModalStep] = useState(1);
  const [selectedFecha, setSelectedFecha] = useState(null);
  const [fechasLlenas, setFechasLlenas] = useState([]);
  const [contactoForm, setContactoForm] = useState({
    nombre: currentUser?.name || currentUser?.nombre || "",
    telefono: currentUser?.phone || currentUser?.telefono || "",
    correo: currentUser?.email || currentUser?.correo || "",
    notas: ""
  });

  useEffect(() => {
    const fetchDisponibilidadFechas = async () => {
      if (!isModalOpen || serviciosDisponibles.length === 0) return;

      let tiempoTotal = 0;
      form.servicios.forEach(nombreServicio => {
        const s = serviciosDisponibles.find(sv => sv.nombre === nombreServicio);
        if (s) {
          tiempoTotal += Number(s.tiempo_estimado || 0);
        }
      });

      const arrFechasStr = fechasDisponibles.map(f => {
        const meses = { Ene: '01', Feb: '02', Mar: '03', Abr: '04', May: '05', Jun: '06', Jul: '07', Ago: '08', Sep: '09', Oct: '10', Nov: '11', Dic: '12' };
        return `${f.year}-${meses[f.mes]}-${f.dia.padStart(2, '0')}`;
      });

      try {
        const llenas = await fetchFechasNoDisponibles({
          fechasRevisar: arrFechasStr,
          tiempoRequerido: tiempoTotal
        });
        setFechasLlenas(llenas || []);
      } catch (err) {
        console.error('Error al validar fechas', err);
      }
    };
    fetchDisponibilidadFechas();
  }, [form.servicios, isModalOpen, serviciosDisponibles]);

  useEffect(() => {
    if (currentUser) {
      setContactoForm(prev => ({
        ...prev,
        nombre: currentUser.name || currentUser.nombre || prev.nombre,
        telefono: currentUser.phone || currentUser.telefono || prev.telefono,
        correo: currentUser.email || currentUser.correo || prev.correo
      }));
    }
  }, [currentUser]);

  // Busca la configuración más específica de vehículo (marca, modelo, año y motor) para un servicio
  const findVehiculoConfig = (s) => {
    if (!s || !Array.isArray(s.vehiculos) || s.vehiculos.length === 0 || !form.idmodelo) return null;
    const candidatos = s.vehiculos.filter((v) => {
      if (String(v.idModelos) !== String(form.idmodelo)) return false;
      if (form.idmarca && String(v.idMarcas) !== String(form.idmarca)) return false;
      if (v.idAnio && form.idanio && String(v.idAnio) !== String(form.idanio)) return false;
      if (v.idMotores && form.idmotor && String(v.idMotores) !== String(form.idmotor)) return false;
      return true;
    });
    if (candidatos.length === 0) return null;
    candidatos.sort((a, b) => {
      const scoreA = (a.idAnio && form.idanio ? 2 : 0) + (a.idMotores && form.idmotor ? 2 : 0) + (a.idAnio ? 0 : -0.1) + (a.idMotores ? 0 : -0.1);
      const scoreB = (b.idAnio && form.idanio ? 2 : 0) + (b.idMotores && form.idmotor ? 2 : 0) + (b.idAnio ? 0 : -0.1) + (b.idMotores ? 0 : -0.1);
      return scoreB - scoreA;
    });
    return candidatos[0];
  };

  // Suma el costo de los servicios seleccionados usando los datos reales del backend
  // (mano de obra base + refacciones específicas del vehículo seleccionado).
  const getTotalEstimado = () => {
    return form.servicios.reduce((total, nombreServicio) => {
      const s = serviciosDisponibles.find(sv => sv.nombre === nombreServicio);
      if (!s) return total;

      const costoManoObra = Number(s.manoObra || s.mano_obra || s.manoobra || 0);
      const vehConfig = findVehiculoConfig(s);
      if (vehConfig) {
        const tiempoFactor = Number(vehConfig.tiempo ?? 1);
        const moTotal = Number(vehConfig.manoObraTotal ?? (costoManoObra * tiempoFactor));
        return total + moTotal + Number(vehConfig.subtotalRefacciones || 0);
      }

      let costoPartes = 0;

      if (s.refacciones && s.refacciones.length > 0) {
        s.refacciones.forEach(ref => {
          // Buscamos si este producto es compatible con el modelo seleccionado
          const compatible = productosCompatibles.find(pc => String(pc.idproductos || pc.idProductos) === String(ref.id));

          if (form.idmodelo) {
            // Si hay modelo seleccionado, SOLO sumamos si es compatible
            if (compatible) {
              const precioUnitario = Number(compatible.precio_unitario);
              const cantidad = Number(compatible.cantidad || ref.cantidad || 1);
              costoPartes += precioUnitario * cantidad;
            }
          } else {
            // Si NO hay modelo, sumamos todas las refacciones como estimado general
            const precioUnitario = Number(ref.precio_unitario || 0);
            const cantidad = Number(ref.cantidad || 1);
            costoPartes += precioUnitario * cantidad;
          }
        });
      } else {
        costoPartes = Number(s.refaccionesEstimadas || s.refacciones_estimadas || s.refaccionesestimadas || 0);
      }

      return total + costoManoObra + costoPartes;
    }, 0);
  };

  const getDesglose = () => {
    let manoObra = 0;
    let partes = 0;
    let tieneRefacciones = false;

    form.servicios.forEach(nombreServicio => {
      const s = serviciosDisponibles.find(sv => sv.nombre === nombreServicio);
      if (s) {
        const costoBaseMo = Number(s.manoObra || s.mano_obra || s.manoobra || 0);
        const vehConfig = findVehiculoConfig(s);
        if (vehConfig) {
          const tiempoFactor = Number(vehConfig.tiempo ?? 1);
          manoObra += Number(vehConfig.manoObraTotal ?? (costoBaseMo * tiempoFactor));
          if (Array.isArray(vehConfig.refacciones) && vehConfig.refacciones.length > 0) {
            tieneRefacciones = true;
          }
          partes += Number(vehConfig.subtotalRefacciones || 0);
          return;
        }
        manoObra += costoBaseMo;

        let costoPartesServicio = 0;
        if (s.refacciones && s.refacciones.length > 0) {
          tieneRefacciones = true;
          s.refacciones.forEach(ref => {
            const compatible = productosCompatibles.find(pc => String(pc.idproductos || pc.idProductos) === String(ref.id));

            if (form.idmodelo) {
              if (compatible) {
                const precioUnitario = Number(compatible.precio_unitario);
                const cantidad = Number(compatible.cantidad || ref.cantidad || 1);
                costoPartesServicio += precioUnitario * cantidad;
              }
            } else {
              const precioUnitario = Number(ref.precio_unitario || 0);
              const cantidad = Number(ref.cantidad || 1);
              costoPartesServicio += precioUnitario * cantidad;
            }
          });
        } else {
          costoPartesServicio = Number(s.refaccionesEstimadas || s.refacciones_estimadas || s.refaccionesestimadas || 0);
        }
        partes += costoPartesServicio;
      }
    });

    return { manoObra, partes, tieneRefacciones };
  };

  const handleNextStep = () => {
    if (modalStep === 1) {
      if (!selectedFecha) {
        toast.warning('Por favor selecciona una fecha disponible para poder continuar.');
        return;
      }
    } else if (modalStep === 2) {
      if (!contactoForm.nombre?.trim()) {
        toast.warning('El nombre completo es obligatorio para agendar la cita.');
        return;
      }
      if (!contactoForm.telefono?.trim()) {
        toast.warning('El teléfono es obligatorio para agendar la cita.');
        return;
      }
    }
    setModalStep(prev => Math.min(prev + 1, 3));
  };
  const handlePrevStep = () => setModalStep(prev => Math.max(prev - 1, 1));
  const closeAndResetModal = () => {
    setIsModalOpen(false);
    setTimeout(() => setModalStep(1), 300);
  };

  const handleConfirmarCita = async () => {
    if (!selectedFecha) {
      toast.warning('Por favor, selecciona una fecha antes de confirmar la cita.');
      return;
    }

    const marcaObj = marca.find(m => String(m.idmarca ?? m.idMarcas ?? m.id) === String(form.idmarca));
    const modeloObj = modelos.find(m => String(m.idmodelo ?? m.idModelos ?? m.id) === String(form.idmodelo));
    const anioObj = anio.find(a => String(a.idanio || a.idAnio || a.id || a.value) === String(form.idanio));
    const vehiculoText = `${marcaObj?.nombre || ''} ${modeloObj?.nombre || ''} ${anioObj?.anio || anioObj?.nombre || form.idanio}`.trim();
    const totalEstimado = getTotalEstimado();

    try {
      const idServiciosArr = form.servicios.map(sName => {
        const s = serviciosDisponibles.find(sv => sv.nombre === sName);
        return s ? s.idServicios || s.id : null;
      }).filter(id => id !== null);

      const meses = { Ene: '01', Feb: '02', Mar: '03', Abr: '04', May: '05', Jun: '06', Jul: '07', Ago: '08', Sep: '09', Oct: '10', Nov: '11', Dic: '12' };
      const fechaStr = `${selectedFecha.year}-${meses[selectedFecha.mes]}-${selectedFecha.dia.padStart(2, '0')}`;
      const serviciosText = form.servicios?.length > 0 ? form.servicios.join(', ') : 'Servicio General';

      const newNota = `Cliente: ${contactoForm.nombre} - ${contactoForm.telefono} | Vehículo: ${vehiculoText} | Servicios: ${serviciosText}` + (contactoForm.notas ? ` | Notas: ${contactoForm.notas}` : '');

      await createCitaCompleta({
        cliente: {
          nombre: contactoForm.nombre,
          telefono: contactoForm.telefono,
          email: contactoForm.correo || ''
        },
        vehiculo: {
          idVehiculoExistente: null,
          idMarcas: form.idmarca,
          idModelos: form.idmodelo,
          idAnio: form.idanio,
          idMotores: form.idmotor,
          placa: form.placa || ''
        },
        idServicios: idServiciosArr,
        totalEstimado: totalEstimado,
        fecha: fechaStr,
        hora: '09:00',
        nota: newNota,
        estado: 'Pendiente'
      });

      toast.success('Hemos notificado al administrador. Te contactaremos pronto.', '¡Cita confirmada!');
      closeAndResetModal();
      navigate('/');
    } catch (error) {
      console.error('Error al crear la cotización o cita:', error);
      toast.error('No se pudo crear la cita. Por favor, inténtalo de nuevo.');
    }
  };

  // Cargar catálogos iniciales desde el backend
  useEffect(() => {
    const loadCatalogos = async () => {
      try {
        const [marcasData, aniosData, motoresData, serviciosData] = await Promise.all([
          fetchMarcas(),
          fetchAnios(),
          fetchMotores(),
          fetchServicios(),
        ]);
        setMarca(marcasData || []);
        setAnio(aniosData || []);
        setMotores(motoresData || []);

        const dataServicios = serviciosData || [];
        setServiciosDisponibles(dataServicios);

        // Mapeo automático de los servicios entrantes a sus nombres en la base de datos
        const incomingList = Array.isArray(location.state?.servicios)
          ? location.state.servicios
          : location.state?.servicio
            ? [location.state.servicio]
            : [];

        if (incomingList.length > 0) {
          const matchServiceName = (rawName) => {
            const incoming = String(rawName || '').toLowerCase();
            let matched = dataServicios.find(s => s.nombre.toLowerCase() === incoming);
            if (!matched) {
              if (incoming.includes("cambio") && incoming.includes("aceite")) {
                matched = dataServicios.find(s => s.nombre.toLowerCase().includes("cambio") && s.nombre.toLowerCase().includes("aceite"));
              } else if (incoming.includes("afinacion") && incoming.includes("integral")) {
                matched = dataServicios.find(s => s.nombre.toLowerCase().includes("afinacion") && s.nombre.toLowerCase().includes("integral"));
              } else if (incoming.includes("afinacion") && (incoming.includes("premium") || incoming.includes("mayor"))) {
                matched = dataServicios.find(s => s.nombre.toLowerCase().includes("afinacion") && (s.nombre.toLowerCase().includes("premium") || s.nombre.toLowerCase().includes("mayor")));
              } else if (incoming.includes("afinacion") && incoming.includes("basica")) {
                matched = dataServicios.find(s => s.nombre.toLowerCase().includes("afinacion") && s.nombre.toLowerCase().includes("basica")) || dataServicios.find(s => s.nombre.toLowerCase().includes("afinacion"));
              } else if (incoming.includes("frenos") && incoming.includes("plus")) {
                matched = dataServicios.find(s => s.nombre.toLowerCase().includes("frenos") && s.nombre.toLowerCase().includes("plus")) || dataServicios.find(s => s.nombre.toLowerCase().includes("frenos"));
              } else if (incoming.includes("frenos")) {
                matched = dataServicios.find(s => s.nombre.toLowerCase().includes("frenos"));
              } else if (incoming.includes("anticongelante") && incoming.includes("premium")) {
                matched = dataServicios.find(s => s.nombre.toLowerCase().includes("anticongelante") && s.nombre.toLowerCase().includes("premium")) || dataServicios.find(s => s.nombre.toLowerCase().includes("anticongelante"));
              } else if (incoming.includes("anticongelante")) {
                matched = dataServicios.find(s => s.nombre.toLowerCase().includes("anticongelante"));
              } else {
                const palabrasClave = incoming.split(' ').filter(w => w.length > 4);
                for (const w of palabrasClave) {
                  const found = dataServicios.find(s => s.nombre.toLowerCase().includes(w));
                  if (found) {
                    matched = found;
                    break;
                  }
                }
              }
            }
            return matched ? matched.nombre : rawName;
          };

          const mapped = [...new Set(incomingList.map(matchServiceName))];
          setForm(prev => ({
            ...prev,
            servicios: mapped,
          }));
        }

      } catch (err) {
        console.error('Error cargando catálogos:', err);
      } finally {
        setLoading(false);
      }
    };
    loadCatalogos();
  }, [location.state?.servicio, location.state?.servicios]);

  // Cargar modelos cuando cambia la marca
  useEffect(() => {
    if (!form.idmarca) {
      setModelos([]);
      return;
    }
    fetchModelosByMarca(form.idmarca)
      .then(data => setModelos(data || []))
      .catch(() => setModelos([]));
  }, [form.idmarca]);

  // Cargar productos compatibles cuando cambia el modelo
  useEffect(() => {
    if (!form.idmodelo) {
      setProductosCompatibles([]);
      return;
    }
    fetchProductosCompatibles(form.idmodelo)
      .then(data => setProductosCompatibles(data || []))
      .catch(() => setProductosCompatibles([]));
  }, [form.idmodelo]);


  function handleChange(e) {
    const { name, value } = e.target;
    setForm((s) => ({ ...s, [name]: value }));
  }

  function handleSubmit(e) {
    e.preventDefault();
  }

  function handleExportarPDF() {
    const marcaObj = marca.find(m => String(m.idmarca ?? m.idMarcas ?? m.id) === String(form.idmarca));
    const modeloObj = modelos.find(m => String(m.idmodelo ?? m.idModelos ?? m.id) === String(form.idmodelo));
    const anioObj = anio.find(a => String(a.idanio || a.idAnio || a.id || a.value) === String(form.idanio));
    const motorObj = motores.find(m => String(m.idmotor || m.idMotores || m.id || m.value) === String(form.idmotor));

    const itemsTabla = [];
    form.servicios.forEach((nombreServicio) => {
      const s = serviciosDisponibles.find(sv => sv.nombre === nombreServicio);
      if (!s) {
        itemsTabla.push({
          cantidad: 1,
          descripcion: nombreServicio,
          precioUnitario: 0,
          importe: 0,
        });
        return;
      }

      const costoManoObra = Number(s.manoObra || s.mano_obra || s.manoobra || 0);
      const vehConfig = findVehiculoConfig(s);
      const tiempoFactor = vehConfig ? Number(vehConfig.tiempo ?? 1) : 1;
      const importeManoObra = Number((costoManoObra * tiempoFactor).toFixed(2));
      if (importeManoObra > 0) {
        itemsTabla.push({
          cantidad: tiempoFactor,
          descripcion: `Mano de obra — ${s.nombre}`,
          precioUnitario: costoManoObra,
          importe: importeManoObra,
        });
      }

      if (s.refacciones && s.refacciones.length > 0) {
        s.refacciones.forEach((ref) => {
          const compatible = productosCompatibles.find(
            pc => String(pc.idproductos || pc.idProductos) === String(ref.id)
          );
          if (form.idmodelo) {
            if (compatible) {
              const precioUnitario = Number(compatible.precio_unitario || 0);
              const cantidad = Number(compatible.cantidad || ref.cantidad || 1);
              itemsTabla.push({
                cantidad,
                descripcion: compatible.nombre || ref.nombre || `Refacción (${s.nombre})`,
                precioUnitario,
                importe: precioUnitario * cantidad,
              });
            }
          } else {
            const precioUnitario = Number(ref.precio_unitario || 0);
            const cantidad = Number(ref.cantidad || 1);
            itemsTabla.push({
              cantidad,
              descripcion: ref.nombre || `Refacción (${s.nombre})`,
              precioUnitario,
              importe: precioUnitario * cantidad,
            });
          }
        });
      } else {
        const refEst = Number(s.refaccionesEstimadas || s.refacciones_estimadas || s.refaccionesestimadas || 0);
        if (refEst > 0) {
          itemsTabla.push({
            cantidad: 1,
            descripcion: `Refacciones estimadas — ${s.nombre}`,
            precioUnitario: refEst,
            importe: refEst,
          });
        }
      }
    });

    const desglose = getDesglose();
    const totalEstimado = getTotalEstimado();
    const nombreCompleto = [currentUser?.name, currentUser?.lastname].filter(Boolean).join(' ') || contactoForm.nombre || '';

    exportCotizacionPdf({
      clienteNombre: nombreCompleto,
      clienteTelefono: contactoForm.telefono || currentUser?.phone || '',
      marcaNombre: marcaObj?.nombre || '',
      modeloNombre: modeloObj?.nombre || '',
      anioLabel: anioObj?.anio || anioObj?.nombre || form.idanio || '',
      kilometraje: form.kilometraje || '',
      motorLabel: motorObj?.nombre || motorObj?.tipo_motor || motorObj?.cilindrada || '',
      placas: form.placa || '',
      vin: '',
      serviciosSeleccionados: form.servicios || [],
      itemsTabla,
      manoObra: desglose.manoObra,
      refacciones: desglose.partes,
      total: totalEstimado,
      notas: contactoForm.notas || '',
    });
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8FC] flex items-center justify-center text-sm text-slate-500">
        Cargando formulario...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8FC] flex flex-col text-left">
      {/* Hero superior */}
      <section className="bg-[#0F183D] text-white print:hidden">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-9">
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-3">
            <Link to="/" className="hover:text-white transition-colors">Inicio</Link>
            <span>/</span>
            <Link to="/servicios" className="hover:text-white transition-colors">Cotizar</Link>
            <span>/</span>
            <span className="text-slate-200">Datos del vehículo</span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Tu cotización, a detalle
              </h1>
              <p className="text-sm text-slate-300 mt-2">
                Completa los datos de tu vehículo y consulta el estimado de tu servicio.
              </p>
            </div>
            <div className="sm:text-right shrink-0">
              <div className="text-2xl sm:text-3xl font-bold text-white leading-none">30+</div>
              <div className="text-xs text-slate-400 mt-1">años cuidando tu vehículo</div>
            </div>
          </div>
        </div>
      </section>

      {/* Contenido principal */}
      <main className="flex-1 max-w-[1200px] mx-auto w-full px-4 sm:px-6 py-7">
        {/* Sub-barra: Volver + Stepper */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 print:hidden">
          <button
            type="button"
            onClick={() => navigate("/servicios")}
            className="text-[#1D64F2] font-semibold text-xs sm:text-sm flex items-center gap-1.5 hover:underline w-fit"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.2} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
            </svg>
            Volver a servicios
          </button>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[#DCE8FF] text-[#1D64F2] flex items-center justify-center">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </span>
              <span className="text-slate-400 font-medium">Servicio</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[#1D64F2] text-white font-bold flex items-center justify-center text-[11px]">
                2
              </span>
              <span className="text-slate-900 font-semibold">Datos del vehículo</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-200/80 text-slate-500 font-bold flex items-center justify-center text-[11px]">
                3
              </span>
              <span className="text-slate-400 font-medium">Cotización</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_410px] gap-6 items-start">

          {/* Columna Izquierda: Formulario */}
          <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-sm border border-slate-200/80">
            <h2 className="text-xl font-bold text-slate-900">Cotización</h2>
            <p className="text-slate-500 mt-1 mb-6 text-xs sm:text-sm">
              Completa los datos del vehículo para generar el estimado del servicio seleccionado.
            </p>

            <form onSubmit={handleSubmit} className="flex flex-col gap-5">

              {/* Servicios Seleccionados */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">Servicios solicitados</label>
                <div className="flex flex-wrap gap-2">
                  {form.servicios?.length === 0 ? (
                    <span className="text-xs text-slate-400">Ningún servicio seleccionado</span>
                  ) : (
                    form.servicios.map((s, idx) => (
                      <div key={idx} className="flex items-center gap-2 bg-[#EEF4FF] border border-[#CFE0FF] text-[#1D64F2] px-3 py-1.5 rounded-lg text-xs font-semibold">
                        <span>{s}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setForm(prev => ({
                              ...prev,
                              servicios: prev.servicios.filter(serv => serv !== s)
                            }));
                          }}
                          className="text-[#1D64F2] hover:text-blue-800 transition-colors"
                          title="Quitar servicio"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-5">
                <h3 className="text-sm font-bold text-slate-900 mb-4">Datos del vehículo</h3>

                {/* Año y Marca */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Año</label>
                    <select
                      name="idanio"
                      value={form.idanio}
                      onChange={handleChange}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-700 bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                    >
                      <option value="">Selecciona un año</option>
                      {anio.map((year) => {
                        const id = year.idAnio ?? year.idanio ?? year.id ?? year.value;
                        const label = year.anio ?? year.nombre ?? id;
                        return <option key={id} value={id}>{label}</option>;
                      })}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Marca</label>
                    <select
                      name="idmarca"
                      value={form.idmarca}
                      onChange={handleChange}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-700 bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                    >
                      <option value="">Selecciona una marca</option>
                      {marca.map((marc) => {
                        const id = marc.idmarca ?? marc.idMarcas ?? marc.id;
                        return <option key={id} value={id}>{marc.nombre}</option>;
                      })}
                    </select>
                  </div>
                </div>

                {/* Modelo y Motor */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Modelo</label>
                    <select
                      name="idmodelo"
                      value={form.idmodelo}
                      onChange={handleChange}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-700 bg-white disabled:bg-slate-50 disabled:text-slate-400 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                      required
                      disabled={!form.idmarca}
                    >
                      <option value="">Selecciona un modelo</option>
                      {modelos.map((modelo) => {
                        const id = modelo.idmodelo ?? modelo.idModelos ?? modelo.id;
                        return <option key={id} value={id}>{modelo.nombre}</option>;
                      })}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Motor</label>
                    <select
                      name="idmotor"
                      value={form.idmotor}
                      onChange={handleChange}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-700 bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                    >
                      <option value="">Selecciona un motor</option>
                      {motores.map((motor) => {
                        const id = motor.idmotor ?? motor.idMotores ?? motor.id ?? motor.value;
                        const label = motor.nombre ?? motor.tipo_motor ?? motor.cilindrada ?? id;
                        return <option key={id} value={id}>{label}</option>;
                      })}
                    </select>
                  </div>
                </div>

                {/* Kilometraje */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kilometraje</label>
                  <div className="relative">
                    <input
                      type="text"
                      name="kilometraje"
                      value={form.kilometraje}
                      onChange={handleChange}
                      placeholder="Ingresa el kilometraje aproximado"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-700 bg-white pr-12 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                    />
                    <span className="absolute inset-y-0 right-3.5 flex items-center pointer-events-none text-xs font-medium text-slate-400">
                      km
                    </span>
                  </div>
                </div>
              </div>

              {/* Más Servicios (Abajo) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">Seleccionar más servicios</label>
                {serviciosDisponibles.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">Cargando servicios...</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
                    {serviciosDisponibles
                      .filter(s => !form.servicios?.includes(s.nombre))
                      .map((s) => (
                        <label key={s.id} className="flex items-center gap-2.5 px-3.5 py-2.5 border border-slate-200 rounded-xl cursor-pointer transition-colors hover:bg-slate-50 bg-white">
                          <input
                            type="checkbox"
                            className="rounded border-slate-300 text-[#1D64F2] focus:ring-blue-500"
                            checked={false}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setForm(prev => ({
                                  ...prev,
                                  servicios: [...(prev.servicios || []), s.nombre]
                                }));
                              }
                            }}
                          />
                          <span className="text-xs font-medium text-slate-700">
                            {s.nombre}
                          </span>
                        </label>
                      ))}
                    {serviciosDisponibles.filter(s => !form.servicios?.includes(s.nombre)).length === 0 && (
                      <p className="text-xs text-slate-500 col-span-2">Has seleccionado todos los servicios disponibles.</p>
                    )}
                  </div>
                )}
              </div>

              {/* Botones */}
              <div className="border-t border-slate-100 pt-5 flex flex-wrap sm:flex-nowrap gap-3 print:hidden">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(true)}
                  className="flex-1 bg-[#1D64F2] hover:bg-blue-700 text-white font-semibold text-sm px-4 py-3 rounded-xl transition-colors shadow-sm flex items-center justify-center gap-2"
                >
                  <span>Agendar servicio</span>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={handleExportarPDF}
                  className="flex-1 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-semibold text-sm px-4 py-3 rounded-xl transition-colors flex items-center justify-center"
                >
                  Exportar en PDF
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/servicios")}
                  className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold text-sm px-5 py-3 rounded-xl transition-colors"
                >
                  Volver
                </button>
              </div>
            </form>
          </div>

          {/* Columna Derecha: Resumen y Beneficios */}
          <div className="flex flex-col gap-6">

            <div className="bg-white p-6 sm:p-7 rounded-2xl shadow-sm border border-slate-200/80">
              <div className="flex justify-between items-center mb-1.5">
                <h2 className="text-lg font-bold text-slate-900">Resumen estimado</h2>
                <span className="bg-[#EEF4FF] text-[#1D64F2] text-[11px] font-semibold px-3 py-1 rounded-full">
                  Cliente
                </span>
              </div>
              <p className="text-slate-500 text-xs">
                Vista previa antes de confirmar tu cotización.
              </p>

              <div className="border-t border-slate-100 my-5" />

              <div className="flex flex-col gap-3.5 text-xs text-slate-500">
                <div className="flex justify-between items-start gap-4">
                  <span>Servicios</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {form.servicios?.filter(name => serviciosDisponibles.some(s => s.nombre === name)).length > 0
                      ? form.servicios.filter(name => serviciosDisponibles.some(s => s.nombre === name)).join(', ')
                      : (form.servicios?.[0] || 'Servicio General')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Tiempo estimado</span>
                  <span className="font-semibold text-slate-900">2 a 3 horas</span>
                </div>
                <div className="flex justify-between">
                  <span>Refacciones</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {getDesglose().tieneRefacciones ? 'Incluidas' : 'No requiere'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Mano de obra</span>
                  <span className="font-semibold text-slate-900">${getDesglose().manoObra.toLocaleString()} MXN</span>
                </div>
                <div className="flex justify-between">
                  <span>Partes y consumibles</span>
                  <span className="font-semibold text-slate-900">${getDesglose().partes.toLocaleString()} MXN</span>
                </div>
              </div>

              <div className="border-t border-slate-100 mt-5 pt-5">
                <div className="text-xs font-semibold text-slate-700 mb-1">Total estimado</div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold text-[#1D64F2] tracking-tight">
                    ${getTotalEstimado().toLocaleString()}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">MXN</span>
                </div>

                <div className="mt-4 bg-[#F4F6FA] border border-slate-200/70 rounded-xl p-3.5 text-[11px] text-slate-500 leading-relaxed">
                  El total puede ajustarse tras la revisión física del vehículo. Puedes consultar esta cotización y decidir si agendas la cita.
                </div>
              </div>
            </div>

            {/* Todo sobre tu vehículo */}
            <div className="px-1 print:hidden">
              <h3 className="text-xs font-bold text-slate-900 mb-3.5">
                Todo sobre tu vehículo, en un solo lugar
              </h3>
              <div className="space-y-3.5">
                <div className="flex items-start gap-3">
                  <span className="text-[11px] font-bold text-[#1D64F2] mt-0.5">01</span>
                  <div>
                    <div className="text-xs font-bold text-slate-800">Mis citas</div>
                    <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5">
                      Revisa próximas citas, fechas disponibles y estado de atención.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <span className="text-[11px] font-bold text-[#1D64F2] mt-0.5">02</span>
                  <div>
                    <div className="text-xs font-bold text-slate-800">Reportes del vehículo</div>
                    <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5">
                      Acceso de solo lectura al historial y a lo realizado en cada visita al taller.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <span className="text-[11px] font-bold text-[#1D64F2] mt-0.5">03</span>
                  <div>
                    <div className="text-xs font-bold text-slate-800">Acceso seguro</div>
                    <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5">
                      Inicia sesión con correo y contraseña usando la autenticación principal de la plataforma.
                    </p>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-[#F6F8FC] mt-8 print:hidden">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-600">Autoservicio San Jorge</span>
          <span className="text-slate-400">
            Mecánica general · Frenos y suspensión · Electricidad y diagnóstico
          </span>
        </div>
      </footer>

      {/* Modal: Agendar Servicio */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl overflow-hidden flex flex-col h-[85vh]">

            {/* Header del Modal */}
            <div className="px-6 py-6 border-b border-gray-100 relative shrink-0">
              <button onClick={closeAndResetModal} className="absolute right-6 top-6 text-gray-400 hover:text-gray-600">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>

              <h2 className="text-xl font-bold text-gray-900 mb-1">Agendar servicio</h2>
              <p className="text-sm text-gray-500 mb-6 max-w-lg">
                {form.servicios?.filter(name => serviciosDisponibles.some(s => s.nombre === name)).length > 0
                  ? form.servicios.filter(name => serviciosDisponibles.some(s => s.nombre === name)).join(', ')
                  : 'Servicio seleccionado'}
              </p>

              {/* Stepper */}
              <div className="flex justify-center items-center max-w-xl mx-auto">
                <div className="flex items-center gap-2">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${modalStep > 1 ? 'bg-[#10b981] text-white' : 'bg-[#1A56DB] text-white'}`}>
                    {modalStep > 1 ? <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg> : '1'}
                  </div>
                  <span className={`text-sm font-semibold ${modalStep > 1 ? 'text-[#10b981]' : 'text-[#1A56DB]'}`}>Fecha y hora</span>
                </div>
                <div className={`flex-1 h-px mx-4 ${modalStep >= 2 ? 'bg-gray-300' : 'bg-gray-200'}`}></div>

                <div className="flex items-center gap-2">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${modalStep > 2 ? 'bg-[#10b981] text-white' : modalStep === 2 ? 'bg-[#1A56DB] text-white' : 'bg-gray-200 text-gray-500'}`}>
                    {modalStep > 2 ? <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg> : '2'}
                  </div>
                  <span className={`text-sm font-semibold ${modalStep > 2 ? 'text-[#10b981]' : modalStep === 2 ? 'text-[#1A56DB]' : 'text-gray-400'}`}>Tus datos</span>
                </div>
                <div className={`flex-1 h-px mx-4 ${modalStep >= 3 ? 'bg-gray-300' : 'bg-gray-200'}`}></div>

                <div className="flex items-center gap-2">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${modalStep === 3 ? 'bg-[#1A56DB] text-white' : 'bg-gray-200 text-gray-500'}`}>3</div>
                  <span className={`text-sm font-semibold ${modalStep === 3 ? 'text-[#1A56DB]' : 'text-gray-400'}`}>Confirmar</span>
                </div>
              </div>
            </div>

            {/* Cuerpo del Modal */}
            <div className="flex-1 overflow-y-auto p-8 bg-white">

              {/* Paso 1 */}
              {modalStep === 1 && (
                <div>
                  <h3 className="text-base font-bold text-gray-900 mb-2">Selecciona una fecha disponible</h3>
                  <p className="text-xs text-gray-500 mb-6">Elige el día en que traerás el vehículo al taller. Es obligatorio seleccionar un día para poder avanzar.</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-[50vh] overflow-y-auto pr-2 custom-scrollbar">
                    {fechasDisponibles.map((f, i) => {
                      const mesesObj = { Ene: '01', Feb: '02', Mar: '03', Abr: '04', May: '05', Jun: '06', Jul: '07', Ago: '08', Sep: '09', Oct: '10', Nov: '11', Dic: '12' };
                      const strKey = `${f.year}-${mesesObj[f.mes]}-${f.dia.padStart(2, '0')}`;
                      const isLleno = fechasLlenas.includes(strKey);

                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => { if (!isLleno) setSelectedFecha(f); }}
                          disabled={isLleno}
                          className={`p-4 rounded-xl border-2 text-center transition-all ${isLleno ? 'opacity-50 cursor-not-allowed border-gray-100 bg-gray-50' : selectedFecha?.dia === f.dia ? 'border-[#1A56DB] bg-blue-50/20 shadow-sm' : 'border-gray-100/80 hover:border-gray-300 bg-white'}`}
                        >
                          <div className="text-xs font-bold mb-1 text-gray-500">{f.diaSemana}</div>
                          <div className={`text-2xl font-black mb-1 ${isLleno ? 'text-gray-400' : 'text-gray-900'}`}>{f.dia}</div>
                          <div className="text-sm font-medium text-gray-500">{f.mes}</div>
                          {isLleno && <div className="text-[10px] text-red-500 font-bold mt-1">Lleno</div>}
                        </button>
                      )
                    })}
                  </div>

                  {!selectedFecha && (
                    <div className="mt-4 p-3.5 bg-amber-50 border border-amber-200/80 rounded-xl text-xs text-amber-800 font-semibold flex items-center gap-2.5">
                      <svg className="w-4 h-4 text-amber-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      <span>Debes seleccionar un día disponible en el calendario para poder continuar.</span>
                    </div>
                  )}
                </div>
              )}

              {/* Paso 2 */}
              {modalStep === 2 && (
                <div className="max-w-2xl mx-auto">
                  <h3 className="text-base font-bold text-gray-900 mb-2">Información de contacto</h3>
                  <p className="text-xs text-gray-500 mb-6">Ingresa tus datos personales para registrar la orden de tu cita. El nombre y teléfono son obligatorios.</p>
                  <div className="space-y-4">
                    <div>
                      <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-1.5">
                        <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                        Nombre  <span className="text-red-500">*</span>
                      </label>

                      <input
                        type="text"
                        required
                        placeholder="Ej. Juan"
                        value={contactoForm.nombre}
                        onChange={e => setContactoForm({ ...contactoForm, nombre: e.target.value })}
                        className={`w-full border rounded-lg p-3 text-sm focus:ring-2 focus:ring-[#1A56DB] outline-none ${!contactoForm.nombre?.trim() ? 'border-amber-300 bg-amber-50/20' : 'border-gray-300'}`}
                      />
                      {!contactoForm.nombre?.trim() && (
                        <p className="text-[11px] text-amber-700 font-medium mt-1">El nombre es requerido para poder avanzar.</p>
                      )}
                    </div>
                    <div>
                      <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-1.5">
                        <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                        Apellido  <span className="text-red-500">*</span>
                      </label>

                      <input
                        type="text"
                        required
                        placeholder="Ej. García"
                        value={contactoForm.apellido}
                        onChange={e => setContactoForm({ ...contactoForm, apellido: e.target.value })}
                        className={`w-full border rounded-lg p-3 text-sm focus:ring-2 focus:ring-[#1A56DB] outline-none ${!contactoForm.nombre?.trim() ? 'border-amber-300 bg-amber-50/20' : 'border-gray-300'}`}
                      />
                      {!contactoForm.apellido?.trim() && (
                        <p className="text-[11px] text-amber-700 font-medium mt-1">El apellido es requerido para poder avanzar.</p>
                      )}
                    </div>


                    <div>
                      <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-1.5">
                        <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                        Teléfono <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="Ej. 8441234567"
                        value={contactoForm.telefono}
                        onChange={e => setContactoForm({ ...contactoForm, telefono: e.target.value })}
                        className={`w-full border rounded-lg p-3 text-sm focus:ring-2 focus:ring-[#1A56DB] outline-none ${!contactoForm.telefono?.trim() ? 'border-amber-300 bg-amber-50/20' : 'border-gray-300'}`}
                      />
                      {!contactoForm.telefono?.trim() && (
                        <p className="text-[11px] text-amber-700 font-medium mt-1">El teléfono es requerido para poder avanzar.</p>
                      )}
                    </div>
                    <div>
                      <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-1.5">
                        <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                        Correo electrónico (opcional)
                      </label>
                      <input type="email" placeholder="ejemplo@correo.com" value={contactoForm.correo} onChange={e => setContactoForm({ ...contactoForm, correo: e.target.value })} className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-2 focus:ring-[#1A56DB] outline-none" />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-1.5">Notas adicionales (opcional)</label>
                      <textarea value={contactoForm.notas} onChange={e => setContactoForm({ ...contactoForm, notas: e.target.value })} placeholder="Fallas o detalles que quieras mencionar..." className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-2 focus:ring-[#1A56DB] outline-none" rows="3"></textarea>
                    </div>
                  </div>
                </div>
              )}

              {/* Paso 3 */}
              {modalStep === 3 && (
                <div className="max-w-2xl mx-auto flex flex-col items-center pb-4">
                  <div className="w-16 h-16 bg-[#10b981]/10 text-[#10b981] rounded-full flex items-center justify-center mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-8 h-8"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                  </div>
                  <h3 className="text-xl font-bold text-gray-900 mb-1">Confirma tu cita</h3>
                  <p className="text-sm text-gray-500 mb-8">Revisa que toda la información sea correcta</p>

                  <div className="w-full bg-white rounded-xl border border-gray-200 overflow-hidden text-left mb-6 shadow-sm">

                    <div className="p-5 border-b border-gray-100">
                      <div className="text-sm font-medium text-gray-500 mb-2">Vehículo</div>
                      <div className="text-base font-semibold text-gray-900 flex flex-col gap-1">
                        <span>
                          {marca.find(m => String(m.idmarca ?? m.idMarcas ?? m.id) === String(form.idmarca))?.nombre || 'Marca'} {modelos.find(m => String(m.idmodelo ?? m.idModelos ?? m.id) === String(form.idmodelo))?.nombre || 'Modelo'} {anio.find(a => String(a.idanio || a.idAnio || a.id || a.value) === String(form.idanio))?.anio || anio.find(a => String(a.idanio || a.idAnio || a.id || a.value) === String(form.idanio))?.nombre || form.idanio || 'Año'}
                        </span>
                        <span className="text-sm font-normal text-gray-600">
                          {form.idmotor ? `Motor: ${motores.find(m => String(m.idmotor || m.idMotores || m.id || m.value) === String(form.idmotor))?.nombre || form.idmotor} | ` : ''}
                          Kilometraje: {form.kilometraje || 'No especificado'}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 border-b border-gray-100">
                      <div className="text-sm font-medium text-gray-500 mb-2">Servicios</div>
                      <div className="text-base font-semibold text-gray-900">
                        {form.servicios?.length > 0 ? (
                          <ul className="list-disc pl-5 space-y-1">
                            {form.servicios.map((s, idx) => <li key={idx}>{s}</li>)}
                          </ul>
                        ) : 'Servicio General'}
                      </div>
                      <div className="text-sm text-blue-600 mt-3">Costo estimado: ${getTotalEstimado()} MXN</div>
                    </div>

                    <div className="p-5 border-b border-gray-100">
                      <div className="text-sm font-medium text-gray-500 mb-2">Fecha y hora</div>
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-3 text-sm font-semibold text-gray-800">
                          <svg className="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                          {selectedFecha ? `${selectedFecha.diaSemana.toLowerCase()}., ${selectedFecha.dia} de ${selectedFecha.mes.toLowerCase()} de ${selectedFecha.year}` : 'Fecha no seleccionada'}
                        </div>
                      </div>
                    </div>

                    <div className="p-5">
                      <div className="text-sm font-medium text-gray-500 mb-2">Datos de contacto</div>
                      <div className="text-sm font-medium text-gray-800 flex flex-col gap-1">
                        <span>{contactoForm.nombre}</span>
                        <span>{contactoForm.telefono}</span>
                        <span>{contactoForm.correo}</span>
                      </div>
                      {contactoForm.notas && (
                        <div className="mt-4">
                          <div className="text-sm font-medium text-gray-500 mb-1">Notas:</div>
                          <p className="text-sm text-gray-800">{contactoForm.notas}</p>
                        </div>
                      )}
                    </div>

                  </div>

                  <div className="w-full bg-blue-50/50 border border-blue-100 p-4 rounded-xl text-sm text-gray-600">
                    <strong className="text-gray-800">Importante:</strong> Recibirás una confirmación por teléfono antes de tu cita. El costo final puede variar después de la revisión física del vehículo.
                  </div>

                </div>
              )}

            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-gray-100 flex justify-end items-center gap-4 bg-white shrink-0">
              {modalStep > 1 && (
                <button onClick={handlePrevStep} className="mr-auto px-5 py-2 rounded-lg text-sm font-bold text-gray-600 hover:bg-gray-100 transition-colors">
                  Atrás
                </button>
              )}
              <button onClick={closeAndResetModal} className="px-5 py-2 rounded-lg text-sm font-bold text-gray-600 hover:bg-gray-100 transition-colors">
                Cancelar
              </button>

              {modalStep < 3 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  disabled={
                    (modalStep === 1 && !selectedFecha) ||
                    (modalStep === 2 && (!contactoForm.nombre?.trim() || !contactoForm.telefono?.trim()))
                  }
                  className={`px-8 py-2.5 rounded-lg text-sm font-bold transition-all shadow-sm ${(modalStep === 1 && !selectedFecha) ||
                    (modalStep === 2 && (!contactoForm.nombre?.trim() || !contactoForm.telefono?.trim()))
                    ? 'bg-gray-200 text-gray-400 cursor-not-allowed opacity-60'
                    : 'bg-[#1A56DB] text-white hover:bg-blue-700'
                    }`}
                >
                  Continuar
                </button>
              ) : (
                <button
                  onClick={handleConfirmarCita}
                  className="px-8 py-2.5 rounded-lg text-sm font-bold bg-[#10b981] hover:bg-emerald-600 text-white transition-all shadow-sm"
                >
                  Confirmar cita
                </button>
              )}
            </div>

          </div>
        </div>
      )}

    </div>
  );
}

export default FormularioCarro;

