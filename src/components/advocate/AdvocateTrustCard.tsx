import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { computeTrustIndicator, getAdvocatePracticeArea } from '../../lib/caseHelpers';
import { Advocate, Language } from '../../types/acc';

interface AdvocateTrustCardProps {
  advocate: Advocate;
  lang?: Language;
  compact?: boolean;
  onStartComplaint?: (advocate: Advocate) => void;
  onInspectProfile?: (advocateId: string) => void;
}

export function AdvocateTrustCard({
  advocate,
  lang = 'en',
  compact = false,
  onStartComplaint,
  onInspectProfile,
}: AdvocateTrustCardProps) {
  const trust = computeTrustIndicator(advocate);
  const practiceArea = getAdvocatePracticeArea(advocate);

  const statusVisual =
    advocate.pcStatus === 'active'
      ? {
          icon: <BadgeCheck className="w-4 h-4 text-[#0F766E] shrink-0" />,
          badgeCls: 'bg-[#F0FDFA] border-[#99F6E4] text-[#0F766E]',
          ringColor: '#0F766E',
          statusText: trust.verifiedAdvocate ? 'Verified Advocate' : 'Active Practicing Certificate',
        }
      : advocate.pcStatus === 'inactive'
      ? {
          icon: <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />,
          badgeCls: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
          ringColor: '#F59E0B',
          statusText: 'Inactive Practicing Certificate',
        }
      : advocate.pcStatus === 'struck_off'
      ? {
          icon: <XCircle className="w-4 h-4 text-[#DC2626] shrink-0" />,
          badgeCls: 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]',
          ringColor: '#DC2626',
          statusText: 'Struck Off LSK Roll',
        }
      : {
          icon: <ShieldAlert className="w-4 h-4 text-[#DC2626] shrink-0" />,
          badgeCls: 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]',
          ringColor: '#DC2626',
          statusText: 'Unregistered Suspect',
        };

  return (
    <div className="bg-white border border-[#CBD5E1] rounded-xl p-4 text-[#0B1F3A] space-y-3 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md border ${statusVisual.badgeCls}`}
            >
              {statusVisual.icon}
              <span>{statusVisual.statusText}</span>
            </span>
          </div>
          <div className="font-display text-sm font-bold text-[#0B1F3A] truncate pt-0.5">
            {advocate.fullName}
          </div>
          <div className="text-[11px] text-[#475569] font-mono tabular-nums">
            {advocate.lskPNumber || 'NO LSK ADMISSION'} · {advocate.firmName} · {advocate.county}
          </div>
          {!compact && (
            <div className="text-[11px] text-[#64748B]">
              {practiceArea} · {trust.yearsOfPractice} yrs practice
            </div>
          )}
        </div>

        {/* Professional Trust Indicator Score */}
        <div className="text-right shrink-0 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-2">
          <div className="text-[10px] font-semibold text-[#64748B]">
            {lang === 'en' ? 'Professional Trust' : 'Uaminifu'}
          </div>
          <div
            className="font-mono text-lg font-bold tabular-nums"
            style={{ color: statusVisual.ringColor }}
          >
            {trust.trustScore}%
          </div>
        </div>
      </div>

      {/* Explanation Breakdown */}
      <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 space-y-1.5">
        <div className="text-[11px] font-semibold text-[#0B1F3A]">
          {lang === 'en' ? 'Based on verified registry records:' : 'Kulingana na sajili rasmi:'}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-[#334155]">
          {trust.reasons.slice(0, compact ? 3 : 4).map((reason) => (
            <div key={reason} className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3 h-3 text-[#0F766E] shrink-0" />
              <span className="truncate">{reason}</span>
            </div>
          ))}
        </div>
        {!compact && (
          <div className="pt-1 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569] font-mono">
            <span>{trust.complaintHistorySummary}</span>
            <span>{trust.disciplinaryOutcomesSummary}</span>
          </div>
        )}
      </div>

      {(onStartComplaint || onInspectProfile) && (
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E2E8F0] text-xs">
          {onInspectProfile ? (
            <button
              type="button"
              onClick={() => onInspectProfile(advocate.id)}
              className="font-semibold text-[#0B1F3A] hover:text-[#0F766E] hover:underline"
            >
              View Trust Profile
            </button>
          ) : (
            <span className="text-[11px] text-[#64748B] truncate">{advocate.goodStandingNote}</span>
          )}

          {onStartComplaint && (
            <button
              type="button"
              onClick={() => onStartComplaint(advocate)}
              className="inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:underline whitespace-nowrap shrink-0"
            >
              <span>{lang === 'en' ? 'Submit Complaint' : 'Wasilisha'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
