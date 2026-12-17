import { Routes, Route, Link, useNavigate, useLocation } from "react-router-dom";
import { useContext } from "react";
import { AuthContext } from "./context/AuthContext";
import Inicio from "./pages/Inicio";
import Servicios from "./pages/Servicios";
import FormularioCarro from "./pages/FormularioCarro";
import Nosotros from "./pages/nosotros";
import Login from "./pages/Login";
import Register from "./pages/Register";
import AdminDashboard from "./pages/AdminDashboard";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminRoute from "./components/AdminRoute";
import ReportesCliente from "./pages/ReportesCliente";
import AdminCitas from "./pages/AdminCitas";
import Productos from "./pages/Productos";
import Compras from "./pages/Compras";
import Cotizaciones from "./pages/Cotizaciones";
import Reportes from "./pages/Reportes";
import Vehiculos from "./pages/Vehiculos";
import AdminServicios from "./pages/AdminServicios";
import AdminMantenimiento from "./pages/AdminMantenimiento";
import Ventas from "./pages/Ventas";
import ClienteCredito from "./pages/ClienteCredito";
import AdminVehiculos from "./pages/AdminVehiculos";
import RemisionTecnico from "./pages/RemisionTecnico";
import logo from "./assets/logo_final.png";
import "./styles/barra.scss";

function App() {
  const { isAuthenticated, currentUser, logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith("/admin");

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const isAuthPage = location.pathname === "/login" || location.pathname === "/register";
  const showMainNav = isAuthenticated && !isAdminRoute && !isAuthPage && currentUser?.role !== "Administrador";

  return (
    <div className="min-h-screen bg-[#F6F8FC] text-center">

      {showMainNav && (
        <header className="bg-[#16204E] border-b border-white/10 sticky top-0 z-40 print:hidden">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3 flex flex-col md:flex-row items-center justify-between gap-3">
            <Link to="/" className="flex items-center gap-3 group">
              <img src={logo} alt="Logo San Jorge" className="h-9 w-auto object-contain" />
              <div className="text-left">
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-300/80 leading-none">
                  Autoservicio
                </div>
                <div className="text-base font-bold text-white leading-tight mt-0.5">
                  San Jorge
                </div>
              </div>
            </Link>

            <nav className="flex flex-wrap items-center justify-center gap-1 sm:gap-2">
              <Link
                to="/"
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  location.pathname === "/"
                    ? "bg-[#293A7A] text-white font-semibold"
                    : "text-slate-200 hover:text-white hover:bg-white/5"
                }`}
              >
                Inicio
              </Link>
              <Link
                to="/servicios"
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  location.pathname === "/servicios" || location.pathname === "/formulario"
                    ? "bg-[#293A7A] text-white font-semibold"
                    : "text-slate-200 hover:text-white hover:bg-white/5"
                }`}
              >
                Cotizar
              </Link>
              <Link
                to="/mis-reportes"
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  location.pathname === "/mis-reportes"
                    ? "bg-[#293A7A] text-white font-semibold"
                    : "text-slate-200 hover:text-white hover:bg-white/5"
                }`}
              >
                Reportes
              </Link>
              <Link
                to="/nosotros"
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  location.pathname === "/nosotros"
                    ? "bg-[#293A7A] text-white font-semibold"
                    : "text-slate-200 hover:text-white hover:bg-white/5"
                }`}
              >
                Nosotros
              </Link>

              {currentUser && currentUser.name && (
                <span className="text-sm text-slate-200 font-medium px-2.5 hidden sm:inline-block">
                  Hola, {currentUser.name.split(' ')[0]}
                </span>
              )}

              <button
                type="button"
                onClick={handleLogout}
                className="ml-1 px-4 py-2 text-sm font-medium text-white border border-white/25 rounded-lg hover:bg-white/10 transition-colors"
              >
                Cerrar sesión
              </button>
            </nav>
          </div>
        </header>
      )}

      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/" element={<ProtectedRoute><Inicio /></ProtectedRoute>} />
        <Route path="/servicios" element={<ProtectedRoute><Servicios /></ProtectedRoute>} />
        <Route path="/formulario" element={<ProtectedRoute><FormularioCarro /></ProtectedRoute>} />
        <Route path="/mis-reportes" element={<ProtectedRoute><ReportesCliente /></ProtectedRoute>} />
        <Route path="/nosotros" element={<ProtectedRoute><Nosotros /></ProtectedRoute>} />
        <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
        <Route path="/admin/citas" element={<AdminRoute><AdminCitas /></AdminRoute>} />
        <Route path="/admin/productos" element={<AdminRoute><Productos /></AdminRoute>} />
        <Route path="/admin/compras" element={<AdminRoute><Compras /></AdminRoute>} />
        <Route path="/admin/cotizaciones" element={<AdminRoute><Cotizaciones /></AdminRoute>} />
        <Route path="/admin/reportes" element={<AdminRoute><Reportes /></AdminRoute>} />
        <Route path="/admin/vehiculos" element={<AdminRoute><Vehiculos /></AdminRoute>} />
        <Route path="/admin/mantenimiento" element={<AdminRoute><AdminMantenimiento /></AdminRoute>} />
        <Route path="/admin/remision" element={<AdminRoute><RemisionTecnico /></AdminRoute>} />
        <Route path="/admin/servicios" element={<AdminRoute><AdminServicios /></AdminRoute>} />
        <Route path="/admin/ventas" element={<AdminRoute><Ventas /></AdminRoute>} />
        <Route path="/admin/cliente-credito" element={<AdminRoute><ClienteCredito /></AdminRoute>} />
        <Route path="/admin/catalogo-vehiculos" element={<AdminRoute><AdminVehiculos /></AdminRoute>} />
      </Routes>
    </div>
  );
}

export default App;
