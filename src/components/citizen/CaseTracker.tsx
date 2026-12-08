import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  MessageSquare,
  Printer,
  Search,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { DICTIONARY } from '../../i18n/dictionary';
import {
  getAssignedOfficerName,
  getCaseClassificationCategory,
  getCaseDeadline,
  getCasePriorityScore,
  getRecommendedActions,
} from '../../lib/caseHelpers';
import { CaseRecord, CaseStatus, Language } from '../../types/acc';

interface CaseTrackerProps {
  lang: Language;
  cases: CaseRecord[];
  activeTrackingCode: string;
  onSelectTrackingCode: (code: string) => void;
  onUploadMissingDoc: (caseId: string, docName: string) => Promise<void> | void;
}

const TIMELINE_STAGES: { id: string; labelEn: string; labelSw: string; descEn: string }[] = [
  { id: 'submitted', labelEn: 'Submitted', labelSw: 'Imewasilishwa', descEn: 'Digital Help Form & Reference logged' },
  { id: 'ai_review', labelEn: 'AI Review', labelSw: 'Ukaguzi wa AI', descEn: 'SOPPEC classification & priority scored' },
  { id: 'investigation', labelEn: 'Investigation', labelSw: 'Uchunguzi', descEn: 'Counsel inquiry & advocate response' },
  { id: 'hearing', labelEn: 'Hearing', labelSw: 'Usikilizwaji', descEn: 'IHADR mediation or ADT plea & hearing' },
  { id: 'resolution', labelEn: 'Resolution', labelSw: 'Uamuzi', descEn: 'Judgment, restitution & compliance' },
];

function getStageIndex(status: CaseStatus): number {
  switch (status) {
    case 'RECEIVED':
      return 1; // Submitted + AI Review completed/active
    case 'UNDER_REVIEW':
    case 'AWAITING_ADVOCATE_RESPONSE':
      return 2;
    case 'IHADR_MEDIATION':
    case 'PROSECUTION_ADT':
    case 'ADT_HEARING_AND_COMPLIANCE':
      return 3;
    case 'RESOLVED':
    case 'REJECTED_CLOSED':
      return 4;
    default:
      return 0;
  }
}

export function CaseTracker({
  lang,
  cases,
  activeTrackingCode,
  onSelectTrackingCode,
  onUploadMissingDoc,
}: CaseTrackerProps) {
  const t = DICTIONARY[lang];
  const [searchInput, setSearchInput] = useState(activeTrackingCode);
  const [showPrintableModal, setShowPrintableModal] = useState(false);

  const selectedCase =
    cases.find(
      (c) =>
        c.trackingCode.toLowerCase() === activeTrackingCode.toLowerCase() ||
        c.fileRefNo.toLowerCase() === activeTrackingCode.toLowerCase()
    ) ?? cases[0];

  const currentStageIdx = getStageIndex(selectedCase.status);
  const assignedOfficer = getAssignedOfficerName(selectedCase);
  const nextActions = getRecommendedActions(selectedCase);
  const deadline = getCaseDeadline(selectedCase);
  const category = getCaseClassificationCategory(selectedCase);
  const priorityScore = getCasePriorityScore(selectedCase);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    onSelectTrackingCode(searchInput.trim());
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Search & Case Switcher */}
      <div className="surface-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A]">
              {lang === 'en' ? 'Complaint Tracking & Case Timeline' : t.tracker.title}
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] mt-1">{t.tracker.subtitle}</p>
          </div>
          <form onSubmit={handleLookup} className="flex items-center gap-2">
            <div className="relative flex-1 sm:flex-none">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-3" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="ACC-TRK-8841"
                className="pl-9 pr-3 py-2.5 text-sm font-mono surface-inset rounded-xl w-full sm:w-56"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl whitespace-nowrap min-h-[42px]"
            >
              {t.home.trackButton}
            </button>
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E2E8F0] text-xs">
          <span className="text-[#64748B] font-medium">
            {lang === 'en' ? 'Your Registry Files:' : 'Majalada:'}
          </span>
          {cases.slice(0, 6).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setSearchInput(c.trackingCode);
                onSelectTrackingCode(c.trackingCode);
              }}
              className={`px-3 py-1.5 font-mono rounded-lg transition-colors ${
                selectedCase.id === c.id
                  ? 'bg-[#0B1F3A] text-white'
                  : 'surface-inset text-[#334155] hover:bg-white'
              }`}
            >
              {c.trackingCode}
            </button>
          ))}
        </div>
      </div>

      {/* Key Case Header + Visual Case Timeline */}
      <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-[#E2E8F0] pb-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#0F766E] font-semibold tabular-nums">
              <span>{selectedCase.fileRefNo}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedCase.trackingCode}</span>
              <span aria-hidden="true">·</span>
              <span>{category}</span>
              <span aria-hidden="true">·</span>
              <span>Priority {priorityScore}/100</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B1F3A]">
              {selectedCase.complainantName} vs. {selectedCase.respondentNameRaw}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setShowPrintableModal(true)}
            className="surface-inset hover:bg-white inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B1F3A] rounded-xl shrink-0 min-h-[40px]"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t.tracker.printForm}</span>
          </button>
        </div>

        {/* Complaint ID, Current Status, Assigned Officer, Expected Next Action */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="surface-inset rounded-xl p-4 space-y-1">
            <div className="text-[#64748B]">Complaint ID</div>
            <div className="font-mono font-bold text-sm text-[#0B1F3A] tabular-nums">
              {selectedCase.fileRefNo}
            </div>
            <div className="font-mono text-[#64748B]">{selectedCase.trackingCode}</div>
          </div>

          <div className="surface-inset rounded-xl p-4 space-y-1">
            <div className="text-[#64748B]">Current Status</div>
            <div className="font-mono font-bold text-sm text-[#0F766E]">
              {selectedCase.status.replace(/_/g, ' ')}
            </div>
            <div className="text-[#475569]">
              {selectedCase.adtCauseNumber || `Target Deadline: ${deadline}`}
            </div>
          </div>

          <div className="surface-inset rounded-xl p-4 space-y-1">
            <div className="text-[#64748B] flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Assigned Officer</span>
            </div>
            <div className="font-semibold text-sm text-[#0B1F3A]">{assignedOfficer}</div>
            <div className="text-[#64748B]">Review &amp; Investigation Division</div>
          </div>

          <div className="surface-inset rounded-xl p-4 space-y-1">
            <div className="text-[#64748B]">Expected Next Action</div>
            <div className="font-semibold text-[#0B1F3A] leading-snug">
              {nextActions[0]}
            </div>
          </div>
        </div>

        {/* Visual Case Timeline: Submitted -> AI Review -> Investigation -> Hearing -> Resolution */}
        <div className="space-y-3">
          <div className="text-xs font-semibold text-[#475569]">
            {lang === 'en' ? 'Case Progress Timeline' : 'Hatua za Mwenendo wa Kesi'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            {TIMELINE_STAGES.map((stage, idx) => {
              const isCompleted = idx < currentStageIdx;
              const isCurrent = idx === currentStageIdx;
              return (
                <div
                  key={stage.id}
                  className={`p-4 rounded-xl border transition-colors flex flex-col justify-between space-y-2 ${
                    isCurrent
                      ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                      : isCompleted
                      ? 'bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]'
                      : 'surface-inset text-[#64748B]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="font-bold">0{idx + 1}</span>
                    {isCompleted ? (
                      <CheckCircle2 className="w-4 h-4 text-[#0F766E]" />
                    ) : isCurrent ? (
                      <Clock className="w-4 h-4 text-[#C9A227]" />
                    ) : (
                      <ArrowRight className="w-3.5 h-3.5 opacity-40" />
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-bold">
                      {lang === 'en' ? stage.labelEn : stage.labelSw}
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 leading-snug ${
                        isCurrent ? 'text-[#CBD5E1]' : 'opacity-85'
                      }`}
                    >
                      {stage.descEn}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Plain Language AI Summary */}
        <div className="surface-inset rounded-xl p-4 sm:p-5 space-y-1.5">
          <div className="text-xs font-semibold text-[#0F766E]">
            {lang === 'en'
              ? `AI Case Summary (${Math.round(selectedCase.aiAssessment.confidence * 100)}% Confidence)`
              : 'Muhtasari wa Kesi'}
          </div>
          <p className="text-sm text-[#0B1F3A] leading-relaxed">
            {lang === 'en'
              ? selectedCase.aiAssessment.summaryEn
              : selectedCase.aiAssessment.summarySw}
          </p>
          {selectedCase.aiAssessment.redirectInstitution && (
            <div className="pt-1.5 text-xs font-semibold text-[#B45309]">
              Redirection Notice: {selectedCase.aiAssessment.redirectInstitution}
            </div>
          )}
        </div>
      </div>

      {/* Bottom 2-Column Split: Missing Evidence + SMS/WhatsApp Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 surface-card rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#0B1F3A]">
            {t.tracker.missingTitle}
          </h3>
          {selectedCase.aiAssessment.missingDocs.length === 0 ? (
            <div className="bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E] rounded-xl p-4 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'en'
                  ? 'No outstanding copies requested. Your file is complete.'
                  : 'Hakuna nakala zinazokosekana.'}
              </span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {selectedCase.aiAssessment.missingDocs.map((doc) => (
                <div
                  key={doc}
                  className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2 text-[#92400E] font-medium">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{doc}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUploadMissingDoc(selectedCase.id, doc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-lg transition-colors shrink-0 min-h-[34px]"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{lang === 'en' ? 'Upload' : 'Pakia'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
            <div className="text-xs font-semibold text-[#475569]">
              {lang === 'en' ? 'Evidence Logged on File' : 'Nakala Zilizopakiwa'}
            </div>
            {selectedCase.evidenceFiles.map((ev) => (
              <div
                key={ev.id}
                className="text-xs flex items-center justify-between gap-2 text-[#334155] py-1.5 border-b border-[#E2E8F0]"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  <span className="truncate">{ev.docType}</span>
                </span>
                <span className="font-mono text-[#64748B] shrink-0">{ev.fileName}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-[#0B1F3A]">
              {t.tracker.smsTitle}
            </h3>
            <span className="text-xs font-mono text-[#64748B]">Registry Notification Log</span>
          </div>

          <div className="space-y-3">
            {selectedCase.smsFeed.map((msg) => (
              <div key={msg.id} className="surface-inset rounded-xl p-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#64748B] font-mono">
                  <span className="flex items-center gap-1.5 font-semibold text-[#0F766E]">
                    <MessageSquare className="w-3.5 h-3.5" />
                    {msg.channel} · {msg.recipientMasked}
                  </span>
                  <span>{msg.sentAt.slice(0, 16).replace('T', ' ')} UTC</span>
                </div>
                <p className="text-xs text-[#0B1F3A] leading-relaxed">
                  {lang === 'en' ? msg.messageEn : msg.messageSw}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Printable Official ACC Help Form Modal */}
      {showPrintableModal && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-4 shadow-2xl">
            <div className="no-print flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="font-display text-lg font-bold text-[#0B1F3A]">
                {lang === 'en' ? 'Printable Digital ACC Help Form' : 'Fomu Rasmi ya ACC ya Kuchapisha'}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B1F3A] rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{lang === 'en' ? 'Print / PDF' : 'Chapisha'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintableModal(false)}
                  className="p-2 text-[#64748B] hover:text-[#0B1F3A]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-4 text-xs text-[#0B1F3A]">
              <div className="text-center border-b border-[#E2E8F0] pb-3">
                <div className="font-bold uppercase tracking-wider">Republic of Kenya</div>
                <div className="font-display text-lg font-bold">{t.institutionName}</div>
                <div className="text-[#475569]">
                  {t.registryAddress} · {t.registryEmail}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
                <div>File Ref: {selectedCase.fileRefNo}</div>
                <div>Tracking Code: {selectedCase.trackingCode}</div>
                <div>Complainant: {selectedCase.complainantName}</div>
                <div>County: {selectedCase.county}</div>
                <div>Respondent: {selectedCase.respondentNameRaw}</div>
                <div>LSK No: {selectedCase.respondentLskRaw}</div>
              </div>
              <div className="border-t border-[#E2E8F0] pt-3">
                <div className="font-semibold mb-1">Complaint Particulars:</div>
                <p className="leading-relaxed">{selectedCase.complaintText}</p>
              </div>
              <div className="border-t border-[#E2E8F0] pt-3">
                <div className="font-semibold mb-1">Signed Declaration &amp; Disclosure Consent:</div>
                <p className="italic">{t.intake.declarationText}</p>
                <div className="mt-2 font-semibold text-sm">
                  Signed: {selectedCase.declarationSignature} ·{' '}
                  <span className="font-mono text-xs">{selectedCase.declarationSignedAt.slice(0, 10)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
