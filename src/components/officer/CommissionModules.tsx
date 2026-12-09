import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import {
  getAdvocateIntegrityScore,
  getCaseClassificationCategory,
  getCasePriorityScore,
  getCaseSeverity,
  getRoleLabel,
  getSimilarCasesForRecord,
} from '../../lib/caseHelpers';
import { useAdvocatesQuery } from '../../services/advocates.service';
import {
  useSecurityAuditLogsQuery,
  useSecurityStatusQuery,
} from '../../services/auth.service';
import {
  useCasesQuery,
  useRunGeminiAnalysisMutation,
} from '../../services/cases.service';
import {
  CaseRecord,
  Language,
  SecurityAuditEventType,
  UserProfile,
  UserRole,
} from '../../types/acc';

interface AiIntelligenceHubProps {
  onOpenDossier: (caseId: string) => void;
}

export function AiIntelligenceHub({ onOpenDossier }: AiIntelligenceHubProps) {
  const { data: casesRaw = [], isLoading } = useCasesQuery(true);
  const { data: advocates = [] } = useAdvocatesQuery();
  const analysisMutation = useRunGeminiAnalysisMutation();

  const cases = casesRaw as CaseRecord[];
  const [selectedCaseId, setSelectedCaseId] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const highPriority = [...cases].sort(
    (a, b) => getCasePriorityScore(b) - getCasePriorityScore(a)
  );
  const activeCase = cases.find((c) => c.id === selectedCaseId) ?? highPriority[0];
  const similarCases = activeCase ? getSimilarCasesForRecord(activeCase, cases) : [];
  const flaggedAdvocates = advocates
    .filter((a) => getAdvocateIntegrityScore(a) < 70 || a.activeComplaints >= 2)
    .sort((a, b) => getAdvocateIntegrityScore(a) - getAdvocateIntegrityScore(b));

  const handleRunAnalysis = async (caseId: string) => {
    setFeedback(null);
    try {
      const res = await analysisMutation.mutateAsync(caseId);
      setFeedback({
        type: 'ok',
        msg: `Gemini statutory classification updated for ${
          res.caseRecord?.fileRefNo || 'selected file'
        }.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Unable to reach AI triage endpoint.',
      });
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="glass-navy text-white rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#C9A227]">
            <Bot className="w-4 h-4" />
            <span>AI Legal Intelligence Center · Cap 16 &amp; SOPPEC Analytics</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">
            Automated Classification, Severity &amp; Precedent Matching
          </h1>
          <p className="text-xs sm:text-sm text-[#CBD5E1]">
            Advisory pre-screening engine identifying high-risk client fund exposure, repeat practitioners, and matched precedents.
          </p>
        </div>

        {activeCase && (
          <button
            type="button"
            disabled={analysisMutation.isPending}
            onClick={() => handleRunAnalysis(activeCase.id)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#C9A227] hover:bg-[#B48E1E] text-[#0B1F3A] rounded-xl whitespace-nowrap shrink-0 min-h-[42px] disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${analysisMutation.isPending ? 'animate-spin' : ''}`} />
            <span>
              {analysisMutation.isPending
                ? 'Analyzing...'
                : `Re-Analyze ${activeCase.fileRefNo}`}
            </span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'err'
              ? 'bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]'
              : 'bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E]'
          }`}
        >
          {feedback.type === 'err' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {isLoading && cases.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center text-sm text-[#64748B]">
          Loading AI triage intelligence queue...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Priority Ranked AI Queue */}
          <div className="lg:col-span-5 surface-card rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-3">
              Priority-Scored Complaint Queue
            </h2>
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
              {highPriority.map((c) => {
                const sev = getCaseSeverity(c);
                const score = getCasePriorityScore(c);
                const isSelected = activeCase?.id === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedCaseId(c.id)}
                    className={`rounded-xl p-4 cursor-pointer border transition-colors space-y-1.5 ${
                      isSelected
                        ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                        : 'surface-inset text-[#0B1F3A] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span
                        className={
                          isSelected ? 'text-[#C9A227] font-bold' : 'font-bold text-[#0F766E]'
                        }
                      >
                        {c.fileRefNo}
                      </span>
                      <span className="tabular-nums">
                        Priority {score}/100 · {sev}
                      </span>
                    </div>
                    <div className="text-sm font-semibold truncate">{c.respondentNameRaw}</div>
                    <div className={`text-xs ${isSelected ? 'text-[#CBD5E1]' : 'text-[#475569]'}`}>
                      {getCaseClassificationCategory(c)} · Confidence{' '}
                      {Math.round(c.aiAssessment.confidence * 100)}%
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Case AI Classification & Similar Precedents */}
          <div className="lg:col-span-7 space-y-6">
            {activeCase && (
              <div className="surface-card rounded-2xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                  <div>
                    <div className="text-xs font-mono text-[#0F766E] font-semibold">
                      AI CLASSIFICATION BREAKDOWN · {activeCase.fileRefNo}
                    </div>
                    <h2 className="font-display text-xl font-bold text-[#0B1F3A] mt-0.5">
                      {activeCase.complainantName} vs. {activeCase.respondentNameRaw}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenDossier(activeCase.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-lg whitespace-nowrap shrink-0"
                  >
                    <span>Open Full 3-Panel Workspace</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="surface-inset rounded-xl p-3">
                    <div className="text-[#64748B]">Category</div>
                    <div className="font-semibold text-[#0B1F3A] mt-1">
                      {getCaseClassificationCategory(activeCase)}
                    </div>
                  </div>
                  <div className="surface-inset rounded-xl p-3">
                    <div className="text-[#64748B]">Severity</div>
                    <div className="font-semibold text-[#B91C1C] mt-1">
                      {getCaseSeverity(activeCase)} Risk
                    </div>
                  </div>
                  <div className="surface-inset rounded-xl p-3">
                    <div className="text-[#64748B]">Confidence</div>
                    <div className="font-mono font-bold text-[#0F766E] mt-1 tabular-nums">
                      {Math.round(activeCase.aiAssessment.confidence * 100)}%
                    </div>
                  </div>
                  <div className="surface-inset rounded-xl p-3">
                    <div className="text-[#64748B]">Priority Score</div>
                    <div className="font-mono font-bold text-[#0B1F3A] mt-1 tabular-nums">
                      {getCasePriorityScore(activeCase)} / 100
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#0B1F3A]">AI Case Summary</div>
                  <p className="text-sm text-[#334155] leading-relaxed surface-inset rounded-xl p-4">
                    {activeCase.aiAssessment.summaryEn}
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-[#0B1F3A]">
                    Similar Previous Cases (Precedent Intelligence)
                  </div>
                  <div className="space-y-2">
                    {similarCases.map((sim) => (
                      <div
                        key={sim.fileRefNo}
                        className="surface-inset rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-mono font-semibold text-[#0B1F3A]">
                            {sim.fileRefNo}
                          </div>
                          <div className="text-[#475569] mt-0.5">{sim.issue}</div>
                        </div>
                        <div className="font-semibold text-[#0F766E] shrink-0">{sim.outcome}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Repeat-Offender Integrity Radar */}
            <div className="surface-card rounded-2xl p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-[#0B1F3A]">
                Low-Integrity &amp; Repeat Practitioner Watchlist
              </h3>
              <div className="divide-y divide-[#E2E8F0] text-xs">
                {flaggedAdvocates.map((adv) => (
                  <div key={adv.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-[#0B1F3A]">{adv.fullName}</div>
                      <div className="text-[#64748B]">
                        {adv.lskPNumber || 'UNREGISTERED'} · Active Inquiries:{' '}
                        {adv.activeComplaints}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-[#B91C1C] tabular-nums">
                      Trust {getAdvocateIntegrityScore(adv)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface AuditLogsViewProps {
  onOpenDossier: (caseId: string) => void;
}

const ALL_USER_ROLES: UserRole[] = [
  'citizen',
  'advocate',
  'investigator',
  'acc_officer',
  'mediator',
  'adt_prosecutor',
  'commissioner',
  'admin',
];

export function AuditLogsView({ onOpenDossier }: AuditLogsViewProps) {
  const { data: casesRaw = [], isLoading } = useCasesQuery(true);
  const cases = casesRaw as CaseRecord[];

  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');

  const allEntries = cases
    .flatMap((c) =>
      c.auditLogs.map((log) => ({
        ...log,
        caseId: c.id,
        fileRefNo: c.fileRefNo,
        respondentName: c.respondentNameRaw,
      }))
    )
    .filter((entry) => {
      const matchesRole = roleFilter === 'all' || entry.actorRole === roleFilter;
      const q = query.trim().toLowerCase();
      const matchesQuery =
        !q ||
        entry.actorName.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.fileRefNo.toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#0F766E] flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              <span>Fair Administrative Action Act Compliance · Immutable Audit Trail</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A] mt-1">
              Global Commission Audit Logs
            </h1>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-2.5" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by User, Action, Ref..."
                className="w-full pl-9 pr-3 py-2 text-xs surface-inset rounded-xl"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
              className="px-3 py-2 text-xs surface-inset rounded-xl"
            >
              <option value="all">All Actor Roles</option>
              {ALL_USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {getRoleLabel(r)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                <th className="py-3.5 px-4">Timestamp</th>
                <th className="py-3.5 px-4">User &amp; Role</th>
                <th className="py-3.5 px-4">Case Ref</th>
                <th className="py-3.5 px-4">Action</th>
                <th className="py-3.5 px-4">Previous Value → New Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {isLoading && allEntries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#64748B]">
                    Loading Commission audit entries...
                  </td>
                </tr>
              ) : (
                allEntries.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() => onOpenDossier(log.caseId)}
                    className="hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <td className="py-3.5 px-4 font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                      {log.createdAt.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#0B1F3A]">{log.actorName}</div>
                      <div className="font-mono text-[11px] text-[#64748B]">
                        {getRoleLabel(log.actorRole)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono font-semibold text-[#0F766E] whitespace-nowrap">
                      {log.fileRefNo}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#0B1F3A]">{log.action}</div>
                      {log.overrideReason && (
                        <div className="text-[#92400E] mt-0.5 italic">
                          Reason: &ldquo;{log.overrideReason}&rdquo;
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono whitespace-nowrap">
                      {log.previousState ? (
                        <span>
                          <span className="text-[#64748B]">{log.previousState}</span>
                          <span className="mx-1.5 text-[#0F766E]">→</span>
                          <strong className="text-[#0B1F3A]">{log.newState}</strong>
                        </span>
                      ) : (
                        <strong className="text-[#0F766E]">NEW → {log.newState}</strong>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface SecurityCenterViewProps {
  currentUser: UserProfile;
}

const RBAC_MATRIX: { role: UserRole; scope: string; privilege: string }[] = [
  {
    role: 'citizen',
    scope: 'Public & Personal Complaints',
    privilege: 'Submit complaints, track sanitized views, upload missing documents',
  },
  {
    role: 'advocate',
    scope: 'Advocate Verification & Onboarding',
    privilege: 'Submit Practicing Certificates, view LSK verification status',
  },
  {
    role: 'investigator',
    scope: 'Review & Investigation Division',
    privilege: 'Inspect unmasked dossiers, add notes, request evidence, approve/escalate',
  },
  {
    role: 'acc_officer',
    scope: 'Registry Intake & Allocation',
    privilege: 'Screen intake, verify advocate onboarding, issue Section 53 notices',
  },
  {
    role: 'mediator',
    scope: 'IHADR Division',
    privilege: 'Conduct amicable dispute mediation and record settlements',
  },
  {
    role: 'adt_prosecutor',
    scope: 'Advocates Disciplinary Tribunal',
    privilege: 'Draft Affidavits of Charge, track ADT Cause Numbers & compliance',
  },
  {
    role: 'commissioner',
    scope: 'Executive Commission Oversight',
    privilege: 'Full analytics, good standing vetting, override track oversight',
  },
  {
    role: 'admin',
    scope: 'System & RBAC Governance',
    privilege: 'Provision staff accounts, manage security policies & full audit access',
  },
];

const SECURITY_EVENT_TYPES: { id: 'ALL' | SecurityAuditEventType; label: string }[] = [
  { id: 'ALL', label: 'All Security Events' },
  { id: 'LOGIN_SUCCESS', label: 'Successful Logins' },
  { id: 'LOGIN_FAILED', label: 'Failed Logins' },
  { id: 'ACCOUNT_LOCKED', label: 'Account Lockouts' },
  { id: 'SUSPICIOUS_ACTIVITY', label: 'Suspicious Activity' },
  { id: 'PASSWORD_CHANGED', label: 'Password Changes' },
  { id: 'ROLE_CHANGED', label: 'Role Changes' },
  { id: 'PERMISSION_CHANGED', label: 'Permission Changes' },
  { id: 'SENSITIVE_DATA_ACCESS', label: 'Sensitive Data Access' },
];

export function SecurityCenterView({ currentUser }: SecurityCenterViewProps) {
  const canInspectSecurityTelemetry =
    currentUser.role === 'admin' || currentUser.role === 'commissioner';
  const [eventTypeFilter, setEventTypeFilter] = useState<'ALL' | SecurityAuditEventType>('ALL');
  const [auditSearch, setAuditSearch] = useState('');

  const { data: secStatus } = useSecurityStatusQuery(canInspectSecurityTelemetry);
  const { data: secLogs = [], refetch: refetchLogs } = useSecurityAuditLogsQuery(
    canInspectSecurityTelemetry,
    {
      eventType: eventTypeFilter,
      search: auditSearch,
    }
  );

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="glass-navy text-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#C9A227]">
            <ShieldCheck className="w-4 h-4" />
            <span>Zero-Trust RBAC · DPA 2019 · Rate Limiting &amp; Cache Governance</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">
            Platform Security &amp; Access Governance
          </h1>
          <p className="text-xs sm:text-sm text-[#CBD5E1]">
            Authenticated Session: {currentUser.fullName} ({getRoleLabel(currentUser.role)})
          </p>
        </div>

        <div className="bg-white/10 border border-white/15 rounded-xl px-4 py-3 text-xs font-mono shrink-0">
          <div className="text-[#CBD5E1]">Credential Mode</div>
          <div className="text-[#5EEAD4] font-bold mt-0.5">In-Memory Bearer + Scrypt</div>
        </div>
      </div>

      {/* Core Crypto & DPA Controls */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="surface-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-[#0B1F3A]">
            <KeyRound className="w-4 h-4 text-[#0F766E]" />
            <span>Tiered Auth Rate Limiting &amp; Lockout</span>
          </div>
          <p className="text-[#475569] leading-relaxed">
            IP + Account tracking enforces 10/15m (Citizen), 5/15m (Advocate), and 3/15m (Staff) sign-in caps with automatic 15-minute lockout and spray detection.
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-[#0B1F3A]">
            <Lock className="w-4 h-4 text-[#C9A227]" />
            <span>DPA 2019 No-Cache Sensitive Boundaries</span>
          </div>
          <p className="text-[#475569] leading-relaxed">
            Complaint details, evidence files, investigation notes, and citizen PII strictly enforce Cache-Control: no-store and are excluded from TTL caches.
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-[#0B1F3A]">
            <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
            <span>Enforced HTTP Security Headers</span>
          </div>
          <p className="text-[#475569] leading-relaxed">
            Every response attaches Content-Security-Policy, Strict-Transport-Security, X-Frame-Options, and X-Content-Type-Options: nosniff.
          </p>
        </div>
      </div>

      {/* Live Security Telemetry (Admin & Commissioner) */}
      {canInspectSecurityTelemetry && secStatus && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 surface-card rounded-2xl p-6 space-y-4 text-xs">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-3">
              Live Rate Limit &amp; Cache Telemetry
            </h2>

            <div className="grid grid-cols-3 gap-3">
              <div className="surface-inset rounded-xl p-3">
                <div className="text-[#64748B]">Citizen Auth Cap</div>
                <div className="font-mono font-bold text-[#0B1F3A] mt-1 tabular-nums">
                  {secStatus.rateLimits.citizen.maxAttempts} / {secStatus.rateLimits.citizen.windowMinutes}m
                </div>
              </div>
              <div className="surface-inset rounded-xl p-3">
                <div className="text-[#64748B]">Advocate Auth Cap</div>
                <div className="font-mono font-bold text-[#0F766E] mt-1 tabular-nums">
                  {secStatus.rateLimits.advocate.maxAttempts} / {secStatus.rateLimits.advocate.windowMinutes}m
                </div>
              </div>
              <div className="surface-inset rounded-xl p-3">
                <div className="text-[#64748B]">Staff Auth Cap</div>
                <div className="font-mono font-bold text-[#B91C1C] mt-1 tabular-nums">
                  {secStatus.rateLimits.staff.maxAttempts} / {secStatus.rateLimits.staff.windowMinutes}m
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="surface-inset rounded-xl p-3">
                <div className="text-[#64748B]">Cache Hits</div>
                <div className="font-mono font-bold text-[#0F766E] mt-1 tabular-nums">
                  {secStatus.cache.hits}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-3">
                <div className="text-[#64748B]">Cache Misses</div>
                <div className="font-mono font-bold text-[#0B1F3A] mt-1 tabular-nums">
                  {secStatus.cache.misses}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-3">
                <div className="text-[#64748B]">Locked Buckets</div>
                <div className="font-mono font-bold text-[#B91C1C] mt-1 tabular-nums">
                  {secStatus.rateLimits.currentlyLockedCount}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-3">
                <div className="text-[#64748B]">Suspicious Alerts</div>
                <div className="font-mono font-bold text-[#B45309] mt-1 tabular-nums">
                  {secStatus.auditSummary.suspiciousEvents24h}
                </div>
              </div>
            </div>

            <div className="surface-inset rounded-xl p-4 space-y-1.5">
              <div className="font-semibold text-[#0B1F3A]">
                TTL Policies ({secStatus.cache.backend})
              </div>
              <div className="text-[#475569]">
                Advocate Verify: {secStatus.cache.ttlPolicies.publicAdvocateVerifyMinutes}m · Analytics:{' '}
                {secStatus.cache.ttlPolicies.executiveAnalyticsMinutes}m · Session Verify:{' '}
                {secStatus.cache.ttlPolicies.userSessionVerifyMinutes}m
              </div>
              <div className="font-semibold text-[#B91C1C] pt-1">Strictly Never Cached:</div>
              <div className="text-[#475569]">
                {secStatus.cache.strictlyExcluded.join(' · ')}
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 surface-card rounded-2xl p-6 space-y-4 text-xs">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-3">
              Enforced HTTP Security Headers &amp; 24h Audit Totals
            </h2>
            <div className="space-y-2">
              <div className="surface-inset rounded-xl p-3">
                <div className="font-semibold text-[#0B1F3A]">Strict-Transport-Security</div>
                <div className="font-mono text-[11px] text-[#0F766E] mt-0.5 break-all">
                  {secStatus.headersEnforced.strictTransportSecurity}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-3 flex items-center justify-between gap-2">
                <span className="font-semibold text-[#0B1F3A]">X-Frame-Options / Content-Type</span>
                <span className="font-mono text-[#0F766E]">
                  {secStatus.headersEnforced.xFrameOptions} · {secStatus.headersEnforced.xContentTypeOptions}
                </span>
              </div>
              <div className="surface-inset rounded-xl p-3">
                <div className="font-semibold text-[#0B1F3A]">Content-Security-Policy</div>
                <div className="font-mono text-[11px] text-[#475569] mt-0.5 break-all line-clamp-3">
                  {secStatus.headersEnforced.contentSecurityPolicy}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="surface-inset rounded-xl p-3">
                <div className="text-[#64748B]">Failed Logins (24h)</div>
                <div className="font-mono font-bold text-[#B45309] mt-1 tabular-nums">
                  {secStatus.auditSummary.failedLogins24h}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-3">
                <div className="text-[#64748B]">Role Changes (24h)</div>
                <div className="font-mono font-bold text-[#0B1F3A] mt-1 tabular-nums">
                  {secStatus.auditSummary.roleOrPermissionChanges24h}
                </div>
              </div>
              <div className="surface-inset rounded-xl p-3">
                <div className="text-[#64748B]">Sensitive Access (24h)</div>
                <div className="font-mono font-bold text-[#0F766E] mt-1 tabular-nums">
                  {secStatus.auditSummary.sensitiveAccesses24h}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Searchable Security Audit Trail (Admin & Commissioner) */}
      {canInspectSecurityTelemetry && (
        <div className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                Security Event &amp; Access Audit Trail
              </h2>
              <p className="text-xs text-[#64748B]">
                Successful logins, failed logins, lockouts, password changes, role/permission updates, and sensitive data access.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search email, IP, resource..."
                className="px-3 py-2 text-xs surface-inset rounded-xl w-48"
              />
              <select
                value={eventTypeFilter}
                onChange={(e) =>
                  setEventTypeFilter(e.target.value as 'ALL' | SecurityAuditEventType)
                }
                className="px-3 py-2 text-xs surface-inset rounded-xl"
              >
                {SECURITY_EVENT_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => refetchLogs()}
                className="p-2 surface-inset rounded-xl hover:bg-white text-[#0B1F3A]"
                title="Refresh security audit events"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Event Type</th>
                  <th className="py-2.5 px-3">Actor &amp; IP</th>
                  <th className="py-2.5 px-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {secLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[#64748B]">
                      No matching security audit events recorded yet.
                    </td>
                  </tr>
                ) : (
                  secLogs.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 px-3 font-mono text-[#64748B] whitespace-nowrap tabular-nums">
                        {ev.createdAt.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-mono font-bold whitespace-nowrap ${
                          ev.severity === 'critical'
                            ? 'text-[#B91C1C]'
                            : ev.severity === 'warning'
                            ? 'text-[#B45309]'
                            : 'text-[#0F766E]'
                        }`}
                      >
                        {ev.eventType}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#0B1F3A]">
                          {ev.actorEmail || ev.actorName || 'Anonymous'}
                        </div>
                        <div className="font-mono text-[11px] text-[#64748B]">
                          IP: {ev.ipAddress} · {ev.actorRole || 'anonymous'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[#334155]">{ev.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="surface-card rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-3">
          8-Role Server-Enforced Permission Matrix
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Jurisdictional Scope</th>
                <th className="py-3 px-4">Enforced Capabilities</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {RBAC_MATRIX.map((row) => (
                <tr key={row.role} className={row.role === currentUser.role ? 'bg-[#F0FDFA]' : ''}>
                  <td className="py-3 px-4 font-semibold text-[#0B1F3A]">
                    {getRoleLabel(row.role)}
                    {row.role === currentUser.role && (
                      <span className="ml-2 font-mono text-[10px] text-[#0F766E]">(Active)</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-[#334155]">{row.scope}</td>
                  <td className="py-3 px-4 text-[#475569]">{row.privilege}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface SettingsViewProps {
  lang: Language;
  onLanguageChange: (lang: Language) => void;
}

export function SettingsView({ lang, onLanguageChange }: SettingsViewProps) {
  const [defaultSlaDays, setDefaultSlaDays] = useState('14');
  const [maskPiiByDefault, setMaskPiiByDefault] = useState(true);
  const [savedNotice, setSavedNotice] = useState(false);

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="border-b border-[#E2E8F0] pb-4">
          <div className="text-xs font-semibold text-[#0F766E] flex items-center gap-1.5">
            <Settings className="w-3.5 h-3.5" />
            <span>Statutory Registry Governance</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A] mt-1">
            Platform Settings &amp; Compliance Policy
          </h1>
        </div>

        <div className="space-y-4 text-xs">
          <div className="surface-inset rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-[#0B1F3A]">Default Advocate Explanation SLA</div>
              <div className="text-[#64748B] mt-0.5">
                Standard response window inserted on Section 53 Notices to Respondent Advocates
              </div>
            </div>
            <select
              value={defaultSlaDays}
              onChange={(e) => setDefaultSlaDays(e.target.value)}
              className="px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg font-mono"
            >
              <option value="14">14 Calendar Days</option>
              <option value="21">21 Calendar Days</option>
              <option value="30">30 Calendar Days</option>
            </select>
          </div>

          <div className="surface-inset rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#0F766E]" />
                <span>Kenya Data Protection Act (2019) PII Masking</span>
              </div>
              <div className="text-[#64748B] mt-0.5">
                Redact National IDs, mobile numbers, and bank accounts before AI triage analysis
              </div>
            </div>
            <input
              type="checkbox"
              checked={maskPiiByDefault}
              onChange={(e) => setMaskPiiByDefault(e.target.checked)}
              className="h-4 w-4 text-[#0F766E]"
            />
          </div>

          <div className="surface-inset rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-[#0B1F3A]">Primary Registry Interface Language</div>
              <div className="text-[#64748B] mt-0.5">Switch between English and Kiswahili Help Form labels</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                className={`px-3 py-1.5 rounded-lg font-semibold ${
                  lang === 'en' ? 'bg-[#0B1F3A] text-white' : 'bg-white border border-[#CBD5E1]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('sw')}
                className={`px-3 py-1.5 rounded-lg font-semibold ${
                  lang === 'sw' ? 'bg-[#0B1F3A] text-white' : 'bg-white border border-[#CBD5E1]'
                }`}
              >
                Kiswahili
              </button>
            </div>
          </div>

          <div className="surface-inset rounded-xl p-4 flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E]" />
                <span>LSK Roll Verification &amp; Gemini AI Triage Engine</span>
              </div>
              <div className="text-[#64748B] mt-0.5">
                Live server-side Gemini statutory triage, voice transcription, and LSK verification active
              </div>
            </div>
            <span className="font-mono font-semibold text-[#0F766E]">Active</span>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          {savedNotice ? (
            <span className="text-xs font-semibold text-[#0F766E]">
              Registry preferences updated for current session.
            </span>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={() => {
              setSavedNotice(true);
              window.setTimeout(() => setSavedNotice(false), 3000);
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-lg"
          >
            Save Registry Preferences
          </button>
        </div>
      </div>
    </div>
  );
}
