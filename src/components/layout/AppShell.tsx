import { useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  Bot,
  Briefcase,
  FilePlus2,
  FileSearch,
  FolderKanban,
  Globe,
  Home,
  Inbox,
  LayoutDashboard,
  Menu,
  Scale,
  Settings,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { DICTIONARY } from '../../i18n/dictionary';
import { DemoRole, Language, ScreenRoute } from '../../types/acc';

interface AppShellProps {
  lang: Language;
  role: DemoRole;
  activeScreen: ScreenRoute;
  unreadNotifications: number;
  onNavigate: (screen: ScreenRoute) => void;
  onLanguageChange: (lang: Language) => void;
  onRoleChange: (role: DemoRole) => void;
  onToggleAssistant: () => void;
  children: React.ReactNode;
}

const ROLE_OPTIONS: { id: DemoRole; labelEn: string; labelSw: string }[] = [
  { id: 'complainant', labelEn: 'Citizen Portal', labelSw: 'Mwananchi' },
  { id: 'admin', labelEn: 'ACC Officer / Commissioner', labelSw: 'Afisa / Kamishna' },
  { id: 'state_counsel', labelEn: 'Investigator (Counsel)', labelSw: 'Mchunguzi (Wakili)' },
  { id: 'ihadr_mediator', labelEn: 'IHADR Mediator', labelSw: 'Mpatanishi IHADR' },
  { id: 'prosecutor', labelEn: 'ADT Prosecutor', labelSw: 'Mwendesha Mashtaka' },
];

export function AppShell({
  lang,
  role,
  activeScreen,
  unreadNotifications,
  onNavigate,
  onLanguageChange,
  onRoleChange,
  onToggleAssistant,
  children,
}: AppShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const t = DICTIONARY[lang];
  const isCitizen = role === 'complainant';

  const citizenNav: { id: ScreenRoute; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: lang === 'en' ? 'Home' : 'Nyumbani', icon: <Home className="w-4 h-4" /> },
    {
      id: 'file',
      label: lang === 'en' ? 'Submit Complaint' : 'Wasilisha Malalamishi',
      icon: <FilePlus2 className="w-4 h-4" />,
    },
    {
      id: 'track',
      label: lang === 'en' ? 'My Cases' : 'Kesi Zangu',
      icon: <FileSearch className="w-4 h-4" />,
    },
    {
      id: 'notifications',
      label: lang === 'en' ? 'Notifications' : 'Arifa',
      icon: <Bell className="w-4 h-4" />,
    },
    {
      id: 'profile',
      label: lang === 'en' ? 'Profile' : 'Wasifu',
      icon: <UserCheck className="w-4 h-4" />,
    },
  ];

  const staffNav: { id: ScreenRoute; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'cases', label: 'Cases', icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'complaints', label: 'Complaints', icon: <Inbox className="w-4 h-4" /> },
    { id: 'investigations', label: 'Investigations', icon: <Briefcase className="w-4 h-4" /> },
    { id: 'advocates', label: 'Advocates', icon: <Award className="w-4 h-4" /> },
    { id: 'ai_intelligence', label: 'AI Intelligence', icon: <Bot className="w-4 h-4" /> },
    { id: 'analytics', label: 'Reports & Analytics', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'staff_notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
    { id: 'audit_logs', label: 'Audit Logs', icon: <Activity className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  const navItems = isCitizen ? citizenNav : staffNav;

  const isNavItemActive = (id: ScreenRoute) => {
    if (activeScreen === id) return true;
    if (id === 'investigations' && activeScreen === 'dossier') return true;
    if (id === 'advocates' && activeScreen === 'advocate_profile') return true;
    if (id === 'cases' && activeScreen === 'officer') return true;
    return false;
  };

  const currentTitle =
    navItems.find((item) => isNavItemActive(item.id))?.label ||
    (activeScreen === 'dossier'
      ? 'Investigation Case Dossier'
      : activeScreen === 'advocate_profile'
      ? 'Advocate Integrity Profile'
      : 'Legal Integrity Portal');

  const handleSelectNav = (screen: ScreenRoute) => {
    onNavigate(screen);
    setSidebarOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B1F3A] text-white">
      {/* Sidebar Brand */}
      <div className="px-5 py-5 border-b border-white/10">
        <button
          type="button"
          onClick={() => handleSelectNav(isCitizen ? 'home' : 'dashboard')}
          className="flex items-center gap-3 text-left w-full group"
        >
          <div className="w-9 h-9 rounded-lg bg-[#C9A227]/15 border border-[#C9A227]/40 flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5 text-[#C9A227]" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold tracking-tight text-white truncate">
              ACC Kenya
            </div>
            <div className="text-[11px] text-[#94A3B8] truncate">Legal Integrity System</div>
          </div>
        </button>
      </div>

      {/* Portal Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        <div className="px-3 pb-2 text-[11px] font-semibold text-[#94A3B8]">
          {isCitizen
            ? lang === 'en'
              ? 'Citizen Portal'
              : 'Mfumo wa Mwananchi'
            : 'Commission Operations'}
        </div>
        {navItems.map((item) => {
          const active = isNavItemActive(item.id);
          const isNotif = item.id === 'notifications' || item.id === 'staff_notifications';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors min-h-[40px] ${
                active
                  ? 'bg-[#0F766E] text-white font-semibold'
                  : 'text-[#CBD5E1] hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                {item.icon}
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </span>
              {isNotif && unreadNotifications > 0 && (
                <span className="font-mono text-[11px] tabular-nums text-[#C9A227] font-semibold">
                  {unreadNotifications}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Role & Bilingual Controls in Sidebar Footer */}
      <div className="p-4 border-t border-white/10 space-y-3 bg-[#08172C]">
        <div className="space-y-1.5">
          <label className="block text-[11px] font-medium text-[#94A3B8]">
            {lang === 'en' ? 'Active Workspace Role' : 'Jukumu la Mtumiaji'}
          </label>
          <select
            value={role}
            onChange={(e) => {
              onRoleChange(e.target.value as DemoRole);
              setSidebarOpen(false);
            }}
            className="w-full px-2.5 py-2 text-xs font-medium bg-[#132B4D] text-white border border-white/15 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#C9A227]"
          >
            {ROLE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {lang === 'en' ? opt.labelEn : opt.labelSw}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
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

          <button
            type="button"
            onClick={onToggleAssistant}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#C9A227] hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Bot className="w-3.5 h-3.5" />
            <span>AI Assist</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0B1F3A]">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden lg:block w-[256px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0B1F3A]/60 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setSidebarOpen(false)}
              className="absolute top-4 right-4 p-2 text-[#CBD5E1] hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Enterprise Top Header */}
        <header className="no-print sticky top-0 z-30 glass-panel border-b border-[#E2E8F0]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E2E8F0] bg-white text-[#0B1F3A]"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-[#64748B] truncate">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                  <span className="truncate">{t.institutionName}</span>
                  <span aria-hidden="true">/</span>
                  <span className="font-semibold text-[#0B1F3A] truncate">{currentTitle}</span>
                </div>
              </div>
            </div>

            {/* Right Controls: Quick Portal Toggle + Primary Action */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="hidden md:flex items-center bg-[#F1F5F9] rounded-lg p-0.5 border border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => onRoleChange('complainant')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    isCitizen ? 'bg-[#0B1F3A] text-white' : 'text-[#475569] hover:text-[#0B1F3A]'
                  }`}
                >
                  {lang === 'en' ? 'Citizen View' : 'Mwananchi'}
                </button>
                <button
                  type="button"
                  onClick={() => onRoleChange(isCitizen ? 'admin' : role)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    !isCitizen ? 'bg-[#0B1F3A] text-white' : 'text-[#475569] hover:text-[#0B1F3A]'
                  }`}
                >
                  {lang === 'en' ? 'ACC Officer View' : 'Afisa wa ACC'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => onNavigate(isCitizen ? 'file' : 'investigations')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
              >
                <span>{isCitizen ? t.nav.lodgeCta : 'Investigator Queue'}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1">{children}</main>

        <footer className="no-print bg-white border-t border-[#E2E8F0] mt-12">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#64748B]">
            <div>
              <span className="font-semibold text-[#0B1F3A]">{t.footer.mandate}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>{t.footer.copyright}</span>
            </div>
            <div>{t.footer.privacy}</div>
          </div>
        </footer>
      </div>
    </div>
  );
}
