import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Lock,
  MessageSquare,
  Printer,
  Search,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { DICTIONARY } from '../../i18n/dictionary';
import {
  useCasesQuery,
  useCitizenCaseQuery,
  useUploadEvidenceMutation,
} from '../../services/cases.service';
import { CitizenCaseView, Language, UserProfile } from '../../types/acc';

interface CaseTrackerProps {
  lang: Language;
  currentUser: UserProfile | null;
  activeTrackingCode: string;
  onSelectTrackingCode: (code: string) => void;
}

export function CaseTracker({
  lang,
  currentUser,
  activeTrackingCode,
  onSelectTrackingCode,
}: CaseTrackerProps) {
  const t = DICTIONARY[lang];
  const [searchInput, setSearchInput] = useState(activeTrackingCode);
  const [showPrintableModal, setShowPrintableModal] = useState(false);
  const [uploadDocTarget, setUploadDocTarget] = useState<string | null>(null);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  const { data: myCasesRaw = [] } = useCasesQuery(Boolean(currentUser));
  const myCases = myCasesRaw as CitizenCaseView[];

  const effectiveRef = activeTrackingCode || myCases[0]?.trackingCode || '';
  const {
    data: selectedCase,
    isLoading,
    error,
  } = useCitizenCaseQuery(effectiveRef || null);

  const uploadMutation = useUploadEvidenceMutation();

  useEffect(() => {
    if (activeTrackingCode) {
      setSearchInput(activeTrackingCode);
    } else if (myCases[0]?.trackingCode) {
      setSearchInput(myCases[0].trackingCode);
      onSelectTrackingCode(myCases[0].trackingCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTrackingCode, myCases.length]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    onSelectTrackingCode(searchInput.trim().toUpperCase());
  };

  const handleFileChosen = async (docType: string, file: File | undefined) => {
    if (!selectedCase || !file) return;
    setUploadMsg(null);
    try {
      await uploadMutation.mutateAsync({
        caseId: selectedCase.id,
        docType,
        file,
      });
      setUploadMsg(`Uploaded ${file.name} (${docType}) to registry file ${selectedCase.fileRefNo}.`);
      setUploadDocTarget(null);
    } catch (err) {
      setUploadMsg(err instanceof Error ? err.message : 'Unable to upload evidence file.');
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Search & Signed-In Case Switcher */}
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
                placeholder="ACC-TRK-... or File Ref"
                className="pl-9 pr-3 py-2.5 text-sm font-mono surface-inset rounded-xl w-full sm:w-64"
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

        {myCases.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E2E8F0] text-xs">
            <span className="text-[#64748B] font-medium">
              {lang === 'en' ? 'Your Complaints:' : 'Majalada Yako:'}
            </span>
            {myCases.slice(0, 6).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSearchInput(c.trackingCode);
                  onSelectTrackingCode(c.trackingCode);
                }}
                className={`px-3 py-1.5 font-mono rounded-lg transition-colors ${
                  selectedCase?.id === c.id
                    ? 'bg-[#0B1F3A] text-white'
                    : 'surface-inset text-[#334155] hover:bg-white'
                }`}
              >
                {c.trackingCode}
              </button>
            ))}
          </div>
        )}
      </div>

      {!effectiveRef && !isLoading && (
        <div className="surface-card rounded-2xl p-10 text-center space-y-2">
          <div className="font-display text-lg font-bold text-[#0B1F3A]">
            Enter a Tracking Code or File Reference
          </div>
          <p className="text-xs text-[#64748B]">
            Enter the tracking number issued when your complaint was registered (for example, ACC-TRK-XXXX or ACC/2026/...) to view live DPA 2019-protected status updates.
          </p>
        </div>
      )}

      {isLoading && (
        <div className="surface-card rounded-2xl p-10 text-center text-sm text-[#64748B]">
          Loading sanitized citizen case record from registry...
        </div>
      )}

      {error && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-2xl p-6 text-sm flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{error instanceof Error ? error.message : 'Unable to locate case file.'}</span>
        </div>
      )}

      {selectedCase && (
        <>
          {/* Key Case Header + Visual Case Timeline */}
          <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-[#E2E8F0] pb-5">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#0F766E] font-semibold tabular-nums">
                  <span>{selectedCase.fileRefNo}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedCase.trackingCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedCase.classificationCategory}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    DPA 2019 Protected
                  </span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B1F3A]">
                  {selectedCase.complainantDisplay} vs. {selectedCase.respondentName}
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

            {/* Complaint ID, Current Status, Assigned Division, Expected Next Action */}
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
                  {selectedCase.adtCauseNumber || `Target Date: ${selectedCase.deadlineDate}`}
                </div>
              </div>

              <div className="surface-inset rounded-xl p-4 space-y-1">
                <div className="text-[#64748B] flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#0F766E]" />
                  <span>Assigned Division</span>
                </div>
                <div className="font-semibold text-sm text-[#0B1F3A]">
                  {selectedCase.assignedDivisionLabel}
                </div>
                <div className="text-[#64748B]">{selectedCase.county} County</div>
              </div>

              <div className="surface-inset rounded-xl p-4 space-y-1">
                <div className="text-[#64748B]">Expected Next Action</div>
                <div className="font-semibold text-[#0B1F3A] leading-snug">
                  {selectedCase.expectedNextAction}
                </div>
              </div>
            </div>

            {/* 5-Stage Visual Case Timeline */}
            <div className="space-y-3">
              <div className="text-xs font-semibold text-[#475569]">
                {lang === 'en' ? 'Case Progress Timeline' : 'Hatua za Mwenendo wa Kesi'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                {selectedCase.timeline.map((stage, idx) => (
                  <div
                    key={stage.stage}
                    className={`p-4 rounded-xl border transition-colors flex flex-col justify-between space-y-2 ${
                      stage.current
                        ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                        : stage.completed
                        ? 'bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]'
                        : 'surface-inset text-[#64748B]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="font-bold">0{idx + 1}</span>
                      {stage.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-[#0F766E]" />
                      ) : stage.current ? (
                        <Clock className="w-4 h-4 text-[#C9A227]" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5 opacity-40" />
                      )}
                    </div>
                    <div>
                      <div className="text-sm font-bold">
                        {lang === 'en' ? stage.labelEn : stage.labelSw}
                      </div>
                      {stage.timestamp && (
                        <div
                          className={`text-[10px] font-mono mt-1 ${
                            stage.current ? 'text-[#CBD5E1]' : 'opacity-80'
                          }`}
                        >
                          {stage.timestamp.slice(0, 10)}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Plain Language Summary */}
            <div className="surface-inset rounded-xl p-4 sm:p-5 space-y-1.5">
              <div className="text-xs font-semibold text-[#0F766E]">
                {lang === 'en' ? 'Official Registry Case Summary' : 'Muhtasari wa Kesi'}
              </div>
              <p className="text-sm text-[#0B1F3A] leading-relaxed">
                {lang === 'en' ? selectedCase.summaryEn : selectedCase.summarySw}
              </p>
              {selectedCase.redirectInstitution && (
                <div className="pt-1.5 text-xs font-semibold text-[#B45309]">
                  Redirection Notice: {selectedCase.redirectInstitution}
                </div>
              )}
            </div>
          </div>

          {uploadMsg && (
            <div className="bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E] rounded-xl px-4 py-3 text-xs font-semibold">
              {uploadMsg}
            </div>
          )}

          {/* Bottom 2-Column Split: Evidence + Updates & Communications */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 surface-card rounded-2xl p-6 space-y-4">
              <h3 className="font-display text-lg font-bold text-[#0B1F3A]">
                {t.tracker.missingTitle}
              </h3>

              {selectedCase.missingDocs.length === 0 ? (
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
                  {selectedCase.missingDocs.map((doc) => (
                    <div
                      key={doc}
                      className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-[#92400E] font-medium">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>{doc}</span>
                        </div>
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-lg transition-colors shrink-0 cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>
                            {uploadMutation.isPending && uploadDocTarget === doc
                              ? 'Uploading...'
                              : 'Upload File'}
                          </span>
                          <input
                            type="file"
                            accept="image/*,.pdf"
                            onChange={(e) => {
                              setUploadDocTarget(doc);
                              handleFileChosen(doc, e.target.files?.[0]);
                              e.target.value = '';
                            }}
                            className="sr-only"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
                <div className="text-xs font-semibold text-[#475569]">
                  {lang === 'en' ? 'Evidence Logged on File' : 'Nakala Zilizopakiwa'}
                </div>
                {selectedCase.evidenceFiles.length === 0 ? (
                  <div className="text-xs text-[#64748B]">No files uploaded yet.</div>
                ) : (
                  selectedCase.evidenceFiles.map((ev) => (
                    <div
                      key={ev.id}
                      className="text-xs flex items-center justify-between gap-2 text-[#334155] py-1.5 border-b border-[#E2E8F0]"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <FileText className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                        <span className="truncate">{ev.docType}</span>
                      </span>
                      {ev.signedUrl ? (
                        <a
                          href={ev.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[#0F766E] hover:underline shrink-0"
                        >
                          <span>{ev.fileName}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="font-mono text-[#64748B] shrink-0">{ev.fileName}</span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="lg:col-span-7 surface-card rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#0B1F3A]">
                  {t.tracker.smsTitle}
                </h3>
                <span className="text-xs font-mono text-[#64748B]">Registry Updates &amp; Comms</span>
              </div>

              <div className="space-y-3">
                {selectedCase.communicationHistory.map((msg) => (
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

              <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
                <div className="text-xs font-semibold text-[#475569]">Case Status History</div>
                <div className="space-y-2">
                  {selectedCase.updates.map((u) => (
                    <div
                      key={u.id}
                      className="text-xs flex items-center justify-between gap-2 surface-inset rounded-lg px-3 py-2"
                    >
                      <span className="font-medium text-[#0B1F3A]">{u.action}</span>
                      <span className="font-mono text-[#64748B] shrink-0">
                        {u.createdAt.slice(0, 10)}
                      </span>
                    </div>
                  ))}
                </div>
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
                    <div>Complainant: {selectedCase.complainantDisplay}</div>
                    <div>County: {selectedCase.county}</div>
                    <div>Respondent: {selectedCase.respondentName}</div>
                    <div>LSK No: {selectedCase.respondentLskRaw}</div>
                  </div>
                  <div className="border-t border-[#E2E8F0] pt-3">
                    <div className="font-semibold mb-1">Summary:</div>
                    <p className="leading-relaxed">{selectedCase.summaryEn}</p>
                  </div>
                  <div className="border-t border-[#E2E8F0] pt-3">
                    <div className="font-semibold mb-1">Signed Declaration &amp; Disclosure Consent:</div>
                    <p className="italic">{t.intake.declarationText}</p>
                    <div className="mt-2 font-semibold text-sm">
                      Signed: {selectedCase.declarationSignature} ·{' '}
                      <span className="font-mono text-xs">
                        {selectedCase.declarationSignedAt.slice(0, 10)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
