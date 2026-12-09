import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BadgeCheck,
  BarChart3,
  Bell,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardClock,
  FilePlus2,
  FileSearch,
  FileWarning,
  FolderOpen,
  Globe,
  Home,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Menu,
  Scale,
  Search,
  SearchCheck,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { DICTIONARY } from '../../i18n/dictionary';
import { getInitials, getRoleLabel, isStaffRole } from '../../lib/caseHelpers';
import { useNotificationActions, useNotificationsQuery } from '../../services/notifications.service';
import { Language, ScreenRoute, UserProfile } from '../../types/acc';

interface AppShellProps {
  lang: Language;
  currentUser: UserProfile | null;
  activeScreen: ScreenRoute;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  onGlobalSearchSubmit: (val: string) => void;
  onNavigate: (screen: ScreenRoute) => void;
  onLanguageChange: (lang: Language) => void;
  onLogout: () => void;
  onToggleAssistant: () => void;
  onOpenNotificationCase: (caseId?: string, trackingCode?: string) => void;
  children: React.ReactNode;
}

const SIDEBAR_STORAGE_KEY = 'acc_sidebar_collapsed';

export function AppShell({
  lang,
  currentUser,
  activeScreen,
  globalSearch,
  onGlobalSearchChange,
  onGlobalSearchSubmit,
  onNavigate,
  onLanguageChange,
  onLogout,
  onToggleAssistant,
  onOpenNotificationCase,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const t = DICTIONARY[lang];
  const isStaff = isStaffRole(currentUser?.role);

  const { data: notifications = [] } = useNotificationsQuery(Boolean(currentUser));
  const { markRead, markAllRead, remove } = useNotificationActions();
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    setAvatarError(false);
  }, [currentUser?.avatarUrl]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, [collapsed]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isVerifiedAdvocate =
    currentUser?.role === 'advocate' && currentUser?.verificationStatus === 'Verified';

  const publicCitizenNav: { id: ScreenRoute; label: string; icon: React.ReactNode }[] = [
    ...(isVerifiedAdvocate
      ? [
          {
            id: 'advocate_dashboard' as ScreenRoute,
            label: lang === 'en' ? 'Advocate Dashboard' : 'Dashibodi ya Wakili',
            icon: <Scale className="w-4 h-4 shrink-0" />,
          },
        ]
      : []),
    { id: 'home', label: lang === 'en' ? 'Portal Home' : 'Nyumbani', icon: <Home className="w-4 h-4 shrink-0" /> },
    {
      id: 'verify',
      label: lang === 'en' ? 'Verify Advocate' : 'Kagua Wakili',
      icon: <BadgeCheck className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'file',
      label: lang === 'en' ? 'Submit Complaint' : 'Wasilisha Malalamishi',
      icon: <FilePlus2 className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'track',
      label: lang === 'en' ? 'Track Case' : 'Fuatilia Kesi',
      icon: <FileSearch className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'advocate_register',
      label:
        currentUser?.verificationStatus === 'Pending'
          ? 'Pending Verification'
          : lang === 'en'
          ? 'Advocate Onboarding'
          : 'Usajili wa Wakili',
      icon: <UserCheck className="w-4 h-4 shrink-0" />,
    },
    ...(currentUser
      ? [
          {
            id: 'notifications' as ScreenRoute,
            label: lang === 'en' ? 'Notifications' : 'Arifa',
            icon: <Bell className="w-4 h-4 shrink-0" />,
          },
          {
            id: 'profile' as ScreenRoute,
            label: lang === 'en' ? 'My Profile' : 'Wasifu Wangu',
            icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
          },
        ]
      : []),
  ];

  const staffNav: { id: ScreenRoute; label: string; icon: React.ReactNode }[] = [
    ...(currentUser?.role === 'admin'
      ? [
          {
            id: 'admin_console' as ScreenRoute,
            label: 'System Admin',
            icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
          },
        ]
      : []),
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
    ...(currentUser?.role === 'admin'
      ? [
          {
            id: 'advocate_register' as ScreenRoute,
            label: 'Advocate Approvals',
            icon: <BadgeCheck className="w-4 h-4 shrink-0" />,
          },
        ]
      : []),
    { id: 'cases', label: 'Cases', icon: <FolderOpen className="w-4 h-4 shrink-0" /> },
    { id: 'complaints', label: 'Complaints', icon: <FileWarning className="w-4 h-4 shrink-0" /> },
    { id: 'investigations', label: 'Investigation', icon: <SearchCheck className="w-4 h-4 shrink-0" /> },
    { id: 'advocates', label: 'Advocates', icon: <UserCheck className="w-4 h-4 shrink-0" /> },
    { id: 'ai_intelligence', label: 'AI Intelligence', icon: <Sparkles className="w-4 h-4 shrink-0" /> },
    { id: 'analytics', label: 'Reports', icon: <BarChart3 className="w-4 h-4 shrink-0" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4 shrink-0" /> },
    { id: 'audit_logs', label: 'Audit Logs', icon: <ClipboardClock className="w-4 h-4 shrink-0" /> },
    { id: 'security', label: 'Security', icon: <ShieldCheck className="w-4 h-4 shrink-0" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4 shrink-0" /> },
  ];

  const navItems = isStaff ? staffNav : publicCitizenNav;

  const isNavItemActive = (id: ScreenRoute) => {
    if (activeScreen === id) return true;
    if (id === 'investigations' && activeScreen === 'dossier') return true;
    if (id === 'advocates' && activeScreen === 'advocate_profile') return true;
    return false;
  };

  const currentTitle =
    navItems.find((item) => isNavItemActive(item.id))?.label ||
    (activeScreen === 'dossier'
      ? 'Case Workspace'
      : activeScreen === 'advocate_profile'
      ? 'Advocate Trust Profile'
      : activeScreen === 'advocate_dashboard'
      ? 'Advocate Dashboard'
      : activeScreen === 'auth'
      ? 'Secure Sign In'
      : activeScreen === 'profile'
      ? 'User Profile & Security'
      : 'Legal Integrity Platform');

  const handleSelectNav = (screen: ScreenRoute) => {
    onNavigate(screen);
    setMobileOpen(false);
  };

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const isNarrow = collapsed && !isMobileDrawer;

    return (
      <div className="flex flex-col h-full bg-[#0B1F3A] text-white select-none">
        {/* Brand Header */}
        <div
          className={`h-16 px-4 border-b border-white/10 flex items-center ${
            isNarrow ? 'justify-center' : 'justify-between gap-2'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelectNav(isStaff ? 'dashboard' : 'home')}
            title="ACC Kenya Legal Integrity System"
            className="flex items-center gap-3 text-left min-w-0"
          >
            <div className="w-9 h-9 rounded-xl bg-[#C9A227]/15 border border-[#C9A227]/40 flex items-center justify-center shrink-0">
              <Scale className="w-5 h-5 text-[#C9A227]" />
            </div>
            {!isNarrow && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="min-w-0"
              >
                <div className="font-display text-sm font-bold tracking-tight text-white truncate">
                  ACC Kenya
                </div>
                <div className="text-[11px] text-[#94A3B8] truncate">Legal Integrity</div>
              </motion.div>
            )}
          </button>

          {!isMobileDrawer && !isNarrow && (
            <button
              type="button"
              aria-label="Collapse sidebar"
              onClick={() => setCollapsed(true)}
              className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 transition-colors shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Expand button when collapsed */}
        {!isMobileDrawer && isNarrow && (
          <div className="px-2 pt-3 flex justify-center">
            <button
              type="button"
              aria-label="Expand sidebar"
              onClick={() => setCollapsed(false)}
              title="Expand sidebar"
              className="w-10 h-9 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-white/10 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {!isNarrow && (
            <div className="px-3 pb-2 text-[11px] font-semibold text-[#94A3B8] truncate">
              {isStaff ? 'Commission Operations' : 'Public & Citizen Portal'}
            </div>
          )}

          {navItems.map((item) => {
            const active = isNavItemActive(item.id);
            const showBadge = item.id === 'notifications' && unreadCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                title={isNarrow ? item.label : undefined}
                onClick={() => handleSelectNav(item.id)}
                className={`w-full flex items-center ${
                  isNarrow ? 'justify-center px-0' : 'justify-between px-3'
                } py-2.5 rounded-xl text-xs font-medium transition-colors min-h-[40px] relative ${
                  active
                    ? 'bg-[#0F766E] text-white font-semibold'
                    : 'text-[#CBD5E1] hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {item.icon}
                  {!isNarrow && <span className="truncate whitespace-nowrap">{item.label}</span>}
                </span>
                {!isNarrow && showBadge && (
                  <span className="font-mono text-[11px] tabular-nums text-[#C9A227] font-bold">
                    {unreadCount}
                  </span>
                )}
                {isNarrow && showBadge && (
                  <span className="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-[#C9A227]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer: Language & AI Assistant (NO manual role switcher) */}
        <div className="p-3 border-t border-white/10 bg-[#08172C] space-y-2.5">
          {!isNarrow && currentUser && (
            <div className="px-2.5 py-2 rounded-xl bg-white/5 border border-white/10 text-[11px]">
              <div className="flex items-center gap-1.5 text-[#C9A227] font-semibold">
                <Lock className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  {currentUser.verificationStatus === 'Pending'
                    ? 'Pending Verification'
                    : `${getRoleLabel(currentUser.role)} Session`}
                </span>
              </div>
              <div className="text-[#CBD5E1] truncate mt-0.5">
                {currentUser.admissionNumber
                  ? `${currentUser.admissionNumber} · ${currentUser.email}`
                  : currentUser.email}
              </div>
            </div>
          )}

          <div
            className={`flex items-center ${
              isNarrow ? 'flex-col gap-2' : 'justify-between gap-2'
            }`}
          >
            {!isNarrow ? (
              <div className="flex items-center gap-1 bg-[#132B4D] border border-white/10 rounded-lg p-0.5">
                <Globe className="w-3.5 h-3.5 text-[#94A3B8] ml-1.5 shrink-0" />
                <button
                  type="button"
                  onClick={() => onLanguageChange('en')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                    lang === 'en' ? 'bg-[#C9A227] text-[#0B1F3A]' : 'text-[#CBD5E1]'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => onLanguageChange('sw')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                    lang === 'sw' ? 'bg-[#C9A227] text-[#0B1F3A]' : 'text-[#CBD5E1]'
                  }`}
                >
                  SW
                </button>
              </div>
            ) : (
              <button
                type="button"
                title={`Language: ${lang.toUpperCase()}`}
                onClick={() => onLanguageChange(lang === 'en' ? 'sw' : 'en')}
                className="w-10 h-9 rounded-lg flex items-center justify-center text-[#CBD5E1] hover:bg-white/10"
              >
                <Globe className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              title="Open AI Legal Assistant"
              onClick={onToggleAssistant}
              className={`inline-flex items-center justify-center gap-1.5 ${
                isNarrow ? 'w-10 h-9' : 'px-2.5 py-1.5'
              } text-[11px] font-semibold text-[#C9A227] hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0`}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              {!isNarrow && <span>AI Assist</span>}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0B1F3A]">
      {/* Desktop Collapsible Animated Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 80 : 260 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="no-print hidden lg:block shrink-0 sticky top-0 h-screen overflow-hidden border-r border-[#0B1F3A]/10"
      >
        {renderSidebarBody(false)}
      </motion.aside>

      {/* Mobile Drawer Sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#0B1F3A]/60 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-[260px] max-w-[85vw] h-full shadow-2xl"
            >
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileOpen(false)}
                className="absolute top-4 right-3 p-2 text-[#CBD5E1] hover:text-white z-20"
              >
                <X className="w-5 h-5" />
              </button>
              {renderSidebarBody(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Enterprise Top Navigation Bar */}
        <header className="no-print sticky top-0 z-30 glass-panel border-b border-[#E2E8F0]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            {/* Left: Mobile menu + Breadcrumb & Page Title */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl neu-soft text-[#0B1F3A] shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] truncate">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                  <span className="truncate hidden sm:inline">{t.institutionName}</span>
                  <span className="hidden sm:inline" aria-hidden="true">/</span>
                  <span className="font-semibold text-[#0F766E] truncate">
                    {currentUser ? getRoleLabel(currentUser.role) : 'Public Portal'}
                  </span>
                </div>
                <div className="font-display text-sm sm:text-base font-bold text-[#0B1F3A] truncate">
                  {currentTitle}
                </div>
              </div>
            </div>

            {/* Center: Global Search */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onGlobalSearchSubmit(globalSearch);
              }}
              className="hidden md:flex items-center relative w-72 lg:w-96"
            >
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder={
                  isStaff
                    ? 'Search file ref, advocate, or SOPPEC...'
                    : 'Search tracking code (ACC-TRK-...) or advocate...'
                }
                className="w-full pl-9 pr-3 py-2 text-xs surface-inset rounded-xl text-[#0B1F3A] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
              />
            </form>

            {/* Right: Notification Bell Dropdown & User Avatar / Sign In */}
            <div className="flex items-center gap-3 shrink-0">
              {currentUser && (
                <div className="relative" ref={notifRef}>
                  <button
                    type="button"
                    aria-label="Notifications"
                    onClick={() => setNotifOpen((o) => !o)}
                    className="relative w-10 h-10 rounded-xl neu-soft flex items-center justify-center text-[#0B1F3A] hover:border-[#0F766E]/40 transition-colors"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>

                  <AnimatePresence>
                    {notifOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.98 }}
                        transition={{ duration: 0.16 }}
                        className="absolute right-0 mt-2 w-80 sm:w-96 glass-panel rounded-2xl shadow-2xl overflow-hidden z-50"
                      >
                        <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between bg-white/70">
                          <div className="text-xs font-bold text-[#0B1F3A]">
                            Notifications ({unreadCount} unread)
                          </div>
                          {unreadCount > 0 && (
                            <button
                              type="button"
                              onClick={() => markAllRead.mutate()}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] hover:underline"
                            >
                              <CheckCheck className="w-3.5 h-3.5" />
                              <span>Mark all read</span>
                            </button>
                          )}
                        </div>

                        <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0]">
                          {notifications.length === 0 ? (
                            <div className="p-6 text-center text-xs text-[#64748B]">
                              No notifications in your feed.
                            </div>
                          ) : (
                            notifications.slice(0, 8).map((n) => (
                              <div
                                key={n.id}
                                className={`p-3.5 text-xs transition-colors ${
                                  n.read ? 'bg-white/40' : 'bg-[#F0FDFA]/70'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!n.read) markRead.mutate(n.id);
                                      setNotifOpen(false);
                                      if (n.caseId || n.trackingCode) {
                                        onOpenNotificationCase(n.caseId, n.trackingCode);
                                      }
                                    }}
                                    className="text-left flex-1 min-w-0"
                                  >
                                    <div className="font-semibold text-[#0B1F3A] truncate">
                                      {n.title}
                                    </div>
                                    <p className="text-[#475569] mt-0.5 line-clamp-2 leading-relaxed">
                                      {n.message}
                                    </p>
                                    <div className="font-mono text-[10px] text-[#64748B] mt-1 tabular-nums">
                                      {n.createdAt.slice(0, 16).replace('T', ' ')}
                                    </div>
                                  </button>

                                  <div className="flex items-center gap-1 shrink-0">
                                    {!n.read && (
                                      <button
                                        type="button"
                                        title="Mark as read"
                                        onClick={() => markRead.mutate(n.id)}
                                        className="p-1 text-[#0F766E] hover:bg-white rounded"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      title="Clear notification"
                                      onClick={() => remove.mutate(n.id)}
                                      className="p-1 text-[#64748B] hover:text-[#DC2626] rounded"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))
                          )}
                        </div>

                        <div className="px-4 py-2.5 border-t border-[#E2E8F0] bg-white/70 flex justify-between items-center text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              onNavigate('notifications');
                            }}
                            className="font-semibold text-[#0F766E] hover:underline"
                          >
                            View all notifications
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {currentUser ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('profile')}
                    className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-xl neu-soft hover:border-[#0F766E]/40 transition-colors"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#0B1F3A] text-white font-display text-xs font-bold flex items-center justify-center overflow-hidden shrink-0">
                      {currentUser.avatarUrl && !avatarError ? (
                        <img
                          src={currentUser.avatarUrl}
                          alt={currentUser.fullName}
                          onError={() => setAvatarError(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{getInitials(currentUser.fullName)}</span>
                      )}
                    </div>
                    <div className="hidden sm:block text-left">
                      <div className="text-xs font-semibold text-[#0B1F3A] leading-tight max-w-[130px] truncate">
                        {currentUser.fullName}
                      </div>
                      <div className="text-[10px] font-medium text-[#0F766E] leading-tight">
                        {getRoleLabel(currentUser.role)}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    title="Sign Out"
                    onClick={onLogout}
                    className="w-9 h-9 rounded-xl surface-inset hover:bg-white flex items-center justify-center text-[#475569] hover:text-[#DC2626] transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('auth')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#C9A227]" />
                  <span>{lang === 'en' ? 'Sign In' : 'Ingia'}</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1">{children}</main>

        <footer className="no-print bg-[#0B1F3A] border-t-2 border-[#C9A227]/60 mt-12">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#CBD5E1]">
            <div className="flex flex-wrap items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
              <span className="font-semibold text-white">{t.footer.mandate}</span>
              <span className="text-[#94A3B8]" aria-hidden="true">·</span>
              <span className="text-[#CBD5E1]">{t.footer.copyright}</span>
            </div>
            <div className="text-[#E2E8F0] font-medium">{t.footer.privacy}</div>
          </div>
        </footer>
      </div>
    </div>
  );
}
