import { useState } from 'react';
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
import { runStatutoryTriage, verifyAdvocateQuery } from '../../lib/triageEngine';
import {
  Advocate,
  CaseRecord,
  EvidenceFile,
  Language,
  MatterCategory,
  RespondentCategory,
  StructuredMatterDetails,
} from '../../types/acc';

interface GuidedIntakeProps {
  lang: Language;
  advocates: Advocate[];
  initialAdvocate: Advocate | null;
  initialRawQuery?: string;
  onCaseSubmitted: (newCase: CaseRecord) => void;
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

export function GuidedIntake({
  lang,
  advocates,
  initialAdvocate,
  initialRawQuery,
  onCaseSubmitted,
}: GuidedIntakeProps) {
  const t = DICTIONARY[lang];
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 1: Complainant Information & Third-Party Authority
  const [complainantTitle, setComplainantTitle] = useState('Mr');
  const [complainantName, setComplainantName] = useState('');
  const [complainantPhone, setComplainantPhone] = useState('');
  const [complainantIdNumber, setComplainantIdNumber] = useState('');
  const [complainantPostalAddress, setComplainantPostalAddress] = useState('');
  const [county, setCounty] = useState('Nairobi');
  const [subCounty, setSubCounty] = useState('');
  const [isThirdPartyFiling, setIsThirdPartyFiling] = useState(false);
  const [thirdPartyRelation, setThirdPartyRelation] = useState('');
  const [authorizationLetterAttached, setAuthorizationLetterAttached] = useState(false);

  // Step 2: Advocate Information, Jurisdiction & Admissibility
  const [respondentCategory, setRespondentCategory] =
    useState<RespondentCategory>('private_advocate');
  const [advSearchQuery, setAdvSearchQuery] = useState(
    initialAdvocate?.fullName || initialRawQuery || ''
  );
  const [selectedAdvocate, setSelectedAdvocate] = useState<Advocate | null>(initialAdvocate);
  const [respondentNameRaw, setRespondentNameRaw] = useState(
    initialAdvocate?.fullName || initialRawQuery || ''
  );
  const [respondentLskRaw, setRespondentLskRaw] = useState(initialAdvocate?.lskPNumber || '');
  const [advocateSuedForFees, setAdvocateSuedForFees] = useState<'yes' | 'no' | 'unknown'>('no');
  const [feeDisputeOnlyAmount, setFeeDisputeOnlyAmount] = useState(false);

  // Step 3: Complaint Details & Remedies
  const [matterCategory, setMatterCategory] = useState<MatterCategory>('road_accident');
  const [priorWrittenComplaint, setPriorWrittenComplaint] = useState(true);
  const [newAdvocateContactConsent, setNewAdvocateContactConsent] = useState(true);
  const [structuredDetails, setStructuredDetails] = useState<StructuredMatterDetails>({
    relationshipToAdvocate: 'client',
    lawFirmSize: '2_to_10',
  });
  const [complaintText, setComplaintText] = useState('');
  const [desiredRemedies, setDesiredRemedies] = useState<string[]>([
    'refund_account',
    'explanation_update',
  ]);

  // Step 4: Upload Evidence
  const [uploadedFiles, setUploadedFiles] = useState<
    { id: string; docType: string; fileName: string; sizeKb: number; ocrSample: string }[]
  >([]);
  const [selectedDocType, setSelectedDocType] = useState(DOC_TYPES[3]);

  // Step 5: AI Review & Submit
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [signature, setSignature] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const advSuggestions = advSearchQuery.trim()
    ? verifyAdvocateQuery(advSearchQuery, advocates)
    : [];

  const handleLoadDemoSample = (sampleType: 'sw_road' | 'en_delay') => {
    setRespondentCategory('private_advocate');
    setAdvocateSuedForFees('no');
    setFeeDisputeOnlyAmount(false);
    setValidationError(null);
    if (sampleType === 'sw_road') {
      const adv = verifyAdvocateQuery('Wanjiku Kamau', advocates)[0] ?? null;
      setComplainantTitle('Mr');
      setComplainantName('David Mwangi Kamau');
      setComplainantPhone('+254722409112');
      setComplainantIdNumber('29845120');
      setComplainantPostalAddress('P.O. Box 14209-00100, Nairobi');
      setCounty('Nairobi');
      setSubCounty('Westlands');
      setSelectedAdvocate(adv);
      setRespondentNameRaw(adv?.fullName || 'Wanjiku Kamau');
      setRespondentLskRaw(adv?.lskPNumber || 'P.105/7412/14');
      setAdvSearchQuery(adv?.fullName || 'Wanjiku Kamau');
      setMatterCategory('road_accident');
      setStructuredDetails({
        relationshipToAdvocate: 'client',
        lawFirmSize: '2_to_10',
        writtenFeeAgreement: true,
        insuranceCompany: 'APA Insurance Ltd',
        policyOrClaimNumber: 'APA/MVA/2026/3192',
        policeAbstractRef: 'OB 18/05/03/2026',
        courtCaseNumber: 'Milimani CMCC E901/2026',
        amountAwardedKes: '640,000',
        amountPaidToClientKes: '150,000',
      });
      setComplaintText(
        'Wakili Wanjiku Kamau alipokea fidia ya KES 640,000 kutoka kwa APA Insurance mnamo Septemba 2026 (Kitambulisho 29845120, Simu 0722409112). Alinipa KES 150,000 pekee kupitia M-Pesa QBC45RT910 na amekataa kutoa salio la KES 490,000.'
      );
      setUploadedFiles([
        {
          id: 'demo-ev-1',
          docType: 'Proof of payment (Receipts, M-Pesa statement, Bank statement, Cheques)',
          fileName: 'mpesa_apa_partial_payout.jpg',
          sizeKb: 384,
          ocrSample:
            'QBC45RT910 Confirmed. Ksh150,000.00 received from KAMAU & ASSOCIATES CLIENT ACC by David Mwangi ID 29845120 Tel 0722409112.',
        },
      ]);
      setSignature('David Mwangi Kamau');
    } else {
      const adv = verifyAdvocateQuery('Otieno', advocates)[0] ?? null;
      setComplainantTitle('Ms');
      setComplainantName('Grace Akoth Oduor');
      setComplainantPhone('+254711902334');
      setComplainantIdNumber('33019842');
      setComplainantPostalAddress('P.O. Box 884-40100, Kisumu');
      setCounty('Kisumu');
      setSubCounty('Kisumu Central');
      setSelectedAdvocate(adv);
      setRespondentNameRaw(adv?.fullName || 'Brian Ochieng Otieno');
      setRespondentLskRaw(adv?.lskPNumber || 'P.105/9821/18');
      setAdvSearchQuery(adv?.fullName || 'Brian Ochieng Otieno');
      setMatterCategory('succession');
      setStructuredDetails({
        relationshipToAdvocate: 'client',
        lawFirmSize: '2_to_10',
        writtenFeeAgreement: false,
        deceasedFullName: 'Peter Oduor Onyango',
        dateOfDeath: '2024-11-18',
        successionCauseNumber: 'Kisumu HC Succession No. 112/2025',
        estateAssetsWithheld: 'Original Title LR Kisumu/Nyalenda/402',
      });
      setComplaintText(
        'Advocate Brian Otieno received KES 60,000 retainer in February 2026 (M-Pesa RXY91PL042) to process grant confirmation, but has stopped answering calls (0711902334) or updating our family for 9 months.'
      );
      setUploadedFiles([
        {
          id: 'demo-ev-2',
          docType: 'Proof of payment (Receipts, M-Pesa statement, Bank statement, Cheques)',
          fileName: 'retainer_receipt_otieno.png',
          sizeKb: 265,
          ocrSample:
            'RXY91PL042 Confirmed. Ksh60,000.00 paid to Otieno Legal LLP by Grace Akoth 0711902334.',
        },
        {
          id: 'demo-ev-3',
          docType: 'National ID, Passport or other Identification document',
          fileName: 'national_id_grace_akoth.jpg',
          sizeKb: 190,
          ocrSample: 'REPUBLIC OF KENYA NATIONAL ID 33019842 — GRACE AKOTH ODUOR.',
        },
      ]);
      setSignature('Grace Akoth Oduor');
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const added = Array.from(files).map((f, i) => ({
      id: `up-${Date.now()}-${i}`,
      docType: selectedDocType,
      fileName: f.name,
      sizeKb: Math.max(12, Math.round(f.size / 1024)),
      ocrSample: `Uploaded copy (${selectedDocType}): ${f.name}. Verified attachment for ${
        complainantName || 'Complainant'
      } (${complainantPhone || '+2547XX000000'}).`,
    }));
    if (selectedDocType.toLowerCase().includes('authorization')) {
      setAuthorizationLetterAttached(true);
    }
    setUploadedFiles((prev) => [...prev, ...added]);
    e.target.value = '';
  };

  const addQuickMockEvidence = (docType: string) => {
    const chosenFile = `${docType.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32)}.pdf`;
    let ocr = `Copy attached (${docType}) for ACC statutory inspection.`;
    if (/mpesa|payment/i.test(docType)) {
      ocr = `UJH89K2L10 Confirmed. Ksh150,000.00 paid on 14/08/2026. ID ${
        complainantIdNumber || '28491034'
      } Tel ${complainantPhone || '0722841902'}.`;
    } else if (/national id|passport/i.test(docType)) {
      ocr = `REPUBLIC OF KENYA IDENTITY CARD NO ${complainantIdNumber || '28491034'} — ${
        complainantName || 'COMPLAINANT'
      }.`;
    } else if (/authorization/i.test(docType)) {
      setAuthorizationLetterAttached(true);
      ocr = `Signed Authority Letter authorizing third-party complaint filing (${
        thirdPartyRelation || 'Authorized Representative'
      }).`;
    }

    setUploadedFiles((prev) => [
      ...prev,
      {
        id: `ev-quick-${Date.now()}`,
        docType,
        fileName: chosenFile,
        sizeKb: 318,
        ocrSample: ocr,
      },
    ]);
  };

  const toggleRemedy = (id: string) => {
    setDesiredRemedies((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const piiPreview = maskKenyanPii(
    `${complaintText}\nID: ${complainantIdNumber} · Phone: ${complainantPhone}`
  );

  const computedPreviewAssessment = runStatutoryTriage({
    complainantName,
    complainantPhone,
    complainantIdNumber,
    county,
    respondentCategory,
    advocateMatched: selectedAdvocate,
    respondentNameRaw,
    respondentLskRaw,
    complaintText,
    language: lang,
    isThirdPartyFiling,
    thirdPartyRelation,
    authorizationLetterAttached,
    matterCategory,
    priorWrittenComplaint,
    advocateSuedForFees,
    feeDisputeOnlyAmount,
    newAdvocateContactConsent,
    desiredRemedies,
    structuredMatterDetails: {
      ...structuredDetails,
      complainantTitle,
      complainantPostalAddress,
      subCounty,
    },
    uploadedDocTypes: uploadedFiles.map((f) => f.docType),
  });

  const validateAndGoTo = (targetStep: 1 | 2 | 3 | 4 | 5) => {
    setValidationError(null);
    if (targetStep > 1 && step === 1) {
      if (!complainantName.trim() || !complainantPhone.trim()) {
        setValidationError(
          lang === 'en'
            ? 'Please enter Complainant Full Name and Mobile Phone number.'
            : 'Tafadhali jaza Jina Kamili la Mlalamikaji na Nambari ya Simu.'
        );
        return;
      }
      if (isThirdPartyFiling && !thirdPartyRelation.trim()) {
        setValidationError(
          lang === 'en'
            ? 'Please specify your authority/relationship for third-party filing.'
            : 'Tafadhali taja uhusiano wako wa kuwasilisha kwa niaba ya mwingine.'
        );
        return;
      }
    }
    if (targetStep > 2 && step === 2) {
      if (!respondentNameRaw.trim()) {
        setValidationError(
          lang === 'en'
            ? 'Please provide the Advocate or Respondent name.'
            : 'Tafadhali andika jina la Wakili au Mlalamikiwa.'
        );
        return;
      }
    }
    if (targetStep > 3 && step === 3) {
      if (!complaintText.trim() || complaintText.trim().length < 20) {
        setValidationError(
          lang === 'en'
            ? 'Please describe your complaint particulars (at least 20 characters).'
            : 'Tafadhali eleza malalamiko yako kwa ufupi (angalau herufi 20).'
        );
        return;
      }
    }
    setStep(targetStep);
  };

  const handleFinalSubmit = async () => {
    if (!declarationAccepted || !signature.trim()) {
      setValidationError(
        lang === 'en'
          ? 'Please accept the Statutory Declaration and enter your full legal name as electronic signature.'
          : 'Tafadhali kubali TAMKO la Kisheria na uandike jina lako kamili kama sahihi.'
      );
      return;
    }

    setIsSubmitting(true);
    setValidationError(null);

    const nowIso = new Date().toISOString();
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    const trackingCode = `ACC-TRK-${randomDigits}`;
    const fileRefNo = `ACC/2026/${county.slice(0, 3).toUpperCase()}/0${Math.floor(
      470 + Math.random() * 500
    )}`;
    const deadlineDt = new Date();
    deadlineDt.setDate(deadlineDt.getDate() + 14);

    const evidenceObjects: EvidenceFile[] = uploadedFiles.map((f) => ({
      id: f.id,
      docType: f.docType,
      fileName: f.fileName,
      uploadedAt: nowIso,
      fileSizeKb: f.sizeKb,
      ocrTextRaw: f.ocrSample,
      isVerified: false,
    }));

    const assignedOfficer =
      computedPreviewAssessment.recommendedTrack === 'ADR_RECONCILIATION'
        ? 'IHADR Mediator S. Kiptoo'
        : 'State Counsel M. Ndungu';

    const draftPayload: CaseRecord = {
      id: `case-${Date.now()}`,
      fileRefNo,
      trackingCode,
      complainantName,
      complainantPhone,
      complainantIdNumber: complainantIdNumber || 'Pending ID',
      county,
      advocateId: selectedAdvocate?.id ?? null,
      respondentNameRaw,
      respondentLskRaw: respondentLskRaw || selectedAdvocate?.lskPNumber || 'Pending Verification',
      respondentPcStatus: selectedAdvocate?.pcStatus ?? 'unregistered_suspect',
      respondentCategory,
      complaintText,
      language: lang,
      status:
        computedPreviewAssessment.recommendedTrack === 'REJECT_OR_REDIRECT'
          ? 'UNDER_REVIEW'
          : 'RECEIVED',
      aiRecommendedTrack: computedPreviewAssessment.recommendedTrack,
      officerAssignedTrack: null,
      assignedOfficer,
      assignedDate: nowIso.slice(0, 10),
      deadlineDate: deadlineDt.toISOString().slice(0, 10),
      priorityScore: computedPreviewAssessment.priorityScore ?? 75,
      severity: computedPreviewAssessment.severity ?? 'Medium',
      investigationNotes: [],
      isThirdPartyFiling,
      thirdPartyRelation,
      authorizationLetterAttached,
      matterCategory,
      priorWrittenComplaint,
      advocateSuedForFees,
      feeDisputeOnlyAmount,
      newAdvocateContactConsent,
      desiredRemedies,
      structuredMatterDetails: {
        ...structuredDetails,
        complainantTitle,
        complainantPostalAddress,
        subCounty,
      },
      declarationSignedAt: nowIso,
      declarationSignature: signature,
      adtCauseNumber: null,
      advocateResponseDueAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      evidenceFiles: evidenceObjects,
      aiAssessment: computedPreviewAssessment,
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          actorName: 'ACC Digital Registry',
          actorRole: 'complainant',
          action: `Complaint Registered & AI Triaged (${computedPreviewAssessment.classificationCategory || computedPreviewAssessment.recommendedTrack} · Priority ${computedPreviewAssessment.priorityScore ?? 75})`,
          previousState: null,
          newState:
            computedPreviewAssessment.recommendedTrack === 'REJECT_OR_REDIRECT'
              ? 'UNDER_REVIEW'
              : 'RECEIVED',
          createdAt: nowIso,
        },
      ],
      smsFeed: [
        {
          id: `sms-${Date.now()}`,
          channel: 'SMS',
          recipientMasked: complainantPhone.slice(0, 6) + ' *** ' + complainantPhone.slice(-3),
          messageEn: `ACC Registry: Complaint ${fileRefNo} registered. Track code: ${trackingCode}. Assigned Officer: ${assignedOfficer}.`,
          messageSw: `Tume ya ACC: Malalamishi ${fileRefNo} yamesajiliwa. Nambari: ${trackingCode}.`,
          sentAt: nowIso,
        },
      ],
    };

    try {
      const res = await fetch('/api/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draftPayload),
      });
      if (res.ok) {
        const data = (await res.json()) as { caseRecord: CaseRecord };
        onCaseSubmitted(data.caseRecord);
      } else {
        onCaseSubmitted(draftPayload);
      }
    } catch {
      onCaseSubmitted(draftPayload);
    } finally {
      setIsSubmitting(false);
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
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleLoadDemoSample('sw_road')}
              className="surface-inset hover:bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] rounded-xl transition-colors whitespace-nowrap min-h-[38px]"
            >
              {lang === 'en' ? 'Demo Prefill: Financial Misconduct' : 'Jaza Mfano: Ajali (SW)'}
            </button>
            <button
              type="button"
              onClick={() => handleLoadDemoSample('en_delay')}
              className="surface-inset hover:bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] rounded-xl transition-colors whitespace-nowrap min-h-[38px]"
            >
              {lang === 'en' ? 'Demo Prefill: Succession Delay' : 'Jaza Mfano: Mirathi'}
            </button>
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

      {/* STEP 1: Complainant Information */}
      {step === 1 && (
        <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div>
              <h2 className="font-display text-xl font-bold text-[#0B1F3A]">
                Step 1: Complainant Information (Help Form Section One)
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                All Commission services are strictly free of charge.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <a
                href="/assets/aistudio/HELP-FORM-ENGLISH-1_35d5f6c6.pdf"
                download="ACC-Help-Form-English.pdf"
                className="inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:underline"
              >
                <Download className="w-3.5 h-3.5" />
                <span>English PDF</span>
              </a>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <a
                href="/assets/aistudio/HELP-FORM-KISWAHILI_8eb8ab9b.pdf"
                download="ACC-Help-Form-Kiswahili.pdf"
                className="inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:underline"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Kiswahili PDF</span>
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Title (Mr/Mrs/Miss/Other)
              </label>
              <select
                value={complainantTitle}
                onChange={(e) => setComplainantTitle(e.target.value)}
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
                value={complainantName}
                onChange={(e) => setComplainantName(e.target.value)}
                placeholder="e.g. Josephine Wambui Kariuki"
                className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Mobile Phone (SMS Updates) *
              </label>
              <input
                type="text"
                value={complainantPhone}
                onChange={(e) => setComplainantPhone(e.target.value)}
                placeholder="+254722000000"
                className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                National ID / Passport / DL Number
              </label>
              <input
                type="text"
                value={complainantIdNumber}
                onChange={(e) => setComplainantIdNumber(e.target.value)}
                placeholder="e.g. 28491034"
                className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Postal Address
              </label>
              <input
                type="text"
                value={complainantPostalAddress}
                onChange={(e) => setComplainantPostalAddress(e.target.value)}
                placeholder="P.O. Box..."
                className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">County</label>
              <select
                value={county}
                onChange={(e) => setCounty(e.target.value)}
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
                value={subCounty}
                onChange={(e) => setSubCounty(e.target.value)}
                placeholder="e.g. Westlands"
                className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Relationship to Advocate (Item 9)
              </label>
              <select
                value={structuredDetails.relationshipToAdvocate || 'client'}
                onChange={(e) =>
                  setStructuredDetails({
                    ...structuredDetails,
                    relationshipToAdvocate: e.target.value as StructuredMatterDetails['relationshipToAdvocate'],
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
                checked={isThirdPartyFiling}
                onChange={(e) => setIsThirdPartyFiling(e.target.checked)}
                className="mt-1 h-4 w-4 rounded text-[#0F766E]"
              />
              <div>
                <span className="block text-sm font-semibold text-[#0B1F3A]">
                  I am lodging this complaint on behalf of another person (Items 6–7)
                </span>
                <span className="block text-xs text-[#64748B] mt-0.5">
                  A signed Authorization Letter confirming authority must be attached in Step 4.
                </span>
              </div>
            </label>

            {isThirdPartyFiling && (
              <input
                type="text"
                value={thirdPartyRelation}
                onChange={(e) => setThirdPartyRelation(e.target.value)}
                placeholder="Specify complainant’s full name & reason for complaining on their behalf"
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

          {/* Respondent Role Gate */}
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
                  onClick={() => setRespondentCategory(opt.id)}
                  className={`text-left p-4 rounded-xl border transition-colors ${
                    respondentCategory === opt.id
                      ? 'bg-[#F0FDFA] border-2 border-[#0F766E] text-[#0B1F3A]'
                      : 'surface-inset text-[#334155] hover:bg-white'
                  }`}
                >
                  <div className="font-semibold text-sm">{opt.title}</div>
                  <div className="text-xs text-[#64748B] mt-1">{opt.desc}</div>
                </button>
              ))}
            </div>

            {respondentCategory !== 'private_advocate' && (
              <div className="bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] rounded-xl p-4 text-xs flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  The Commission does not handle complaints against State Counsel, Court Staff, Judges, or Magistrates. Continuing will generate an official institutional redirection notice.
                </span>
              </div>
            )}
          </div>

          {/* Advocate Lookup */}
          <div className="space-y-3 pt-4 border-t border-[#E2E8F0]">
            <label className="block text-sm font-semibold text-[#0B1F3A]">
              Search Advocate / Law Firm (LSK Roll Lookup) *
            </label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="relative md:col-span-2">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={advSearchQuery}
                  onChange={(e) => {
                    setAdvSearchQuery(e.target.value);
                    setRespondentNameRaw(e.target.value);
                    setSelectedAdvocate(null);
                  }}
                  placeholder="Search advocate name, firm, or LSK P.105 number..."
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
                          setAdvSearchQuery(adv.fullName);
                          setRespondentNameRaw(adv.fullName);
                          setRespondentLskRaw(adv.lskPNumber || 'Unregistered');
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
                value={respondentLskRaw}
                onChange={(e) => setRespondentLskRaw(e.target.value)}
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

          {/* Item 11(i) & Fee Boundary */}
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
                    onClick={() => setAdvocateSuedForFees(val)}
                    className={`px-4 py-2 text-xs font-semibold rounded-xl border min-h-[40px] ${
                      advocateSuedForFees === val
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
                checked={feeDisputeOnlyAmount}
                onChange={(e) => setFeeDisputeOnlyAmount(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded text-[#0F766E]"
              />
              <span>
                My complaint is strictly about calculating the exact legal fee amount under the Remuneration Order (routes to High Court Taxation unless funds were withheld).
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

      {/* STEP 3: Complaint Details & Remedies */}
      {step === 3 && (
        <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
          <h2 className="font-display text-xl font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-3">
            Step 3: Complaint Details &amp; Desired Remedies
          </h2>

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
                  onClick={() => setMatterCategory(cat.id)}
                  className={`px-4 py-2 text-xs font-semibold rounded-xl border min-h-[40px] ${
                    matterCategory === cat.id
                      ? 'bg-[#0F766E] text-white border-[#0F766E]'
                      : 'surface-inset text-[#334155]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {matterCategory === 'road_accident' && (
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
                    setStructuredDetails({ ...structuredDetails, policyOrClaimNumber: e.target.value })
                  }
                  className="px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Police Abstract / OB Ref"
                  value={structuredDetails.policeAbstractRef || ''}
                  onChange={(e) =>
                    setStructuredDetails({ ...structuredDetails, policeAbstractRef: e.target.value })
                  }
                  className="px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Court Case Number"
                  value={structuredDetails.courtCaseNumber || ''}
                  onChange={(e) =>
                    setStructuredDetails({ ...structuredDetails, courtCaseNumber: e.target.value })
                  }
                  className="px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Amount Awarded (KES)"
                  value={structuredDetails.amountAwardedKes || ''}
                  onChange={(e) =>
                    setStructuredDetails({ ...structuredDetails, amountAwardedKes: e.target.value })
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

            {matterCategory === 'succession' && (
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

            {matterCategory === 'conveyancing' && (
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
              Complaint Narrative (English or Kiswahili) *
            </label>
            <textarea
              rows={5}
              value={complaintText}
              onChange={(e) => setComplaintText(e.target.value)}
              placeholder="Describe dates, amounts paid or awarded, M-Pesa transaction codes, and what the advocate did or failed to do..."
              className="w-full px-4 py-3 text-sm surface-inset rounded-xl leading-relaxed"
            />
            <div className="flex flex-wrap gap-6 pt-1 text-xs text-[#334155]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={priorWrittenComplaint}
                  onChange={(e) => setPriorWrittenComplaint(e.target.checked)}
                />
                <span>Raised complaint in writing with advocate / senior partner (Item 11a)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newAdvocateContactConsent}
                  onChange={(e) => setNewAdvocateContactConsent(e.target.checked)}
                />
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

      {/* STEP 4: Upload Evidence (9 Statutory Categories) & DPA 2019 Masking */}
      {step === 4 && (
        <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-xl font-bold text-[#0B1F3A]">
              Step 4: Upload Evidence (Copies Only)
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Attach supporting copies across the 9 ACC statutory categories. Personal IDs and phone numbers are tokenized under the Kenya Data Protection Act, 2019.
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
                <div className="flex items-center gap-2 shrink-0">
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl cursor-pointer min-h-[40px]">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Copy</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*,.pdf"
                      onChange={handleFileInput}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => addQuickMockEvidence(selectedDocType)}
                    className="px-3.5 py-2.5 text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] rounded-xl hover:bg-[#CCFBF1] min-h-[40px]"
                  >
                    + Sample Copy
                  </button>
                </div>
              </div>

              <div className="surface-inset rounded-xl divide-y divide-[#E2E8F0]">
                {uploadedFiles.length === 0 ? (
                  <div className="p-5 text-xs text-[#64748B]">
                    No copies attached yet. Select a document category above to upload or attach a sample copy.
                  </div>
                ) : (
                  uploadedFiles.map((file) => (
                    <div key={file.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#0B1F3A] truncate">
                          {file.docType} · <span className="font-mono font-normal">{file.fileName}</span>
                        </div>
                        <div className="text-[#475569] mt-0.5 font-mono truncate">{file.ocrSample}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setUploadedFiles((prev) => prev.filter((x) => x.id !== file.id))
                        }
                        className="text-[#B91C1C] hover:underline shrink-0 font-semibold"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* DPA 2019 Masking Preview */}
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
                <span>Statutory Completeness Check</span>
              </div>
              <ul className="space-y-2.5 text-xs">
                <li className="flex items-center gap-2 text-[#0F766E]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Complainant &amp; Advocate details captured</span>
                </li>
                {computedPreviewAssessment.missingDocs.length === 0 ? (
                  <li className="flex items-center gap-2 text-[#0F766E]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>All recommended statutory copies attached</span>
                  </li>
                ) : (
                  computedPreviewAssessment.missingDocs.map((doc) => (
                    <li key={doc} className="flex items-center justify-between gap-2 text-[#92400E]">
                      <span className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>Recommended: {doc}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => addQuickMockEvidence(doc)}
                        className="underline font-semibold shrink-0"
                      >
                        Attach
                      </button>
                    </li>
                  ))
                )}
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
              <span>Next: AI Review &amp; Submit</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 5: AI Review & Submit */}
      {step === 5 && (
        <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-xl font-bold text-[#0B1F3A]">
              Step 5: AI Assistance Preview &amp; Statutory Declaration
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Review AI complaint classification, priority score, and official Help Form summary before submitting.
            </p>
          </div>

          {/* AI Complaint Classification Card */}
          <div className="glass-navy text-white rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#C9A227]">
                <Bot className="w-4 h-4" />
                <span>AI Complaint Classification &amp; Priority Preview</span>
              </div>
              <span className="font-mono text-xs text-[#CBD5E1]">
                {computedPreviewAssessment.soppecCodes.join(', ') || 'Jurisdiction Check'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="bg-white/10 border border-white/15 rounded-xl p-3.5">
                <div className="text-[11px] text-[#CBD5E1]">Category</div>
                <div className="font-display text-sm font-bold text-white mt-0.5">
                  {computedPreviewAssessment.classificationCategory || 'Professional Conduct'}
                </div>
              </div>
              <div className="bg-white/10 border border-white/15 rounded-xl p-3.5">
                <div className="text-[11px] text-[#CBD5E1]">Severity</div>
                <div className="font-mono text-sm font-bold text-[#C9A227] mt-0.5">
                  {computedPreviewAssessment.severity || 'Medium'}
                </div>
              </div>
              <div className="bg-white/10 border border-white/15 rounded-xl p-3.5">
                <div className="text-[11px] text-[#CBD5E1]">Confidence</div>
                <div className="font-mono text-sm font-bold text-white mt-0.5 tabular-nums">
                  {Math.round(computedPreviewAssessment.confidence * 100)}%
                </div>
              </div>
              <div className="bg-white/10 border border-white/15 rounded-xl p-3.5">
                <div className="text-[11px] text-[#CBD5E1]">Priority Score</div>
                <div className="font-mono text-sm font-bold text-[#5EEAD4] mt-0.5 tabular-nums">
                  {computedPreviewAssessment.priorityScore ?? 75}/100
                </div>
              </div>
            </div>

            <div className="bg-white/10 border border-white/15 rounded-xl p-4 space-y-1.5 text-xs">
              <div className="font-semibold text-[#C9A227]">AI Case Summary</div>
              <p className="text-[#E2E8F0] leading-relaxed">
                {lang === 'en'
                  ? computedPreviewAssessment.summaryEn
                  : computedPreviewAssessment.summarySw}
              </p>
            </div>
          </div>

          {/* Help Form Summary Preview */}
          <div className="surface-inset rounded-xl p-5 space-y-3 text-xs">
            <div className="font-semibold text-[#0B1F3A] text-sm">
              Official ACC Help Form Summary
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="text-[#64748B]">Complainant</div>
                <div className="font-semibold text-[#0B1F3A]">
                  {complainantTitle} {complainantName}
                </div>
                <div className="font-mono text-[#475569]">{complainantPhone} · {county}</div>
              </div>
              <div>
                <div className="text-[#64748B]">Advocate / Respondent</div>
                <div className="font-semibold text-[#0B1F3A]">{respondentNameRaw}</div>
                <div className="font-mono text-[#475569]">{respondentLskRaw || 'Pending Verification'}</div>
              </div>
              <div>
                <div className="text-[#64748B]">Attached Evidence</div>
                <div className="font-semibold text-[#0B1F3A] font-mono tabular-nums">
                  {uploadedFiles.length} supporting copy/copies
                </div>
              </div>
            </div>
          </div>

          {/* Declaration / TAMKO */}
          <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-[#0B1F3A]">
              {t.intake.declarationTitle}
            </h3>
            <p className="text-xs leading-relaxed text-[#334155]">{t.intake.declarationText}</p>

            <label className="flex items-start gap-2.5 text-xs font-semibold text-[#0B1F3A] cursor-pointer">
              <input
                type="checkbox"
                checked={declarationAccepted}
                onChange={(e) => setDeclarationAccepted(e.target.checked)}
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
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                placeholder={complainantName || 'Full Legal Name'}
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
              type="button"
              disabled={isSubmitting}
              onClick={handleFinalSubmit}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] disabled:opacity-60 rounded-xl min-h-[44px]"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSubmitting ? 'Submitting...' : t.intake.submitButton}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
