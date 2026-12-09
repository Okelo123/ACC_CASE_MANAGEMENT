import { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { getAdvocateIntegrityScore } from '../../lib/caseHelpers';
import { useAdvocatesQuery } from '../../services/advocates.service';
import { useAnalyticsQuery } from '../../services/analytics.service';
import { useCasesQuery } from '../../services/cases.service';
import { CaseRecord, Language } from '../../types/acc';

interface AnalyticsHubProps {
  lang: Language;
  onOpenDossier: (caseId: string) => void;
  onViewAdvocateProfile?: (advocateId: string) => void;
}

export function AnalyticsHub({
  lang,
  onOpenDossier,
  onViewAdvocateProfile,
}: AnalyticsHubProps) {
  const [vetQuery, setVetQuery] = useState('');

  const { data: analytics, isLoading, error } = useAnalyticsQuery(true);
  const { data: advocates = [] } = useAdvocatesQuery();
  const { data: casesRaw = [] } = useCasesQuery(true);
  const cases = casesRaw as CaseRecord[];

  const vettedAdvocates = advocates.filter((a) => {
    const q = vetQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      a.fullName.toLowerCase().includes(q) ||
      a.firmName.toLowerCase().includes(q) ||
      (a.lskPNumber && a.lskPNumber.toLowerCase().includes(q)) ||
      a.county.toLowerCase().includes(q)
    );
  });

  if (isLoading && !analytics) {
    return (
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="surface-card rounded-2xl p-10 text-center text-sm text-[#64748B]">
          Loading statutory reports &amp; good standing analytics...
        </div>
      </div>
    );
  }

  if (error || !analytics) {
    return (
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-2xl p-6 text-sm flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{error instanceof Error ? error.message : 'Unable to load analytics.'}</span>
        </div>
      </div>
    );
  }

  const { kpis, bySoppec, repeatOffenders } = analytics;
  const maxSoppecCount = Math.max(1, ...bySoppec.map((x) => x.count));

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="surface-card rounded-2xl p-6">
        <div className="text-xs font-mono text-[#0F766E] font-semibold">
          COMMISSION REPORTS &amp; PUBLIC-OFFICE VETTING
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A] mt-1">
          {lang === 'en'
            ? 'Integrity Vetting & Statutory Reports'
            : 'Kituo cha Uadilifu, Vyeti na Takwimu'}
        </h1>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5 space-y-1">
          <div className="text-xs font-medium text-[#64748B]">Active Registry Files</div>
          <div className="font-mono text-3xl font-bold text-[#0B1F3A] tabular-nums">
            {kpis.totalComplaints}
          </div>
          <div className="text-xs text-[#0F766E]">
            Across {new Set(cases.map((c) => c.county)).size} Kenyan Counties
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-1">
          <div className="text-xs font-medium text-[#64748B]">Active ADT Prosecutions</div>
          <div className="font-mono text-3xl font-bold text-[#0B1F3A] tabular-nums">
            {kpis.activeAdtProsecutions}
          </div>
          <div className="text-xs text-[#475569]">Affidavits &amp; Sentence Compliance</div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-1">
          <div className="text-xs font-medium text-[#64748B]">IHADR Mediation Routing</div>
          <div className="font-mono text-3xl font-bold text-[#0F766E] tabular-nums">
            {kpis.ihadrRoutingRate}%
          </div>
          <div className="text-xs text-[#475569]">Amicable resolution division</div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-1">
          <div className="text-xs font-medium text-[#64748B]">Overdue Counsel Responses</div>
          <div className="font-mono text-3xl font-bold text-[#B91C1C] tabular-nums">
            {kpis.overdueDeadlines}
          </div>
          <div className="text-xs text-[#92400E]">Past Counsel-set explanation deadline</div>
        </div>
      </div>

      {/* Certificate of Good Standing Vetting + SOPPEC Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 surface-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B1F3A] flex items-center gap-2">
                <Award className="w-5 h-5 text-[#C9A227]" />
                <span>Certificate of Good Standing Vetting</span>
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Entity-linked integrity check for public-office appointments &amp; LSK clearances
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-2.5" />
              <input
                type="text"
                value={vetQuery}
                onChange={(e) => setVetQuery(e.target.value)}
                placeholder="Search Advocate / P.105..."
                className="w-full pl-10 pr-3 py-2 text-xs surface-inset rounded-xl"
              />
            </div>
          </div>

          <div className="divide-y divide-[#E2E8F0] max-h-[380px] overflow-y-auto pr-1">
            {vettedAdvocates.map((adv) => {
              const score = getAdvocateIntegrityScore(adv);
              const badge =
                adv.goodStandingEligible === 'eligible'
                  ? {
                      text: 'Eligible',
                      cls: 'text-[#0F766E] bg-[#F0FDFA] border-[#99F6E4]',
                      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                    }
                  : adv.goodStandingEligible === 'hold_inquiry'
                  ? {
                      text: 'Hold — Pending Inquiry',
                      cls: 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]',
                      icon: <Clock className="w-3.5 h-3.5" />,
                    }
                  : {
                      text: 'Ineligible',
                      cls: 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]',
                      icon: <ShieldAlert className="w-3.5 h-3.5" />,
                    };

              return (
                <div
                  key={adv.id}
                  onClick={() => onViewAdvocateProfile && onViewAdvocateProfile(adv.id)}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-[#F8FAFC] px-2 -mx-2 rounded-lg cursor-pointer transition-colors"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-[#0B1F3A]">
                      {adv.fullName}{' '}
                      <span className="font-mono font-normal text-[#64748B]">
                        ({adv.lskPNumber || 'NO LSK'}) · Trust {score}%
                      </span>
                    </div>
                    <div className="text-[#475569]">
                      {adv.firmName} · {adv.county} · Active: {adv.activeComplaints} · Resolved:{' '}
                      {adv.resolvedComplaints}
                    </div>
                    <div className="text-[#64748B]">{adv.goodStandingNote}</div>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold shrink-0 ${badge.cls}`}
                  >
                    {badge.icon}
                    <span>{badge.text}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top SOPPEC Misconduct Breakdown */}
        <div className="lg:col-span-5 surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-3">
            Top SOPPEC Classifications
          </h2>
          <div className="space-y-3.5">
            {bySoppec.map((item) => {
              const pct = Math.round((item.count / maxSoppecCount) * 100);
              return (
                <div key={item.code} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#0B1F3A]">
                      <span className="font-mono text-[#0F766E]">{item.code}</span> · {item.title}
                    </span>
                    <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">
                      {item.count}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0F766E] rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Repeat-Offender Cluster Alerts */}
      <div className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
          <AlertOctagon className="w-5 h-5 text-[#B91C1C]" />
          <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
            Repeat-Offender &amp; Masquerader Cluster Alerts
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                <th className="py-3 px-4">Advocate / Subject</th>
                <th className="py-3 px-4">LSK Roll &amp; Status</th>
                <th className="py-3 px-4">Active Files</th>
                <th className="py-3 px-4">Trust Score</th>
                <th className="py-3 px-4">Vetting Note</th>
                <th className="py-3 px-4 text-right">Linked Case</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {repeatOffenders.map((adv) => {
                const linkedCase = cases.find((c) => c.advocateId === adv.id);
                const score = getAdvocateIntegrityScore(adv);
                return (
                  <tr key={adv.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4 font-semibold text-[#0B1F3A]">
                      {onViewAdvocateProfile ? (
                        <button
                          type="button"
                          onClick={() => onViewAdvocateProfile(adv.id)}
                          className="hover:text-[#0F766E] hover:underline text-left"
                        >
                          {adv.fullName}
                        </button>
                      ) : (
                        adv.fullName
                      )}
                      <div className="font-normal text-[#64748B]">{adv.firmName}</div>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {adv.lskPNumber || 'UNREGISTERED'} ·{' '}
                      <span className="text-[#B91C1C] font-semibold">{adv.pcStatus}</span>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold tabular-nums">
                      {adv.activeComplaints}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-[#B91C1C] tabular-nums">
                      {score}%
                    </td>
                    <td className="py-3 px-4 text-[#475569] max-w-md">{adv.goodStandingNote}</td>
                    <td className="py-3 px-4 text-right">
                      {linkedCase ? (
                        <button
                          type="button"
                          onClick={() => onOpenDossier(linkedCase.id)}
                          className="font-mono font-semibold text-[#0F766E] hover:underline"
                        >
                          {linkedCase.fileRefNo} →
                        </button>
                      ) : (
                        <span className="text-[#94A3B8]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
