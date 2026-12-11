import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

const SERVICIOS_CATALOGO = [
  {
    key: "Cambio de aceite y filtro",
    titulo: "Cambio de aceite y filtro",
    categoria: "MANTENIMIENTO",
    descripcion: "Mantenimiento esencial para el cuidado de tu motor.",
    iconType: "oil",
  },
  {
    key: "Afinacion basica",
    titulo: "Afinación básica",
    categoria: "AFINACIÓN",
    descripcion: "El cuidado preventivo para mantener tu vehículo al día.",
    iconType: "wrench",
  },
  {
    key: "Afinacion integral",
    titulo: "Afinación integral",
    categoria: "AFINACIÓN",
    descripcion: "Una opción de mantenimiento más completa.",
    iconType: "wrench",
  },
  {
    key: "Afinacion premium",
    titulo: "Afinación premium",
    categoria: "AFINACIÓN",
    descripcion: "Atención de mantenimiento para tu vehículo.",
    iconType: "wrench",
  },
  {
    key: "Servicio frenos basico",
    titulo: "Servicio de frenos básico",
    categoria: "FRENOS",
    descripcion: "Cuida el sistema de frenado de tu vehículo.",
    iconType: "disc",
  },
  {
    key: "Servicio frenos plus ",
    titulo: "Servicio de frenos plus",
    categoria: "FRENOS",
    descripcion: "Una alternativa de atención para tus frenos.",
    iconType: "disc",
  },
  {
    key: "Servicio cambio anticongelante",
    titulo: "Servicio de cambio de anticongelante",
    categoria: "ENFRIAMIENTO",
    descripcion: "Cuida el sistema de enfriamiento de tu motor.",
    iconType: "drop",
  },
  {
    key: "Servicio cambio anticongelante premium",
    titulo: "Cambio de anticongelante premium",
    categoria: "ENFRIAMIENTO",
    descripcion: "Atención al sistema de enfriamiento de tu vehículo.",
    iconType: "drop",
  },
];

function ServiceIcon({ type }) {
  if (type === "oil") {
    return (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 1.5-1.5 3-1.5 3s-1.5-1.5-1.5-3a1.5 1.5 0 113 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h3l2-2h6l2 2h1v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6z" />
      </svg>
    );
  }
  if (type === "disc") {
    return (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <circle cx="12" cy="12" r="8.5" />
        <circle cx="12" cy="12" r="3" />
        <path strokeLinecap="round" d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3" />
      </svg>
    );
  }
  if (type === "drop") {
    return (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 3.25C12 3.25 6 10.1 6 14.25a6 6 0 1012 0C18 10.1 12 3.25 12 3.25z" />
      </svg>
    );
  }
  if (type === "calendar") {
    return (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    );
  }
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" />
    </svg>
  );
}

function Servicios() {
  const navigate = useNavigate();
  const [selectedServicios, setSelectedServicios] = useState([]);

  function toggleServicio(servicioKey) {
    setSelectedServicios((prev) =>
      prev.includes(servicioKey)
        ? prev.filter((item) => item !== servicioKey)
        : [...prev, servicioKey]
    );
  }

  function handleContinuar() {
    navigate("/formulario", {
      state: {
        servicios: selectedServicios.length > 0 ? selectedServicios : ["Agendar cita"],
      },
    });
  }

  return (
    <div className="min-h-screen bg-[#F6F8FC] flex flex-col text-left">
      {/* Hero superior */}
      <section className="bg-[#0F183D] text-white">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-9">
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-3">
            <Link to="/" className="hover:text-white transition-colors">Inicio</Link>
            <span>/</span>
            <span className="text-slate-200">Cotizar</span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                El cuidado que tu vehículo necesita
              </h1>
              <p className="text-sm text-slate-300 mt-2">
                Selecciona uno o varios servicios y obtén una cotización para tu vehículo.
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
      <main className={`flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-8 ${selectedServicios.length > 0 ? "pb-28" : ""}`}>
        {/* Stepper horizontal */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-5 mb-8">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-[#1D64F2] text-white text-xs font-bold flex items-center justify-center">
              1
            </span>
            <span className="text-xs sm:text-sm font-semibold text-slate-900">
              Selecciona tus servicios
            </span>
          </div>
          <div className="hidden sm:block w-12 h-px bg-slate-200" />
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-slate-200/80 text-slate-500 text-xs font-bold flex items-center justify-center">
              2
            </span>
            <span className="text-xs sm:text-sm font-medium text-slate-400">
              Datos del vehículo
            </span>
          </div>
          <div className="hidden sm:block w-12 h-px bg-slate-200" />
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-slate-200/80 text-slate-500 text-xs font-bold flex items-center justify-center">
              3
            </span>
            <span className="text-xs sm:text-sm font-medium text-slate-400">
              Revisa tu cotización
            </span>
          </div>
        </div>

        {/* Encabezado de sección */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Servicios a cotizar</h2>
            <p className="text-sm text-slate-500 mt-1">
              Elige todos los servicios que necesites y luego continúa a cotizar o agendar tu cita.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500">
            {selectedServicios.length > 0
              ? `${selectedServicios.length} de ${SERVICIOS_CATALOGO.length} seleccionados`
              : `${SERVICIOS_CATALOGO.length} servicios disponibles`}
          </span>
        </div>

        {/* Grid de tarjetas */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {SERVICIOS_CATALOGO.map((serv) => {
            const isSelected = selectedServicios.includes(serv.key);
            return (
              <button
                key={serv.key}
                type="button"
                onClick={() => toggleServicio(serv.key)}
                className={`group rounded-2xl border p-6 text-left transition-all flex flex-col justify-between min-h-[195px] relative ${
                  isSelected
                    ? "bg-[#F5F9FF] border-[#1D64F2] ring-2 ring-[#1D64F2]/15 shadow-md"
                    : "bg-white border-slate-200/80 shadow-sm hover:shadow-md hover:border-blue-300"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? "bg-[#1D64F2] text-white"
                            : "bg-[#EEF4FF] text-[#1D64F2]"
                        }`}
                      >
                        <ServiceIcon type={serv.iconType} />
                      </div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        {serv.categoria}
                      </span>
                    </div>

                    {/* Indicador de selección */}
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center border transition-colors shrink-0 ${
                        isSelected
                          ? "bg-[#1D64F2] border-[#1D64F2] text-white"
                          : "border-slate-300 bg-white group-hover:border-blue-400"
                      }`}
                    >
                      {isSelected && (
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </span>
                  </div>

                  <h3 className={`text-base font-bold transition-colors ${isSelected ? "text-[#1D64F2]" : "text-slate-900 group-hover:text-[#1D64F2]"}`}>
                    {serv.titulo}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                    {serv.descripcion}
                  </p>
                </div>

                <div className="mt-6 pt-3 flex items-center justify-between text-xs font-semibold text-[#1D64F2]">
                  <span>{isSelected ? "Servicio seleccionado" : "Seleccionar servicio"}</span>
                  {isSelected ? (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                  )}
                </div>
              </button>
            );
          })}

          {/* Tarjeta destacada: Continuar / Agendar cita */}
          <button
            type="button"
            onClick={handleContinuar}
            className="group bg-[#EAF2FF] rounded-2xl border border-[#BFDBFE] p-6 text-left shadow-sm hover:shadow-md hover:border-blue-400 transition-all flex flex-col justify-between min-h-[195px]"
          >
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-white text-[#1D64F2] flex items-center justify-center shrink-0">
                  <ServiceIcon type="calendar" />
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  ATENCIÓN EN TALLER
                </span>
              </div>
              <h3 className="text-base font-bold text-slate-900 group-hover:text-[#1D64F2] transition-colors">
                Agendar cita
              </h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                {selectedServicios.length > 0
                  ? `Continúa con tus ${selectedServicios.length} servicio${selectedServicios.length > 1 ? "s" : ""} seleccionado${selectedServicios.length > 1 ? "s" : ""} para cotizar y agendar.`
                  : "¿Prefieres acudir al taller? Agenda tu próxima visita."}
              </p>
            </div>

            <div className="mt-6 pt-3 flex items-center justify-between text-xs font-semibold text-[#1D64F2]">
              <span>
                {selectedServicios.length > 0 ? "Continuar con mi cita" : "Agendar una visita"}
              </span>
              <svg
                className="w-4 h-4 transform group-hover:translate-x-1 transition-transform"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
              </svg>
            </div>
          </button>
        </div>
      </main>

      {/* Barra flotante inferior cuando hay servicios seleccionados */}
      {selectedServicios.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur border-t border-slate-200 shadow-lg z-30">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap justify-center sm:justify-start">
              <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-full bg-[#EEF4FF] text-[#1D64F2] text-xs font-bold">
                {selectedServicios.length} {selectedServicios.length === 1 ? "servicio" : "servicios"}
              </span>
              <span className="text-xs text-slate-600 hidden md:inline truncate max-w-md">
                {selectedServicios
                  .map((k) => SERVICIOS_CATALOGO.find((s) => s.key === k)?.titulo || k)
                  .join(" · ")}
              </span>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setSelectedServicios([])}
                className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
              >
                Limpiar
              </button>
              <button
                type="button"
                onClick={handleContinuar}
                className="flex-1 sm:flex-none bg-[#1D64F2] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors shadow-sm flex items-center justify-center gap-2"
              >
                <span>Continuar a agendar cita</span>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-[#F6F8FC] mt-10">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-600">Autoservicio San Jorge</span>
          <span className="text-slate-400">
            Mecánica general · Frenos y suspensión · Electricidad y diagnóstico
          </span>
        </div>
      </footer>
    </div>
  );
}

export default Servicios;
