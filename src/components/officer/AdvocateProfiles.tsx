import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Gavel,
  Scale,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  getAdvocateIntegrityScore,
  getAdvocatePracticeArea,
  getCaseClassificationCategory,
} from '../../lib/caseHelpers';
import { Advocate, CaseRecord } from '../../types/acc';

interface AdvocateDirectoryProps {
  advocates: Advocate[];
  onSelectAdvocate: (advocateId: string) => void;
}

export function AdvocateDirectory({ advocates, onSelectAdvocate }: AdvocateDirectoryProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Advocate['pcStatus']>('all');

  const filtered = advocates.filter((adv) => {
    const matchesStatus = statusFilter === 'all' || adv.pcStatus === statusFilter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      adv.fullName.toLowerCase().includes(q) ||
      adv.firmName.toLowerCase().includes(q) ||
      (adv.lskPNumber && adv.lskPNumber.toLowerCase().includes(q)) ||
      adv.county.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#0F766E]">
              Law Society of Kenya Roll · Integrity &amp; Good Standing Registry
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A] mt-1">
              Advocate Integrity Directory
            </h1>
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, firm, P.105, county..."
              className="w-full pl-10 pr-3 py-2.5 text-sm surface-inset rounded-xl"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-3 border-t border-[#E2E8F0]">
          {(
            [
              { id: 'all', label: `All Enrolled (${advocates.length})` },
              { id: 'active', label: 'Active 2026 PC' },
              { id: 'inactive', label: 'Inactive PC' },
              { id: 'struck_off', label: 'Struck Off' },
              { id: 'unregistered_suspect', label: 'Unlicensed Risk' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-[#0B1F3A] text-white'
                  : 'surface-inset text-[#475569] hover:text-[#0B1F3A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {filtered.map((adv) => {
          const score = getAdvocateIntegrityScore(adv);
          const practiceArea = getAdvocatePracticeArea(adv);
          const scoreColor =
            score >= 80
              ? 'text-[#0F766E]'
              : score >= 55
              ? 'text-[#B45309]'
              : 'text-[#B91C1C]';

          return (
            <div
              key={adv.id}
              onClick={() => onSelectAdvocate(adv.id)}
              className="surface-card rounded-2xl p-5 space-y-4 cursor-pointer hover:border-[#0F766E]/60 transition-all"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono text-xs text-[#64748B] tabular-nums">
                    {adv.lskPNumber || 'UNREGISTERED'} · {adv.county}
                  </div>
                  <h2 className="font-display text-base font-bold text-[#0B1F3A] truncate mt-0.5">
                    {adv.fullName}
                  </h2>
                  <div className="text-xs text-[#475569] truncate">{adv.firmName}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] font-medium text-[#64748B]">Integrity</div>
                  <div className={`font-mono text-xl font-bold tabular-nums ${scoreColor}`}>
                    {score}/100
                  </div>
                </div>
              </div>

              <div className="text-xs text-[#334155] surface-inset rounded-xl p-3 space-y-1">
                <div className="font-semibold text-[#0B1F3A]">{practiceArea}</div>
                <div className="text-[#64748B] line-clamp-2">{adv.goodStandingNote}</div>
              </div>

              <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
                <div className="font-mono text-[#475569] tabular-nums">
                  Active: {adv.activeComplaints} · Resolved: {adv.resolvedComplaints}
                </div>
                <span className="inline-flex items-center gap-1 font-semibold text-[#0F766E]">
                  <span>Integrity Profile</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface AdvocateIntegrityProfileProps {
  advocate: Advocate;
  cases: CaseRecord[];
  onBack: () => void;
  onOpenDossier: (caseId: string) => void;
}

export function AdvocateIntegrityProfile({
  advocate,
  cases,
  onBack,
  onOpenDossier,
}: AdvocateIntegrityProfileProps) {
  const score = getAdvocateIntegrityScore(advocate);
  const practiceArea = getAdvocatePracticeArea(advocate);
  const linkedCases = cases.filter(
    (c) =>
      c.advocateId === advocate.id ||
      c.respondentNameRaw.toLowerCase().includes(advocate.fullName.toLowerCase())
  );

  const totalComplaints = Math.max(
    linkedCases.length,
    advocate.activeComplaints + advocate.resolvedComplaints
  );
  const resolvedCount = Math.max(
    advocate.resolvedComplaints,
    linkedCases.filter((c) => c.status === 'RESOLVED').length
  );
  const pendingCount = Math.max(
    advocate.activeComplaints,
    linkedCases.filter((c) => c.status !== 'RESOLVED' && c.status !== 'REJECTED_CLOSED').length
  );

  const scoreRingColor =
    score >= 80 ? '#0F766E' : score >= 55 ? '#C9A227' : '#B91C1C';

  // Category breakdown for linked cases
  const catCounts = new Map<string, number>();
  linkedCases.forEach((c) => {
    const cat = getCaseClassificationCategory(c);
    catCounts.set(cat, (catCounts.get(cat) ?? 0) + 1);
  });
  const catList = Array.from(catCounts.entries());

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Advocate Directory</span>
      </button>

      {/* Top Profile Header + Integrity Score Radial Gauge */}
      <div className="surface-card rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-8 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#0F766E] font-semibold">
            <span>LSK License: {advocate.lskPNumber || 'UNREGISTERED'}</span>
            <span>·</span>
            <span>Admitted {advocate.admissionYear || 'N/A'}</span>
            <span>·</span>
            <span>{advocate.county} County</span>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A]">
            {advocate.fullName}
          </h1>

          <div className="text-sm text-[#475569] space-y-1">
            <div>
              <strong className="text-[#0B1F3A]">Law Firm:</strong> {advocate.firmName}
            </div>
            <div>
              <strong className="text-[#0B1F3A]">Practice Area:</strong> {practiceArea}
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold ${
                advocate.goodStandingEligible === 'eligible'
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#0F766E]'
                  : advocate.goodStandingEligible === 'hold_inquiry'
                  ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              }`}
            >
              {advocate.goodStandingEligible === 'eligible' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : advocate.goodStandingEligible === 'hold_inquiry' ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" />
              )}
              <span>
                Good Standing:{' '}
                {advocate.goodStandingEligible === 'eligible'
                  ? 'Eligible'
                  : advocate.goodStandingEligible === 'hold_inquiry'
                  ? 'Hold — Pending Inquiry'
                  : 'Ineligible'}
              </span>
            </span>
            <span className="text-[#64748B]">{advocate.goodStandingNote}</span>
          </div>
        </div>

        {/* Integrity Score Radial Card */}
        <div className="lg:col-span-4 glass-navy text-white rounded-2xl p-6 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#C9A227] flex items-center gap-1.5">
              <Award className="w-4 h-4" />
              <span>Integrity Score</span>
            </div>
            <div className="font-mono text-3xl font-bold tabular-nums">{score} / 100</div>
            <div className="text-[11px] text-[#CBD5E1]">
              Composite of PC compliance, ADT history &amp; timely resolution
            </div>
          </div>

          <div className="relative w-24 h-24 shrink-0">
            <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="9"
              />
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke={scoreRingColor}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={`${Math.round((score / 100) * 251.3)} 251.3`}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center font-mono text-sm font-bold tabular-nums">
              {score}%
            </div>
          </div>
        </div>
      </div>

      {/* 4 Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="text-xs text-[#64748B]">Total Complaints</div>
          <div className="font-mono text-2xl font-bold text-[#0B1F3A] mt-1 tabular-nums">
            {totalComplaints}
          </div>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <div className="text-xs text-[#64748B]">Resolved Cases</div>
          <div className="font-mono text-2xl font-bold text-[#0F766E] mt-1 tabular-nums">
            {resolvedCount}
          </div>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <div className="text-xs text-[#64748B]">Pending Investigations</div>
          <div className="font-mono text-2xl font-bold text-[#B45309] mt-1 tabular-nums">
            {pendingCount}
          </div>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <div className="text-xs text-[#64748B]">ADT Disciplinary Matters</div>
          <div className="font-mono text-2xl font-bold text-[#B91C1C] mt-1 tabular-nums">
            {advocate.adtPendingCount}
          </div>
        </div>
      </div>

      {/* Disciplinary Actions & Visual Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#0B1F3A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <Gavel className="w-4 h-4 text-[#B91C1C]" />
            <span>Previous Disciplinary Actions</span>
          </h2>

          {!advocate.disciplinaryActions || advocate.disciplinaryActions.length === 0 ? (
            <div className="surface-inset rounded-xl p-4 text-xs text-[#0F766E] font-medium">
              No prior Advocates Disciplinary Tribunal (ADT) sanctions recorded against this practitioner.
            </div>
          ) : (
            <div className="space-y-3">
              {advocate.disciplinaryActions.map((act, idx) => (
                <div key={`${act.causeNo}-${idx}`} className="surface-inset rounded-xl p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between font-mono">
                    <span className="font-bold text-[#991B1B]">{act.causeNo}</span>
                    <span className="text-[#64748B]">{act.year}</span>
                  </div>
                  <div className="text-[#0B1F3A] font-medium">{act.outcome}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#0B1F3A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <Scale className="w-4 h-4 text-[#0F766E]" />
            <span>Complaint Classification Breakdown</span>
          </h2>

          {catList.length === 0 ? (
            <div className="surface-inset rounded-xl p-4 text-xs text-[#64748B]">
              No active or historical complaints linked to this file in the current docket.
            </div>
          ) : (
            <div className="space-y-3">
              {catList.map(([cat, count]) => {
                const pct = Math.round((count / Math.max(1, linkedCases.length)) * 100);
                return (
                  <div key={cat} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#0B1F3A]">{cat}</span>
                      <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                      <div className="h-full bg-[#0B1F3A] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Complaint History Table */}
      <div className="surface-card rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-3">
          Linked Complaint History
        </h2>

        {linkedCases.length === 0 ? (
          <div className="text-xs text-[#64748B] py-4">
            Clean record — zero complaints recorded in the active ACC docket.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                  <th className="py-3 px-4">File Ref</th>
                  <th className="py-3 px-4">Complainant</th>
                  <th className="py-3 px-4">AI Classification</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Filed Date</th>
                  <th className="py-3 px-4 text-right">Dossier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {linkedCases.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => onOpenDossier(c.id)}
                    className="hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono font-semibold text-[#0B1F3A]">
                      {c.fileRefNo}
                    </td>
                    <td className="py-3 px-4">{c.complainantName}</td>
                    <td className="py-3 px-4 font-medium text-[#0F766E]">
                      {getCaseClassificationCategory(c)}
                    </td>
                    <td className="py-3 px-4 font-mono">{c.status.replace(/_/g, ' ')}</td>
                    <td className="py-3 px-4 font-mono tabular-nums">{c.createdAt.slice(0, 10)}</td>
                    <td className="py-3 px-4 text-right">
                      <span className="font-semibold text-[#0F766E]">Inspect →</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
