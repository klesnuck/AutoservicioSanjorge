import React, { useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import AdminLayout from '../layouts/AdminLayout';
import { AuthContext } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { fetchDashboardStats } from '../utils/api';

function AdminDashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const { roles, users, saveRole, deleteRole, saveUser, deleteUser, fetchUsers } = useContext(AuthContext);
  const toast = useToast();

  const [tab, setTab] = useState(location.state?.tab || 'dashboard');

  useEffect(() => {
    if (location.state?.tab) {
      setTab(location.state.tab);
    }
  }, [location.state?.tab]);

  const [stats, setStats] = useState({
    inventoryValue: 0,
    totalProducts: 0,
    totalUnits: 0,
    lowStockCount: 0,
    totalSales: 0,
    salesCount: 0,
    monthSales: 0,
    pendingAppointments: 0,
    confirmedAppointments: 0,
    totalAppointments: 0,
    totalVehicles: 0,
    completedOrders: 0,
    activeOrders: 0,
    ordersRevenue: 0,
    creditReceivable: 0,
    creditClientsCount: 0,
    chartData: [],
    salesByMonth: [],
    inventoryByCategory: [],
    servicesBreakdown: [],
    recentSales: [],
  });
  const [chartTab, setChartTab] = useState('ventas'); // 'ventas' | 'inventario' | 'servicios'
  const [loadingStats, setLoadingStats] = useState(false);

  useEffect(() => {
    if (tab === 'dashboard') {
      setLoadingStats(true);
      fetchDashboardStats()
        .then((data) => {
          if (data) setStats((prev) => ({ ...prev, ...data }));
        })
        .catch(console.error)
        .finally(() => setLoadingStats(false));
    }
  }, [tab]);

  // User modal and search
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('Todos los roles');
  const [editingUserId, setEditingUserId] = useState(null);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userRole, setUserRole] = useState('Cliente');
  const [userError, setUserError] = useState('');
  const [userNameError, setUserNameError] = useState('');
  const [userEmailError, setUserEmailError] = useState('');
  const [userPhoneError, setUserPhoneError] = useState('');
  const [userPasswordError, setUserPasswordError] = useState('');

  // Role modal and filters
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState(null);
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [rolePermissions, setRolePermissions] = useState([]);
  const [roleError, setRoleError] = useState('');
  const [roleNameError, setRoleNameError] = useState('');
  const [roleDescriptionError, setRoleDescriptionError] = useState('');

  const PERMISSIONS = ['Dashboard', 'Citas', 'Vehículos', 'Servicios', 'Productos', 'Ventas', 'Compras', 'Cotizaciones', 'Reportes', 'Usuarios', 'Roles'];

  useEffect(() => {
    if (fetchUsers) {
      fetchUsers();
    }
  }, [fetchUsers]);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const validateUserNameField = () => {
    const message = userName.trim() ? '' : 'El nombre completo es obligatorio.';
    setUserNameError(message);
    return !message;
  };

  const validateUserEmailField = () => {
    const message = userEmail
      ? emailRegex.test(userEmail) && userEmail.length < 64
        ? ''
        : 'Email inválido o demasiado largo.'
      : 'El correo electrónico es obligatorio.';
    setUserEmailError(message);
    return !message;
  };

  const validateUserPhoneField = () => {
    const phoneRegex = /^\d{10}$/;
    const message = userPhone ? (phoneRegex.test(userPhone) ? '' : 'El teléfono debe contener exactamente 10 dígitos numéricos') : '';
    setUserPhoneError(message);
    return !message;
  };

  const validateUserPasswordField = () => {
    const message = userPassword
      ? userPassword.length > 6 && /\d/.test(userPassword)
        ? ''
        : 'Contraseña debe tener más de 6 caracteres e incluir números.'
      : editingUserId
        ? ''
        : 'La contraseña es obligatoria.';
    setUserPasswordError(message);
    return !message;
  };

  const validateRoleNameField = () => {
    const message = roleName.trim() ? '' : 'El nombre del rol es obligatorio.';
    setRoleNameError(message);
    return !message;
  };

  const validateRoleDescriptionField = () => {
    const message = roleDescription.trim() ? '' : 'La descripción del rol es obligatoria.';
    setRoleDescriptionError(message);
    return !message;
  };

  const isUserFormComplete = () => {
    return userName.trim() &&
      userEmail.trim() &&
      userPassword.trim() &&
      userRole &&
      !userNameError &&
      !userEmailError &&
      !userPhoneError &&
      !userPasswordError;
  };

  const counts = useMemo(() => {
    const totalUsers = users.length;
    const adminCount = users.filter((u) => u.role === 'Administrador').length;
    const tecnicoCount = users.filter((u) => u.role === 'Técnico').length;
    const clientCount = users.filter((u) => u.role === 'Cliente').length;
    return { totalUsers, adminCount, tecnicoCount, clientCount };
  }, [users]);

  const handleUserSubmit = async (e) => {
    e.preventDefault();
    setUserError('');

    const isNameValid = validateUserNameField();
    const isEmailValid = validateUserEmailField();
    const isPhoneValid = validateUserPhoneField();
    const isPasswordValid = validateUserPasswordField();

    if (!isNameValid || !isEmailValid || !isPhoneValid || !isPasswordValid || !userRole) {
      setUserError('Corrige los errores de usuario antes de continuar.');
      return;
    }

    const existingEmailUser = users.find(
      (u) => u.email?.toLowerCase() === userEmail.trim().toLowerCase() && u.id !== editingUserId
    );
    if (existingEmailUser) {
      setUserEmailError('Ya existe un usuario con ese correo.');
      setUserError('Corrige los errores de usuario antes de continuar.');
      return;
    }

    if (editingUserId) {
      const updatedFields = {
        id: editingUserId,
        name: userName,
        email: userEmail,
        role: userRole,
        phone: userPhone,
      };
      if (userPassword) {
        updatedFields.password = userPassword;
      }
      const result = await saveUser(updatedFields);
      if (!result.success) {
        setUserError(result.error || 'No se pudo actualizar el usuario.');
        return;
      }
      setEditingUserId(null);
    } else {
      const result = await saveUser({ name: userName, email: userEmail, password: userPassword, role: userRole, phone: userPhone });
      if (!result.success) {
        setUserError(result.error || 'No se pudo crear usuario.');
        return;
      }
    }

    setUserModalOpen(false);
    setUserName('');
    setUserEmail('');
    setUserPhone('');
    setUserPassword('');
    setUserRole('Cliente');
  };

  const openUserModal = (user = null) => {
    if (user) {
      setEditingUserId(user.id);
      setUserName(user.name);
      setUserEmail(user.email);
      setUserPhone(user.phone || '');
      setUserPassword('');
      setUserRole(user.role);
    } else {
      setEditingUserId(null);
      setUserName('');
      setUserEmail('');
      setUserPhone('');
      setUserPassword('');
      setUserRole('Cliente');
    }
    setUserError('');
    setUserNameError('');
    setUserEmailError('');
    setUserPhoneError('');
    setUserPasswordError('');
    setUserModalOpen(true);
  };

  const closeUserModal = () => {
    setUserModalOpen(false);
    setEditingUserId(null);
  };

  const handleRoleSubmit = async (e) => {
    e.preventDefault();
    setRoleError('');

    const isNameValid = validateRoleNameField();
    const isDescriptionValid = validateRoleDescriptionField();

    if (!isNameValid || !isDescriptionValid) {
      setRoleError('Corrige los errores del rol antes de continuar.');
      return;
    }

    const roleData = {
      name: roleName,
      description: roleDescription,
      permissions: rolePermissions,
    };

    if (editingRoleId) {
      roleData.id = editingRoleId;
    }

    const result = await saveRole(roleData);
    if (!result.success) {
      setRoleError(result.error || 'No se pudo guardar el rol.');
      return;
    }
    setEditingRoleId(null);
    setRoleModalOpen(false);
    setRoleName('');
    setRoleDescription('');
    setRolePermissions([]);
  };

  const openRoleModal = (role = null) => {
    if (role) {
      setEditingRoleId(role.id);
      setRoleName(role.name);
      setRoleDescription(role.description);
      setRolePermissions(role.permissions || []);
    } else {
      setEditingRoleId(null);
      setRoleName('');
      setRoleDescription('');
      setRolePermissions([]);
    }
    setRoleError('');
    setRoleNameError('');
    setRoleDescriptionError('');
    setRoleModalOpen(true);
  };

  const closeRoleModal = () => {
    setRoleModalOpen(false);
    setEditingRoleId(null);
  };

  const onRoleCheckbox = (perm) => {
    setRolePermissions((prev) => (prev.includes(perm) ? prev.filter((r) => r !== perm) : [...prev, perm]));
  };

  const handleDeleteUser = async (id) => {
    if (window.confirm('¿Eliminar este usuario?')) {
      const result = await deleteUser(id);
      if (!result.success) {
        toast.error(result.error || 'No se pudo eliminar el usuario.');
      }
    }
  };

  const handleDeleteRole = (id) => {
    if (window.confirm('¿Eliminar este rol?')) {
      deleteRole(id);
    }
  };

  // Filter users based on search
  const filteredUsers = users.filter(u => {
    if (!u) return false;
    const name = (u.name || '').toLowerCase();
    const email = (u.email || '').toLowerCase();
    const role = (u.role || '').toLowerCase();
    const search = (userSearch || '').toLowerCase();
    const matchesText = name.includes(search) || email.includes(search) || role.includes(search);
    const matchesRoleFilter = userRoleFilter === 'Todos los roles' || (u.role === userRoleFilter);
    return matchesText && matchesRoleFilter;
  });

  // Count stats for roles
  const roleStats = useMemo(() => {
    const totalRoles = roles.length;
    const adminRoles = roles.filter(r => r.permissions?.includes('Usuarios')).length;
    const usersWithRoles = users.filter(u => roles.some(r => r.name === u.role)).length;
    const totalPermissions = PERMISSIONS.length;
    return { totalRoles, adminRoles, usersWithRoles, totalPermissions };
  }, [roles, users, PERMISSIONS.length]);

  return (
    <AdminLayout activeTab={tab}>
      <div className="p-4 md:p-8">
          {tab === 'dashboard' && (() => {
            const salesSeries = stats.salesByMonth?.length ? stats.salesByMonth : stats.chartData || [];
            const maxSales = Math.max(100, ...salesSeries.map((d) => Number(d.total || 0)));
            const yStep = Math.ceil(maxSales / 4 / 100) * 100 || 250;
            const yMax = yStep * 4;

            const invSeries = stats.inventoryByCategory || [];
            const maxInv = Math.max(1, ...invSeries.map((d) => Number(d.total || 0)));

            const srvSeries = stats.servicesBreakdown || [];
            const maxSrv = Math.max(1, ...srvSeries.map((d) => Number(d.total || 0)));

            const formatCompact = (n) => {
              const num = Number(n || 0);
              if (num >= 1000000) return `$${(num / 1000000).toFixed(1)}M`;
              if (num >= 1000) return `$${(num / 1000).toFixed(1)}k`;
              return `$${num.toLocaleString('es-MX')}`;
            };

            const metodoLabel = (m) => {
              if (Number(m) === 1) return 'Efectivo';
              if (Number(m) === 2) return 'Tarjeta';
              if (Number(m) === 3) return 'Crédito';
              return 'Otro';
            };

            return (
              <div className="space-y-5">
                {/* Encabezado formal */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#101C3D] tracking-tight">
                      Dashboard
                    </h2>
                    <p className="text-slate-500 text-xs mt-0.5">
                      Indicadores financieros, inventario y actividad operativa del taller en tiempo real.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLoadingStats(true);
                      fetchDashboardStats()
                        .then((d) => d && setStats((prev) => ({ ...prev, ...d })))
                        .catch(console.error)
                        .finally(() => setLoadingStats(false));
                    }}
                    className="self-start sm:self-auto px-3.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#101C3D] cursor-pointer"
                  >
                    {loadingStats ? 'Actualizando...' : 'Actualizar datos'}
                  </button>
                </div>

                {/* 4 KPIs ejecutivos */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="bg-white border border-slate-200 rounded-md p-4">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Valor del inventario
                    </div>
                    <div className="text-2xl font-extrabold text-[#101C3D] mt-1 tabular-nums">
                      ${Math.round(Number(stats.inventoryValue || 0)).toLocaleString('es-MX')}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {Number(stats.totalProducts || 0).toLocaleString()} productos ·{' '}
                      <span className="text-amber-700 font-semibold">
                        {stats.lowStockCount || 0} bajo stock
                      </span>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-md p-4">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Ventas registradas
                    </div>
                    <div className="text-2xl font-extrabold text-[#1D64F2] mt-1 tabular-nums">
                      ${Math.round(Number(stats.totalSales || 0)).toLocaleString('es-MX')}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {stats.salesCount || 0} tickets · Mes actual:{' '}
                      <strong className="text-[#101C3D]">
                        ${Math.round(Number(stats.monthSales || 0)).toLocaleString('es-MX')}
                      </strong>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-md p-4">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Citas y órdenes
                    </div>
                    <div className="text-2xl font-extrabold text-[#101C3D] mt-1 tabular-nums">
                      {stats.pendingAppointments || 0}{' '}
                      <span className="text-xs font-semibold text-slate-400">pendientes</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {stats.confirmedAppointments || 0} confirmadas · {stats.activeOrders || 0} en taller
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-md p-4">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Cartera de crédito
                    </div>
                    <div className="text-2xl font-extrabold text-[#101C3D] mt-1 tabular-nums">
                      ${Math.round(Number(stats.creditReceivable || 0)).toLocaleString('es-MX')}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {stats.creditClientsCount || 0} clientes crédito · {stats.totalVehicles || 0} vehículos
                    </div>
                  </div>
                </div>

                {/* Bloque principal: Gráfica interactiva + Resumen operativo */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
                  {/* Gráfica funcional con 3 pestañas reales */}
                  <div className="lg:col-span-2 bg-white border border-slate-200 rounded-md overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#101C3D]">
                          {chartTab === 'ventas'
                            ? 'Ventas mensuales (últimos 6 meses)'
                            : chartTab === 'inventario'
                            ? 'Valor de inventario por categoría (Top 8)'
                            : 'Servicios del taller (Mano de obra y modelos)'}
                        </h3>
                      </div>

                      <div className="inline-flex border border-slate-200 rounded-md overflow-hidden bg-white text-xs">
                        {[
                          { id: 'ventas', label: 'Ventas' },
                          { id: 'inventario', label: 'Inventario' },
                          { id: 'servicios', label: 'Servicios' },
                        ].map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setChartTab(t.id)}
                            className={`px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
                              chartTab === t.id
                                ? 'bg-[#1D64F2] text-white'
                                : 'text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="p-5">
                      {/* GRÁFICA 1: VENTAS POR MES (barras verticales con eje Y real) */}
                      {chartTab === 'ventas' && (
                        <div>
                          <div className="h-64 flex items-end gap-3 relative pt-6 pb-6">
                            {/* Eje Y dinámico */}
                            <div className="w-14 h-full flex flex-col justify-between text-[10px] text-slate-400 font-semibold text-right pr-2 shrink-0 tabular-nums">
                              <span>{formatCompact(yMax)}</span>
                              <span>{formatCompact(yStep * 3)}</span>
                              <span>{formatCompact(yStep * 2)}</span>
                              <span>{formatCompact(yStep)}</span>
                              <span>$0</span>
                            </div>

                            {/* Área de barras + líneas guía */}
                            <div className="flex-1 h-full relative flex items-end justify-around gap-3 px-2 border-l border-b border-slate-200">
                              <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                                <div className="border-t border-slate-100 border-dashed w-full" />
                                <div className="border-t border-slate-100 border-dashed w-full" />
                                <div className="border-t border-slate-100 border-dashed w-full" />
                                <div className="border-t border-slate-100 border-dashed w-full" />
                                <div />
                              </div>

                              {salesSeries.map((d, i) => {
                                const val = Number(d.total || 0);
                                const pct = yMax > 0 ? Math.max(val > 0 ? 4 : 0, (val / yMax) * 100) : 0;
                                return (
                                  <div
                                    key={i}
                                    className="flex-1 h-full flex flex-col justify-end items-center relative group z-10 max-w-[76px]"
                                  >
                                    <span className="text-[10px] font-bold text-[#101C3D] mb-1 tabular-nums">
                                      {val > 0 ? formatCompact(val) : '$0'}
                                    </span>
                                    <div
                                      className="w-full bg-[#1D64F2] group-hover:bg-[#101C3D] rounded-t transition-all duration-300 relative"
                                      style={{ height: `${pct}%` }}
                                      title={`${d.label || d.month}: $${val.toLocaleString('es-MX')} MXN (${d.tickets || 0} tickets)`}
                                    />
                                    <span className="absolute -bottom-6 text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                                      {d.label || d.month}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                            <span>Fuente: tabla de ventas registradas (public.venta)</span>
                            <span>
                              Total 6 meses:{' '}
                              <strong className="text-[#101C3D]">
                                $
                                {salesSeries
                                  .reduce((acc, r) => acc + Number(r.total || 0), 0)
                                  .toLocaleString('es-MX')}{' '}
                                MXN
                              </strong>
                            </span>
                          </div>
                        </div>
                      )}

                      {/* GRÁFICA 2: INVENTARIO POR CATEGORÍA (barras horizontales reales) */}
                      {chartTab === 'inventario' && (
                        <div className="space-y-3">
                          {invSeries.length === 0 ? (
                            <div className="py-16 text-center text-xs text-slate-400">
                              Sin datos de inventario con stock disponible.
                            </div>
                          ) : (
                            invSeries.map((cat, idx) => {
                              const pct = Math.max(3, (Number(cat.total || 0) / maxInv) * 100);
                              return (
                                <div key={idx} className="space-y-1">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-semibold text-[#101C3D] truncate max-w-[60%]">
                                      {cat.label}
                                    </span>
                                    <span className="text-slate-600 tabular-nums">
                                      <strong className="text-[#101C3D]">
                                        ${Math.round(Number(cat.total || 0)).toLocaleString('es-MX')}
                                      </strong>{' '}
                                      <span className="text-[11px] text-slate-400">
                                        ({Number(cat.units || 0).toLocaleString()} pzas)
                                      </span>
                                    </span>
                                  </div>
                                  <div className="w-full h-2.5 bg-slate-100 rounded overflow-hidden">
                                    <div
                                      className="h-full bg-[#1D64F2] rounded transition-all duration-300"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}

                      {/* GRÁFICA 3: SERVICIOS DEL TALLER (barras horizontales reales) */}
                      {chartTab === 'servicios' && (
                        <div className="space-y-3">
                          {srvSeries.length === 0 ? (
                            <div className="py-16 text-center text-xs text-slate-400">
                              No hay servicios registrados en el catálogo.
                            </div>
                          ) : (
                            srvSeries.map((srv, idx) => {
                              const pct = Math.max(5, (Number(srv.total || 0) / maxSrv) * 100);
                              return (
                                <div key={idx} className="space-y-1">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-semibold text-[#101C3D] truncate max-w-[60%]">
                                      {srv.label}
                                    </span>
                                    <span className="text-slate-600 tabular-nums">
                                      <strong className="text-[#101C3D]">
                                        ${Number(srv.total || 0).toLocaleString('es-MX')} MXN
                                      </strong>{' '}
                                      <span className="text-[11px] text-slate-400">
                                        ({srv.count || 0} modelos)
                                      </span>
                                    </span>
                                  </div>
                                  <div className="w-full h-2.5 bg-slate-100 rounded overflow-hidden">
                                    <div
                                      className="h-full bg-[#101C3D] rounded transition-all duration-300"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Columna derecha: Estado operativo + Últimas ventas */}
                  <div className="space-y-4">
                    <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-200 bg-[#F8FAFC]">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#101C3D]">
                          Estado operativo
                        </h3>
                      </div>
                      <div className="divide-y divide-slate-100 text-xs">
                        {[
                          { label: 'Órdenes completadas', val: stats.completedOrders || 0, path: '/admin/remision' },
                          { label: 'Órdenes en proceso', val: stats.activeOrders || 0, path: '/admin/remision' },
                          { label: 'Citas confirmadas', val: stats.confirmedAppointments || 0, path: '/admin/citas' },
                          { label: 'Productos bajo stock', val: stats.lowStockCount || 0, path: '/admin/productos' },
                          { label: 'Vehículos registrados', val: stats.totalVehicles || 0, path: '/admin/vehiculos' },
                        ].map((row) => (
                          <button
                            key={row.label}
                            type="button"
                            onClick={() => navigate(row.path)}
                            className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer text-left"
                          >
                            <span className="text-slate-600 font-medium">{row.label}</span>
                            <span className="font-bold text-[#101C3D] tabular-nums">{row.val}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#101C3D]">
                          Últimas ventas
                        </h3>
                        <button
                          type="button"
                          onClick={() => navigate('/admin/ventas')}
                          className="text-[11px] font-semibold text-[#1D64F2] hover:underline cursor-pointer"
                        >
                          Ir a POS →
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100 text-xs">
                        {(!stats.recentSales || stats.recentSales.length === 0) ? (
                          <div className="p-4 text-center text-slate-400">
                            Sin ventas registradas aún.
                          </div>
                        ) : (
                          stats.recentSales.map((v) => (
                            <div key={v.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-[#101C3D] truncate">
                                  #{v.id} · {v.cliente || 'Mostrador'}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {metodoLabel(v.metodo_pago)}
                                  {v.fecha
                                    ? ` · ${new Date(v.fecha).toLocaleDateString('es-MX')}`
                                    : ''}
                                </div>
                              </div>
                              <span className="font-bold text-[#101C3D] tabular-nums shrink-0">
                                ${Number(v.total || 0).toLocaleString('es-MX')}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {tab === 'usuarios' && (
            <div>
              <div className="flex justify-between items-start mb-8">
                <div>
                  <h2 className="text-3xl font-bold text-gray-900 mb-1">Gestión de Usuarios</h2>
                  <p className="text-gray-500 text-sm">Administra los usuarios y sus roles en el sistema</p>
                </div>
                <button onClick={() => openUserModal()} className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 font-medium">+ Registrar Usuario</button>
              </div>

              {/* User Stats Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                  <div className="text-2xl font-bold text-gray-900">{counts.totalUsers}</div>
                  <div className="text-xs text-gray-500 font-medium mt-1">Total usuarios</div>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                  <div className="text-2xl font-bold text-purple-600">{counts.adminCount}</div>
                  <div className="text-xs text-gray-500 font-medium mt-1">Administradores</div>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                  <div className="text-2xl font-bold text-blue-600">{counts.tecnicoCount}</div>
                  <div className="text-xs text-gray-500 font-medium mt-1">Técnicos</div>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                  <div className="text-2xl font-bold text-green-600">{counts.clientCount}</div>
                  <div className="text-xs text-gray-500 font-medium mt-1">Clientes</div>
                </div>
              </div>

              {/* Search Bar */}
              <div className="mb-6 flex gap-4">
                <input
                  type="text"
                  placeholder="Buscar por nombre o correo..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="flex-1 border border-gray-200 p-2.5 rounded-lg text-sm"
                />
                <select value={userRoleFilter} onChange={(e) => setUserRoleFilter(e.target.value)} className="border border-gray-200 p-2.5 rounded-lg text-sm min-w-[150px]">
                  <option>Todos los roles</option>
                  {roles.map((r) => <option key={r.id} value={r.name}>{r.name}</option>)}
                </select>
              </div>

              {/* Users Table */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h3 className="text-lg font-bold mb-4">Usuarios registrados</h3>
                {filteredUsers.length === 0 ? (
                  <p className="text-gray-500 text-center py-4">No hay usuarios.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-gray-200">
                        <tr>
                          <th className="p-3 font-bold text-gray-700">NOMBRE</th>
                          <th className="p-3 font-bold text-gray-700">EMAIL</th>
                          <th className="p-3 font-bold text-gray-700">ROL</th>
                          <th className="p-3 font-bold text-gray-700">TELÉFONO</th>
                          <th className="p-3 font-bold text-gray-700">Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredUsers.map((u) => (
                          <tr key={u.id} className="border-b border-gray-100 hover:bg-gray-50">
                            <td className="p-3">{u.name}</td>
                            <td className="p-3">{u.email}</td>
                            <td className="p-3">
                              <span className="inline-block px-2 py-1 text-xs font-medium rounded-full bg-blue-100 text-blue-700">{u.role}</span>
                            </td>
                            <td className="p-3">{u.phone || '-'}</td>
                            <td className="p-3 flex gap-2">
                              <button onClick={() => openUserModal(u)} className="text-blue-600 hover:text-blue-800 text-sm font-medium">Editar</button>
                              <button onClick={() => handleDeleteUser(u.id)} className="text-red-600 hover:text-red-800 text-sm font-medium">Eliminar</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* User Modal */}
              {userModalOpen && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                  <div className="bg-white rounded-2xl shadow-lg max-w-md w-full mx-4 p-6">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-xl font-bold">{editingUserId ? 'Editar usuario' : 'Registrar nuevo usuario'}</h3>
                      <button onClick={closeUserModal} className="text-gray-400 hover:text-gray-600">✕</button>
                    </div>
                    <form onSubmit={handleUserSubmit} className="space-y-4">
                      <div>
                        <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-1">
                          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" /></svg>
                          Nombre completo *
                        </label>
                        <input
                          type="text"
                          value={userName}
                          onChange={(e) => {
                            setUserName(e.target.value);
                            if (userNameError) setUserNameError('');
                          }}
                          onBlur={validateUserNameField}
                          placeholder="Juan Pérez García"
                          className={`w-full p-2.5 rounded-lg text-sm ${userNameError ? 'border-red-500 border' : 'border border-gray-300'}`}
                        />
                        {userNameError && <p className="mt-2 text-sm text-red-600">{userNameError}</p>}
                      </div>
                      <div>
                        <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-1">
                          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z" /><path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z" /></svg>
                          Correo electrónico *
                        </label>
                        <input
                          type="email"
                          value={userEmail}
                          onChange={(e) => {
                            setUserEmail(e.target.value);
                            if (userEmailError) setUserEmailError('');
                          }}
                          onBlur={validateUserEmailField}
                          placeholder="juan@email.com"
                          className={`w-full p-2.5 rounded-lg text-sm ${userEmailError ? 'border-red-500 border' : 'border border-gray-300'}`}
                        />
                        {userEmailError && <p className="mt-2 text-sm text-red-600">{userEmailError}</p>}
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">Teléfono (opcional)</label>
                        <input
                          type="tel"
                          value={userPhone}
                          onChange={(e) => {
                            const value = e.target.value.replace(/\D/g, '').slice(0, 10);
                            setUserPhone(value);
                            if (userPhoneError) setUserPhoneError('');
                          }}
                          onBlur={validateUserPhoneField}
                          placeholder="8841397918"
                          maxLength={10}
                          className={`w-full p-2.5 rounded-lg text-sm ${userPhoneError ? 'border-red-500 border' : 'border border-gray-300'}`}
                        />
                        {userPhoneError && <p className="mt-2 text-sm text-red-600">{userPhoneError}</p>}
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">Contraseña *</label>
                        <input
                          type="password"
                          value={userPassword}
                          onChange={(e) => {
                            setUserPassword(e.target.value);
                            if (userPasswordError) setUserPasswordError('');
                          }}
                          onBlur={validateUserPasswordField}
                          placeholder="Mín. 6 caracteres con números"
                          className={`w-full p-2.5 rounded-lg text-sm ${userPasswordError ? 'border-red-500 border' : 'border border-gray-300'}`}
                        />
                        {userPasswordError && <p className="mt-2 text-sm text-red-600">{userPasswordError}</p>}
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">Seleccionar rol *</label>
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {roles.map((r) => (
                            <label key={r.id} className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded-lg cursor-pointer">
                              <input type="radio" name="role" value={r.name} checked={userRole === r.name} onChange={(e) => setUserRole(e.target.value)} />
                              <span className="font-medium">{r.name}</span>
                              <span className="text-xs text-gray-500">{r.description}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                      {userError && <p className="text-red-600 text-sm bg-red-50 p-2 rounded">{userError}</p>}
                      <div className="flex gap-3 pt-4">
                        <button type="button" onClick={closeUserModal} className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium">Cancelar</button>
                        <button
                          type="submit"
                          disabled={!isUserFormComplete()}
                          className={`flex-1 px-4 py-2 rounded-lg font-medium ${isUserFormComplete() ? 'bg-blue-600 text-white hover:bg-blue-700' : 'bg-gray-300 text-gray-500 cursor-not-allowed'}`}
                        >
                          {editingUserId ? 'Guardar cambios' : 'Registrar'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'roles' && (
            <div>
              <div className="flex justify-between items-start mb-8">
                <div>
                  <h2 className="text-3xl font-bold text-gray-900 mb-1">Gestión de Roles</h2>
                  <p className="text-gray-500 text-sm">Administra los roles y permisos del sistema</p>
                </div>
                <button onClick={() => openRoleModal()} className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 font-medium">+ Crear nuevo rol</button>
              </div>

              {/* Role Stats Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                  <div className="text-2xl font-bold text-gray-900">{roleStats.totalRoles}</div>
                  <div className="text-xs text-gray-500 font-medium mt-1">Total de roles</div>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                  <div className="text-2xl font-bold text-purple-600">{roleStats.adminRoles}</div>
                  <div className="text-xs text-gray-500 font-medium mt-1">Roles con acceso admin</div>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                  <div className="text-2xl font-bold text-blue-600">{roleStats.usersWithRoles}</div>
                  <div className="text-xs text-gray-500 font-medium mt-1">Usuarios asignados</div>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                  <div className="text-2xl font-bold text-green-600">{roleStats.totalPermissions}</div>
                  <div className="text-xs text-gray-500 font-medium mt-1">Permisos disponibles</div>
                </div>
              </div>

              {/* Roles Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {roles.map((role) => (
                  <div key={role.id} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100" style={{ backgroundColor: role.color ? role.color + '10' : undefined }}>
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold" style={{ backgroundColor: role.color || '#8B5CF6' }}>
                          {role.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <h4 className="font-bold text-gray-900">{role.name}</h4>
                          <p className="text-xs text-gray-500">{role.description}</p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => openRoleModal(role)} className="text-blue-600 hover:text-blue-800 text-sm font-medium">Editar</button>
                        <button onClick={() => handleDeleteRole(role.id)} className="text-red-600 hover:text-red-800 text-sm font-medium">Eliminar</button>
                      </div>
                    </div>
                    <div className="pt-3 border-t border-gray-200">
                      <p className="text-xs font-bold text-gray-700 mb-2">Permisos asignados</p>
                      <div className="flex flex-wrap gap-1">
                        {role.permissions && role.permissions.length > 0 ? (
                          role.permissions.map((perm) => (
                            <span key={perm} className="inline-block px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-700 font-medium">✓ {perm}</span>
                          ))
                        ) : (
                          <span className="text-xs text-gray-500 italic">Sin permisos asignados</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Role Modal */}
              {roleModalOpen && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                  <div className="bg-white rounded-2xl shadow-lg max-w-2xl w-full mx-4 p-6 max-h-[90vh] overflow-y-auto">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-xl font-bold">{editingRoleId ? 'Editar rol' : 'Crear nuevo rol'}</h3>
                      <button onClick={closeRoleModal} className="text-gray-400 hover:text-gray-600">✕</button>
                    </div>
                    <form onSubmit={handleRoleSubmit} className="space-y-4">
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">Nombre del rol *</label>
                        <input
                          type="text"
                          value={roleName}
                          onChange={(e) => {
                            setRoleName(e.target.value);
                            if (roleNameError) setRoleNameError('');
                          }}
                          onBlur={validateRoleNameField}
                          placeholder="Ej: Gerente, Vendedor..."
                          className={`w-full p-2.5 rounded-lg text-sm ${roleNameError ? 'border-red-500 border' : 'border border-gray-300'}`}
                        />
                        {roleNameError && <p className="mt-2 text-sm text-red-600">{roleNameError}</p>}
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">Descripción *</label>
                        <textarea
                          value={roleDescription}
                          onChange={(e) => {
                            setRoleDescription(e.target.value);
                            if (roleDescriptionError) setRoleDescriptionError('');
                          }}
                          onBlur={validateRoleDescriptionField}
                          placeholder="Breve descripción del rol..."
                          className={`w-full p-2.5 rounded-lg text-sm ${roleDescriptionError ? 'border-red-500 border' : 'border border-gray-300'}`}
                          rows="2"
                        ></textarea>
                        {roleDescriptionError && <p className="mt-2 text-sm text-red-600">{roleDescriptionError}</p>}
                      </div>
                      {/* Color removed: backend does not support role color */}
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-3">Permisos</label>
                        <div className="bg-gray-50 p-4 rounded-lg">
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                            {PERMISSIONS.map((perm) => (
                              <label key={perm} className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={rolePermissions.includes(perm)} onChange={() => onRoleCheckbox(perm)} className="w-4 h-4 rounded" />
                                <span className="text-sm text-gray-700">■ {perm}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      </div>
                      {roleError && <p className="text-red-600 text-sm bg-red-50 p-2 rounded">{roleError}</p>}
                      <div className="flex gap-3 pt-4">
                        <button type="button" onClick={closeRoleModal} className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium">Cancelar</button>
                        <button type="submit" className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">{editingRoleId ? 'Guardar cambios' : 'Crear rol'}</button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
    </AdminLayout>
  );
}

export default AdminDashboard;
