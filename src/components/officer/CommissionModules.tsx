import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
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
  getSimilarCasesForRecord,
} from '../../lib/caseHelpers';
import { Advocate, CaseRecord, DemoRole, Language } from '../../types/acc';

interface AiIntelligenceHubProps {
  cases: CaseRecord[];
  advocates: Advocate[];
  onOpenDossier: (caseId: string) => void;
  onCaseRefreshed: (updated: CaseRecord) => void;
}

export function AiIntelligenceHub({
  cases,
  advocates,
  onOpenDossier,
  onCaseRefreshed,
}: AiIntelligenceHubProps) {
  const [selectedCaseId, setSelectedCaseId] = useState<string>(cases[0]?.id ?? '');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const activeCase = cases.find((c) => c.id === selectedCaseId) ?? cases[0];
  const highPriority = [...cases].sort(
    (a, b) => getCasePriorityScore(b) - getCasePriorityScore(a)
  );
  const similarCases = activeCase ? getSimilarCasesForRecord(activeCase, cases) : [];
  const flaggedAdvocates = advocates
    .filter((a) => getAdvocateIntegrityScore(a) < 70 || a.activeComplaints >= 2)
    .sort((a, b) => getAdvocateIntegrityScore(a) - getAdvocateIntegrityScore(b));

  const handleRunAnalysis = async (caseId: string) => {
    setIsAnalyzing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/triage/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caseId }),
      });
      const data = (await res.json()) as { caseRecord?: CaseRecord; error?: string };
      if (!res.ok || !data.caseRecord) {
        setFeedback({ type: 'err', msg: data.error || 'AI analysis failed.' });
        return;
      }
      onCaseRefreshed(data.caseRecord);
      setFeedback({
        type: 'ok',
        msg: `Gemini statutory classification updated for ${data.caseRecord.fileRefNo}.`,
      });
    } catch {
      setFeedback({ type: 'err', msg: 'Unable to reach server AI analysis endpoint.' });
    } finally {
      setIsAnalyzing(false);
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
            disabled={isAnalyzing}
            onClick={() => handleRunAnalysis(activeCase.id)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#C9A227] hover:bg-[#B48E1E] text-[#0B1F3A] rounded-xl whitespace-nowrap shrink-0 min-h-[42px] disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${isAnalyzing ? 'animate-spin' : ''}`} />
            <span>{isAnalyzing ? 'Analyzing...' : `Re-Analyze ${activeCase.fileRefNo}`}</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'err'
              ? 'bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]'
              : 'bg-[#F0FDF4] border border-[#BBF7D0] text-[#0F766E]'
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
                    <span className={isSelected ? 'text-[#C9A227] font-bold' : 'font-bold text-[#0F766E]'}>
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
                        <div className="font-mono font-semibold text-[#0B1F3A]">{sim.fileRefNo}</div>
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
                      {adv.lskPNumber || 'UNREGISTERED'} · Active Inquiries: {adv.activeComplaints}
                    </div>
                  </div>
                  <span className="font-mono font-bold text-[#B91C1C] tabular-nums">
                    Integrity {getAdvocateIntegrityScore(adv)}/100
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface AuditLogsViewProps {
  cases: CaseRecord[];
  onOpenDossier: (caseId: string) => void;
}

export function AuditLogsView({ cases, onOpenDossier }: AuditLogsViewProps) {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | DemoRole>('all');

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
              onChange={(e) => setRoleFilter(e.target.value as 'all' | DemoRole)}
              className="px-3 py-2 text-xs surface-inset rounded-xl"
            >
              <option value="all">All Actor Roles</option>
              <option value="complainant">Complainant / Citizen</option>
              <option value="state_counsel">State Counsel</option>
              <option value="ihadr_mediator">IHADR Mediator</option>
              <option value="prosecutor">ADT Prosecutor</option>
              <option value="admin">Commission Admin</option>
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
              {allEntries.map((log) => (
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
                    <div className="font-mono text-[11px] text-[#64748B]">{log.actorRole}</div>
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
                <span>LSK Roll Verification &amp; AI Triage Engine</span>
              </div>
              <div className="text-[#64748B] mt-0.5">
                Server-side Cap 16 statutory triage and LSK admission lookup active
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
              setTimeout(() => setSavedNotice(false), 3000);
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
