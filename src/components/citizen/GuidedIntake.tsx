import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Download,
  FileCheck2,
  Lock,
  Search,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { DICTIONARY } from '../../i18n/dictionary';
import { maskKenyanPii } from '../../lib/piiMasking';
import { useVerifyAdvocateMutation } from '../../services/advocates.service';
import {
  useSubmitCaseMutation,
  VoiceTranscriptionResult,
} from '../../services/cases.service';
import {
  Advocate,
  CitizenCaseView,
  Language,
  MatterCategory,
  RespondentCategory,
  StructuredMatterDetails,
  UserProfile,
} from '../../types/acc';
import { VoiceIntakeButton } from './VoiceIntakeButton';

interface GuidedIntakeProps {
  lang: Language;
  currentUser: UserProfile | null;
  initialAdvocate: Advocate | null;
  initialRawQuery?: string;
  onCaseSubmitted: (citizenView: CitizenCaseView) => void;
}

const KENYAN_COUNTIES = [
  'Nairobi',
  'Mombasa',
  'Kisumu',
  'Nakuru',
  'Uasin Gishu',
  'Kiambu',
  'Machakos',
  'Nyeri',
  'Kilifi',
  'Kakamega',
  'Kisii',
  'Meru',
];

const DOC_TYPES = [
  'National ID, Passport or other Identification document',
  'Authorization letter (Third-party complaint)',
  'Instruction notes',
  'Proof of payment (Receipts, M-Pesa statement, Bank statement, Cheques)',
  'Correspondence with advocate (Letters, Emails, Messages)',
  'Police abstract',
  'Title documents',
  'Contractual agreements',
  'Court documents',
];

const WIZARD_STEPS = [
  { num: 1, labelEn: '1. Complainant Info', labelSw: '1. Taarifa za Mlalamikaji' },
  { num: 2, labelEn: '2. Advocate Info', labelSw: '2. Taarifa za Wakili' },
  { num: 3, labelEn: '3. Complaint Details', labelSw: '3. Maelezo ya Kesi' },
  { num: 4, labelEn: '4. Upload Evidence', labelSw: '4. Pakia Ushahidi' },
  { num: 5, labelEn: '5. AI Review & Submit', labelSw: '5. Ukaguzi wa AI na Tuma' },
] as const;

const intakeSchema = z.object({
  complainantTitle: z.string().min(1),
  complainantName: z.string().min(3, 'Complainant full name is required'),
  complainantPhone: z.string().min(9, 'Valid mobile phone number is required'),
  complainantIdNumber: z.string().optional(),
  complainantPostalAddress: z.string().optional(),
  county: z.string().min(2),
  subCounty: z.string().optional(),
  isThirdPartyFiling: z.boolean(),
  thirdPartyRelation: z.string().optional(),
  respondentCategory: z.enum(['private_advocate', 'judicial_officer', 'court_staff', 'state_counsel']),
  respondentNameRaw: z.string().min(2, 'Advocate or respondent name is required'),
  respondentLskRaw: z.string().optional(),
  advocateSuedForFees: z.enum(['yes', 'no', 'unknown']),
  feeDisputeOnlyAmount: z.boolean(),
  matterCategory: z.enum(['general', 'succession', 'road_accident', 'conveyancing', 'other']),
  priorWrittenComplaint: z.boolean(),
  newAdvocateContactConsent: z.boolean(),
  complaintText: z.string().min(20, 'Complaint particulars must be at least 20 characters'),
  declarationAccepted: z.boolean(),
  declarationSignature: z.string().min(3, 'Electronic signature is required'),
});

type IntakeFormValues = z.infer<typeof intakeSchema>;

export function GuidedIntake({
  lang,
  currentUser,
  initialAdvocate,
  initialRawQuery,
  onCaseSubmitted,
}: GuidedIntakeProps) {
  const t = DICTIONARY[lang];
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [selectedAdvocate, setSelectedAdvocate] = useState<Advocate | null>(initialAdvocate);
  const [advSuggestions, setAdvSuggestions] = useState<Advocate[]>([]);
  const [structuredDetails, setStructuredDetails] = useState<StructuredMatterDetails>({
    relationshipToAdvocate: 'client',
    lawFirmSize: '2_to_10',
  });
  const [desiredRemedies, setDesiredRemedies] = useState<string[]>([
    'refund_account',
    'explanation_update',
  ]);
  const [selectedDocType, setSelectedDocType] = useState(DOC_TYPES[3]);
  const [uploadedFiles, setUploadedFiles] = useState<
    { id: string; docType: string; file: File; sizeKb: number }[]
  >([]);
  const [authorizationLetterAttached, setAuthorizationLetterAttached] = useState(false);

  const verifyMutation = useVerifyAdvocateMutation();
  const submitMutation = useSubmitCaseMutation();

  const form = useForm<IntakeFormValues>({
    resolver: zodResolver(intakeSchema),
    defaultValues: {
      complainantTitle: 'Mr',
      complainantName: currentUser?.fullName || '',
      complainantPhone: currentUser?.phone || '',
      complainantIdNumber: '',
      complainantPostalAddress: '',
      county: 'Nairobi',
      subCounty: '',
      isThirdPartyFiling: false,
      thirdPartyRelation: '',
      respondentCategory: 'private_advocate',
      respondentNameRaw: initialAdvocate?.fullName || initialRawQuery || '',
      respondentLskRaw: initialAdvocate?.lskPNumber || '',
      advocateSuedForFees: 'no',
      feeDisputeOnlyAmount: false,
      matterCategory: 'road_accident',
      priorWrittenComplaint: true,
      newAdvocateContactConsent: true,
      complaintText: '',
      declarationAccepted: false,
      declarationSignature: currentUser?.fullName || '',
    },
  });

  const watched = form.watch();

  // Live LSK advocate verification lookup when typing respondent name
  useEffect(() => {
    const q = watched.respondentNameRaw.trim();
    if (!q || q.length < 2 || (selectedAdvocate && selectedAdvocate.fullName === q)) {
      setAdvSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await verifyMutation.mutateAsync(q);
        setAdvSuggestions(res.results);
      } catch {
        setAdvSuggestions([]);
      }
    }, 280);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watched.respondentNameRaw]);

  const handleVoiceTranscribed = async (result: VoiceTranscriptionResult) => {
    const combinedText = result.transcript || result.summaryNarrative;
    if (combinedText) {
      form.setValue('complaintText', combinedText, { shouldValidate: true });
    }
    if (result.suggestedMatterCategory) {
      form.setValue('matterCategory', result.suggestedMatterCategory);
    }
    if (result.suggestedCounty && KENYAN_COUNTIES.includes(result.suggestedCounty)) {
      form.setValue('county', result.suggestedCounty);
    }
    if (result.suggestedAdvocateName) {
      form.setValue('respondentNameRaw', result.suggestedAdvocateName);
      try {
        const lookup = await verifyMutation.mutateAsync(result.suggestedAdvocateName);
        if (lookup.results[0]) {
          setSelectedAdvocate(lookup.results[0]);
          form.setValue('respondentNameRaw', lookup.results[0].fullName);
          form.setValue('respondentLskRaw', lookup.results[0].lskPNumber || 'Pending Verification');
        }
      } catch {
        // Keep suggested advocate name even if not matched on LSK roll
      }
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const added = Array.from(files).map((f, idx) => ({
      id: `up-${Date.now()}-${idx}`,
      docType: selectedDocType,
      file: f,
      sizeKb: Math.max(1, Math.round(f.size / 1024)),
    }));
    if (selectedDocType.toLowerCase().includes('authorization')) {
      setAuthorizationLetterAttached(true);
    }
    setUploadedFiles((prev) => [...prev, ...added]);
    e.target.value = '';
  };

  const toggleRemedy = (id: string) => {
    setDesiredRemedies((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const piiPreview = maskKenyanPii(
    `${watched.complaintText}\nID: ${watched.complainantIdNumber || ''} · Phone: ${watched.complainantPhone}`
  );

  const validateAndGoTo = async (targetStep: 1 | 2 | 3 | 4 | 5) => {
    setValidationError(null);
    if (targetStep > 1 && step === 1) {
      const ok = await form.trigger(['complainantName', 'complainantPhone']);
      if (!ok) {
        setValidationError('Please enter Complainant Full Name and Mobile Phone number.');
        return;
      }
      if (watched.isThirdPartyFiling && !watched.thirdPartyRelation?.trim()) {
        setValidationError('Please specify your authority/relationship for third-party filing.');
        return;
      }
    }
    if (targetStep > 2 && step === 2) {
      const ok = await form.trigger(['respondentNameRaw']);
      if (!ok) {
        setValidationError('Please provide the Advocate or Respondent name.');
        return;
      }
    }
    if (targetStep > 3 && step === 3) {
      const ok = await form.trigger(['complaintText']);
      if (!ok) {
        setValidationError('Please describe your complaint particulars (at least 20 characters).');
        return;
      }
    }
    setStep(targetStep);
  };

  const onSubmitFinal = async (values: IntakeFormValues) => {
    setValidationError(null);
    if (!values.declarationAccepted) {
      setValidationError(
        'Please accept the Statutory Declaration & Disclosure Consent before submitting.'
      );
      return;
    }

    const payload = {
      complainantName: values.complainantName,
      complainantPhone: values.complainantPhone,
      complainantIdNumber: values.complainantIdNumber || 'Pending ID',
      county: values.county,
      advocateId: selectedAdvocate?.id ?? null,
      respondentNameRaw: values.respondentNameRaw,
      respondentLskRaw:
        values.respondentLskRaw || selectedAdvocate?.lskPNumber || 'Pending Verification',
      respondentPcStatus: selectedAdvocate?.pcStatus ?? 'unregistered_suspect',
      respondentCategory: values.respondentCategory,
      complaintText: values.complaintText,
      language: lang,
      isThirdPartyFiling: values.isThirdPartyFiling,
      thirdPartyRelation: values.thirdPartyRelation,
      authorizationLetterAttached,
      matterCategory: values.matterCategory,
      priorWrittenComplaint: values.priorWrittenComplaint,
      advocateSuedForFees: values.advocateSuedForFees,
      feeDisputeOnlyAmount: values.feeDisputeOnlyAmount,
      newAdvocateContactConsent: values.newAdvocateContactConsent,
      desiredRemedies,
      structuredMatterDetails: {
        ...structuredDetails,
        complainantTitle: values.complainantTitle,
        complainantPostalAddress: values.complainantPostalAddress,
        subCounty: values.subCounty,
      },
      declarationSignature: values.declarationSignature,
    };

    try {
      const res = await submitMutation.mutateAsync({
        payload,
        files: uploadedFiles.map((u) => ({ file: u.file, docType: u.docType })),
      });
      onCaseSubmitted(res.citizenView);
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Failed to submit complaint to ACC Registry.'
      );
    }
  };

  return (
    <div className="max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header & 5-Step Progress Indicator */}
      <div className="surface-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A]">
              {lang === 'en' ? 'Complaint Submission Wizard' : t.intake.title}
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] mt-1">{t.intake.subtitle}</p>
          </div>
          <div className="flex items-center gap-3 text-xs shrink-0">
            <a
              href="/assets/aistudio/HELP-FORM-ENGLISH-1_35d5f6c6.pdf"
              download="ACC-Help-Form-English.pdf"
              className="inline-flex items-center gap-1.5 px-3 py-2 surface-inset rounded-xl font-semibold text-[#0F766E] hover:bg-white"
            >
              <Download className="w-3.5 h-3.5" />
              <span>English Form PDF</span>
            </a>
            <a
              href="/assets/aistudio/HELP-FORM-KISWAHILI_8eb8ab9b.pdf"
              download="ACC-Help-Form-Kiswahili.pdf"
              className="inline-flex items-center gap-1.5 px-3 py-2 surface-inset rounded-xl font-semibold text-[#0F766E] hover:bg-white"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Kiswahili Form PDF</span>
            </a>
          </div>
        </div>

        {/* 5-Step Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-3 border-t border-[#E2E8F0]">
          {WIZARD_STEPS.map((s) => {
            const active = step === s.num;
            const completed = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => {
                  if (s.num < step) setStep(s.num);
                }}
                className={`text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors min-h-[42px] border ${
                  active
                    ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                    : completed
                    ? 'bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]'
                    : 'surface-inset text-[#64748B]'
                }`}
              >
                {lang === 'en' ? s.labelEn : s.labelSw}
              </button>
            );
          })}
        </div>
      </div>

      {validationError && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-xl px-4 py-3 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      <form onSubmit={form.handleSubmit(onSubmitFinal)}>
        {/* STEP 1: Complainant Information */}
        {step === 1 && (
          <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="border-b border-[#E2E8F0] pb-4">
              <h2 className="font-display text-xl font-bold text-[#0B1F3A]">
                Step 1: Complainant Information (Help Form Section One)
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                All Commission services are strictly free of charge under Cap 16.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">Title</label>
                <select
                  {...form.register('complainantTitle')}
                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                >
                  <option value="Mr">Mr / Bw</option>
                  <option value="Mrs">Mrs / Bi</option>
                  <option value="Miss">Miss / Binti</option>
                  <option value="Dr">Dr</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  {...form.register('complainantName')}
                  placeholder="Full legal name"
                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Mobile Phone (SMS Updates) *
                </label>
                <input
                  type="text"
                  {...form.register('complainantPhone')}
                  placeholder="+2547..."
                  className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  National ID / Passport / DL Number
                </label>
                <input
                  type="text"
                  {...form.register('complainantIdNumber')}
                  placeholder="ID or Passport No."
                  className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Postal Address
                </label>
                <input
                  type="text"
                  {...form.register('complainantPostalAddress')}
                  placeholder="P.O. Box..."
                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">County</label>
                <select
                  {...form.register('county')}
                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                >
                  {KENYAN_COUNTIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Sub-County / Town
                </label>
                <input
                  type="text"
                  {...form.register('subCounty')}
                  placeholder="e.g. Westlands"
                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Relationship to Advocate
                </label>
                <select
                  value={structuredDetails.relationshipToAdvocate || 'client'}
                  onChange={(e) =>
                    setStructuredDetails({
                      ...structuredDetails,
                      relationshipToAdvocate: e.target
                        .value as StructuredMatterDetails['relationshipToAdvocate'],
                    })
                  }
                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                >
                  <option value="client">Client / Mteja</option>
                  <option value="former_client">Former Client</option>
                  <option value="opposing_party">Opposing Party</option>
                  <option value="opposing_advocate">Opposing Advocate</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  {...form.register('isThirdPartyFiling')}
                  className="mt-1 h-4 w-4 rounded text-[#0F766E]"
                />
                <div>
                  <span className="block text-sm font-semibold text-[#0B1F3A]">
                    I am lodging this complaint on behalf of another person (Items 6–7)
                  </span>
                  <span className="block text-xs text-[#64748B] mt-0.5">
                    Attach a signed written Authorization Letter in Step 4.
                  </span>
                </div>
              </label>

              {watched.isThirdPartyFiling && (
                <input
                  type="text"
                  {...form.register('thirdPartyRelation')}
                  placeholder="Specify complainant’s full name & reason for filing on their behalf"
                  className="w-full px-4 py-2.5 text-sm surface-inset rounded-xl"
                />
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => validateAndGoTo(2)}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl min-h-[44px]"
              >
                <span>Next: Advocate Information</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Advocate Information & Jurisdiction Gate */}
        {step === 2 && (
          <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
            <h2 className="font-display text-xl font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-3">
              Step 2: Advocate Information &amp; Statutory Jurisdiction Check
            </h2>

            <div className="space-y-3">
              <label className="block text-sm font-semibold text-[#0B1F3A]">
                Who is the subject of your complaint?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {(
                  [
                    {
                      id: 'private_advocate',
                      title: 'Private Advocate / Firm',
                      desc: 'Enrolled advocate or law firm (ACC Statutory Mandate).',
                    },
                    {
                      id: 'judicial_officer',
                      title: 'Judge / Magistrate / Kadhi',
                      desc: 'Not handled by ACC (Redirects to JSC).',
                    },
                    {
                      id: 'court_staff',
                      title: 'Court Staff / Registry',
                      desc: 'Not handled by ACC (Redirects to JSC).',
                    },
                    {
                      id: 'state_counsel',
                      title: 'State Counsel',
                      desc: 'Not handled by ACC (Redirects to PSC / ODPP).',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      form.setValue('respondentCategory', opt.id as RespondentCategory)
                    }
                    className={`text-left p-4 rounded-xl border transition-colors ${
                      watched.respondentCategory === opt.id
                        ? 'bg-[#F0FDFA] border-2 border-[#0F766E] text-[#0B1F3A]'
                        : 'surface-inset text-[#334155] hover:bg-white'
                    }`}
                  >
                    <div className="font-semibold text-sm">{opt.title}</div>
                    <div className="text-xs text-[#64748B] mt-1">{opt.desc}</div>
                  </button>
                ))}
              </div>

              {watched.respondentCategory !== 'private_advocate' && (
                <div className="bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] rounded-xl p-4 text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    The Commission does not deal with complaints relating to State Counsel, Court Staff, Judges, or Magistrates. Continuing generates a statutory redirection notice.
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-3 pt-4 border-t border-[#E2E8F0]">
              <label className="block text-sm font-semibold text-[#0B1F3A]">
                Search Advocate / Law Firm (Live LSK Roll Verification) *
              </label>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="relative md:col-span-2">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={watched.respondentNameRaw}
                    onChange={(e) => {
                      form.setValue('respondentNameRaw', e.target.value);
                      setSelectedAdvocate(null);
                    }}
                    placeholder="Type advocate name, firm, or LSK P.105 number..."
                    className="w-full pl-10 pr-3 py-2.5 text-sm surface-inset rounded-xl"
                  />
                  {advSuggestions.length > 0 && !selectedAdvocate && (
                    <div className="mt-1.5 bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0] max-h-44 overflow-y-auto shadow-lg">
                      {advSuggestions.map((adv) => (
                        <button
                          key={adv.id}
                          type="button"
                          onClick={() => {
                            setSelectedAdvocate(adv);
                            form.setValue('respondentNameRaw', adv.fullName);
                            form.setValue('respondentLskRaw', adv.lskPNumber || 'Unregistered');
                            setAdvSuggestions([]);
                          }}
                          className="w-full text-left px-4 py-2.5 text-xs hover:bg-[#F8FAFC] flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-semibold text-[#0B1F3A]">{adv.fullName}</div>
                            <div className="text-[#64748B] font-mono">
                              {adv.lskPNumber || 'NO LSK'} · {adv.firmName}
                            </div>
                          </div>
                          <span className="font-semibold text-[#0F766E]">{adv.pcStatus}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  {...form.register('respondentLskRaw')}
                  placeholder="LSK Admission No. (if known)"
                  className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                />
              </div>

              {selectedAdvocate && (
                <div className="surface-inset rounded-xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-[#0B1F3A]">{selectedAdvocate.fullName}</span>
                    <span className="text-[#475569]">
                      {' '}
                      · {selectedAdvocate.firmName} · {t.statusLabels[selectedAdvocate.pcStatus]}
                    </span>
                  </div>
                  <span className="font-mono text-[#0F766E] font-semibold">
                    {selectedAdvocate.lskPNumber || 'UNREGISTERED'}
                  </span>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] space-y-4">
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#0B1F3A]">
                  Has the advocate already taken you to court for unpaid legal fees? (Item 11(i))
                </label>
                <div className="flex flex-wrap gap-2">
                  {(['no', 'yes', 'unknown'] as const).map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => form.setValue('advocateSuedForFees', val)}
                      className={`px-4 py-2 text-xs font-semibold rounded-xl border min-h-[40px] ${
                        watched.advocateSuedForFees === val
                          ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                          : 'surface-inset text-[#334155]'
                      }`}
                    >
                      {val === 'no' ? 'No' : val === 'yes' ? 'Yes — Court suit active' : 'I do not know'}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-start gap-3 cursor-pointer text-xs text-[#334155]">
                <input
                  type="checkbox"
                  {...form.register('feeDisputeOnlyAmount')}
                  className="mt-0.5 h-4 w-4 rounded text-[#0F766E]"
                />
                <span>
                  My complaint is strictly about calculating the exact legal fee amount under the Remuneration Order (High Court Taxation jurisdiction unless funds were withheld).
                </span>
              </label>
            </div>

            <div className="pt-2 flex justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#334155] surface-inset rounded-xl min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => validateAndGoTo(3)}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl min-h-[44px]"
              >
                <span>Next: Complaint Details</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Complaint Details, Voice Intake & Remedies */}
        {step === 3 && (
          <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
            <h2 className="font-display text-xl font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-3">
              Step 3: Complaint Details, Voice Intake &amp; Remedies
            </h2>

            {/* Real Gemini Voice Transcription Intake */}
            <VoiceIntakeButton lang={lang} onTranscribed={handleVoiceTranscribed} />

            <div className="space-y-3">
              <label className="block text-sm font-semibold text-[#0B1F3A]">
                Matter Category (Section Three &amp; Four)
              </label>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'road_accident', label: 'Road Accident / Insurance' },
                    { id: 'succession', label: 'Succession / Deceased Estate' },
                    { id: 'conveyancing', label: 'Land / Conveyancing' },
                    { id: 'general', label: 'General Civil / Criminal' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => form.setValue('matterCategory', cat.id as MatterCategory)}
                    className={`px-4 py-2 text-xs font-semibold rounded-xl border min-h-[40px] ${
                      watched.matterCategory === cat.id
                        ? 'bg-[#0F766E] text-white border-[#0F766E]'
                        : 'surface-inset text-[#334155]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {watched.matterCategory === 'road_accident' && (
                <div className="surface-inset rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="Insurance Company"
                    value={structuredDetails.insuranceCompany || ''}
                    onChange={(e) =>
                      setStructuredDetails({ ...structuredDetails, insuranceCompany: e.target.value })
                    }
                    className="px-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="Policy / Claim Number"
                    value={structuredDetails.policyOrClaimNumber || ''}
                    onChange={(e) =>
                      setStructuredDetails({
                        ...structuredDetails,
                        policyOrClaimNumber: e.target.value,
                      })
                    }
                    className="px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="Police Abstract / OB Ref"
                    value={structuredDetails.policeAbstractRef || ''}
                    onChange={(e) =>
                      setStructuredDetails({
                        ...structuredDetails,
                        policeAbstractRef: e.target.value,
                      })
                    }
                    className="px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="Court Case Number"
                    value={structuredDetails.courtCaseNumber || ''}
                    onChange={(e) =>
                      setStructuredDetails({
                        ...structuredDetails,
                        courtCaseNumber: e.target.value,
                      })
                    }
                    className="px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="Amount Awarded (KES)"
                    value={structuredDetails.amountAwardedKes || ''}
                    onChange={(e) =>
                      setStructuredDetails({
                        ...structuredDetails,
                        amountAwardedKes: e.target.value,
                      })
                    }
                    className="px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="Amount Paid to You (KES)"
                    value={structuredDetails.amountPaidToClientKes || ''}
                    onChange={(e) =>
                      setStructuredDetails({
                        ...structuredDetails,
                        amountPaidToClientKes: e.target.value,
                      })
                    }
                    className="px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg"
                  />
                </div>
              )}

              {watched.matterCategory === 'succession' && (
                <div className="surface-inset rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <input
                    type="text"
                    placeholder="Deceased Full Name"
                    value={structuredDetails.deceasedFullName || ''}
                    onChange={(e) =>
                      setStructuredDetails({ ...structuredDetails, deceasedFullName: e.target.value })
                    }
                    className="px-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded-lg"
                  />
                  <input
                    type="date"
                    value={structuredDetails.dateOfDeath || ''}
                    onChange={(e) =>
                      setStructuredDetails({ ...structuredDetails, dateOfDeath: e.target.value })
                    }
                    className="px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="Succession Cause No."
                    value={structuredDetails.successionCauseNumber || ''}
                    onChange={(e) =>
                      setStructuredDetails({
                        ...structuredDetails,
                        successionCauseNumber: e.target.value,
                      })
                    }
                    className="px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="Executors / Assets Withheld"
                    value={structuredDetails.estateAssetsWithheld || ''}
                    onChange={(e) =>
                      setStructuredDetails({
                        ...structuredDetails,
                        estateAssetsWithheld: e.target.value,
                      })
                    }
                    className="px-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded-lg"
                  />
                </div>
              )}

              {watched.matterCategory === 'conveyancing' && (
                <div className="surface-inset rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="Title / LR Number"
                    value={structuredDetails.titleLrNumber || ''}
                    onChange={(e) =>
                      setStructuredDetails({ ...structuredDetails, titleLrNumber: e.target.value })
                    }
                    className="px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="Purchase Price / Deposit (KES)"
                    value={structuredDetails.transactionValueKes || ''}
                    onChange={(e) =>
                      setStructuredDetails({
                        ...structuredDetails,
                        transactionValueKes: e.target.value,
                      })
                    }
                    className="px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg"
                  />
                  <input
                    type="date"
                    value={structuredDetails.undertakingDate || ''}
                    onChange={(e) =>
                      setStructuredDetails({ ...structuredDetails, undertakingDate: e.target.value })
                    }
                    className="px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-semibold text-[#0B1F3A]">
                Complaint Narrative (English, Kiswahili, or Sheng) *
              </label>
              <textarea
                rows={5}
                {...form.register('complaintText')}
                placeholder="Describe dates, amounts paid or awarded, M-Pesa transaction codes, and what the advocate did or failed to do..."
                className="w-full px-4 py-3 text-sm surface-inset rounded-xl leading-relaxed"
              />
              <div className="flex flex-wrap gap-6 pt-1 text-xs text-[#334155]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" {...form.register('priorWrittenComplaint')} />
                  <span>Raised complaint in writing with advocate / senior partner (Item 11a)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" {...form.register('newAdvocateContactConsent')} />
                  <span>Commission may contact my new advocate at no charge (Items 12–14)</span>
                </label>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
              <h3 className="text-sm font-semibold text-[#0B1F3A]">{t.intake.remediesTitle}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {t.intake.remedies.map((rem) => (
                  <label
                    key={rem.id}
                    className={`flex items-start gap-3 p-3 rounded-xl cursor-pointer text-xs border transition-colors ${
                      desiredRemedies.includes(rem.id)
                        ? 'bg-[#F0FDFA] border-[#0F766E] text-[#0B1F3A] font-semibold'
                        : 'surface-inset text-[#475569]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={desiredRemedies.includes(rem.id)}
                      onChange={() => toggleRemedy(rem.id)}
                      className="mt-0.5 h-4 w-4 rounded text-[#0F766E]"
                    />
                    <span>{rem.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="pt-2 flex justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#334155] surface-inset rounded-xl min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => validateAndGoTo(4)}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl min-h-[44px]"
              >
                <span>Next: Upload Evidence</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Upload Evidence (Real Files Only) */}
        {step === 4 && (
          <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="border-b border-[#E2E8F0] pb-3">
              <h2 className="font-display text-xl font-bold text-[#0B1F3A]">
                Step 4: Upload Evidence (Copies Only)
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Upload PDF or image copies across the 9 ACC statutory categories. Personal IDs and phone numbers are tokenized before AI analysis under the Kenya Data Protection Act, 2019.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <select
                    value={selectedDocType}
                    onChange={(e) => setSelectedDocType(e.target.value)}
                    className="flex-1 px-3 py-2.5 text-xs font-medium surface-inset rounded-xl"
                  >
                    {DOC_TYPES.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl cursor-pointer min-h-[40px] shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Document</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*,.pdf"
                      onChange={handleFileInput}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="surface-inset rounded-xl divide-y divide-[#E2E8F0]">
                  {uploadedFiles.length === 0 ? (
                    <div className="p-5 text-xs text-[#64748B]">
                      No files attached yet. Select a statutory document category above and upload copies (PDF, JPG, or PNG).
                    </div>
                  ) : (
                    uploadedFiles.map((item) => (
                      <div key={item.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold text-[#0B1F3A] truncate">
                            {item.docType} · <span className="font-mono font-normal">{item.file.name}</span>
                          </div>
                          <div className="text-[#475569] mt-0.5 font-mono">
                            {item.sizeKb} KB · Ready for secure upload
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setUploadedFiles((prev) => prev.filter((x) => x.id !== item.id))
                          }
                          className="text-[#B91C1C] hover:underline shrink-0 font-semibold"
                        >
                          Remove
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="surface-inset rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#0B1F3A]">
                    <span className="flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#0F766E]" />
                      <span>Data Protection Act (2019) PII Tokenization</span>
                    </span>
                    <span className="font-mono text-[#0F766E] tabular-nums">
                      {piiPreview.tokenCount} tokens masked
                    </span>
                  </div>
                  <p className="text-xs font-mono text-[#475569] leading-relaxed whitespace-pre-wrap">
                    {piiPreview.maskedText || 'No narrative entered yet.'}
                  </p>
                </div>
              </div>

              <div className="lg:col-span-5 surface-inset rounded-xl p-5 space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1F3A]">
                  <FileCheck2 className="w-4 h-4 text-[#0F766E]" />
                  <span>Required Supporting Checklist</span>
                </div>
                <ul className="space-y-2 text-xs text-[#334155]">
                  {t.home.checklistItems.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E] mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-2 flex justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#334155] surface-inset rounded-xl min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => validateAndGoTo(5)}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl min-h-[44px]"
              >
                <span>Next: Review &amp; Submit</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: Live Gemini Submission & TAMKO Declaration */}
        {step === 5 && (
          <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="border-b border-[#E2E8F0] pb-3">
              <h2 className="font-display text-xl font-bold text-[#0B1F3A]">
                Step 5: Statutory Review &amp; Declaration
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Upon submission, the backend securely stores your uploaded evidence and runs Gemini AI statutory triage under Cap 16 &amp; SOPPEC 1–12.
              </p>
            </div>

            <div className="glass-navy text-white rounded-2xl p-5 flex items-start gap-3 text-xs">
              <Bot className="w-5 h-5 text-[#C9A227] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold text-white">
                  Live Gemini AI Statutory Pre-Screening on Submission
                </div>
                <p className="text-[#CBD5E1] leading-relaxed">
                  Your PII-masked narrative and document list are analyzed live by Gemini via{' '}
                  <span className="font-mono text-[#C9A227]">/api/submit-case</span> to assign a File Reference Number, Tracking Code, SOPPEC classification, and Review &amp; Investigation division routing.
                </p>
              </div>
            </div>

            <div className="surface-inset rounded-xl p-5 space-y-3 text-xs">
              <div className="font-semibold text-[#0B1F3A] text-sm">
                Official ACC Help Form Summary
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="text-[#64748B]">Complainant</div>
                  <div className="font-semibold text-[#0B1F3A]">
                    {watched.complainantTitle} {watched.complainantName}
                  </div>
                  <div className="font-mono text-[#475569]">
                    {watched.complainantPhone} · {watched.county}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">Advocate / Respondent</div>
                  <div className="font-semibold text-[#0B1F3A]">{watched.respondentNameRaw}</div>
                  <div className="font-mono text-[#475569]">
                    {watched.respondentLskRaw || 'Pending Verification'}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">Attached Evidence</div>
                  <div className="font-semibold text-[#0B1F3A] font-mono tabular-nums">
                    {uploadedFiles.length} supporting file(s)
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-5 space-y-4">
              <h3 className="font-display text-base font-bold text-[#0B1F3A]">
                {t.intake.declarationTitle}
              </h3>
              <p className="text-xs leading-relaxed text-[#334155]">{t.intake.declarationText}</p>

              <label className="flex items-start gap-2.5 text-xs font-semibold text-[#0B1F3A] cursor-pointer">
                <input
                  type="checkbox"
                  {...form.register('declarationAccepted')}
                  className="mt-0.5 h-4 w-4 rounded text-[#0F766E]"
                />
                <span>
                  I declare the above information is true and consent to disclosure to the respondent advocate.
                </span>
              </label>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {t.intake.signatureLabel} *
                </label>
                <input
                  type="text"
                  {...form.register('declarationSignature')}
                  placeholder={watched.complainantName || 'Full Legal Name'}
                  className="w-full sm:w-96 px-4 py-2.5 text-sm font-semibold bg-white border border-[#CBD5E1] rounded-xl"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(4)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#334155] surface-inset rounded-xl min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="submit"
                disabled={submitMutation.isPending}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] disabled:opacity-60 rounded-xl min-h-[44px]"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {submitMutation.isPending
                    ? 'Analyzing & Registering...'
                    : t.intake.submitButton}
                </span>
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
