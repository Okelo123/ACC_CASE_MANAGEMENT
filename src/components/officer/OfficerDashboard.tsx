import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  FileText,
  Scale,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import {
  getCaseClassificationCategory,
  getCasePriorityScore,
  getCaseSeverity,
} from '../../lib/caseHelpers';
import { Advocate, CaseRecord, Language, ScreenRoute } from '../../types/acc';

interface OfficerDashboardProps {
  lang: Language;
  cases: CaseRecord[];
  advocates: Advocate[];
  onNavigate: (screen: ScreenRoute) => void;
  onOpenDossier: (caseId: string) => void;
}

export function OfficerDashboard({
  cases,
  advocates,
  onNavigate,
  onOpenDossier,
}: OfficerDashboardProps) {
  const totalComplaints = cases.length;
  const pendingReview = cases.filter(
    (c) =>
      c.status === 'RECEIVED' ||
      c.status === 'UNDER_REVIEW' ||
      c.status === 'AWAITING_ADVOCATE_RESPONSE'
  ).length;
  const highRiskCases = cases.filter((c) => getCaseSeverity(c) === 'High');
  const resolvedCases = cases.filter(
    (c) => c.status === 'RESOLVED' || c.status === 'REJECTED_CLOSED'
  ).length;

  const resolutionRate =
    totalComplaints > 0 ? Math.round((resolvedCases / totalComplaints) * 100) : 0;

  // Complaints by Category
  const categoryMap = new Map<string, number>();
  cases.forEach((c) => {
    const cat = getCaseClassificationCategory(c);
    categoryMap.set(cat, (categoryMap.get(cat) ?? 0) + 1);
  });
  const categoryEntries = Array.from(categoryMap.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
  const maxCategoryCount = Math.max(1, ...categoryEntries.map((x) => x.count));

  // Monthly Trends (derived across Jul-Dec 2026 incorporating live case dates)
  const monthBuckets = [
    { key: '2026-07', label: 'Jul', base: 14 },
    { key: '2026-08', label: 'Aug', base: 18 },
    { key: '2026-09', label: 'Sep', base: 16 },
    { key: '2026-10', label: 'Oct', base: 21 },
    { key: '2026-11', label: 'Nov', base: 19 },
    { key: '2026-12', label: 'Dec', base: Math.max(12, cases.length * 2) },
  ].map((m) => {
    const liveInMonth = cases.filter((c) => c.createdAt.startsWith(m.key)).length;
    return {
      label: m.label,
      value: m.key === '2026-12' ? m.base + liveInMonth : m.base + liveInMonth,
    };
  });
  const maxMonthVal = Math.max(30, ...monthBuckets.map((m) => m.value));

  // SVG Polyline coordinates (viewBox 0 0 360 120)
  const points = monthBuckets
    .map((m, idx) => {
      const x = 24 + idx * ((360 - 48) / (monthBuckets.length - 1));
      const y = 100 - (m.value / maxMonthVal) * 76;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const areaPoints = `24,100 ${points} 336,100`;

  // Recent Activity Timeline across all cases
  const recentActivity = cases
    .flatMap((c) =>
      c.auditLogs.map((log) => ({
        ...log,
        caseId: c.id,
        fileRefNo: c.fileRefNo,
        respondentName: c.respondentNameRaw,
      }))
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 7);

  const highRiskPriorityQueue = [...highRiskCases]
    .sort((a, b) => getCasePriorityScore(b) - getCasePriorityScore(a))
    .slice(0, 3);

  const repeatWatchCount = advocates.filter((a) => a.activeComplaints >= 2).length;

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="surface-card rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-[#0F766E]">
            Accountability &amp; Justice Rebooted · Commission Command Overview
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A]">
            ACC Officer &amp; Commissioner Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-[#475569]">
            Real-time statutory intake oversight, AI risk triage, and disciplinary performance metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('investigations')}
            className="px-4 py-2.5 text-xs font-semibold text-[#0B1F3A] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            Open Investigator Workspace
          </button>
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="px-4 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            Reports &amp; Good Standing Vetting
          </button>
        </div>
      </div>

      {/* Top 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Total Complaints</span>
            <FileText className="w-4 h-4 text-[#0B1F3A]" />
          </div>
          <div className="font-mono text-3xl font-bold text-[#0B1F3A] tabular-nums">
            {totalComplaints}
          </div>
          <div className="text-xs text-[#475569]">
            Across {new Set(cases.map((c) => c.county)).size} Counties
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Pending Review</span>
            <Clock className="w-4 h-4 text-[#C9A227]" />
          </div>
          <div className="font-mono text-3xl font-bold text-[#0B1F3A] tabular-nums">
            {pendingReview}
          </div>
          <div className="text-xs text-[#92400E]">
            Awaiting Counsel review or advocate explanation
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>High Risk Cases</span>
            <ShieldAlert className="w-4 h-4 text-[#B91C1C]" />
          </div>
          <div className="font-mono text-3xl font-bold text-[#B91C1C] tabular-nums">
            {highRiskCases.length}
          </div>
          <div className="text-xs text-[#991B1B]">
            {repeatWatchCount} advocates with repeat complaints
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Resolved Cases</span>
            <CheckCircle2 className="w-4 h-4 text-[#0F766E]" />
          </div>
          <div className="font-mono text-3xl font-bold text-[#0F766E] tabular-nums">
            {resolvedCases}
          </div>
          <div className="text-xs text-[#0F766E] font-medium tabular-nums">
            {resolutionRate}% closure / IHADR settlement rate
          </div>
        </div>
      </div>

      {/* AI Integrity Monitor Section */}
      <section className="glass-navy text-white rounded-2xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#C9A227]">
              <Bot className="w-4 h-4 shrink-0" />
              <span>AI Integrity Monitor · Cap 16 Risk Engine</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              AI detected {highRiskCases.length} high-priority complaints requiring immediate Commission attention.
            </h2>
            <p className="text-xs text-[#CBD5E1]">
              Prioritized by client-fund exposure, struck-off or unlicensed practice indicators, and repeat-offender roll patterns.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ai_intelligence')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#C9A227] hover:bg-[#B48E1E] text-[#0B1F3A] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <span>Open AI Intelligence Hub</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
          {highRiskPriorityQueue.map((c) => (
            <div
              key={c.id}
              onClick={() => onOpenDossier(c.id)}
              className="bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl p-4 cursor-pointer transition-colors space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#C9A227] font-semibold">{c.fileRefNo}</span>
                <span className="text-white tabular-nums">
                  Priority {getCasePriorityScore(c)}/100
                </span>
              </div>
              <div className="text-sm font-semibold text-white truncate">
                {c.respondentNameRaw}
              </div>
              <div className="text-xs text-[#CBD5E1] line-clamp-2">
                {getCaseClassificationCategory(c)} — {c.aiAssessment.summaryEn}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Case Distribution Charts (Category, Monthly Trends, Resolution Rate) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Complaints by Category */}
        <div className="lg:col-span-5 surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-base font-bold text-[#0B1F3A] flex items-center gap-2">
              <Scale className="w-4 h-4 text-[#0F766E]" />
              <span>Complaints by Category</span>
            </h2>
            <span className="text-xs font-mono text-[#64748B] tabular-nums">
              {totalComplaints} files
            </span>
          </div>

          <div className="space-y-3.5">
            {categoryEntries.map((item) => {
              const pct = Math.round((item.count / maxCategoryCount) * 100);
              return (
                <div key={item.label} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#0B1F3A] truncate">{item.label}</span>
                    <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums shrink-0">
                      {item.count}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0F766E] rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Monthly Trends */}
        <div className="lg:col-span-4 surface-card rounded-2xl p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-base font-bold text-[#0B1F3A] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#C9A227]" />
              <span>Monthly Intake Trends</span>
            </h2>
            <span className="text-xs font-mono text-[#0F766E]">H2 2026</span>
          </div>

          <div className="w-full">
            <svg viewBox="0 0 360 130" className="w-full h-36 overflow-visible">
              <defs>
                <linearGradient id="accTrendGrad" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#0F766E" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#0F766E" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <line x1="24" y1="24" x2="336" y2="24" stroke="#E2E8F0" strokeDasharray="3 3" />
              <line x1="24" y1="62" x2="336" y2="62" stroke="#E2E8F0" strokeDasharray="3 3" />
              <line x1="24" y1="100" x2="336" y2="100" stroke="#CBD5E1" />
              <polygon points={areaPoints} fill="url(#accTrendGrad)" />
              <polyline
                fill="none"
                stroke="#0F766E"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={points}
              />
              {monthBuckets.map((m, idx) => {
                const x = 24 + idx * ((360 - 48) / (monthBuckets.length - 1));
                const y = 100 - (m.value / maxMonthVal) * 76;
                return (
                  <g key={m.label}>
                    <circle cx={x} cy={y} r="4" fill="#0B1F3A" stroke="#FFFFFF" strokeWidth="1.5" />
                    <text
                      x={x}
                      y="118"
                      textAnchor="middle"
                      className="fill-[#64748B] text-[10px] font-mono"
                    >
                      {m.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="text-xs text-[#64748B] flex items-center justify-between pt-2 border-t border-[#E2E8F0]">
            <span>Peak Intake Month: Dec 2026</span>
            <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">
              {monthBuckets[monthBuckets.length - 1].value} filings
            </span>
          </div>
        </div>

        {/* Resolution Rate */}
        <div className="lg:col-span-3 surface-card rounded-2xl p-6 flex flex-col justify-between space-y-4">
          <div className="border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-base font-bold text-[#0B1F3A]">Resolution Rate</h2>
            <p className="text-xs text-[#64748B]">IHADR settlements &amp; statutory closures</p>
          </div>

          <div className="flex flex-col items-center justify-center py-2">
            <div className="relative w-32 h-32">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                <circle cx="60" cy="60" r="48" fill="none" stroke="#E2E8F0" strokeWidth="10" />
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="#0F766E"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${Math.round((resolutionRate / 100) * 301.6)} 301.6`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">
                  {resolutionRate}%
                </span>
                <span className="text-[11px] text-[#64748B]">Resolved</span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 text-xs pt-2 border-t border-[#E2E8F0]">
            <div className="flex items-center justify-between">
              <span className="text-[#475569]">IHADR Mediation</span>
              <span className="font-mono font-semibold text-[#0F766E] tabular-nums">
                {
                  cases.filter(
                    (c) => c.status === 'IHADR_MEDIATION' || c.status === 'RESOLVED'
                  ).length
                }
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#475569]">ADT Prosecution</span>
              <span className="font-mono font-semibold text-[#B91C1C] tabular-nums">
                {
                  cases.filter(
                    (c) =>
                      c.status === 'PROSECUTION_ADT' ||
                      c.status === 'ADT_HEARING_AND_COMPLIANCE'
                  ).length
                }
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Activity Timeline */}
      <section className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
          <h2 className="font-display text-lg font-bold text-[#0B1F3A] flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0F766E]" />
            <span>Recent Commission Activity Timeline</span>
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('audit_logs')}
            className="text-xs font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
          >
            View Full Audit Trail →
          </button>
        </div>

        <div className="divide-y divide-[#E2E8F0]">
          {recentActivity.map((item) => (
            <div
              key={item.id}
              onClick={() => onOpenDossier(item.caseId)}
              className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-[#F8FAFC] px-2 -mx-2 rounded-lg transition-colors text-xs"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 font-mono">
                  <span className="font-semibold text-[#0B1F3A]">{item.fileRefNo}</span>
                  <span className="text-[#94A3B8]">·</span>
                  <span className="text-[#0F766E] font-medium">{item.actorName}</span>
                  <span className="text-[#94A3B8]">·</span>
                  <span className="text-[#64748B] tabular-nums">
                    {item.createdAt.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
                <div className="text-sm font-medium text-[#0B1F3A] truncate">{item.action}</div>
                <div className="text-[#64748B]">Respondent: {item.respondentName}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono text-[11px] text-[#475569]">
                {item.previousState ? (
                  <span>
                    {item.previousState} → <strong className="text-[#0B1F3A]">{item.newState}</strong>
                  </span>
                ) : (
                  <strong className="text-[#0F766E]">{item.newState}</strong>
                )}
                <AlertOctagon className="w-3.5 h-3.5 text-[#CBD5E1] hidden" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
