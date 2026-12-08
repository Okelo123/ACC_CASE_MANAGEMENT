import { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Scale,
  Search,
} from 'lucide-react';
import { getCaseClassificationCategory, getCasePriorityScore } from '../../lib/caseHelpers';
import { Advocate, CaseRecord, CaseTrack, Language } from '../../types/acc';

interface TriageQueueProps {
  lang: Language;
  cases: CaseRecord[];
  advocates: Advocate[];
  intakeOnly?: boolean;
  onOpenDossier: (caseId: string) => void;
  onViewAdvocateProfile?: (advocateId: string) => void;
}

type FilterTrack = 'ALL' | CaseTrack;

export function TriageQueue({
  lang,
  cases,
  advocates,
  intakeOnly = false,
  onOpenDossier,
  onViewAdvocateProfile,
}: TriageQueueProps) {
  const [filterTrack, setFilterTrack] = useState<FilterTrack>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const baseCases = intakeOnly
    ? cases.filter(
        (c) =>
          c.status === 'RECEIVED' ||
          c.status === 'UNDER_REVIEW' ||
          c.status === 'AWAITING_ADVOCATE_RESPONSE'
      )
    : cases;

  const filteredCases = baseCases.filter((c) => {
    const matchesTrack =
      filterTrack === 'ALL' ||
      (c.officerAssignedTrack ?? c.aiRecommendedTrack) === filterTrack;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      c.fileRefNo.toLowerCase().includes(q) ||
      c.complainantName.toLowerCase().includes(q) ||
      c.respondentNameRaw.toLowerCase().includes(q) ||
      c.county.toLowerCase().includes(q) ||
      c.aiAssessment.soppecCodes.some((s) => s.toLowerCase().includes(q));
    return matchesTrack && matchesSearch;
  });

  const renderTrackLabel = (track: CaseTrack) => {
    switch (track) {
      case 'INVESTIGATION_TO_ADT':
        return {
          text: 'ADT Prosecution Track',
          cls: 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]',
          icon: <AlertOctagon className="w-3.5 h-3.5 shrink-0" />,
        };
      case 'ADR_RECONCILIATION':
        return {
          text: 'IHADR Division',
          cls: 'text-[#0F766E] bg-[#F0FDFA] border-[#99F6E4]',
          icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
        };
      case 'REJECT_OR_REDIRECT':
        return {
          text: 'Redirect / Barred',
          cls: 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]',
          icon: <Scale className="w-3.5 h-3.5 shrink-0" />,
        };
      default:
        return {
          text: 'Manual Counsel Review',
          cls: 'text-[#0B1F3A] bg-[#F1F5F9] border-[#CBD5E1]',
          icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
        };
    }
  };

  const getRepeatOffenderCount = (advocateId: string | null) => {
    if (!advocateId) return 0;
    const adv = advocates.find((a) => a.id === advocateId);
    return adv ? adv.activeComplaints : 0;
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header & Filter Bar */}
      <div className="surface-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-[#0F766E] font-semibold">
              {intakeOnly
                ? 'DIGITAL COMPLAINT REGISTRY · NEWLY RECEIVED & PENDING SCREENING'
                : lang === 'en'
                ? 'REVIEW & INVESTIGATION DIVISION · CAP 16 WORKBENCH'
                : 'IDARA YA UKAGUZI NA UCHUNGUZI · CAP 16'}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A] mt-1">
              {intakeOnly
                ? 'Incoming Complaints Registry'
                : lang === 'en'
                ? 'All Statutory Cases & Allocation Queue'
                : 'Foleni ya Uchambuzi wa Kesi'}
            </h1>
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'en'
                  ? 'Filter by Ref, Advocate, County, SOPPEC...'
                  : 'Tafuta kwa Nambari, Wakili, Kaunti, SOPPEC...'
              }
              className="w-full pl-10 pr-3 py-2.5 text-sm surface-inset rounded-xl"
            />
          </div>
        </div>

        {/* Segmented Filter Controls */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E2E8F0]">
          {(
            [
              { id: 'ALL', label: `All Files (${baseCases.length})` },
              { id: 'INVESTIGATION_TO_ADT', label: 'ADT Prosecution' },
              { id: 'ADR_RECONCILIATION', label: 'IHADR Mediation' },
              { id: 'REJECT_OR_REDIRECT', label: 'Jurisdiction / Taxation' },
              { id: 'PENDING_MANUAL_REVIEW', label: 'Manual Review' },
            ] as { id: FilterTrack; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTrack(tab.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                filterTrack === tab.id
                  ? 'bg-[#0B1F3A] text-white'
                  : 'surface-inset text-[#475569] hover:text-[#0B1F3A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* High-Density Queue Table */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#475569]">
                <th className="py-3.5 px-4">File Ref &amp; Date</th>
                <th className="py-3.5 px-4">Complainant &amp; County</th>
                <th className="py-3.5 px-4">Respondent Advocate</th>
                <th className="py-3.5 px-4">AI Category &amp; SOPPEC</th>
                <th className="py-3.5 px-4">Division Track</th>
                <th className="py-3.5 px-4">Statutory Stage</th>
                <th className="py-3.5 px-4 text-right">Dossier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs">
              {filteredCases.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#64748B]">
                    No cases match your current filter.
                  </td>
                </tr>
              ) : (
                filteredCases.map((c) => {
                  const track = c.officerAssignedTrack ?? c.aiRecommendedTrack;
                  const trackInfo = renderTrackLabel(track);
                  const repeatCount = getRepeatOffenderCount(c.advocateId);
                  return (
                    <tr
                      key={c.id}
                      onClick={() => onOpenDossier(c.id)}
                      className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-mono font-semibold text-[#0B1F3A] tabular-nums">
                          {c.fileRefNo}
                        </div>
                        <div className="font-mono text-[#64748B] mt-0.5 tabular-nums">
                          {c.createdAt.slice(0, 10)} · Priority {getCasePriorityScore(c)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-semibold text-[#0B1F3A]">{c.complainantName}</div>
                        <div className="text-[#64748B] mt-0.5">{c.county} County</div>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        {c.advocateId && onViewAdvocateProfile ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onViewAdvocateProfile(c.advocateId!);
                            }}
                            className="font-semibold text-[#0B1F3A] hover:text-[#0F766E] hover:underline text-left"
                          >
                            {c.respondentNameRaw}
                          </button>
                        ) : (
                          <div className="font-semibold text-[#0B1F3A]">{c.respondentNameRaw}</div>
                        )}
                        <div className="font-mono text-[#64748B] mt-0.5">
                          {c.respondentLskRaw} · {c.respondentPcStatus}
                        </div>
                        {repeatCount >= 2 && (
                          <div className="text-[#B91C1C] font-semibold mt-1">
                            Multiple Inquiries ({repeatCount} active files)
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-semibold text-[#0B1F3A]">
                          {getCaseClassificationCategory(c)}
                        </div>
                        <div className="font-mono text-[#0F766E] mt-0.5">
                          {c.aiAssessment.soppecCodes.join(', ') || 'Jurisdiction Gate'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold ${trackInfo.cls}`}
                        >
                          {trackInfo.icon}
                          <span>{trackInfo.text}</span>
                        </div>
                        <div className="font-mono text-[#64748B] mt-1 tabular-nums">
                          Match Score: {Math.round(c.aiAssessment.confidence * 100)}%
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-mono font-medium text-[#0B1F3A]">{c.status}</div>
                        {c.advocateResponseDueAt && (
                          <div className="font-mono text-[#92400E] mt-0.5 tabular-nums">
                            Due: {c.advocateResponseDueAt.slice(0, 10)}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenDossier(c.id);
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
                        >
                          <span>Review</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
