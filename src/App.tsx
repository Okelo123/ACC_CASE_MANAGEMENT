import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Lock, ShieldAlert } from 'lucide-react';
import { SystemAdminConsole } from './components/admin/SystemAdminConsole';
import { AdvocateDashboard } from './components/advocate/AdvocateDashboard';
import { AdvocateOnboarding } from './components/advocate/AdvocateOnboarding';
import { AuthPortal } from './components/auth/AuthPortal';
import { CaseTracker } from './components/citizen/CaseTracker';
import { CitizenDashboard } from './components/citizen/CitizenDashboard';
import { NotificationsView } from './components/citizen/CitizenSubPages';
import { GuidedIntake } from './components/citizen/GuidedIntake';
import { LandingPage, PortalAuthRoleChoice } from './components/home/LandingPage';
import { AppShell } from './components/layout/AppShell';
import { FloatingAiAssistant } from './components/layout/FloatingAiAssistant';
import {
  AdvocateDirectory,
  AdvocateIntegrityProfile,
} from './components/officer/AdvocateProfiles';
import { AnalyticsHub } from './components/officer/AnalyticsHub';
import { CaseDossier } from './components/officer/CaseDossier';
import {
  AiIntelligenceHub,
  AuditLogsView,
  SecurityCenterView,
  SettingsView,
} from './components/officer/CommissionModules';
import { InvestigatorWorkspace } from './components/officer/InvestigatorWorkspace';
import { OfficerDashboard } from './components/officer/OfficerDashboard';
import { TriageQueue } from './components/officer/TriageQueue';
import { UserProfileView } from './components/profile/UserProfileView';
import { getRoleLabel, isStaffRole } from './lib/caseHelpers';
import { authService, clearClientSession } from './services/auth.service';
import {
  Advocate,
  CitizenCaseView,
  Language,
  ScreenRoute,
  UserProfile,
} from './types/acc';

const STAFF_ROUTES = new Set<ScreenRoute>([
  'dashboard',
  'cases',
  'complaints',
  'investigations',
  'dossier',
  'advocates',
  'advocate_profile',
  'ai_intelligence',
  'analytics',
  'audit_logs',
  'security',
  'settings',
  'admin_console',
]);

const AUTH_ROUTES = new Set<ScreenRoute>(['notifications', 'profile']);

function AccessRestrictedCard({
  currentUser,
  staffRequired,
  advocateDashboardRequired,
  onSignIn,
  onHome,
}: {
  currentUser: UserProfile | null;
  staffRequired: boolean;
  advocateDashboardRequired?: boolean;
  onSignIn: () => void;
  onHome: () => void;
}) {
  return (
    <div className="max-w-[640px] mx-auto px-4 py-16">
      <div className="surface-card rounded-2xl p-8 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] flex items-center justify-center mx-auto">
          {staffRequired ? <ShieldAlert className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
            {advocateDashboardRequired
              ? 'Verified Advocate Clearance Required'
              : staffRequired
              ? 'Commission Staff Authorization Required'
              : 'Authentication Required'}
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
            {advocateDashboardRequired
              ? 'Advocate Dashboard access is enabled strictly after System Admin verifies your National ID, Admission Certificate, and Practicing Certificate.'
              : currentUser
              ? `Your current session (${getRoleLabel(
                  currentUser.role
                )}) does not have clearance for this restricted Commission workspace. Access is enforced server-side.`
              : 'Please sign in with an authorized account to access this section of the ACC Legal Integrity Platform.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onHome}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#0B1F3A] surface-inset hover:bg-white rounded-xl"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Portal Home</span>
          </button>
          {!currentUser && (
            <button
              type="button"
              onClick={onSignIn}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const qc = useQueryClient();
  const [lang, setLang] = useState<Language>('en');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [activeScreen, setActiveScreen] = useState<ScreenRoute>('home');
  const [authInitialRole, setAuthInitialRole] = useState<PortalAuthRoleChoice>('citizen');
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');

  const [selectedAdvocateForIntake, setSelectedAdvocateForIntake] = useState<Advocate | null>(null);
  const [initialRawQuery, setInitialRawQuery] = useState<string | undefined>(undefined);
  const [activeTrackingCode, setActiveTrackingCode] = useState<string>('');
  const [activeDossierId, setActiveDossierId] = useState<string>('');
  const [activeAdvocateId, setActiveAdvocateId] = useState<string>('');
  const [globalSearch, setGlobalSearch] = useState<string>('');
  const [assistantOpen, setAssistantOpen] = useState(false);

  const isStaff = isStaffRole(currentUser?.role);

  const handleGoToAuth = (
    roleChoice: PortalAuthRoleChoice = 'citizen',
    mode: 'login' | 'register' = 'login'
  ) => {
    setAuthInitialRole(roleChoice);
    setAuthInitialMode(mode);
    setActiveScreen('auth');
  };

  const handleAuthenticated = (user: UserProfile) => {
    setCurrentUser(user);
    qc.invalidateQueries();
    if (user.role === 'admin') {
      setActiveScreen('admin_console');
    } else if (isStaffRole(user.role)) {
      setActiveScreen(user.role === 'investigator' ? 'investigations' : 'dashboard');
    } else if (user.role === 'advocate' && user.verificationStatus === 'Verified') {
      setActiveScreen('advocate_dashboard');
    } else if (user.verificationStatus === 'Pending') {
      setActiveScreen('advocate_register');
    } else {
      setActiveScreen('home');
    }
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch {
      // Proceed clearing local memory state even if token already expired
    }
    clearClientSession(qc);
    setCurrentUser(null);
    setActiveDossierId('');
    setActiveAdvocateId('');
    setActiveScreen('home');
  };

  const handleStartComplaintWithAdvocate = (advocate: Advocate | null, rawQuery?: string) => {
    setSelectedAdvocateForIntake(advocate);
    setInitialRawQuery(rawQuery);
    setActiveScreen('file');
  };

  const handleCaseSubmitted = (citizenView: CitizenCaseView) => {
    setActiveTrackingCode(citizenView.trackingCode);
    setActiveDossierId(citizenView.id);
    setActiveScreen('track');
  };

  const handleTrackCode = (code: string) => {
    setActiveTrackingCode(code);
    setActiveScreen('track');
  };

  const handleOpenDossier = (caseId: string) => {
    setActiveDossierId(caseId);
    setActiveScreen('dossier');
  };

  const handleViewAdvocateProfile = (advocateId: string) => {
    setActiveAdvocateId(advocateId);
    setActiveScreen('advocate_profile');
  };

  const handleGlobalSearchSubmit = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return;
    setGlobalSearch(trimmed);
    if (isStaff) {
      setActiveScreen('cases');
    } else if (trimmed.toUpperCase().startsWith('ACC-')) {
      handleTrackCode(trimmed.toUpperCase());
    } else {
      setActiveScreen('verify');
    }
  };

  const handleOpenNotificationCase = (caseId?: string, trackingCode?: string) => {
    if (isStaff && caseId) {
      handleOpenDossier(caseId);
    } else if (trackingCode) {
      handleTrackCode(trackingCode);
    } else {
      setActiveScreen('notifications');
    }
  };

  // 1. Standalone Independent Public Landing Page (when unauthenticated on 'home')
  if (!currentUser && activeScreen === 'home') {
    return (
      <>
        <LandingPage
          lang={lang}
          onLanguageChange={setLang}
          onNavigate={setActiveScreen}
          onGoToAuth={handleGoToAuth}
          onStartComplaintWithAdvocate={handleStartComplaintWithAdvocate}
          onTrackCode={handleTrackCode}
        />
        <FloatingAiAssistant
          currentUser={null}
          isOpen={assistantOpen}
          onToggle={() => setAssistantOpen((o) => !o)}
          activeCaseId={activeDossierId || activeTrackingCode}
        />
      </>
    );
  }

  // 2. Standalone Independent Role-Selection & Collapsible Login / Register Gateway
  if (activeScreen === 'auth') {
    return (
      <AuthPortal
        initialRole={authInitialRole}
        initialMode={authInitialMode}
        onAuthenticated={handleAuthenticated}
        onNavigate={setActiveScreen}
      />
    );
  }

  const staffDenied = STAFF_ROUTES.has(activeScreen) && !isStaff;
  const adminDenied = activeScreen === 'admin_console' && currentUser?.role !== 'admin';
  const authDenied = AUTH_ROUTES.has(activeScreen) && !currentUser;
  const advocateDashboardDenied =
    activeScreen === 'advocate_dashboard' &&
    !(currentUser?.role === 'advocate' && currentUser?.verificationStatus === 'Verified');

  return (
    <AppShell
      lang={lang}
      currentUser={currentUser}
      activeScreen={activeScreen}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
      onGlobalSearchSubmit={handleGlobalSearchSubmit}
      onNavigate={setActiveScreen}
      onLanguageChange={setLang}
      onLogout={handleLogout}
      onToggleAssistant={() => setAssistantOpen((o) => !o)}
      onOpenNotificationCase={handleOpenNotificationCase}
    >
      {staffDenied || adminDenied || authDenied || advocateDashboardDenied ? (
        <AccessRestrictedCard
          currentUser={currentUser}
          staffRequired={staffDenied || adminDenied}
          advocateDashboardRequired={advocateDashboardDenied}
          onSignIn={() => handleGoToAuth('citizen', 'login')}
          onHome={() => setActiveScreen('home')}
        />
      ) : (
        <>
          {/* PUBLIC & CITIZEN PORTAL ROUTES */}
          {activeScreen === 'home' && (
            <CitizenDashboard
              lang={lang}
              currentUser={currentUser}
              onNavigate={setActiveScreen}
              onStartComplaintWithAdvocate={handleStartComplaintWithAdvocate}
              onTrackCode={handleTrackCode}
            />
          )}

          {activeScreen === 'verify' && (
            <CitizenDashboard
              lang={lang}
              currentUser={currentUser}
              verifyFocus
              onNavigate={setActiveScreen}
              onStartComplaintWithAdvocate={handleStartComplaintWithAdvocate}
              onTrackCode={handleTrackCode}
            />
          )}

          {activeScreen === 'file' && (
            <GuidedIntake
              lang={lang}
              currentUser={currentUser}
              initialAdvocate={selectedAdvocateForIntake}
              initialRawQuery={initialRawQuery}
              onCaseSubmitted={handleCaseSubmitted}
            />
          )}

          {activeScreen === 'track' && (
            <CaseTracker
              lang={lang}
              currentUser={currentUser}
              activeTrackingCode={activeTrackingCode}
              onSelectTrackingCode={setActiveTrackingCode}
            />
          )}

          {activeScreen === 'advocate_register' && (
            <AdvocateOnboarding
              lang={lang}
              currentUser={currentUser}
              onAuthenticated={handleAuthenticated}
              onNavigate={setActiveScreen}
            />
          )}

          {activeScreen === 'advocate_dashboard' && currentUser && (
            <AdvocateDashboard currentUser={currentUser} />
          )}

          {activeScreen === 'notifications' && (
            <NotificationsView
              lang={lang}
              currentUser={currentUser}
              onOpenNotificationCase={handleOpenNotificationCase}
            />
          )}

          {activeScreen === 'profile' && currentUser && (
            <UserProfileView user={currentUser} onUserUpdated={setCurrentUser} />
          )}

          {/* PROTECTED COMMISSION & STAFF ROUTES */}
          {activeScreen === 'admin_console' && currentUser?.role === 'admin' && (
            <SystemAdminConsole
              currentUser={currentUser}
              onOpenDossier={handleOpenDossier}
              onViewAdvocateProfile={handleViewAdvocateProfile}
            />
          )}

          {activeScreen === 'dashboard' && currentUser && (
            <OfficerDashboard
              lang={lang}
              currentUser={currentUser}
              onNavigate={setActiveScreen}
              onOpenDossier={handleOpenDossier}
            />
          )}

          {activeScreen === 'cases' && currentUser && (
            <TriageQueue
              lang={lang}
              currentUser={currentUser}
              initialSearch={globalSearch}
              onOpenDossier={handleOpenDossier}
              onViewAdvocateProfile={handleViewAdvocateProfile}
            />
          )}

          {activeScreen === 'complaints' && currentUser && (
            <TriageQueue
              lang={lang}
              currentUser={currentUser}
              intakeOnly
              initialSearch={globalSearch}
              onOpenDossier={handleOpenDossier}
              onViewAdvocateProfile={handleViewAdvocateProfile}
            />
          )}

          {activeScreen === 'investigations' && (
            <InvestigatorWorkspace
              lang={lang}
              onOpenDossier={handleOpenDossier}
              onViewAdvocateProfile={handleViewAdvocateProfile}
            />
          )}

          {activeScreen === 'dossier' && currentUser && activeDossierId && (
            <CaseDossier
              lang={lang}
              currentUser={currentUser}
              caseId={activeDossierId}
              onBack={() => setActiveScreen('investigations')}
              onOpenDossier={handleOpenDossier}
              onViewAdvocateProfile={handleViewAdvocateProfile}
            />
          )}

          {activeScreen === 'advocates' && (
            <AdvocateDirectory onSelectAdvocate={handleViewAdvocateProfile} />
          )}

          {activeScreen === 'advocate_profile' && activeAdvocateId && (
            <AdvocateIntegrityProfile
              advocateId={activeAdvocateId}
              onBack={() => setActiveScreen('advocates')}
              onOpenDossier={handleOpenDossier}
            />
          )}

          {activeScreen === 'ai_intelligence' && (
            <AiIntelligenceHub onOpenDossier={handleOpenDossier} />
          )}

          {activeScreen === 'analytics' && (
            <AnalyticsHub
              lang={lang}
              onOpenDossier={handleOpenDossier}
              onViewAdvocateProfile={handleViewAdvocateProfile}
            />
          )}

          {activeScreen === 'audit_logs' && (
            <AuditLogsView onOpenDossier={handleOpenDossier} />
          )}

          {activeScreen === 'security' && currentUser && (
            <SecurityCenterView currentUser={currentUser} />
          )}

          {activeScreen === 'settings' && (
            <SettingsView lang={lang} onLanguageChange={setLang} />
          )}
        </>
      )}

      <FloatingAiAssistant
        currentUser={currentUser}
        isOpen={assistantOpen}
        onToggle={() => setAssistantOpen((o) => !o)}
        activeCaseId={activeDossierId || activeTrackingCode}
      />
    </AppShell>
  );
}
