import { useEffect, useState } from 'react';
import { CaseTracker } from './components/citizen/CaseTracker';
import { CitizenDashboard } from './components/citizen/CitizenDashboard';
import { CitizenProfile, NotificationsView } from './components/citizen/CitizenSubPages';
import { GuidedIntake } from './components/citizen/GuidedIntake';
import { AppShell } from './components/layout/AppShell';
import { FloatingAiAssistant } from './components/layout/FloatingAiAssistant';
import { AdvocateDirectory, AdvocateIntegrityProfile } from './components/officer/AdvocateProfiles';
import { AnalyticsHub } from './components/officer/AnalyticsHub';
import { CaseDossier } from './components/officer/CaseDossier';
import {
  AiIntelligenceHub,
  AuditLogsView,
  SettingsView,
} from './components/officer/CommissionModules';
import { InvestigatorWorkspace } from './components/officer/InvestigatorWorkspace';
import { OfficerDashboard } from './components/officer/OfficerDashboard';
import { TriageQueue } from './components/officer/TriageQueue';
import { MOCK_ADVOCATES, MOCK_CASES } from './data/mockData';
import { getCaseSeverity } from './lib/caseHelpers';
import {
  Advocate,
  CaseRecord,
  CaseStatus,
  CaseTrack,
  DemoRole,
  Language,
  ScreenRoute,
} from './types/acc';

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [role, setRole] = useState<DemoRole>('complainant');
  const [activeScreen, setActiveScreen] = useState<ScreenRoute>('home');

  const [advocates, setAdvocates] = useState<Advocate[]>(MOCK_ADVOCATES);
  const [cases, setCases] = useState<CaseRecord[]>(MOCK_CASES);
  const [selectedAdvocateForIntake, setSelectedAdvocateForIntake] = useState<Advocate | null>(null);
  const [initialRawQuery, setInitialRawQuery] = useState<string | undefined>(undefined);
  const [activeTrackingCode, setActiveTrackingCode] = useState<string>(MOCK_CASES[0].trackingCode);
  const [activeDossierId, setActiveDossierId] = useState<string>(MOCK_CASES[0].id);
  const [activeAdvocateId, setActiveAdvocateId] = useState<string>(MOCK_ADVOCATES[0].id);
  const [assistantOpen, setAssistantOpen] = useState(false);

  // Hydrate advocates & cases from backend API on load
  useEffect(() => {
    let cancelled = false;
    async function hydrateRegistry() {
      try {
        const [casesRes, advRes] = await Promise.all([
          fetch('/api/cases'),
          fetch('/api/advocates'),
        ]);
        if (!cancelled && casesRes.ok) {
          const data = (await casesRes.json()) as { cases: CaseRecord[] };
          if (Array.isArray(data.cases) && data.cases.length > 0) {
            setCases(data.cases);
          }
        }
        if (!cancelled && advRes.ok) {
          const data = (await advRes.json()) as { advocates: Advocate[] };
          if (Array.isArray(data.advocates) && data.advocates.length > 0) {
            setAdvocates(data.advocates);
          }
        }
      } catch {
        // Initial bundled records remain active if backend is unreachable
      }
    }
    hydrateRegistry();
    return () => {
      cancelled = true;
    };
  }, []);

  const isCitizen = role === 'complainant';

  const handleRoleChange = (newRole: DemoRole) => {
    setRole(newRole);
    if (newRole === 'complainant') {
      setActiveScreen('home');
    } else if (newRole === 'state_counsel') {
      setActiveScreen('investigations');
    } else {
      setActiveScreen('dashboard');
    }
  };

  const handleStartComplaintWithAdvocate = (advocate: Advocate | null, rawQuery?: string) => {
    setSelectedAdvocateForIntake(advocate);
    setInitialRawQuery(rawQuery);
    setActiveScreen('file');
  };

  const handleCaseSubmitted = (newCase: CaseRecord) => {
    setCases((prev) => [newCase, ...prev.filter((c) => c.id !== newCase.id)]);
    if (newCase.advocateId) {
      setAdvocates((prev) =>
        prev.map((a) =>
          a.id === newCase.advocateId
            ? {
                ...a,
                activeComplaints: a.activeComplaints + 1,
                integrityScore: Math.max(10, (a.integrityScore ?? 75) - 4),
              }
            : a
        )
      );
    }
    setActiveTrackingCode(newCase.trackingCode);
    setActiveDossierId(newCase.id);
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

  const handleCaseRefreshed = (updated: CaseRecord) => {
    setCases((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const handleUploadMissingDoc = async (caseId: string, docName: string) => {
    const fileName = `${docName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32)}_copy.pdf`;
    try {
      const res = await fetch(`/api/cases/${encodeURIComponent(caseId)}/evidence`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docType: docName, fileName, fileSizeKb: 256 }),
      });
      if (res.ok) {
        const data = (await res.json()) as { caseRecord: CaseRecord };
        handleCaseRefreshed(data.caseRecord);
        return;
      }
    } catch {
      // Fallback local state update below
    }

    const nowIso = new Date().toISOString();
    setCases((prev) =>
      prev.map((c) => {
        if (c.id !== caseId) return c;
        const newEvidence = {
          id: `ev-${Date.now()}`,
          docType: docName,
          fileName,
          uploadedAt: nowIso,
          fileSizeKb: 256,
          ocrTextRaw: `Supplemental citizen copy for ${docName} verified at registry intake.`,
          isVerified: false,
        };
        return {
          ...c,
          updatedAt: nowIso,
          evidenceFiles: [...c.evidenceFiles, newEvidence],
          aiAssessment: {
            ...c.aiAssessment,
            missingDocs: c.aiAssessment.missingDocs.filter((d) => d !== docName),
          },
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              actorName: c.complainantName,
              actorRole: 'complainant',
              action: `Uploaded Requested Copy: ${docName}`,
              previousState: c.status,
              newState: c.status,
              createdAt: nowIso,
            },
            ...c.auditLogs,
          ],
          smsFeed: [
            {
              id: `sms-${Date.now()}`,
              channel: 'SMS',
              recipientMasked: c.complainantPhone.slice(0, 6) + ' *** ' + c.complainantPhone.slice(-3),
              messageEn: `ACC Registry: Received your supplemental copy (${docName}) for ${c.fileRefNo}.`,
              messageSw: `Tume ya ACC: Tumepokea nakala ya ziada (${docName}) kwa ${c.fileRefNo}.`,
              sentAt: nowIso,
            },
            ...c.smsFeed,
          ],
        };
      })
    );
  };

  const handleAddInvestigationNote = async (caseId: string, note: string) => {
    const actorName =
      role === 'prosecutor'
        ? 'ACC Prosecutor L. Wambua'
        : role === 'ihadr_mediator'
        ? 'IHADR Mediator S. Kiptoo'
        : role === 'admin'
        ? 'Commission Secretary'
        : 'State Counsel M. Ndungu';

    try {
      const res = await fetch(`/api/cases/${encodeURIComponent(caseId)}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ authorName: actorName, authorRole: role, note }),
      });
      if (res.ok) {
        const data = (await res.json()) as { caseRecord: CaseRecord };
        handleCaseRefreshed(data.caseRecord);
        return;
      }
    } catch {
      // Fallback local update below
    }

    const nowIso = new Date().toISOString();
    setCases((prev) =>
      prev.map((c) => {
        if (c.id !== caseId) return c;
        return {
          ...c,
          updatedAt: nowIso,
          investigationNotes: [
            {
              id: `note-${Date.now()}`,
              authorName: actorName,
              authorRole: role,
              note,
              createdAt: nowIso,
            },
            ...(c.investigationNotes ?? []),
          ],
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              actorName,
              actorRole: role,
              action: `Added Investigation Note: "${note.slice(0, 72)}"`,
              previousState: c.status,
              newState: c.status,
              createdAt: nowIso,
            },
            ...c.auditLogs,
          ],
        };
      })
    );
  };

  const handleOfficerUpdateCase = async (
    caseId: string,
    updates: {
      newStatus: CaseStatus;
      assignedTrack?: CaseTrack;
      hearingDate?: string | null;
      actionLabel: string;
      overrideReason?: string;
      dueDate?: string;
      adtCauseNumber?: string;
      adtComplianceStatus?: CaseRecord['adtComplianceStatus'];
      smsMessageEn?: string;
      smsMessageSw?: string;
    }
  ) => {
    const actorName =
      role === 'prosecutor'
        ? 'ACC Prosecutor L. Wambua'
        : role === 'ihadr_mediator'
        ? 'IHADR Mediator S. Kiptoo'
        : role === 'admin'
        ? 'Commission Secretary'
        : 'State Counsel M. Ndungu';

    try {
      const res = await fetch(`/api/cases/${encodeURIComponent(caseId)}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role,
          actorName,
          ...updates,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { caseRecord: CaseRecord };
        handleCaseRefreshed(data.caseRecord);
        return;
      }
    } catch {
      // Fallback local update below
    }

    const nowIso = new Date().toISOString();
    setCases((prev) =>
      prev.map((c) => {
        if (c.id !== caseId) return c;
        const newAudit = {
          id: `aud-${Date.now()}`,
          actorName,
          actorRole: role,
          action: updates.actionLabel,
          previousState: c.status,
          newState: updates.newStatus,
          overrideReason: updates.overrideReason,
          createdAt: nowIso,
        };
        const newSms =
          updates.smsMessageEn && updates.smsMessageSw
            ? [
                {
                  id: `sms-${Date.now()}`,
                  channel: 'SMS' as const,
                  recipientMasked:
                    c.complainantPhone.slice(0, 6) + ' *** ' + c.complainantPhone.slice(-3),
                  messageEn: updates.smsMessageEn,
                  messageSw: updates.smsMessageSw,
                  sentAt: nowIso,
                },
                ...c.smsFeed,
              ]
            : c.smsFeed;

        return {
          ...c,
          status: updates.newStatus,
          officerAssignedTrack: updates.assignedTrack ?? c.officerAssignedTrack,
          hearingDate:
            updates.hearingDate !== undefined ? updates.hearingDate : c.hearingDate,
          advocateResponseDueAt: updates.dueDate ?? c.advocateResponseDueAt,
          adtCauseNumber: updates.adtCauseNumber ?? c.adtCauseNumber,
          adtComplianceStatus: updates.adtComplianceStatus ?? c.adtComplianceStatus,
          updatedAt: nowIso,
          auditLogs: [newAudit, ...c.auditLogs],
          smsFeed: newSms,
        };
      })
    );
  };

  const activeDossierCase = cases.find((c) => c.id === activeDossierId) ?? cases[0];
  const activeAdvocate = advocates.find((a) => a.id === activeAdvocateId) ?? advocates[0];
  const unreadNotifications = isCitizen
    ? cases.reduce((acc, c) => acc + c.smsFeed.length, 0)
    : cases.filter((c) => getCaseSeverity(c) === 'High').length;

  return (
    <AppShell
      lang={lang}
      role={role}
      activeScreen={activeScreen}
      unreadNotifications={unreadNotifications}
      onNavigate={setActiveScreen}
      onLanguageChange={setLang}
      onRoleChange={handleRoleChange}
      onToggleAssistant={() => setAssistantOpen((o) => !o)}
    >
      {/* CITIZEN PORTAL SCREENS */}
      {activeScreen === 'home' && (
        <CitizenDashboard
          lang={lang}
          advocates={advocates}
          cases={cases}
          onNavigate={setActiveScreen}
          onStartComplaintWithAdvocate={handleStartComplaintWithAdvocate}
          onTrackCode={handleTrackCode}
          onViewAdvocateProfile={handleViewAdvocateProfile}
        />
      )}

      {activeScreen === 'file' && (
        <GuidedIntake
          lang={lang}
          advocates={advocates}
          initialAdvocate={selectedAdvocateForIntake}
          initialRawQuery={initialRawQuery}
          onCaseSubmitted={handleCaseSubmitted}
        />
      )}

      {activeScreen === 'track' && (
        <CaseTracker
          lang={lang}
          cases={cases}
          activeTrackingCode={activeTrackingCode}
          onSelectTrackingCode={setActiveTrackingCode}
          onUploadMissingDoc={handleUploadMissingDoc}
        />
      )}

      {activeScreen === 'notifications' && (
        <NotificationsView
          lang={lang}
          isStaff={false}
          cases={cases}
          onOpenCase={(c) => handleTrackCode(c.trackingCode)}
        />
      )}

      {activeScreen === 'profile' && (
        <CitizenProfile lang={lang} cases={cases} onNavigate={setActiveScreen} />
      )}

      {/* ACC OFFICER / INVESTIGATOR / COMMISSIONER SCREENS */}
      {activeScreen === 'dashboard' && (
        <OfficerDashboard
          lang={lang}
          cases={cases}
          advocates={advocates}
          onNavigate={setActiveScreen}
          onOpenDossier={handleOpenDossier}
        />
      )}

      {(activeScreen === 'cases' || activeScreen === 'officer') && (
        <TriageQueue
          lang={lang}
          cases={cases}
          advocates={advocates}
          onOpenDossier={handleOpenDossier}
          onViewAdvocateProfile={handleViewAdvocateProfile}
        />
      )}

      {activeScreen === 'complaints' && (
        <TriageQueue
          lang={lang}
          cases={cases}
          advocates={advocates}
          intakeOnly
          onOpenDossier={handleOpenDossier}
          onViewAdvocateProfile={handleViewAdvocateProfile}
        />
      )}

      {activeScreen === 'investigations' && (
        <InvestigatorWorkspace
          lang={lang}
          cases={cases}
          advocates={advocates}
          onOpenDossier={handleOpenDossier}
          onViewAdvocateProfile={handleViewAdvocateProfile}
        />
      )}

      {activeScreen === 'dossier' && activeDossierCase && (
        <CaseDossier
          lang={lang}
          role={role}
          caseItem={activeDossierCase}
          allCases={cases}
          advocates={advocates}
          onBack={() => setActiveScreen('investigations')}
          onOpenDossier={handleOpenDossier}
          onViewAdvocateProfile={handleViewAdvocateProfile}
          onCaseRefreshed={handleCaseRefreshed}
          onAddNote={handleAddInvestigationNote}
          onUpdateCase={handleOfficerUpdateCase}
        />
      )}

      {activeScreen === 'advocates' && (
        <AdvocateDirectory
          advocates={advocates}
          onSelectAdvocate={handleViewAdvocateProfile}
        />
      )}

      {activeScreen === 'advocate_profile' && activeAdvocate && (
        <AdvocateIntegrityProfile
          advocate={activeAdvocate}
          cases={cases}
          onBack={() => setActiveScreen('advocates')}
          onOpenDossier={handleOpenDossier}
        />
      )}

      {activeScreen === 'ai_intelligence' && (
        <AiIntelligenceHub
          cases={cases}
          advocates={advocates}
          onOpenDossier={handleOpenDossier}
          onCaseRefreshed={handleCaseRefreshed}
        />
      )}

      {activeScreen === 'analytics' && (
        <AnalyticsHub
          lang={lang}
          cases={cases}
          advocates={advocates}
          onOpenDossier={handleOpenDossier}
          onViewAdvocateProfile={handleViewAdvocateProfile}
        />
      )}

      {activeScreen === 'staff_notifications' && (
        <NotificationsView
          lang={lang}
          isStaff
          cases={cases}
          onOpenCase={(c) => handleOpenDossier(c.id)}
        />
      )}

      {activeScreen === 'audit_logs' && (
        <AuditLogsView cases={cases} onOpenDossier={handleOpenDossier} />
      )}

      {activeScreen === 'settings' && (
        <SettingsView lang={lang} onLanguageChange={setLang} />
      )}

      <FloatingAiAssistant
        isOpen={assistantOpen}
        onToggle={() => setAssistantOpen((o) => !o)}
        cases={cases}
        activeCaseId={activeDossierCase?.id || cases[0]?.id || ''}
      />
    </AppShell>
  );
}
