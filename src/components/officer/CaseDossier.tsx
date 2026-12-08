import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Gavel,
  Lock,
  MessageSquarePlus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { SOPPEC_TAXONOMY } from '../../data/mockData';
import {
  getAdvocateIntegrityScore,
  getAssignedOfficerName,
  getCaseClassificationCategory,
  getCaseDeadline,
  getCasePriorityScore,
  getCaseSeverity,
  getKeyIssues,
  getRecommendedActions,
  getSimilarCasesForRecord,
} from '../../lib/caseHelpers';
import { maskKenyanPii } from '../../lib/piiMasking';
import { generateAffidavitOfCharge, generateNoticeToAdvocate } from '../../lib/triageEngine';
import {
  Advocate,
  CaseRecord,
  CaseStatus,
  CaseTrack,
  CitedStatute,
  DemoRole,
  Language,
} from '../../types/acc';

interface CaseDossierProps {
  lang: Language;
  role: DemoRole;
  caseItem: CaseRecord;
  allCases: CaseRecord[];
  advocates: Advocate[];
  onBack: () => void;
  onOpenDossier: (caseId: string) => void;
  onViewAdvocateProfile: (advocateId: string) => void;
  onCaseRefreshed: (updated: CaseRecord) => void;
  onAddNote: (caseId: string, note: string) => Promise<void> | void;
  onUpdateCase: (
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
  ) => Promise<void> | void;
}

const STATUS_OPTIONS: { value: CaseStatus; label: string }[] = [
  { value: 'RECEIVED', label: 'Submitted / Received' },
  { value: 'UNDER_REVIEW', label: 'AI & Counsel Review' },
  { value: 'AWAITING_ADVOCATE_RESPONSE', label: 'Investigation (Awaiting Advocate)' },
  { value: 'IHADR_MEDIATION', label: 'IHADR Mediation' },
  { value: 'PROSECUTION_ADT', label: 'Prosecution (ADT Drafted)' },
  { value: 'ADT_HEARING_AND_COMPLIANCE', label: 'Hearing & Compliance' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'REJECTED_CLOSED', label: 'Rejected / Redirected' },
];

export function CaseDossier({
  lang,
  role,
  caseItem,
  allCases,
  advocates,
  onBack,
  onOpenDossier,
  onViewAdvocateProfile,
  onCaseRefreshed,
  onAddNote,
  onUpdateCase,
}: CaseDossierProps) {
  const [piiMasked, setPiiMasked] = useState(true);
  const [summaryLang, setSummaryLang] = useState<Language>(lang);
  const [selectedStatute, setSelectedStatute] = useState<CitedStatute | null>(
    caseItem.aiAssessment.citedStatutes[0] ?? null
  );

  // Actions State
  const [statusSelect, setStatusSelect] = useState<CaseStatus>(caseItem.status);
  const [noteInput, setNoteInput] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [hearingDateInput, setHearingDateInput] = useState(
    caseItem.hearingDate?.slice(0, 10) || '2027-01-14'
  );

  // Discretionary Advocate Response Deadline
  const [discretionaryDueDate, setDiscretionaryDueDate] = useState(
    caseItem.advocateResponseDueAt?.slice(0, 10) || getCaseDeadline(caseItem)
  );
  const [overrideTrack, setOverrideTrack] = useState<CaseTrack>(
    caseItem.officerAssignedTrack ?? caseItem.aiRecommendedTrack
  );
  const [overrideReason, setOverrideReason] = useState('');
  const [showOverrideBox, setShowOverrideBox] = useState(false);

  // ADT Cause & Compliance
  const [adtCauseInput, setAdtCauseInput] = useState(caseItem.adtCauseNumber || '');
  const [adtCompliance, setAdtCompliance] = useState<CaseRecord['adtComplianceStatus']>(
    caseItem.adtComplianceStatus || 'pending_filing'
  );

  // Document Modal (Notice / Affidavit) & Feedback
  const [docModal, setDocModal] = useState<{ title: string; body: string } | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const actorName =
    role === 'prosecutor'
      ? 'ACC Prosecutor L. Wambua'
      : role === 'ihadr_mediator'
      ? 'IHADR Mediator S. Kiptoo'
      : role === 'admin'
      ? 'Commission Secretary'
      : 'State Counsel M. Ndungu';

  const linkedAdvocate = caseItem.advocateId
    ? advocates.find((a) => a.id === caseItem.advocateId) ?? null
    : null;

  const classificationCategory = getCaseClassificationCategory(caseItem);
  const severity = getCaseSeverity(caseItem);
  const priorityScore = getCasePriorityScore(caseItem);
  const keyIssues = getKeyIssues(caseItem);
  const recommendedActions = getRecommendedActions(caseItem);
  const similarCases = getSimilarCasesForRecord(caseItem, allCases);
  const assignedOfficer = getAssignedOfficerName(caseItem);

  const triggerFeedback = (msg: string, type: 'ok' | 'err' = 'ok') => {
    setActionFeedback({ type, msg });
    setTimeout(() => setActionFeedback(null), 5000);
  };

  const handleRunServerAnalysis = async () => {
    setIsAnalyzing(true);
    try {
      const res = await fetch('/api/triage/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caseId: caseItem.id }),
      });
      const data = (await res.json()) as {
        caseRecord?: CaseRecord;
        error?: string;
      };
      if (!res.ok || !data.caseRecord) {
        triggerFeedback(data.error || 'Unable to run external statutory analysis.', 'err');
        return;
      }
      onCaseRefreshed(data.caseRecord);
      setSelectedStatute(data.caseRecord.aiAssessment.citedStatutes[0] ?? null);
      triggerFeedback('AI legal intelligence brief refreshed from server analysis engine.');
    } catch {
      triggerFeedback('Network error contacting analysis endpoint.', 'err');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleUpdateStatusAction = async () => {
    await onUpdateCase(caseItem.id, {
      newStatus: statusSelect,
      actionLabel: `${actorName}: Updated Case Status to ${statusSelect}`,
      smsMessageEn: `ACC Update: Your complaint ${caseItem.fileRefNo} status is now ${statusSelect.replace(/_/g, ' ')}.`,
      smsMessageSw: `Taarifa ya ACC: Hali ya malalamishi ${caseItem.fileRefNo} sasa ni ${statusSelect.replace(/_/g, ' ')}.`,
    });
    triggerFeedback(`Status updated to ${statusSelect} and persisted to Audit Trail.`);
  };

  const handleAssignHearing = async () => {
    if (!hearingDateInput) return;
    await onUpdateCase(caseItem.id, {
      newStatus: 'ADT_HEARING_AND_COMPLIANCE',
      hearingDate: hearingDateInput,
      actionLabel: `${actorName}: Assigned Hearing Date (${hearingDateInput})`,
      smsMessageEn: `ACC Hearing Notice: ${caseItem.fileRefNo} listed for hearing on ${hearingDateInput}.`,
      smsMessageSw: `Notisi ya Kusikilizwa ACC: Kesi ${caseItem.fileRefNo} itasikilizwa tarehe ${hearingDateInput}.`,
    });
    triggerFeedback(`Hearing date ${hearingDateInput} assigned and citizen notified.`);
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    setIsSavingNote(true);
    try {
      await onAddNote(caseItem.id, noteInput.trim());
      setNoteInput('');
      triggerFeedback('Investigation note saved to case file & audit trail.');
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleConfirmTrack = async () => {
    const targetTrack = caseItem.aiRecommendedTrack;
    const nextStatus: CaseStatus =
      targetTrack === 'ADR_RECONCILIATION'
        ? 'IHADR_MEDIATION'
        : targetTrack === 'REJECT_OR_REDIRECT'
        ? 'REJECTED_CLOSED'
        : 'UNDER_REVIEW';

    setStatusSelect(nextStatus);
    await onUpdateCase(caseItem.id, {
      newStatus: nextStatus,
      assignedTrack: targetTrack,
      actionLabel: `${actorName}: Confirmed Division Track (${targetTrack})`,
      smsMessageEn: `ACC Update: Your file ${caseItem.fileRefNo} has been assigned to ${targetTrack.replace(/_/g, ' ')}.`,
      smsMessageSw: `Taarifa ya ACC: Jalada ${caseItem.fileRefNo} limepangwa kwa ${targetTrack.replace(/_/g, ' ')}.`,
    });
    triggerFeedback(`Division track ${targetTrack} confirmed and logged in Audit Trail.`);
  };

  const handleIssueNotice = async () => {
    setStatusSelect('AWAITING_ADVOCATE_RESPONSE');
    await onUpdateCase(caseItem.id, {
      newStatus: 'AWAITING_ADVOCATE_RESPONSE',
      dueDate: `${discretionaryDueDate}T17:00:00Z`,
      actionLabel: `Issued Statutory Notice to Advocate (Deadline: ${discretionaryDueDate})`,
      smsMessageEn: `ACC Update: Formal inquiry letter issued to ${caseItem.respondentNameRaw}. Response due ${discretionaryDueDate}.`,
      smsMessageSw: `Taarifa ya ACC: Barua ya uchunguzi imetumwa kwa ${caseItem.respondentNameRaw}. Majibu kufikia ${discretionaryDueDate}.`,
    });
    setDocModal({
      title: 'Draft Statutory Notice to Advocate (Section 53 Advocates Act)',
      body: generateNoticeToAdvocate(caseItem, discretionaryDueDate),
    });
  };

  const handleDraftAffidavit = () => {
    setDocModal({
      title: 'Draft Statement & Affidavit of Charge (ADT Prosecution)',
      body: generateAffidavitOfCharge(caseItem),
    });
  };

  const handleOverrideSubmit = async () => {
    if (!overrideReason.trim()) {
      triggerFeedback('Mandatory statutory justification required to reassign track.', 'err');
      return;
    }
    const nextStatus: CaseStatus =
      overrideTrack === 'ADR_RECONCILIATION'
        ? 'IHADR_MEDIATION'
        : overrideTrack === 'REJECT_OR_REDIRECT'
        ? 'REJECTED_CLOSED'
        : 'PROSECUTION_ADT';

    setStatusSelect(nextStatus);
    await onUpdateCase(caseItem.id, {
      newStatus: nextStatus,
      assignedTrack: overrideTrack,
      overrideReason: overrideReason.trim(),
      actionLabel: `Reassigned Division Track -> ${overrideTrack}`,
    });
    setShowOverrideBox(false);
    setOverrideReason('');
    triggerFeedback('Division reassignment and statutory justification recorded.');
  };

  const handleSaveAdtCause = async () => {
    if (!adtCauseInput.trim()) return;
    const nextStatus: CaseStatus =
      adtCompliance === 'orders_issued' || adtCompliance === 'complied'
        ? 'ADT_HEARING_AND_COMPLIANCE'
        : 'PROSECUTION_ADT';
    setStatusSelect(nextStatus);
    await onUpdateCase(caseItem.id, {
      newStatus: nextStatus,
      adtCauseNumber: adtCauseInput.trim(),
      adtComplianceStatus: adtCompliance,
      actionLabel: `Updated ADT Registry (${adtCauseInput.trim()} · ${adtCompliance})`,
      smsMessageEn: `ACC ADT Update: Cause No. ${adtCauseInput.trim()} recorded (${adtCompliance?.replace(/_/g, ' ')}).`,
      smsMessageSw: `Taarifa ya ADT: Kesi Na. ${adtCauseInput.trim()} imerekodiwa.`,
    });
    triggerFeedback('ADT Cause Number & compliance milestone saved.');
  };

  const handleRequestEvidence = async () => {
    await onUpdateCase(caseItem.id, {
      newStatus: caseItem.status,
      actionLabel: 'Dispatched SMS/WhatsApp Evidence Request to Complainant',
      smsMessageEn: `ACC Request: Please upload ${caseItem.aiAssessment.missingDocs.join(', ') || 'supporting copies'} using tracking code ${caseItem.trackingCode}.`,
      smsMessageSw: `Ombi la ACC: Tafadhali pakia ${caseItem.aiAssessment.missingDocs.join(', ') || 'nakala za ziada'} kupitia ${caseItem.trackingCode}.`,
    });
    triggerFeedback('Evidence request sent to Citizen SMS/WhatsApp feed.');
  };

  const narrativeDisplay = piiMasked
    ? maskKenyanPii(caseItem.complaintText).maskedText
    : caseItem.complaintText;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Top Case Workspace Header */}
      <div className="surface-card rounded-2xl px-6 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Investigator Queue</span>
          </button>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0B1F3A]">
            {caseItem.fileRefNo} · {caseItem.complainantName} vs. {caseItem.respondentNameRaw}
          </h1>
          <div className="text-xs font-mono text-[#475569] flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
            <span>Status: {caseItem.status}</span>
            <span>·</span>
            <span>Priority {priorityScore}/100 ({severity})</span>
            <span>·</span>
            <span>Assigned: {assignedOfficer}</span>
            {caseItem.hearingDate && (
              <>
                <span>·</span>
                <span className="text-[#0F766E] font-semibold">
                  Hearing: {caseItem.hearingDate.slice(0, 10)}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={handleRunServerAnalysis}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[40px] disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
            <span>{isAnalyzing ? 'Analyzing...' : 'Run AI Analysis'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPiiMasked(!piiMasked)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
              piiMasked
                ? 'bg-[#0B1F3A] text-white'
                : 'bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]'
            }`}
          >
            {piiMasked ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{piiMasked ? 'DPA 2019 PII Masked' : 'PII Unmasked (Counsel View)'}</span>
          </button>
        </div>
      </div>

      {actionFeedback && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
            actionFeedback.type === 'err'
              ? 'bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]'
              : 'bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E]'
          }`}
        >
          {actionFeedback.type === 'err' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{actionFeedback.msg}</span>
        </div>
      )}

      {/* 3-PANEL LEGAL CASE WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT PANEL: Case Information & Evidence */}
        <div className="lg:col-span-4 surface-card rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-base font-bold text-[#0B1F3A]">
              Case Information &amp; Evidence
            </h2>
            <span className="text-xs font-mono text-[#64748B] tabular-nums">
              {caseItem.evidenceFiles.length} doc(s)
            </span>
          </div>

          {/* Core Parties & Classification */}
          <div className="space-y-3 text-xs">
            <div className="surface-inset rounded-xl p-3.5 space-y-1.5">
              <div className="text-[11px] font-semibold text-[#64748B]">Complainant</div>
              <div className="font-semibold text-[#0B1F3A]">{caseItem.complainantName}</div>
              <div className="font-mono text-[#475569] tabular-nums">
                {piiMasked
                  ? `${caseItem.complainantPhone.slice(0, 6)} *** ${caseItem.complainantPhone.slice(-3)} · ID [REDACTED]`
                  : `${caseItem.complainantPhone} · ID ${caseItem.complainantIdNumber}`}
              </div>
              <div className="text-[#64748B]">{caseItem.county} County</div>
            </div>

            <div className="surface-inset rounded-xl p-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#64748B]">Respondent Advocate</span>
                {linkedAdvocate && (
                  <button
                    type="button"
                    onClick={() => onViewAdvocateProfile(linkedAdvocate.id)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0F766E] hover:underline"
                  >
                    <span>Integrity Profile</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}
              </div>
              <div className="font-semibold text-[#0B1F3A]">{caseItem.respondentNameRaw}</div>
              <div className="font-mono text-[#475569] tabular-nums">
                {caseItem.respondentLskRaw} · {caseItem.respondentPcStatus}
                {linkedAdvocate && ` · Score ${getAdvocateIntegrityScore(linkedAdvocate)}/100`}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="surface-inset p-3 rounded-xl">
                <div className="text-[11px] text-[#64748B]">Category</div>
                <div className="font-semibold text-[#0B1F3A] mt-0.5">{classificationCategory}</div>
              </div>
              <div className="surface-inset p-3 rounded-xl">
                <div className="text-[11px] text-[#64748B]">Disputed Amount</div>
                <div className="font-mono font-semibold text-[#0B1F3A] mt-0.5 tabular-nums">
                  {caseItem.aiAssessment.extractedEntities.amountKes
                    ? `KES ${caseItem.aiAssessment.extractedEntities.amountKes.toLocaleString()}`
                    : 'Non-monetary'}
                </div>
              </div>
            </div>
          </div>

          {/* Complaint Narrative */}
          <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#0B1F3A]">
              <span>Complaint Details ({caseItem.language.toUpperCase()})</span>
              <Lock className="w-3.5 h-3.5 text-[#0F766E]" />
            </div>
            <p className="text-xs leading-relaxed text-[#334155] surface-inset p-3.5 rounded-xl">
              {narrativeDisplay}
            </p>
          </div>

          {/* Uploaded Supporting Copies & OCR Text */}
          <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
            <div className="text-xs font-semibold text-[#0B1F3A]">
              Uploaded Evidence &amp; Extracted Text
            </div>
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {caseItem.evidenceFiles.map((ev) => {
                const ocrDisplay = piiMasked
                  ? maskKenyanPii(ev.ocrTextRaw).maskedText
                  : ev.ocrTextRaw;
                return (
                  <div key={ev.id} className="surface-inset rounded-xl p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0B1F3A] flex items-center gap-1.5 truncate">
                        <FileText className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                        <span className="truncate">{ev.docType}</span>
                      </span>
                      <span className="font-mono text-[#64748B] shrink-0 tabular-nums">
                        {ev.fileSizeKb} KB
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-[#475569] truncate">{ev.fileName}</div>
                    <div className="bg-white border border-[#E2E8F0] rounded-lg p-2 text-[11px] font-mono text-[#334155] leading-relaxed">
                      {ocrDisplay}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* CENTER PANEL: AI Intelligence Panel */}
        <div className="lg:col-span-4 surface-card rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-base font-bold text-[#0B1F3A] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C9A227]" />
              <span>AI Intelligence Panel</span>
            </h2>
            <div className="flex items-center bg-[#F1F5F9] rounded-lg p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSummaryLang('en')}
                className={`px-2.5 py-1 rounded-md font-semibold ${
                  summaryLang === 'en' ? 'bg-[#0B1F3A] text-white' : 'text-[#475569]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setSummaryLang('sw')}
                className={`px-2.5 py-1 rounded-md font-semibold ${
                  summaryLang === 'sw' ? 'bg-[#0B1F3A] text-white' : 'text-[#475569]'
                }`}
              >
                SW
              </button>
            </div>
          </div>

          {/* AI Classification Strip */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="surface-inset rounded-xl p-2.5">
              <div className="text-[10px] text-[#64748B]">Severity</div>
              <div className="font-semibold text-[#B91C1C]">{severity}</div>
            </div>
            <div className="surface-inset rounded-xl p-2.5">
              <div className="text-[10px] text-[#64748B]">Confidence</div>
              <div className="font-mono font-bold text-[#0F766E] tabular-nums">
                {Math.round(caseItem.aiAssessment.confidence * 100)}%
              </div>
            </div>
            <div className="surface-inset rounded-xl p-2.5">
              <div className="text-[10px] text-[#64748B]">Priority</div>
              <div className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                {priorityScore}/100
              </div>
            </div>
          </div>

          {/* AI Summary */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-[#0B1F3A]">AI Case Summary</div>
            <p className="text-xs sm:text-sm leading-relaxed text-[#0B1F3A] surface-inset rounded-xl p-3.5">
              {summaryLang === 'en'
                ? caseItem.aiAssessment.summaryEn
                : caseItem.aiAssessment.summarySw}
            </p>
          </div>

          {/* Key Issues & Missing Evidence */}
          <div className="grid grid-cols-1 gap-3 text-xs pt-2 border-t border-[#E2E8F0]">
            <div className="space-y-1.5">
              <div className="font-semibold text-[#0B1F3A]">Key Issues Identified</div>
              <ul className="space-y-1 text-[#334155]">
                {keyIssues.map((issue) => (
                  <li key={issue} className="flex items-start gap-2">
                    <span className="text-[#C9A227] font-bold" aria-hidden="true">·</span>
                    <span>{issue}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-[#0B1F3A]">Required / Missing Evidence</div>
              {caseItem.aiAssessment.missingDocs.length === 0 ? (
                <div className="text-[#0F766E] font-medium">
                  All core statutory supporting documents are attached.
                </div>
              ) : (
                <ul className="space-y-1 text-[#92400E]">
                  {caseItem.aiAssessment.missingDocs.map((doc) => (
                    <li key={doc} className="flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      <span>{doc}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* AI Recommendations: Suggested Next Steps */}
          <div className="pt-3 border-t border-[#E2E8F0] space-y-2 text-xs">
            <div className="font-semibold text-[#0B1F3A]">AI Recommended Next Steps</div>
            <ul className="space-y-1.5">
              {recommendedActions.map((act) => (
                <li
                  key={act}
                  className="surface-inset rounded-lg px-3 py-2 text-[#0B1F3A] flex items-start gap-2"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E] mt-0.5 shrink-0" />
                  <span>{act}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Similar Previous Cases */}
          <div className="pt-3 border-t border-[#E2E8F0] space-y-2 text-xs">
            <div className="font-semibold text-[#0B1F3A]">Similar Previous Cases</div>
            <div className="space-y-2">
              {similarCases.map((sim) => {
                const clickable = allCases.some((c) => c.id === sim.caseId);
                return (
                  <div
                    key={sim.fileRefNo}
                    onClick={() => clickable && onOpenDossier(sim.caseId)}
                    className={`surface-inset rounded-xl p-3 space-y-1 ${
                      clickable ? 'hover:border-[#0F766E]/60 cursor-pointer' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono font-semibold text-[#0B1F3A]">
                      <span>{sim.fileRefNo}</span>
                      <span className="text-[#0F766E] text-[11px]">{sim.outcome}</span>
                    </div>
                    <div className="text-[#475569]">{sim.issue}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SOPPEC & Cap 16 Citations */}
          <div className="pt-3 border-t border-[#E2E8F0] space-y-2 text-xs">
            <div className="font-semibold text-[#0B1F3A] flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>SOPPEC Standards &amp; Cap 16 Citations</span>
            </div>
            <div className="space-y-1.5">
              {caseItem.aiAssessment.soppecCodes.map((code) => {
                const def = SOPPEC_TAXONOMY.find((s) => s.code === code);
                return (
                  <div key={code} className="surface-inset rounded-lg px-3 py-2">
                    <span className="font-mono font-semibold text-[#0F766E]">{code}</span>
                    <span className="mx-1.5">·</span>
                    <span className="text-[#0B1F3A] font-medium">{def?.titleEn}</span>
                  </div>
                );
              })}
              {caseItem.aiAssessment.citedStatutes.map((cit) => (
                <button
                  key={`${cit.statute}-${cit.section}`}
                  type="button"
                  onClick={() => setSelectedStatute(cit)}
                  className={`w-full text-left p-2.5 rounded-xl border transition-colors ${
                    selectedStatute?.section === cit.section
                      ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                      : 'surface-inset text-[#0B1F3A] hover:bg-white'
                  }`}
                >
                  <div className="font-semibold">
                    {cit.statute} — {cit.section}
                  </div>
                  <div
                    className={`mt-0.5 ${
                      selectedStatute?.section === cit.section ? 'text-[#CBD5E1]' : 'text-[#475569]'
                    }`}
                  >
                    {cit.relevance}
                  </div>
                </button>
              ))}
            </div>
            {selectedStatute && (
              <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3 text-[#0B1F3A]">
                <div className="font-mono text-[10px] font-semibold text-[#92400E]">
                  STATUTORY PROVISION · {selectedStatute.section}
                </div>
                <p className="italic mt-1 leading-relaxed">
                  &ldquo;{selectedStatute.verbatimExcerpt}&rdquo;
                </p>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL: Investigator Actions, Notes, Hearing & Audit */}
        <div className="lg:col-span-4 space-y-5">
          {/* Primary Case Actions */}
          <div className="surface-card rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-3">
              Investigator &amp; Counsel Actions
            </h2>

            {/* Update Status */}
            <div className="space-y-2 text-xs">
              <label className="block font-semibold text-[#0B1F3A]">Update Case Status</label>
              <div className="flex items-center gap-2">
                <select
                  value={statusSelect}
                  onChange={(e) => setStatusSelect(e.target.value as CaseStatus)}
                  className="flex-1 px-2.5 py-2 surface-inset rounded-lg font-medium text-[#0B1F3A]"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleUpdateStatusAction}
                  className="px-3.5 py-2 font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-lg whitespace-nowrap shrink-0"
                >
                  Update Status
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleConfirmTrack}
                className="py-2.5 px-3 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl flex items-center justify-center gap-1.5 min-h-[40px]"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Confirm Track</span>
              </button>
              <button
                type="button"
                onClick={handleRequestEvidence}
                className="py-2.5 px-3 text-xs font-semibold text-[#0B1F3A] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-xl flex items-center justify-center gap-1.5 min-h-[40px]"
              >
                <Send className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                <span className="truncate">Request Evidence</span>
              </button>
            </div>

            {/* Assign Hearing Date */}
            <div className="surface-inset rounded-xl p-3.5 space-y-2 text-xs">
              <label className="flex items-center gap-1.5 font-semibold text-[#0B1F3A]">
                <Calendar className="w-3.5 h-3.5 text-[#C9A227]" />
                <span>Assign Hearing Date (ADT / IHADR)</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={hearingDateInput}
                  onChange={(e) => setHearingDateInput(e.target.value)}
                  className="flex-1 px-2.5 py-2 font-mono bg-white border border-[#CBD5E1] rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAssignHearing}
                  className="px-3 py-2 font-semibold text-[#0B1F3A] bg-[#C9A227] hover:bg-[#B48E1E] rounded-lg whitespace-nowrap shrink-0"
                >
                  Assign Hearing
                </button>
              </div>
            </div>

            {/* Section 53 Notice Deadline & Affidavit */}
            <div className="surface-inset rounded-xl p-3.5 space-y-2 text-xs">
              <label className="block font-semibold text-[#0B1F3A]">
                Section 53 Notice to Advocate Deadline
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={discretionaryDueDate}
                  onChange={(e) => setDiscretionaryDueDate(e.target.value)}
                  className="flex-1 px-2.5 py-2 font-mono bg-white border border-[#CBD5E1] rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleIssueNotice}
                  className="px-3 py-2 font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-lg whitespace-nowrap shrink-0"
                >
                  Draft Notice
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDraftAffidavit}
                className="py-2.5 px-3 text-xs font-semibold text-[#991B1B] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] rounded-xl flex items-center justify-center gap-1.5 min-h-[40px]"
              >
                <Gavel className="w-3.5 h-3.5" />
                <span>Draft Affidavit</span>
              </button>
              <button
                type="button"
                onClick={() => setShowOverrideBox(!showOverrideBox)}
                className="py-2.5 px-3 text-xs font-semibold text-[#92400E] bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FDE68A] rounded-xl flex items-center justify-center gap-1.5 min-h-[40px]"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Override Track</span>
              </button>
            </div>

            {showOverrideBox && (
              <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3 space-y-2 text-xs">
                <select
                  value={overrideTrack}
                  onChange={(e) => setOverrideTrack(e.target.value as CaseTrack)}
                  className="w-full px-2.5 py-2 bg-white border border-[#CBD5E1] rounded-lg"
                >
                  <option value="INVESTIGATION_TO_ADT">INVESTIGATION_TO_ADT (Prosecution)</option>
                  <option value="ADR_RECONCILIATION">ADR_RECONCILIATION (IHADR)</option>
                  <option value="REJECT_OR_REDIRECT">REJECT_OR_REDIRECT (Close / Redirect)</option>
                </select>
                <textarea
                  rows={2}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Mandatory statutory reason for Fair Administrative Action log..."
                  className="w-full px-2.5 py-2 bg-white border border-[#CBD5E1] rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleOverrideSubmit}
                  className="w-full py-2 font-semibold text-white bg-[#92400E] rounded-lg"
                >
                  Record Track Override
                </button>
              </div>
            )}
          </div>

          {/* Add Investigation Notes */}
          <div className="surface-card rounded-2xl p-5 space-y-3 text-xs">
            <h3 className="font-display text-base font-bold text-[#0B1F3A] flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 text-[#0F766E]" />
              <span>Investigation Notes</span>
            </h3>
            <form onSubmit={handleSaveNote} className="space-y-2">
              <textarea
                rows={3}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Record witness interview notes, bank statement verification, or procedural observations..."
                className="w-full px-3 py-2 surface-inset rounded-xl text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
              />
              <button
                type="submit"
                disabled={isSavingNote || !noteInput.trim()}
                className="w-full py-2.5 font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl disabled:opacity-50"
              >
                {isSavingNote ? 'Saving Note...' : 'Add Investigation Note'}
              </button>
            </form>

            {caseItem.investigationNotes && caseItem.investigationNotes.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#E2E8F0] max-h-48 overflow-y-auto pr-1">
                {caseItem.investigationNotes.map((n) => (
                  <div key={n.id} className="surface-inset rounded-xl p-3 space-y-1">
                    <div className="flex items-center justify-between font-mono text-[10px] text-[#64748B]">
                      <span className="font-semibold text-[#0B1F3A]">{n.authorName}</span>
                      <span>{n.createdAt.slice(0, 16).replace('T', ' ')}</span>
                    </div>
                    <p className="text-[#334155] leading-relaxed">{n.note}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ADT Cause & Compliance */}
          <div className="surface-card rounded-2xl p-5 space-y-3 text-xs">
            <h3 className="font-display text-base font-bold text-[#0B1F3A]">
              ADT Cause &amp; Compliance Tracker
            </h3>
            <input
              type="text"
              value={adtCauseInput}
              onChange={(e) => setAdtCauseInput(e.target.value)}
              placeholder="e.g. ADT Cause No. 118 of 2026"
              className="w-full px-3 py-2 font-mono surface-inset rounded-xl"
            />
            <select
              value={adtCompliance}
              onChange={(e) =>
                setAdtCompliance(e.target.value as CaseRecord['adtComplianceStatus'])
              }
              className="w-full px-3 py-2 surface-inset rounded-xl"
            >
              <option value="pending_filing">Affidavit Drafted / Pending ADT Filing</option>
              <option value="plea_taken">Disciplinary Cause Assigned &amp; Plea Taken</option>
              <option value="hearing_ongoing">Tribunal Hearing Ongoing</option>
              <option value="orders_issued">Judgment &amp; Sentence / Orders Issued</option>
              <option value="complied">Sentence / Restitution Fully Complied</option>
            </select>
            <button
              type="button"
              onClick={handleSaveAdtCause}
              className="w-full py-2.5 font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl"
            >
              Save ADT Cause &amp; Milestone
            </button>
          </div>

          {/* Case Audit Log */}
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-[#0B1F3A]">Case Audit Trail</h3>
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {caseItem.auditLogs.map((log) => (
                <div key={log.id} className="surface-inset rounded-xl p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between font-mono text-[10px] text-[#64748B]">
                    <span>{log.actorName}</span>
                    <span>{log.createdAt.slice(0, 16).replace('T', ' ')}</span>
                  </div>
                  <div className="font-semibold text-[#0B1F3A]">{log.action}</div>
                  {log.previousState && (
                    <div className="font-mono text-[11px] text-[#0F766E]">
                      {log.previousState} → {log.newState}
                    </div>
                  )}
                  {log.overrideReason && (
                    <div className="text-[#92400E] italic">
                      Justification: &ldquo;{log.overrideReason}&rdquo;
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Generated Statutory Document Modal (Notice / Affidavit) */}
      {docModal && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="font-display text-lg font-bold text-[#0B1F3A]">{docModal.title}</h3>
              <button
                type="button"
                onClick={() => setDocModal(null)}
                className="p-2 text-[#64748B] hover:text-[#0B1F3A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="surface-inset rounded-xl p-5 text-xs font-mono text-[#0B1F3A] whitespace-pre-wrap leading-relaxed">
              {docModal.body}
            </pre>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2.5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl"
              >
                Print / Export Official Draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
