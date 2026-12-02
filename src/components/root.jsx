import React, { useState, useContext, useEffect, useRef, useMemo } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Button, Avatar, Typography, Dropdown, ConfigProvider, Spin, Modal, message, Form, Input, Select, Tag, Divider, Switch } from 'antd';
import {
  AppstoreOutlined,
  BulbFilled,
  BulbOutlined,
  DownOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PlusOutlined,
  RightOutlined,
  SettingOutlined,
  ShopOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { AuthContext } from '../AuthContext';
import { useTheme } from '../ThemeContext';
import { theme as antdTheme } from 'antd';
import axios from 'axios';
import dayjs from 'dayjs';
import OnboardingWizard from './Onboarding/OnboardingWizard';
import PaymentWall from './PaymentWall';
import DocentePerfilGate from './Perfil/DocentePerfilGate';
import UserAvatar from './Perfil/UserAvatar';
import CustomizeSidebarModal from './Sidebar/CustomizeSidebarModal';
import BusinessSwitcherSheet, { colorNegocio, inicialesNegocio } from './Sidebar/BusinessSwitcherSheet';
import { buildNavSections } from '../services/nav/navSections';
import { getLandingPath, rutasDelMenu } from '../services/nav/landing';
import MobileBottomNav, { MOBILE_NAV_HEIGHT } from './Sidebar/MobileBottomNav';
import {
  resolvePrefs,
  applySidebarPrefs,
  storePrefs,
  clearStoredPrefs,
  persistPrefsToBackend,
  resetPrefsInBackend,
  isCustomized,
} from '../services/sidebar/sidebarService';

const { Title } = Typography;

const API_URL = import.meta.env.VITE_API_BACKEND;
const API_AUTH_URL = import.meta.env.VITE_API_AUTH_SERVICE;
const PRIMARY_COLOR = '#1d4ed8';
const PRIMARY_DARK  = '#0a1f3d';
// Alto del header. Los avisos de prueba/demo se pegan justo debajo: con top 0
// (y más z-index) tapaban el header al hacer scroll y en el celular dejaban sin
// alcance el botón de cambiar de negocio.
const HEADER_HEIGHT = 52;

// Fechas de plan (DATE en la BD) como día calendario, sin zona horaria. Si se
// parsea el ISO "2026-09-19T00:00:00Z" tal cual, en Colombia queda 18/09 7pm y
// todos los conteos salían un día corto ("vence en 0 días" un día antes).
const diaPlan = (d) => (d ? dayjs(String(d).slice(0, 10)) : null);

// =========================================================
// 🎁 TRIAL BANNER — Se muestra cuando el usuario tiene prueba activa
// =========================================================
const TrialBanner = ({ user, navigate }) => {
  if (!user?.is_trial) return null;

  const today = dayjs().startOf('day');
  const trialEnd = diaPlan(user.trial_ends_at);
  const daysLeft = trialEnd.diff(today, 'day');

  if (daysLeft < 0) return null;

  const totalDays = 14;
  const daysUsed = Math.max(0, totalDays - daysLeft);
  const progressPercent = Math.round((daysUsed / totalDays) * 100);
  const isUrgent = daysLeft <= 3;

  return (
    <div
      style={{
        background: isUrgent
          ? 'linear-gradient(135deg, #b91c1c 0%, #dc2626 100%)'
          : 'linear-gradient(135deg, #030d1f 0%, #1d4ed8 100%)',
        color: 'white',
        padding: '8px 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        flexWrap: 'wrap',
        position: 'sticky',
        top: HEADER_HEIGHT,
        zIndex: 997,
        borderBottom: '1px solid rgba(255,255,255,0.15)',
      }}
    >
      {/* Left: message */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 16 }}>{isUrgent ? '⚠️' : '🎉'}</span>
        <div style={{ lineHeight: 1.3 }}>
          <span style={{ fontWeight: 600, fontSize: 13 }}>
            {isUrgent ? '¡Tu prueba gratuita está por terminar!' : 'Estás disfrutando de tu prueba gratuita'}
          </span>
          <span style={{ opacity: 0.85, fontSize: 12, marginLeft: 6 }}>
            Quedan <strong>{daysLeft} día{daysLeft !== 1 ? 's' : ''}</strong>
          </span>
        </div>
      </div>

      {/* Right: progress + CTA */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3 }}>
          <span style={{ fontSize: 11, opacity: 0.85, fontWeight: 600, letterSpacing: '0.5px' }}>
            {daysUsed} / {totalDays} días usados
          </span>
          <div
            style={{
              width: 130,
              height: 5,
              backgroundColor: 'rgba(255,255,255,0.25)',
              borderRadius: 3,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${progressPercent}%`,
                height: '100%',
                backgroundColor: isUrgent ? '#fca5a5' : '#6ee7b7',
                borderRadius: 3,
                transition: 'width 0.3s',
              }}
            />
          </div>
        </div>
        <button
          onClick={() => navigate('/precios')}
          style={{
            backgroundColor: 'white',
            color: isUrgent ? '#b91c1c' : '#1d4ed8',
            border: 'none',
            borderRadius: 6,
            padding: '4px 14px',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            boxShadow: '0 1px 4px rgba(0,0,0,0.15)',
          }}
        >
          Ver planes
        </button>
      </div>
    </div>
  );
};

// =========================================================
// 🎓 DEMO BANNER — sandbox educativo de un clic (sin registro)
// =========================================================
// Va antes que el TrialBanner y lo reemplaza: en un demo no hay "prueba
// gratuita" que convertir, hay datos de ejemplo que el visitante debe saber
// que son de ejemplo. El CTA lleva a precios, que es el paso siguiente real.
const DemoBanner = ({ user, navigate }) => {
  if (!user?.is_demo) return null;

  const expira = user.demo_expires_at ? dayjs(user.demo_expires_at) : null;
  const horasRestantes = expira ? expira.diff(dayjs(), 'hour') : null;
  const restante =
    horasRestantes === null
      ? null
      : horasRestantes >= 24
        ? `${Math.floor(horasRestantes / 24)} día${Math.floor(horasRestantes / 24) !== 1 ? 's' : ''}`
        : `${Math.max(0, horasRestantes)} hora${horasRestantes !== 1 ? 's' : ''}`;

  return (
    <div
      style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #7c3aed 100%)',
        color: 'white',
        padding: '8px 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        flexWrap: 'wrap',
        position: 'sticky',
        top: HEADER_HEIGHT,
        zIndex: 997,
        borderBottom: '1px solid rgba(255,255,255,0.15)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 16 }}>🎓</span>
        <div style={{ lineHeight: 1.3 }}>
          <span style={{ fontWeight: 600, fontSize: 13 }}>
            Estás en el demo educativo
          </span>
          <span style={{ opacity: 0.85, fontSize: 12, marginLeft: 6 }}>
            Los estudiantes, notas y clases son de ejemplo. Crea, edita y borra lo que quieras.
            {restante ? ` Este demo se borra en ${restante}.` : ''}
          </span>
        </div>
      </div>

      <button
        onClick={() => navigate('/precios')}
        style={{
          backgroundColor: 'white',
          color: '#6d28d9',
          border: 'none',
          borderRadius: 6,
          padding: '4px 14px',
          fontSize: 12,
          fontWeight: 700,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          boxShadow: '0 1px 4px rgba(0,0,0,0.15)',
        }}
      >
        Quiero mi cuenta real
      </button>
    </div>
  );
};

const RootLayout = () => {
  // 1. OBTENER USUARIO DEL CONTEXTO
  const { user, login, logout, patchUser, reloadSession, loading: authLoading } = useContext(AuthContext);
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  // Foto de perfil: es del USUARIO (auth_service.users.avatar_url), la misma en
  // todos los negocios. Normalmente ya llega en la respuesta de login/switch y
  // se conserva en el contexto; esta llamada es la red de seguridad para
  // sesiones abiertas antes de ese cambio. Si ya está, no pedimos nada.
  useEffect(() => {
    if (!user || user.avatar_url) return;
    let cancel = false;
    import('../services/user/userProfileService')
      .then(({ getMyProfile }) => getMyProfile())
      .then((p) => { if (!cancel && p?.avatar_url) patchUser({ avatar_url: p.avatar_url }); })
      .catch(() => { /* silencioso */ });
    return () => { cancel = true; };
  }, [user?.id, user?.avatar_url]); // eslint-disable-line react-hooks/exhaustive-deps

  // Paleta del shell según el tema. Las superficies del layout (sidebar,
  // header, fondo) se pintan a mano porque usan estilos inline, no AntD.
  const shell = {
    pageBg: isDark
      ? 'linear-gradient(to bottom, #262624 0%, #1f1e1d 100%)'
      : 'linear-gradient(to bottom, #fff1eb 0%, #dff0fb 100%)',
    surface: isDark ? '#30302e' : '#ffffff',
    border: isDark ? '#403e3a' : '#e9eaec',
    textStrong: isDark ? '#faf9f5' : '#111827',
    textMuted: isDark ? '#a8a59e' : '#6b7280',
    headerBtnText: isDark ? '#d6d3ca' : '#374151',
    // Sidebar
    navText: isDark ? '#d6d3ca' : '#4b5563',
    navIcon: isDark ? '#a8a59e' : '#6b7280',
    navActiveBg: isDark ? 'rgba(122,167,255,0.16)' : '#eff6ff',
    navActiveText: isDark ? '#7aa7ff' : '#1d4ed8',
    navLabel: isDark ? '#a8a59e' : '#9ca3af',
    navDivider: isDark ? '#403e3a' : '#f0f0f0',
    dashed: isDark ? '#5a5852' : '#d1d5db',
    planBg: isDark ? 'rgba(74,222,128,0.10)' : '#f0fdf4',
    planBorder: isDark ? 'rgba(74,222,128,0.25)' : '#bbf7d0',
    planLabel: isDark ? '#4ade80' : '#16a34a',
    planName: isDark ? '#faf9f5' : '#15803d',
    planDate: isDark ? '#a8a59e' : '#4ade80',
  };

  const [isSiderCollapsed, setIsSiderCollapsed] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const timerRef = useRef(null);

  // Onboarding wizard: se muestra automáticamente si el user está en trial y
  // aún no completó el onboarding. Se puede cerrar ("Más tarde") para volver
  // a mostrarse en el próximo login.
  const [showOnboarding, setShowOnboarding] = useState(false);
  useEffect(() => {
    if (!authLoading && user) {
      const shouldShow = user.is_trial && !user.onboarding_completed_at;
      setShowOnboarding(shouldShow);
    }
  }, [user, authLoading]);

  const [subscriptionData, setSubscriptionData] = useState({ endDate: null, amountPaid: null, planName: null, active: null, last: null });
  const location = useLocation();

  // --- LÓGICA RESPONSIVE ---
  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) {
        setIsSiderCollapsed(true);
        setMobileDrawerOpen(false);
      }
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // --- LÓGICA SIDER HOVER ---
  const handleMouseEnter = () => {
    if (isMobile) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    setIsSiderCollapsed(false);
  };

  const handleMouseLeave = () => {
    if (isMobile) return;
    timerRef.current = setTimeout(() => setIsSiderCollapsed(true), 1000);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // --- 2. CARGAR SUSCRIPCIÓN ---
  useEffect(() => {
    const fetchSubscription = async () => {
      try {
        const token = localStorage.getItem('authToken');
        const { data } = await axios.get(`${API_AUTH_URL}/api/businesses/my/subscription`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setSubscriptionData({
          active:    data.active,
          endDate:   data.subscription?.end_date   || null,
          planName:  data.subscription?.plan_name  || null,
          amountPaid: data.subscription?.amount_paid || null,
          // Sin plan vigente: el último que tuvo (para el muro de pago).
          last:      data.last || null,
        });
      } catch (error) {
        console.error('Error fetching subscription:', error);
      }
    };

    if (!authLoading && user) {
      fetchSubscription();
    }
  }, [user, authLoading]);

  // --- PLAN RENOVADO CON LA SESIÓN ABIERTA ---
  // Los módulos viajan en el token. Si el negocio ya tiene plan vigente pero el
  // token trae el menú vacío (se emitió cuando estaba vencido y luego pagó),
  // pedimos una sesión nueva una sola vez en vez de esperar a que expire.
  const sessionReloadedRef = useRef(false);
  useEffect(() => {
    if (sessionReloadedRef.current || !user || user.role === 'superadmin') return;
    if (subscriptionData.active === true && !(user.modules || []).length) {
      sessionReloadedRef.current = true;
      reloadSession?.();
    }
  }, [subscriptionData.active, user, reloadSession]);

  // --- REDIRECCIÓN POR SESIÓN EXPIRADA / NO AUTENTICADO ---
  // Si terminó de cargar la sesión y NO hay usuario (token expirado o ausente),
  // redirigimos al login. Debe hacerse en un efecto, NO durante el render:
  // llamar navigate() en el cuerpo del componente dejaba la pantalla en blanco.
  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login', { replace: true });
    }
  }, [authLoading, user, navigate]);

  // --- ATERRIZAJE DEL DOCENTE ---
  // El docente no usa el dashboard general; su inicio es "Mis Programas".
  useEffect(() => {
    if (authLoading || !user || user.role !== 'docente') return;
    if (location.pathname === '/inicio' || location.pathname === '/inicio/dashboard') {
      navigate('/inicio/mis-programas', { replace: true });
    }
  }, [authLoading, user, location.pathname, navigate]);

  // ── Determinar si el usuario puede acceder ──────────────────
  // El plan sirve TODO su último día: se corta al empezar el día siguiente.
  const trialActive = user?.is_trial && !!user.trial_ends_at && !diaPlan(user.trial_ends_at).isBefore(dayjs(), 'day');
  // El demo es su propio tipo de acceso: no es trial (no hay cuenta que
  // convertir) ni suscripción pagada, y vence por hora, no por día.
  const demoActive  = user?.is_demo && (!user.demo_expires_at || dayjs(user.demo_expires_at).isAfter(dayjs()));
  const paidActive  = !user?.is_trial && !user?.is_demo && subscriptionData.active === true;
  // Mientras aún no llegó la respuesta del fetch (active === null) no bloqueamos.
  // El superadmin entra a cualquier negocio aunque esté vencido (para soporte).
  const isSuperadmin = user?.role === 'superadmin';
  const canAccess   = isSuperadmin || trialActive || demoActive || paidActive || subscriptionData.active === null;
  const lastPlan    = subscriptionData.last;
  const accessReason = user?.is_demo
    ? 'demo_expired'
    : (user?.is_trial || lastPlan?.is_trial) ? 'trial_expired' : 'subscription_expired';

  const showExpirationWarning = () => {
    if (!subscriptionData.endDate || !paidActive) return null;
    const today = dayjs().startOf('day');
    const daysLeft = diaPlan(subscriptionData.endDate).diff(today, 'day');
    if (daysLeft > 5 || daysLeft < 0) return null;
    const cuando = daysLeft === 0 ? 'hoy' : daysLeft === 1 ? 'mañana' : `en ${daysLeft} días`;
    return (
      <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl mb-4 flex items-center justify-between gap-4">
        <p className="m-0 text-sm">
          ⚠️ Tu plan <strong>{subscriptionData.planName}</strong> vence <strong>{cuando}</strong>
          {daysLeft === 0 ? ' (último día de acceso). Renuévalo para no perder el acceso mañana.' : '.'}
        </p>
        <button
          onClick={() => navigate('/precios')}
          className="text-xs font-bold text-amber-800 border border-amber-400 rounded-lg px-3 py-1 hover:bg-amber-100 whitespace-nowrap"
        >
          Renovar
        </button>
      </div>
    );
  };

  // =========================================================
  // 🚀 3. MENÚ PLANO POR SECCIONES
  // =========================================================
  // Devuelve array de secciones: [{ sectionLabel, sectionColor, items: [{key, icon, label, path}] }]

  // Menú por defecto (lo que el plan, `modulos_ocultos` y el rol permiten).
  // Se memoiza por `user` para que la lista no se reconstruya en cada render
  // (el modal de personalización parte de ella y se reiniciaría al arrastrar).
  const defaultNavSections = useMemo(() => buildNavSections(user), [user]);

  // Preferencias de menú del usuario EN ESTE NEGOCIO (orden + ocultos).
  const sidebarPrefs = useMemo(() => resolvePrefs(user), [user]);
  const navSections = useMemo(
    () => applySidebarPrefs(defaultNavSections, sidebarPrefs),
    [defaultNavSections, sidebarPrefs]
  );

  // --- PERSONALIZACIÓN DEL MENÚ ---
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const activeBusinessId = user?.bid ?? user?.business_id ?? null;

  // Guarda primero en local (respuesta inmediata) y luego sincroniza. Si el
  // backend falla, el usuario conserva su menú en este dispositivo.
  const handleSaveSidebar = async (nextPrefs) => {
    if (activeBusinessId == null) return;
    storePrefs(user.id, activeBusinessId, nextPrefs);
    patchUser({ sidebar_prefs: { ...(user.sidebar_prefs || {}), [String(activeBusinessId)]: nextPrefs } });
    try {
      const guardado = await persistPrefsToBackend(activeBusinessId, nextPrefs);
      if (guardado) patchUser({ sidebar_prefs: guardado });
      message.success('Menú actualizado');
    } catch (e) {
      message.warning('Menú guardado en este dispositivo; no se pudo sincronizar con el servidor.');
    }
  };

  const handleResetSidebar = async () => {
    if (activeBusinessId == null) return;
    clearStoredPrefs(user.id, activeBusinessId);
    const resto = { ...(user.sidebar_prefs || {}) };
    delete resto[String(activeBusinessId)];
    patchUser({ sidebar_prefs: resto });
    try {
      await resetPrefsInBackend(activeBusinessId);
      message.success('Menú restaurado al orden por defecto');
    } catch (e) {
      message.warning('Menú restaurado en este dispositivo; no se pudo sincronizar con el servidor.');
    }
  };

  // --- 4. DROPDOWN DE NEGOCIOS ---
  // Id del negocio al que se está cambiando (null = ninguno en curso).
  const [switchingBusiness, setSwitchingBusiness] = useState(null);
  // En el celular el cambio de negocio se hace en una hoja inferior.
  const [businessSheetOpen, setBusinessSheetOpen] = useState(false);
  const [isCreateBusinessOpen, setIsCreateBusinessOpen] = useState(false);
  const [createBusinessLoading, setCreateBusinessLoading] = useState(false);
  const [publicPlans, setPublicPlans] = useState([]);
  const [useCurrentUser, setUseCurrentUser] = useState(true);
  const [createBusinessForm] = Form.useForm();

  const MODULE_COLORS = { POS: 'green', ACADEMICO: 'blue', INVENTARIO: 'cyan', GENERACION: 'magenta', ADMIN: 'red' };

  const openCreateBusiness = async () => {
    if (publicPlans.length === 0) {
      try {
        const { data } = await axios.get(`${API_AUTH_URL}/api/admin/plans`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('authToken')}` },
        });
        setPublicPlans(data);
      } catch (e) {
        message.error('No se pudieron cargar los planes.');
        return;
      }
    }
    setUseCurrentUser(true);
    createBusinessForm.resetFields();
    setIsCreateBusinessOpen(true);
  };

  const handleCreateBusiness = async (values) => {
    setCreateBusinessLoading(true);
    try {
      const { data: created } = await axios.post(
        `${API_AUTH_URL}/api/admin/businesses`,
        {
          businessName: values.businessName,
          planId: values.planId,
          useCurrentUser,
          adminName: useCurrentUser ? undefined : values.adminName,
          adminEmail: useCurrentUser ? undefined : values.adminEmail,
          adminPassword: useCurrentUser ? undefined : values.adminPassword,
        },
        { headers: { Authorization: `Bearer ${localStorage.getItem('authToken')}` } }
      );

      message.success(`Negocio "${values.businessName}" creado. Cambiando contexto...`);
      setIsCreateBusinessOpen(false);
      createBusinessForm.resetFields();

      // Cambiar al nuevo negocio para renovar el token (incluye el negocio en la lista)
      const { switchBusiness } = await import('../services/auth/authService');
      const response = await switchBusiness(created.business.id);
      if (response.token) {
        login(response.token, response.user, response.refreshToken);
        window.location.replace('/inicio');
      }
    } catch (err) {
      const errorMsg = err.response?.data?.error || 'Error al crear el negocio.';
      message.error(errorMsg);
      setCreateBusinessLoading(false);
    }
  };

  const handleBusinessSelect = async (business) => {
    if (user.bid === business.id || switchingBusiness) return;

    setSwitchingBusiness(business.id);
    try {
      const { switchBusiness } = await import('../services/auth/authService');
      const response = await switchBusiness(business.id);

      if (response.token) {
        const nuevaSesion = login(response.token, response.user, response.refreshToken);
        message.success(`Cambiado a ${business.name}`);
        // Se queda en el mismo módulo si el otro negocio también lo tiene: en el
        // celular se pasa de "Personal" a la empresa sin salir de Movimientos.
        // Si no lo tiene (o se estaba en un detalle, p. ej. un programa), entra
        // por donde entraría al abrir la app.
        const aqui = location.pathname === '/inicio' ? '/inicio/dashboard' : location.pathname;
        const destino = rutasDelMenu(nuevaSesion).includes(aqui) ? location.pathname : getLandingPath(nuevaSesion);
        // Recarga completa para limpiar todo el estado cacheado del negocio anterior
        window.location.replace(destino);
      }
    } catch (error) {
      console.error("Error cambiando negocio", error);
      message.error("Error al cambiar de negocio.");
      setSwitchingBusiness(null);
    }
  };

  // Renombrar el negocio activo desde la hoja del celular (mismo endpoint que
  // Configuración). El nombre nuevo se parcha en la sesión —header y lista de
  // negocios— sin pedir token: al recargar, el `user` guardado manda sobre el
  // nombre viejo del JWT, y la próxima renovación ya trae el nuevo.
  const handleRenameBusiness = async (nombre) => {
    try {
      const { data } = await axios.put(
        `${API_AUTH_URL}/api/businesses/my`,
        { name: nombre },
        { headers: { Authorization: `Bearer ${localStorage.getItem('authToken')}` } }
      );
      const nuevo = data?.name || nombre;
      patchUser({
        business_name: nuevo,
        businesses: (user.businesses || []).map((b) => (String(b.id) === String(user.bid) ? { ...b, name: nuevo } : b)),
      });
      message.success('Nombre del negocio actualizado.');
      return true;
    } catch (err) {
      message.error(err.response?.data?.error || 'No se pudo cambiar el nombre del negocio.');
      return false;
    }
  };

  // ── Bloqueo de acceso ────────────────────────────────────────
  if (!canAccess) {
    return (
      <PaymentWall
        reason={accessReason}
        endDate={lastPlan?.end_date || user?.trial_ends_at || null}
        planName={lastPlan?.plan_name || null}
      />
    );
  }

  const currentBusinessName = user?.business_name || 'Mi Negocio';
  const availableBusinesses = user?.businesses || [];

  const businessMenu = (
    <div className="bg-white rounded-lg shadow-xl border border-gray-200 w-80 py-2 mt-2">
      <div className="px-4 py-2 border-b border-gray-100 mb-1 flex justify-between items-center">
        <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Mis Negocios</span>
        <span className="text-[10px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-md">{availableBusinesses.length}</span>
      </div>
      <div className="max-h-[300px] overflow-y-auto px-2">
        {switchingBusiness && (
          <div className="flex items-center justify-center py-4 gap-2 text-gray-500 text-xs">
            <Spin size="small" /> Cambiando negocio...
          </div>
        )}
        {!switchingBusiness && availableBusinesses.map((business) => (
          <div
            key={business.id}
            onClick={() => handleBusinessSelect(business)}
            className={`flex items-center gap-3 p-2.5 mb-1 rounded-md cursor-pointer transition-all duration-200 group
              ${user.bid === business.id
                ? 'bg-[#1d4ed8]/5 border border-[#1d4ed8]/10'
                : 'hover:bg-gray-50 border border-transparent'}
            `}
          >
            <Avatar
              shape="square"
              size={40}
              icon={<ShopOutlined />}
              style={user.bid === business.id ? { backgroundColor: PRIMARY_COLOR } : {}}
              className={`rounded-md flex-shrink-0 transition-colors shadow-sm ${user.bid === business.id ? '' : 'bg-gray-200 group-hover:bg-gray-300'}`}
            />
            <div className="flex flex-col min-w-0">
              <span className={`text-sm font-bold truncate leading-tight ${user.bid === business.id ? 'text-[#1d4ed8]' : 'text-gray-700'}`}>
                {business.name}
              </span>
              <span className="text-[11px] text-gray-500 capitalize mt-0.5">
                {business.role === 'admin' ? 'Administrador' : 'Colaborador'}
              </span>
            </div>
            {user.bid === business.id && (
              <div className="ml-auto w-2 h-2 rounded-full" style={{ backgroundColor: PRIMARY_COLOR }}></div>
            )}
          </div>
        ))}
        {availableBusinesses.length === 0 && (
          <div className="text-center py-4 text-gray-400 text-xs">Sin negocios disponibles</div>
        )}
      </div>
      {user?.role === 'superadmin' && (
        <div className="px-2 pt-2 pb-1 border-t border-gray-100 mt-1">
          <button
            onClick={(e) => { e.stopPropagation(); openCreateBusiness(); }}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-semibold text-[#1d4ed8] border border-dashed border-[#1d4ed8]/40 hover:bg-[#1d4ed8]/5 transition-colors"
          >
            <PlusOutlined /> Crear Nuevo Negocio
          </button>
        </div>
      )}
    </div>
  );

  // --- RENDER ---

  if (authLoading) {
    return <div className="flex items-center justify-center h-screen"><Spin size="large" tip="Cargando sesión..." /></div>;
  }

  // La redirección al login la dispara el useEffect de arriba. Mientras tanto
  // mostramos un spinner en lugar de `return null` para no dejar pantalla en
  // blanco si la sesión expiró.
  if (!user) {
    return <div className="flex items-center justify-center h-screen"><Spin size="large" tip="Redirigiendo..." /></div>;
  }

  // Menú de perfil del avatar (header y pie del sidebar). Encabeza con la
  // identidad de la cuenta —foto, nombre y correo— para dejar claro que el
  // perfil es del usuario y no cambia con el negocio activo.
  const collapsedProfileMenu = (
    <div style={{
      backgroundColor: shell.surface,
      border: `1px solid ${shell.border}`,
      borderRadius: 10,
      boxShadow: '0 6px 24px rgba(0,0,0,0.12)',
      minWidth: 240,
      overflow: 'hidden',
    }}>
      <Link
        to="/inicio/perfil"
        style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '12px 14px', textDecoration: 'none',
          borderBottom: `1px solid ${shell.border}`,
        }}
        className={isDark ? 'hover:bg-white/5' : 'hover:bg-gray-50'}
      >
        <UserAvatar user={user} size={38} />
        <div style={{ minWidth: 0, lineHeight: 1.35 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: shell.textStrong, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {user.name || 'Usuario'}
          </div>
          <div style={{ fontSize: 11, color: shell.textMuted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {user.email || <span style={{ textTransform: 'capitalize' }}>{user.role}</span>}
          </div>
        </div>
      </Link>
      <Menu style={{ border: 'none', backgroundColor: 'transparent' }} items={[
        { key: 'perfil', icon: <UserOutlined />, label: <Link to="/inicio/perfil">Mi perfil</Link> },
        { key: '1', icon: <SettingOutlined />, label: <Link to="/inicio/configuracion">Configuración</Link> },
        { key: 'menu', icon: <AppstoreOutlined />, label: 'Personalizar menú', onClick: () => setCustomizeOpen(true) },
        {
          key: 'theme',
          icon: isDark ? <BulbFilled /> : <BulbOutlined />,
          label: isDark ? 'Modo claro' : 'Modo oscuro',
          onClick: toggleTheme,
        },
        { type: 'divider' },
        { key: '2', icon: <LogoutOutlined />, label: 'Cerrar Sesión', onClick: logout, danger: true },
      ]} />
    </div>
  );

  return (
    <ConfigProvider
      theme={{
        algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: { colorPrimary: PRIMARY_COLOR },
        components: {
          Menu: {
            itemHoverBg: isDark ? '#3a3a38' : '#dbeafe',
            itemSelectedBg: PRIMARY_COLOR,
            itemSelectedColor: '#ffffff',
          },
          Layout: {
            siderBg: shell.surface,
          },
        },
      }}
    >
      {/* Layout raíz: sidebar fijo encima, contenido ocupa todo el ancho */}
      <div style={{ minHeight: '100vh', backgroundImage: shell.pageBg, backgroundAttachment: 'fixed' }}>

        {/* ── Backdrop ── */}
        {(!isSiderCollapsed || (isMobile && mobileDrawerOpen)) && (
          <div
            onClick={() => { setIsSiderCollapsed(true); setMobileDrawerOpen(false); }}
            style={{ position: 'fixed', inset: 0, zIndex: 998, background: 'transparent' }}
          />
        )}

        {/* ── Botón hamburger (móvil) ── */}
        {isMobile && (
          <button
            onClick={() => setMobileDrawerOpen(!mobileDrawerOpen)}
            style={{
              position: 'fixed', top: 12, left: 12, zIndex: 1002,
              width: 36, height: 36, borderRadius: 8, border: 'none',
              backgroundColor: shell.surface, color: shell.headerBtnText, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 1px 6px rgba(0,0,0,0.15)', fontSize: 15,
            }}
          >
            {mobileDrawerOpen ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />}
          </button>
        )}

        {/* ===== SIDEBAR ===== */}
        {(() => {
          const expanded = !isSiderCollapsed || (isMobile && mobileDrawerOpen);
          const W_EXP  = 232;
          const W_COL  = 56;
          const siderW = isMobile ? (mobileDrawerOpen ? W_EXP : 0) : (expanded ? W_EXP : W_COL);

          const collapsed = !expanded;

          return (
            <div
              onMouseEnter={handleMouseEnter}
              onMouseLeave={handleMouseLeave}
              style={{
                position: 'fixed', top: 0, left: 0, bottom: 0,
                width: siderW,
                zIndex: 1000,
                overflow: 'hidden',
                transition: 'width 0.22s ease',
                backgroundColor: shell.surface,
                borderRight: `1px solid ${shell.border}`,
                boxShadow: expanded ? '2px 0 16px rgba(0,0,0,0.08)' : 'none',
                display: 'flex', flexDirection: 'column',
              }}
            >
              {/* ── Badge suscripción (pie del sidebar) ── */}
              {!collapsed && (
                <div style={{
                  margin: '8px 8px 4px',
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: demoActive
                    ? 'linear-gradient(135deg,#0f172a,#7c3aed)'
                    : trialActive ? 'linear-gradient(135deg,#030d1f,#1d4ed8)' : shell.planBg,
                  border: (demoActive || trialActive) ? 'none' : `1px solid ${shell.planBorder}`,
                  flexShrink: 0,
                }}>
                  {demoActive ? (
                    <>
                      <p style={{ margin: 0, fontSize: 10, color: '#d8b4fe', fontWeight: 600, textTransform: 'uppercase' }}>Demo educativo</p>
                      <p style={{ margin: '2px 0 0', fontSize: 11, color: '#fff', fontWeight: 500 }}>
                        Datos de ejemplo
                      </p>
                    </>
                  ) : trialActive ? (
                    <>
                      <p style={{ margin: 0, fontSize: 10, color: '#93c5fd', fontWeight: 600, textTransform: 'uppercase' }}>Prueba gratuita</p>
                      <p style={{ margin: '2px 0 0', fontSize: 11, color: '#fff', fontWeight: 500 }}>
                        {Math.max(0, diaPlan(user.trial_ends_at).diff(dayjs().startOf('day'), 'day'))} días restantes
                      </p>
                    </>
                  ) : paidActive ? (
                    <>
                      <p style={{ margin: 0, fontSize: 10, color: shell.planLabel, fontWeight: 600, textTransform: 'uppercase' }}>Plan activo</p>
                      <p style={{ margin: '2px 0 0', fontSize: 11, color: shell.planName, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {subscriptionData.planName || 'Suscripción activa'}
                      </p>
                      {subscriptionData.endDate && (
                        <p style={{ margin: '1px 0 0', fontSize: 10, color: shell.planDate }}>
                          Hasta {diaPlan(subscriptionData.endDate).format('DD MMM YYYY')}
                        </p>
                      )}
                    </>
                  ) : null}
                </div>
              )}

              {/* ── Logo ── */}
              <div style={{
                height: 52, display: 'flex', alignItems: 'center',
                padding: collapsed ? '0 12px' : '0 16px',
                borderBottom: `1px solid ${shell.border}`, flexShrink: 0,
                justifyContent: collapsed ? 'center' : 'flex-start', gap: 8,
              }}>
                <Link to="/inicio" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <img src="/images/logo.png" alt="Rapictrl" style={{ height: 28, width: 28, objectFit: 'contain', flexShrink: 0 }} />
                  {!collapsed && (
                    <span style={{ fontSize: 15, fontWeight: 700, color: shell.textStrong, whiteSpace: 'nowrap' }}>
                      Rapictrl
                    </span>
                  )}
                </Link>
              </div>

              {/* ── Nav ── */}
              <div className="qc-sidebar-nav" style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '6px 0' }}>
                {navSections.map((section, si) => (
                  <div key={si}>
                    {/* Etiqueta de sección (solo expandido, solo si tiene label) */}
                    {section.sectionLabel && !collapsed && (
                      <div style={{ padding: '12px 16px 2px', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 10, fontWeight: 600, color: shell.navLabel, textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>
                          {section.sectionLabel}
                        </span>
                        <div style={{ flex: 1, height: 1, backgroundColor: shell.navDivider }} />
                      </div>
                    )}
                    {/* Divisor sutil en colapsado entre secciones con label */}
                    {section.sectionLabel && collapsed && si > 0 && (
                      <div style={{ margin: '4px 10px', height: 1, backgroundColor: shell.navDivider }} />
                    )}

                    {section.items.map(item => {
                      const isActive = location.pathname === item.path;
                      return (
                        <Link
                          key={item.key}
                          to={item.path}
                          onClick={() => { isMobile && setMobileDrawerOpen(false); }}
                          style={{ textDecoration: 'none', display: 'block', padding: '1px 6px' }}
                        >
                          <div
                            title={collapsed ? item.label : undefined}
                            style={{
                              display: 'flex', alignItems: 'center',
                              gap: 10,
                              padding: collapsed ? '7px 0' : '7px 10px',
                              justifyContent: collapsed ? 'center' : 'flex-start',
                              borderRadius: 7,
                              // Sin fondo inline en los inactivos: taparía el hover.
                              backgroundColor: isActive ? shell.navActiveBg : undefined,
                              color: isActive ? shell.navActiveText : shell.navText,
                              fontWeight: isActive ? 600 : 400,
                              fontSize: 13,
                              cursor: 'pointer',
                              transition: 'background 0.12s, color 0.12s',
                            }}
                            className={!isActive ? 'hover:bg-gray-100 hover:!text-gray-900 dark:hover:bg-[#3a3a38] dark:hover:!text-[#faf9f5]' : ''}
                          >
                            <span style={{ fontSize: 14, flexShrink: 0, color: isActive ? shell.navActiveText : shell.navIcon }}>
                              {item.icon}
                            </span>
                            {!collapsed && (
                              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {item.label}
                              </span>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                ))}

                {/* Personalizar: solo con el sidebar abierto y si hay algo que ordenar */}
                {!collapsed && defaultNavSections.reduce((n, s) => n + s.items.length, 0) > 1 && (
                  <button
                    onClick={() => setCustomizeOpen(true)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      width: 'calc(100% - 12px)', margin: '8px 6px 0',
                      padding: '7px 10px', borderRadius: 7,
                      border: `1px dashed ${shell.dashed}`,
                      color: shell.textMuted, fontSize: 12, cursor: 'pointer',
                    }}
                    className="bg-transparent hover:bg-gray-100 dark:hover:bg-[#3a3a38]"
                  >
                    <AppstoreOutlined style={{ fontSize: 13 }} />
                    <span style={{ whiteSpace: 'nowrap' }}>
                      {isCustomized(sidebarPrefs) ? 'Editar menú' : 'Personalizar menú'}
                    </span>
                  </button>
                )}
              </div>

              {/* ── Negocio activo (solo celular): cambiarlo o editarlo desde
                  abajo del menú, al alcance del pulgar, sin subir al header ── */}
              {isMobile && !collapsed && (
                <button
                  type="button"
                  onClick={() => { setMobileDrawerOpen(false); setBusinessSheetOpen(true); }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0,
                    margin: '0 8px 8px', padding: '8px 10px', minHeight: 52,
                    borderRadius: 10, border: `1px solid ${shell.border}`,
                    background: 'transparent', cursor: 'pointer', textAlign: 'left',
                    touchAction: 'manipulation',
                  }}
                >
                  <span style={{
                    width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                    backgroundColor: colorNegocio(user?.bid), color: '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 12, fontWeight: 700,
                  }}>
                    {inicialesNegocio(currentBusinessName)}
                  </span>
                  <span style={{ flex: 1, minWidth: 0, lineHeight: 1.25 }}>
                    <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: shell.textStrong, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {currentBusinessName}
                    </span>
                    <span style={{ display: 'block', fontSize: 11, color: shell.textMuted }}>
                      Cambiar o editar negocio
                    </span>
                  </span>
                  <RightOutlined style={{ fontSize: 11, color: shell.textMuted, flexShrink: 0 }} />
                </button>
              )}

              {/* ── Footer: usuario ── */}
              <div style={{ flexShrink: 0, borderTop: `1px solid ${shell.border}` }}>
                <Dropdown overlay={collapsedProfileMenu} trigger={['click']} placement="topRight">
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: collapsed ? '10px 0' : '10px 14px',
                    justifyContent: collapsed ? 'center' : 'flex-start',
                    cursor: 'pointer', transition: 'background 0.15s',
                  }}
                    className="hover:bg-gray-50 dark:hover:bg-[#3a3a38]"
                  >
                    <UserAvatar user={user} size={30} />
                    {!collapsed && (
                      <>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 600, color: shell.textStrong, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {user.name || 'Usuario'}
                          </div>
                          <div style={{ fontSize: 11, color: shell.navLabel, textTransform: 'capitalize' }}>
                            {user.role}
                          </div>
                        </div>
                        <button
                          onClick={(e) => { e.stopPropagation(); logout(); }}
                          title="Cerrar sesión"
                          style={{ width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 6, color: shell.navLabel, border: 'none', cursor: 'pointer', flexShrink: 0 }}
                          className="bg-transparent hover:bg-red-50 hover:!text-red-500 dark:hover:bg-red-500/15 dark:hover:!text-red-400"
                        >
                          <LogoutOutlined style={{ fontSize: 13 }} />
                        </button>
                      </>
                    )}
                  </div>
                </Dropdown>
              </div>
            </div>
          );
        })()}

        {/* ===== ÁREA PRINCIPAL ===== */}
        <div style={{
          marginLeft: isMobile ? 0 : 56,
          minHeight: '100vh',
          transition: 'margin-left 0.22s ease',
          // En móvil la barra inferior es fija: se reserva su alto (más la
          // franja del gesto de inicio del iPhone) para que no tape el último
          // bloque de cada página.
          paddingBottom: isMobile ? `calc(${MOBILE_NAV_HEIGHT + 12}px + env(safe-area-inset-bottom, 0px))` : 0,
        }}>

          {/* ── HEADER TRANSPARENTE ── */}
          <div style={{
            position: 'sticky', top: 0, zIndex: 990,
            backgroundColor: shell.surface,
            borderBottom: `1px solid ${shell.border}`,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: isMobile ? '0 16px 0 56px' : '0 24px',
            height: 52,
            gap: 12,
          }}>

            {/* Izquierda: selector de negocio. En el celular abre una hoja
                inferior con filas grandes; en computador, el menú desplegable. */}
            {isMobile ? (
              <button
                type="button"
                onClick={() => setBusinessSheetOpen(true)}
                aria-label={`Negocio activo: ${currentBusinessName}. Toca para cambiar o editar`}
                // Toda la barra es el botón (no solo el texto): 44px de alto, lo
                // mínimo cómodo para el dedo, y ocupa el ancho libre del header.
                style={{
                  display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1,
                  height: 44, padding: '0 10px 0 5px', borderRadius: 12, cursor: 'pointer',
                  border: `1px solid ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.10)'}`,
                  backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#f8fafc',
                  touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent',
                  textAlign: 'left',
                }}
              >
                <span style={{
                  width: 34, height: 34, borderRadius: 9, flexShrink: 0,
                  backgroundColor: colorNegocio(user?.bid), color: '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 13, fontWeight: 700,
                }}>
                  {inicialesNegocio(currentBusinessName)}
                </span>
                <span style={{ flex: 1, minWidth: 0, lineHeight: 1.2 }}>
                  <span style={{ display: 'block', fontSize: 10, fontWeight: 600, color: shell.textMuted, textTransform: 'uppercase', letterSpacing: '0.3px' }}>
                    Negocio
                  </span>
                  <span style={{
                    display: 'block', fontSize: 14, fontWeight: 600, color: shell.textStrong,
                    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                  }}>
                    {currentBusinessName}
                  </span>
                </span>
                <DownOutlined style={{ color: shell.textMuted, fontSize: 12, flexShrink: 0 }} />
              </button>
            ) : (
            <Dropdown overlay={businessMenu} trigger={['click']} placement="bottomLeft">
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8,
                cursor: 'pointer', padding: '4px 10px 4px 6px', borderRadius: 8,
                border: `1px solid ${isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.07)'}`,
                backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.5)',
                transition: 'background 0.15s',
                maxWidth: 220,
              }}
                className={isDark ? 'hover:bg-white/10' : 'hover:bg-white/80'}
              >
                <div style={{
                  width: 26, height: 26, borderRadius: 6, flexShrink: 0,
                  backgroundColor: '#1d4ed8', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', color: '#fff', fontSize: 12,
                }}>
                  <ShopOutlined />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 10, color: '#9ca3af', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.3px', lineHeight: 1.2 }}>Negocio</div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: shell.textStrong, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {currentBusinessName}
                  </div>
                </div>
                <span style={{ color: '#9ca3af', fontSize: 9, flexShrink: 0 }}>▾</span>
              </div>
            </Dropdown>
            )}

            {/* Derecha: perfil */}
            <Dropdown overlay={collapsedProfileMenu} trigger={['click']} placement="bottomRight">
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8,
                cursor: 'pointer', padding: '4px 8px', borderRadius: 8,
                transition: 'background 0.15s', flexShrink: 0,
              }}
                className={isDark ? 'hover:bg-white/10' : 'hover:bg-white/60'}
              >
                <UserAvatar
                  user={user}
                  size={28}
                  style={{ boxShadow: `0 0 0 2px ${isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)'}` }}
                />
                {!isMobile && (
                  <div style={{ lineHeight: 1.3, minWidth: 0, maxWidth: 160 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: shell.textStrong, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.name || 'Usuario'}</div>
                    <div style={{ fontSize: 10, color: shell.textMuted, textTransform: 'capitalize' }}>{user.role}</div>
                  </div>
                )}
              </div>
            </Dropdown>
          </div>

          <DemoBanner user={user} navigate={navigate} />
          {!user?.is_demo && <TrialBanner user={user} navigate={navigate} />}

          <div style={{ padding: isMobile ? '16px' : '24px' }}>
            {showExpirationWarning()}
            <Outlet />
          </div>
        </div>

      </div>

      {/* MODAL: CREAR NEGOCIO (superadmin) */}
      <Modal
        title={<span className="flex items-center gap-2"><ShopOutlined /> Crear Nuevo Negocio</span>}
        open={isCreateBusinessOpen}
        onCancel={() => { setIsCreateBusinessOpen(false); createBusinessForm.resetFields(); }}
        footer={null}
        destroyOnClose
        width={520}
        style={{ top: 20 }}
      >
        <Form form={createBusinessForm} layout="vertical" onFinish={handleCreateBusiness}>
          <Divider orientation="left" orientationMargin={0} className="text-xs text-gray-500">Datos del Negocio</Divider>
          <Form.Item name="businessName" label="Nombre del Negocio" rules={[{ required: true, message: 'Ingresa el nombre del negocio' }]}>
            <Input placeholder="Ej: Colegio Los Andes" />
          </Form.Item>

          <Divider orientation="left" orientationMargin={0} className="text-xs text-gray-500">Administrador</Divider>

          {/* Toggle: mi usuario o usuario nuevo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, padding: '10px 12px', background: useCurrentUser ? '#eff6ff' : '#fafafa', borderRadius: 8, border: '1px solid', borderColor: useCurrentUser ? '#1d4ed8' + '33' : '#e5e7eb' }}>
            <Switch
              checked={useCurrentUser}
              onChange={(val) => {
                setUseCurrentUser(val);
                createBusinessForm.resetFields(['adminName', 'adminEmail', 'adminPassword']);
              }}
              style={{ backgroundColor: useCurrentUser ? PRIMARY_COLOR : undefined }}
            />
            <div style={{ lineHeight: 1.3 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: useCurrentUser ? PRIMARY_COLOR : '#374151' }}>
                {useCurrentUser ? `Usar mi usuario (${user?.name})` : 'Crear nuevo usuario admin'}
              </div>
              <div style={{ fontSize: 11, color: '#6b7280' }}>
                {useCurrentUser ? 'Este negocio quedará asociado a tu cuenta' : 'Se creará un usuario administrador independiente'}
              </div>
            </div>
          </div>

          {/* Campos solo si crea usuario nuevo */}
          {!useCurrentUser && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
                <Form.Item name="adminName" label="Nombre Completo" rules={[{ required: true, message: 'Requerido' }]}>
                  <Input placeholder="Ej: Carlos Gómez" />
                </Form.Item>
                <Form.Item
                  name="adminEmail"
                  label="Correo Electrónico"
                  rules={[{ required: true, message: 'Requerido' }, { type: 'email', message: 'Correo inválido' }]}
                >
                  <Input placeholder="admin@negocio.com" />
                </Form.Item>
              </div>
              <Form.Item
                name="adminPassword"
                label="Contraseña"
                rules={[{ required: true, message: 'Requerido' }, { min: 6, message: 'Mínimo 6 caracteres' }]}
              >
                <Input.Password placeholder="Mínimo 6 caracteres" />
              </Form.Item>
            </>
          )}

          <Divider orientation="left" orientationMargin={0} className="text-xs text-gray-500">Plan Inicial</Divider>
          <Form.Item name="planId" label="Plan" rules={[{ required: true, message: 'Selecciona un plan' }]}>
            <Select placeholder="Elige un plan..." optionLabelProp="label" dropdownStyle={{ maxHeight: 400, overflow: 'auto' }}>
              {publicPlans.map(plan => (
                <Select.Option key={plan.id} value={plan.id} label={plan.name}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '2px 0' }}>
                    <span style={{ fontWeight: 600 }}>{plan.name}</span>
                    <span style={{ color: '#1d4ed8', fontSize: 12 }}>${plan.price} / {plan.duration_months} mes(es)</span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, paddingBottom: 4 }}>
                    {plan.modules?.map(m => <Tag key={m} color={MODULE_COLORS[m]} style={{ fontSize: 10, lineHeight: '16px' }}>{m}</Tag>)}
                  </div>
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <Button onClick={() => { setIsCreateBusinessOpen(false); createBusinessForm.resetFields(); }}>Cancelar</Button>
            <Button type="primary" htmlType="submit" loading={createBusinessLoading} icon={<PlusOutlined />} style={{ backgroundColor: PRIMARY_COLOR }}>
              Crear Negocio
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ── Wizard de Onboarding ── */}
      <OnboardingWizard
        open={showOnboarding}
        onClose={() => setShowOnboarding(false)}
      />

      {/* ── Barra inferior de navegación (solo móvil) ── */}
      {isMobile && (
        <MobileBottomNav
          sections={navSections}
          onMore={() => setMobileDrawerOpen(true)}
          onNavigate={() => setMobileDrawerOpen(false)}
          isDark={isDark}
        />
      )}

      {/* ── Cambio de negocio en el celular (hoja inferior) ── */}
      {isMobile && (
        <BusinessSwitcherSheet
          open={businessSheetOpen}
          onClose={() => setBusinessSheetOpen(false)}
          businesses={availableBusinesses}
          activeId={user.bid}
          activeName={currentBusinessName}
          switchingId={switchingBusiness}
          onSelect={handleBusinessSelect}
          onCreate={user.role === 'superadmin'
            ? () => { setBusinessSheetOpen(false); openCreateBusiness(); }
            : undefined}
          // Mismo permiso que el endpoint (PUT /api/businesses/my).
          onRename={['admin', 'superadmin'].includes(user.role) ? handleRenameBusiness : undefined}
          // Por encima del botón ☰ (fijo, z 1002), que si no flotaba sobre la hoja.
          zIndex={1005}
        />
      )}

      {/* ── Personalizar el menú lateral (orden y visibilidad) ── */}
      <CustomizeSidebarModal
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        sections={defaultNavSections}
        prefs={sidebarPrefs}
        onSave={handleSaveSidebar}
        onReset={handleResetSidebar}
        businessName={user?.business_name}
        isDark={isDark}
      />

      {/* ── Gate de perfil del docente (primer ingreso) ── */}
      <DocentePerfilGate
        user={user}
        onAvatarUpdated={(url) => patchUser({ avatar_url: url })}
      />
    </ConfigProvider>
  );
};

export default RootLayout;
