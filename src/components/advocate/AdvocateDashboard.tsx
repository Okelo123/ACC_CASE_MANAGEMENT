import { useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Clock,
  FileText,
  Scale,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  useAdvocateDashboardQuery,
  useRespondToInquiryMutation,
} from '../../services/advocates.service';
import { UserProfile } from '../../types/acc';
import { AdvocateTrustCard } from './AdvocateTrustCard';

interface AdvocateDashboardProps {
  currentUser: UserProfile;
}

export function AdvocateDashboard({ currentUser }: AdvocateDashboardProps) {
  const { data, isLoading, error } = useAdvocateDashboardQuery(
    currentUser.role === 'advocate' && currentUser.verificationStatus === 'Verified'
  );
  const respondMutation = useRespondToInquiryMutation();
  const [selectedCaseId, setSelectedCaseId] = useState<string>('');
  const [responseText, setResponseText] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  if (isLoading && !data) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="surface-card rounded-2xl p-10 text-center text-sm text-[#64748B]">
          Loading your verified Advocate Dashboard...
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-2xl p-6 text-sm flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>
            {error instanceof Error
              ? error.message
              : 'Unable to load Advocate Dashboard.'}
          </span>
        </div>
      </div>
    );
  }

  const { advocate, application, cases, stats } = data;
  const activeCase = cases.find((c) => c.id === selectedCaseId) ?? cases[0] ?? null;

  const handleSubmitResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase || !responseText.trim()) return;
    setFeedback(null);
    try {
      const res = await respondMutation.mutateAsync({
        caseId: activeCase.id,
        responseText: responseText.trim(),
      });
      setResponseText('');
      setFeedback({
        type: 'ok',
        msg: `Section 53 written explanation logged on ${res.fileRefNo}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Unable to submit Section 53 response.',
      });
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Verified Advocate Banner */}
      <div className="glass-navy text-white rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#C9A227]">
            <BadgeCheck className="w-4 h-4" />
            <span>Verified Advocate Portal · Advocates Act (Cap 16)</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">
            {currentUser.fullName}
          </h1>
          <p className="text-xs sm:text-sm text-[#CBD5E1]">
            Admission:{' '}
            <strong className="font-mono text-white">
              {currentUser.admissionNumber || application?.admissionNumber || 'Verified'}
            </strong>{' '}
            · LSK Membership:{' '}
            <strong className="font-mono text-white">
              {currentUser.lskMembershipNumber || application?.lskMembershipNumber || 'Active'}
            </strong>{' '}
            · Practicing Cert:{' '}
            <strong className="font-mono text-white">
              {advocate?.lskPNumber || application?.lskNumber || 'Active'}
            </strong>
          </p>
        </div>

        <div className="bg-white/10 border border-white/15 rounded-xl px-4 py-3 text-xs shrink-0">
          <div className="text-[#CBD5E1]">Law Firm &amp; Practice Area</div>
          <div className="font-semibold text-white mt-0.5">
            {advocate?.firmName || application?.lawFirm || 'On Roll'}
          </div>
          <div className="text-[#5EEAD4] text-[11px] mt-0.5">
            {advocate?.practiceArea || application?.practiceArea || 'Legal Practice'}
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Active ACC Inquiries</span>
            <Scale className="w-4 h-4 text-[#0B1F3A]" />
          </div>
          <div className="font-mono text-3xl font-bold text-[#0B1F3A] tabular-nums">
            {stats.activeInquiries}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Awaiting Section 53 Response</span>
            <Clock className="w-4 h-4 text-[#C9A227]" />
          </div>
          <div className="font-mono text-3xl font-bold text-[#92400E] tabular-nums">
            {stats.awaitingResponse}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Resolved / Closed Matters</span>
            <CheckCircle2 className="w-4 h-4 text-[#0F766E]" />
          </div>
          <div className="font-mono text-3xl font-bold text-[#0F766E] tabular-nums">
            {stats.resolvedMatters}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Professional Trust Score</span>
            <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
          </div>
          <div className="font-mono text-3xl font-bold text-[#0F766E] tabular-nums">
            {stats.trustScore}%
          </div>
        </div>
      </div>

      {/* Trust Profile Card */}
      {advocate && <AdvocateTrustCard advocate={advocate} />}

      {/* Assigned Complaints & Section 53 Explanation Filing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-3">
            Commission Matters &amp; Notices ({cases.length})
          </h2>

          {cases.length === 0 ? (
            <div className="surface-inset rounded-xl p-6 text-center text-xs text-[#64748B]">
              No active complaints or disciplinary notices are currently filed against your Roll number.
            </div>
          ) : (
            <div className="space-y-2.5">
              {cases.map((c) => {
                const selected = activeCase?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCaseId(c.id);
                      setFeedback(null);
                    }}
                    className={`w-full text-left rounded-xl p-4 border transition-colors space-y-1.5 ${
                      selected
                        ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                        : 'surface-inset text-[#0B1F3A] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className={selected ? 'text-[#C9A227] font-bold' : 'text-[#0F766E] font-bold'}>
                        {c.fileRefNo}
                      </span>
                      <span>{c.status.replace(/_/g, ' ')}</span>
                    </div>
                    <div className="text-sm font-semibold">{c.classificationCategory}</div>
                    <div className={`text-xs ${selected ? 'text-[#CBD5E1]' : 'text-[#64748B]'}`}>
                      Deadline: {c.deadlineDate} · {c.county}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 surface-card rounded-2xl p-6 space-y-5">
          {!activeCase ? (
            <div className="py-12 text-center space-y-2">
              <FileText className="w-8 h-8 text-[#0F766E] mx-auto" />
              <div className="font-display text-base font-bold text-[#0B1F3A]">
                Clear Standing with ACC
              </div>
              <p className="text-xs text-[#64748B] max-w-md mx-auto">
                Your verified practitioner record has no pending Section 53 notices requiring response.
              </p>
            </div>
          ) : (
            <>
              <div className="border-b border-[#E2E8F0] pb-4">
                <div className="text-xs font-mono font-semibold text-[#0F766E]">
                  {activeCase.fileRefNo} · {activeCase.status.replace(/_/g, ' ')}
                </div>
                <h2 className="font-display text-xl font-bold text-[#0B1F3A] mt-1">
                  {activeCase.classificationCategory}
                </h2>
                <p className="text-xs text-[#475569] mt-1">
                  SOPPEC: {activeCase.soppecCodes.join(', ') || 'General Inquiry'} · Statutory Deadline:{' '}
                  <strong className="font-mono">{activeCase.deadlineDate}</strong>
                </p>
              </div>

              <div className="surface-inset rounded-xl p-4 space-y-1.5 text-xs">
                <div className="font-semibold text-[#0B1F3A]">Matter Summary</div>
                <p className="text-[#334155] leading-relaxed">{activeCase.summaryEn}</p>
              </div>

              {feedback && (
                <div
                  className={`rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 ${
                    feedback.type === 'err'
                      ? 'bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626]'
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

              <form onSubmit={handleSubmitResponse} className="space-y-3 pt-2 border-t border-[#E2E8F0]">
                <label className="block text-xs font-semibold text-[#0B1F3A]">
                  Submit Section 53 Written Explanation to Commission
                </label>
                <textarea
                  rows={4}
                  value={responseText}
                  onChange={(e) => setResponseText(e.target.value)}
                  placeholder="Provide your formal written response, client-account reconciliation details, or IHADR settlement proposal..."
                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={respondMutation.isPending || !responseText.trim()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5 text-[#C9A227]" />
                    <span>
                      {respondMutation.isPending
                        ? 'Submitting Response...'
                        : 'File Formal Advocate Response'}
                    </span>
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
