import { MOCK_ADVOCATES } from '../data/mockData';
import {
  Advocate,
  AiAssessment,
  CaseRecord,
  CaseTrack,
  CitedStatute,
  FeeDisputeRoute,
  Language,
  MatterCategory,
  RespondentCategory,
  SoppecCode,
  StructuredMatterDetails,
} from '../types/acc';

export function verifyAdvocateQuery(query: string, sourceList: Advocate[] = MOCK_ADVOCATES): Advocate[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return sourceList.filter(
    (adv) =>
      adv.fullName.toLowerCase().includes(q) ||
      adv.firmName.toLowerCase().includes(q) ||
      (adv.lskPNumber && adv.lskPNumber.toLowerCase().includes(q)) ||
      adv.county.toLowerCase().includes(q)
  );
}

export interface IntakeDraftInput {
  complainantName: string;
  complainantPhone: string;
  complainantIdNumber: string;
  county: string;
  respondentCategory: RespondentCategory;
  advocateMatched: Advocate | null;
  respondentNameRaw: string;
  respondentLskRaw: string;
  complaintText: string;
  language: Language;
  isThirdPartyFiling: boolean;
  thirdPartyRelation?: string;
  authorizationLetterAttached: boolean;
  matterCategory: MatterCategory;
  priorWrittenComplaint: boolean;
  advocateSuedForFees: 'yes' | 'no' | 'unknown';
  feeDisputeOnlyAmount: boolean;
  newAdvocateContactConsent: boolean;
  desiredRemedies: string[];
  structuredMatterDetails: StructuredMatterDetails;
  uploadedDocTypes: string[];
}

export function runStatutoryTriage(input: IntakeDraftInput): AiAssessment {
  const text = input.complaintText.toLowerCase();
  const matchedStatus = input.advocateMatched?.pcStatus ?? 'unregistered_suspect';

  // 1. Deterministic Jurisdiction Gate (Judges, Magistrates, Court Staff, State Counsel)
  if (input.respondentCategory === 'judicial_officer' || input.respondentCategory === 'court_staff') {
    const isCourtStaff = input.respondentCategory === 'court_staff';
    return {
      recommendedTrack: 'REJECT_OR_REDIRECT',
      confidence: 0.99,
      jurisdictionValid: false,
      redirectInstitution: 'Judicial Service Commission (JSC)',
      matterCategory: input.matterCategory,
      admissibilityFlags: {
        advocateSuedForFees: input.advocateSuedForFees === 'yes',
        thirdPartyAuthorizationNeeded: input.isThirdPartyFiling && !input.authorizationLetterAttached,
      },
      summaryEn: isCourtStaff
        ? 'Respondent is a member of Court Staff. Under Article 172 of the Constitution and the Advocates Act, the ACC does not handle complaints against Court Staff; matter is redirected to the Judicial Service Commission (JSC).'
        : 'Respondent is a Judicial Officer (Judge, Magistrate, or Kadhi). Under Article 172 of the Constitution and Section 53 of the Advocates Act, the ACC lacks jurisdiction and redirects this complaint to the Judicial Service Commission (JSC).',
      summarySw: isCourtStaff
        ? 'Mlalamikiwa ni Mfanyakazi wa Mahakama. Chini ya Katiba, ACC haishughulikii malalamiko dhidi ya wafanyakazi wa mahakama; yanaelekezwa kwa Tume ya Huduma za Mahakama (JSC).'
        : 'Mlalamikiwa ni Afisa wa Mahakama (Jaji au Hakimu). Chini ya Kifungu 172 cha Katiba, ACC haina mamlaka; malalamishi yanaelekezwa kwa Tume ya Huduma za Mahakama (JSC).',
      misconductCategories: [isCourtStaff ? 'Out of Jurisdiction — Court Staff' : 'Out of Jurisdiction — Judicial Officer'],
      soppecCodes: [],
      feeDisputeRoute: 'not_applicable',
      extractedEntities: {
        advocateName: input.respondentNameRaw || (isCourtStaff ? 'Court Staff' : 'Judicial Officer'),
        amountKes: null,
        keyDates: [new Date().toISOString().slice(0, 10)],
        detectedDocTypes: input.uploadedDocTypes,
      },
      missingDocs: [],
      citedStatutes: [
        {
          statute: 'Constitution of Kenya, 2010',
          section: 'Article 172(1)(c)',
          relevance: 'Vests disciplinary oversight of Judges, Magistrates, and Judiciary staff exclusively in the JSC.',
          verbatimExcerpt:
            'The Judicial Service Commission shall receive complaints against, investigate and remove from office or otherwise discipline registrars, magistrates, other judicial officers and other staff of the Judiciary.',
        },
      ],
      modelVersion: 'Statutory Rule Engine (Cap 16)',
    };
  }

  if (input.respondentCategory === 'state_counsel') {
    return {
      recommendedTrack: 'REJECT_OR_REDIRECT',
      confidence: 0.99,
      jurisdictionValid: false,
      redirectInstitution: 'Public Service Commission (PSC) / Office of the DPP',
      matterCategory: input.matterCategory,
      admissibilityFlags: {
        advocateSuedForFees: false,
        thirdPartyAuthorizationNeeded: input.isThirdPartyFiling && !input.authorizationLetterAttached,
      },
      summaryEn:
        'Respondent is a State Counsel acting in official public service capacity. Under ACC statutory exclusions, complaints against State Counsel are redirected to the Public Service Commission (PSC) or ODPP Internal Oversight.',
      summarySw:
        'Mlalamikiwa ni Wakili wa Serikali akitekeleza majukumu ya umma. Malalamishi yanaelekezwa kwa Tume ya Utumishi wa Umma (PSC).',
      misconductCategories: ['Out of Jurisdiction — State Counsel'],
      soppecCodes: [],
      feeDisputeRoute: 'not_applicable',
      extractedEntities: {
        advocateName: input.respondentNameRaw || 'State Counsel',
        amountKes: null,
        keyDates: [new Date().toISOString().slice(0, 10)],
        detectedDocTypes: input.uploadedDocTypes,
      },
      missingDocs: [],
      citedStatutes: [
        {
          statute: 'Public Service Commission Act',
          section: 'Part X (Discipline)',
          relevance: 'Public officers are disciplined under Public Service regulations.',
          verbatimExcerpt: 'Disciplinary control over State Counsel in public service vests in the Public Service Commission.',
        },
      ],
      modelVersion: 'Statutory Rule Engine (Cap 16)',
    };
  }

  // 2. Item 11(i) Unpaid Fees Lawsuit Bar
  if (input.advocateSuedForFees === 'yes') {
    return {
      recommendedTrack: 'REJECT_OR_REDIRECT',
      confidence: 0.95,
      jurisdictionValid: false,
      redirectInstitution: 'Sub Judice — Await Conclusion of Court Fee Suit (Item 11(i))',
      matterCategory: input.matterCategory,
      admissibilityFlags: {
        advocateSuedForFees: true,
        thirdPartyAuthorizationNeeded: input.isThirdPartyFiling && !input.authorizationLetterAttached,
      },
      summaryEn:
        'Statutory Admissibility Bar (ACC Help Form Item 11(i)): Complainant indicates the advocate has commenced court proceedings for unpaid legal fees. ACC holds intervention in abeyance pending resolution of the court fee suit.',
      summarySw:
        'Kizuizi cha Kisheria (Kipengele 11(i)): Wakili amefungua kesi mahakamani kudai ada ya uwakili. Tume haiwezi kuingilia kati hadi kesi hiyo ya mahakama ikamilike.',
      misconductCategories: ['Sub Judice Fee Recovery Suit Pending'],
      soppecCodes: ['SOPPEC-4'],
      feeDisputeRoute: 'high_court_taxation',
      extractedEntities: {
        advocateName: input.respondentNameRaw,
        amountKes: null,
        keyDates: [new Date().toISOString().slice(0, 10)],
        detectedDocTypes: input.uploadedDocTypes,
      },
      missingDocs: ['Court documents (Plaint / Summons in Fee Suit)'],
      citedStatutes: [
        {
          statute: 'ACC Complaints Procedure (Help Form Item 11(i))',
          section: 'Admissibility Gate',
          relevance: 'Prevents parallel disciplinary interference while an active civil fee recovery claim is sub judice.',
          verbatimExcerpt:
            'Where an advocate has instituted court proceedings against the complainant for recovery of unpaid fees, the Commission stays consideration until the civil suit is determined.',
        },
      ],
      modelVersion: 'Statutory Rule Engine (Cap 16)',
    };
  }

  // 3. Masquerader Check (SOPPEC-1 / s.31 & s.33)
  if (matchedStatus === 'unregistered_suspect') {
    return {
      recommendedTrack: 'REJECT_OR_REDIRECT',
      confidence: 0.96,
      jurisdictionValid: false,
      redirectInstitution: 'LSK Compliance & Practice Standards + DCI / Kenya Police',
      matterCategory: input.matterCategory,
      admissibilityFlags: {
        advocateSuedForFees: false,
        thirdPartyAuthorizationNeeded: input.isThirdPartyFiling && !input.authorizationLetterAttached,
      },
      summaryEn:
        'Respondent is not listed on the active LSK Roll of Advocates. Unqualified practice (masquerading) is a criminal offence under Sections 31 & 33 of the Advocates Act and is referred immediately to LSK Compliance & Police.',
      summarySw:
        'Mlalamikiwa hayuko kwenye sajili ya LSK. Kujifanya wakili bila usajili ni kosa la jinai chini ya Kifungu 31 na 33; inapelekwa kwa LSK na Polisi.',
      misconductCategories: ['Unqualified Person / Masquerading (SOPPEC-1)'],
      soppecCodes: ['SOPPEC-1'],
      feeDisputeRoute: 'not_applicable',
      extractedEntities: {
        advocateName: input.respondentNameRaw,
        amountKes: extractAmountFromText(input.complaintText),
        keyDates: [new Date().toISOString().slice(0, 10)],
        detectedDocTypes: input.uploadedDocTypes,
      },
      missingDocs:
        input.uploadedDocTypes.length === 0
          ? ['Proof of payment (Receipts / M-Pesa statement)', 'National ID, Passport or other ID']
          : [],
      citedStatutes: [
        {
          statute: 'Advocates Act (Cap 16)',
          section: 'Section 31 & Section 33',
          relevance: 'Criminal prohibition against unqualified practice.',
          verbatimExcerpt:
            'Any unqualified person who acts as an advocate or pretends to be an advocate commits an offence and shall be liable to prosecution.',
        },
      ],
      modelVersion: 'Statutory Rule Engine (Cap 16)',
    };
  }

  // 4. Fee-Dispute Boundary Rule
  if (input.feeDisputeOnlyAmount) {
    return {
      recommendedTrack: 'REJECT_OR_REDIRECT',
      confidence: 0.89,
      jurisdictionValid: true,
      redirectInstitution: 'High Court Deputy Registrar (Taxation under Advocates Remuneration Order)',
      matterCategory: input.matterCategory,
      admissibilityFlags: {
        advocateSuedForFees: false,
        thirdPartyAuthorizationNeeded: input.isThirdPartyFiling && !input.authorizationLetterAttached,
      },
      summaryEn:
        'Fee-Dispute Boundary Rule Applied: Dispute strictly seeks calculation of exact legal fees payable without allegations of conversion or overcharging fraud. Routed to High Court Taxation.',
      summarySw:
        'Kanuni ya Mipaka ya Ada: Mgogoro unahusu kukokotoa kiwango halisi cha ada pekee. Unapelekwa kwa Msajili wa Mahakama Kuu (Taxation).',
      misconductCategories: ['Pure Cost-Assessment Dispute (Taxation)'],
      soppecCodes: ['SOPPEC-4'],
      feeDisputeRoute: 'high_court_taxation',
      extractedEntities: {
        advocateName: input.respondentNameRaw,
        amountKes: extractAmountFromText(input.complaintText),
        keyDates: [new Date().toISOString().slice(0, 10)],
        detectedDocTypes: input.uploadedDocTypes,
      },
      missingDocs: input.uploadedDocTypes.some((d) => /fee|contract|instruction/i.test(d))
        ? []
        : ['Instruction notes / Contractual agreements'],
      citedStatutes: [
        {
          statute: 'Advocates (Remuneration) Order',
          section: 'Paragraphs 13 & 18',
          relevance: 'Pure cost assessment lies with the High Court Taxing Officer, not disciplinary prosecution.',
          verbatimExcerpt:
            'A bill of costs disputed strictly as to quantum under the Remuneration Order is determined by taxation before the Deputy Registrar.',
        },
      ],
      modelVersion: 'Statutory Rule Engine (Cap 16)',
    };
  }

  // 5. Keyword + Statutory Analysis for Misconduct vs Service Delay
  const hasConversionKeywords =
    /fidia|compensation|payout|bima|insurance|cheque|hundi|misapprop|withheld|fedha|salio|deposit|stolen|embezzle|converted/.test(
      text
    );
  const hasUndertakingKeywords = /undertaking|ahadi|title deed|hati miliki/.test(text);
  const hasDelayKeywords = /delay|ucheleweshaji|update|calls|simu|communicate|mawasiliano|handover|jalada/.test(text);
  const hasFeeMisconductKeywords = /overcharg|undercut|contingent|retainer|ada/.test(text);

  const soppecCodes: SoppecCode[] = [];
  const categories: string[] = [];
  const statutes: CitedStatute[] = [];
  let track: CaseTrack = 'ADR_RECONCILIATION';
  let feeRoute: FeeDisputeRoute = 'not_applicable';

  if (matchedStatus === 'inactive' || matchedStatus === 'struck_off') {
    soppecCodes.push('SOPPEC-1');
    categories.push('Practicing Without Valid Annual PC / Struck-Off Risk');
    statutes.push({
      statute: 'Advocates Act (Cap 16)',
      section: 'Section 9 & Section 34',
      relevance: 'Practice without an active annual Practicing Certificate.',
      verbatimExcerpt: 'No advocate shall act without a valid annual Practicing Certificate.',
    });
    track = 'INVESTIGATION_TO_ADT';
  }

  if (hasConversionKeywords) {
    soppecCodes.push('SOPPEC-5');
    categories.push('Misappropriation / Failure to Account for Client Funds');
    statutes.push({
      statute: 'Advocates Act (Cap 16)',
      section: 'Section 80 & Section 60(1)',
      relevance: 'Fiduciary duty over client account funds; triable before ADT.',
      verbatimExcerpt:
        'Failure to account for client money held in trust or conversion thereof constitutes professional misconduct under Section 60(1).',
    });
    track = 'INVESTIGATION_TO_ADT';
    feeRoute = 'acc_misconduct';
  }

  if (hasUndertakingKeywords) {
    soppecCodes.push('SOPPEC-9');
    categories.push('Breach of Professional Undertaking / Withholding Title');
    statutes.push({
      statute: 'LSK Code of Standards',
      section: 'SOPPEC-9 (Paras 130–134)',
      relevance: 'Enforceability of professional undertakings.',
      verbatimExcerpt: 'An advocate must honour every written or oral professional undertaking.',
    });
    track = 'INVESTIGATION_TO_ADT';
  }

  if (hasFeeMisconductKeywords) {
    soppecCodes.push('SOPPEC-4');
    categories.push('Fee Misconduct (Lack of Written Agreement / Overcharging)');
    feeRoute = 'acc_misconduct';
  }

  if (hasDelayKeywords || soppecCodes.length === 0) {
    soppecCodes.push('SOPPEC-3');
    categories.push('Competence, Diligence & Client Communication');
    statutes.push({
      statute: 'Advocates Act (Cap 16)',
      section: 'Section 53(5)',
      relevance: 'Promotes amicable settlement via IHADR for communication/delay grievances.',
      verbatimExcerpt:
        'The Commission shall promote reconciliation and facilitate amicable settlement in service-level disputes.',
    });
  }

  const amountKes = extractAmountFromText(input.complaintText);
  const missingDocs: string[] = [];
  if (!input.uploadedDocTypes.some((d) => /id|passport/i.test(d))) {
    missingDocs.push('National ID, Passport or other Identification document');
  }
  if (hasConversionKeywords && !input.uploadedDocTypes.some((d) => /mpesa|receipt|voucher|payment|bank|cheque/i.test(d))) {
    missingDocs.push('Proof of payment (Receipts, M-Pesa statement, Bank statement, Cheques)');
  }
  if (input.isThirdPartyFiling && !input.authorizationLetterAttached) {
    missingDocs.push('Signed Authorization letter (Third-party complaint)');
  }

  let confidence = 0.87;
  if (input.complaintText.trim().length < 45) {
    confidence = 0.54;
    track = 'PENDING_MANUAL_REVIEW';
  } else if (hasConversionKeywords && amountKes) {
    confidence = 0.93;
  }

  const uniqueSoppec = Array.from(new Set(soppecCodes));
  const severity =
    track === 'INVESTIGATION_TO_ADT' || matchedStatus === 'struck_off'
      ? 'High'
      : track === 'ADR_RECONCILIATION'
      ? 'Medium'
      : 'Low';

  const classificationCategory = hasConversionKeywords
    ? 'Financial Misconduct'
    : hasUndertakingKeywords
    ? 'Breach of Professional Undertaking'
    : hasFeeMisconductKeywords
    ? 'Professional Fee Dispute'
    : matchedStatus === 'inactive' || matchedStatus === 'struck_off'
    ? 'Practicing Certificate Violation'
    : 'Client Care & Delay';

  const priorityScore =
    severity === 'High'
      ? Math.min(98, 82 + (amountKes ? 8 : 0) + (matchedStatus === 'struck_off' ? 6 : 0))
      : severity === 'Medium'
      ? 62
      : 38;

  const keyIssues = Array.from(
    new Set([
      ...categories,
      ...(amountKes ? [`Unaccounted or disputed sum of KES ${amountKes.toLocaleString()}`] : []),
      ...(missingDocs.length > 0 ? [`Missing supporting documents (${missingDocs.length})`] : []),
    ])
  );

  const recommendedActions =
    track === 'INVESTIGATION_TO_ADT'
      ? [
          'Issue formal Section 53 Notice requesting certified client-account ledger within 14 days',
          'Cross-check M-Pesa / insurance discharge vouchers against client remittance',
          'Prepare Draft Affidavit of Charge for Advocates Disciplinary Tribunal if unaddressed',
        ]
      : track === 'ADR_RECONCILIATION'
      ? [
          'Schedule In-House Alternative Dispute Resolution (IHADR) mediation session',
          'Direct advocate to render written status update or hand over client file',
        ]
      : [
          'Verify statutory exclusion / admissibility gate under Cap 16',
          'Issue reasoned written notice of closure or institutional redirection',
        ];

  return {
    recommendedTrack: track,
    confidence,
    classificationCategory,
    severity,
    priorityScore,
    jurisdictionValid: true,
    redirectInstitution: null,
    matterCategory: input.matterCategory,
    admissibilityFlags: {
      advocateSuedForFees: false,
      thirdPartyAuthorizationNeeded: input.isThirdPartyFiling && !input.authorizationLetterAttached,
    },
    summaryEn:
      track === 'PENDING_MANUAL_REVIEW'
        ? `Narrative brevity yielded ${Math.round(confidence * 100)}% match confidence (<65% threshold). Complaint registered safely and queued for direct Review & Investigation Counsel assessment.`
        : `The complainant alleges ${classificationCategory.toLowerCase()} involving ${input.respondentNameRaw} (${input.matterCategory.replace('_', ' ')} matter), classified under ${uniqueSoppec.join(', ')}. ${
            amountKes ? `Quantified disputed sum: KES ${amountKes.toLocaleString()}. ` : ''
          }Recommended division route: ${track.replace(/_/g, ' ')}.`,
    summarySw:
      track === 'PENDING_MANUAL_REVIEW'
        ? `Maelezo mafupi yalisababisha uhakika wa ${Math.round(confidence * 100)}% (<65%). Jalada limesajiliwa kwa ukaguzi wa Wakili wa Serikali.`
        : `Malalamishi dhidi ya ${input.respondentNameRaw} yameainishwa chini ya ${uniqueSoppec.join(', ')}. Mwelekeo unaopendekezwa: ${track.replace(/_/g, ' ')}.`,
    keyIssues,
    recommendedActions,
    similarCases: buildSimilarPrecedents(classificationCategory, input.matterCategory),
    misconductCategories: categories,
    soppecCodes: uniqueSoppec,
    feeDisputeRoute: feeRoute,
    extractedEntities: {
      advocateName: input.respondentNameRaw,
      amountKes,
      keyDates: [new Date().toISOString().slice(0, 10)],
      detectedDocTypes: input.uploadedDocTypes,
    },
    missingDocs,
    citedStatutes: statutes,
    modelVersion: 'gemini-4-hydrogen-triage',
  };
}

export function buildSimilarPrecedents(
  classificationCategory: string,
  matterCategory: MatterCategory
): { caseId: string; fileRefNo: string; issue: string; outcome: string }[] {
  if (classificationCategory.includes('Financial') || matterCategory === 'road_accident') {
    return [
      {
        caseId: 'case-003',
        fileRefNo: 'ACC/2026/NKR/0298',
        issue: 'Withheld Jubilee Insurance accident payout & dishonoured client cheque',
        outcome: 'ADT Cause No. 118/2026 filed — Plea taken, restitution hearing active',
      },
      {
        caseId: 'case-001',
        fileRefNo: 'ACC/2026/NRB/0412',
        issue: 'Partial M-Pesa payout of KES 200,000 from KES 850,000 settlement',
        outcome: 'Section 53 Notice issued — Awaiting client-account reconciliation',
      },
    ];
  }
  if (classificationCategory.includes('Undertaking') || matterCategory === 'conveyancing') {
    return [
      {
        caseId: 'case-006',
        fileRefNo: 'ACC/2026/ELD/0201',
        issue: 'Withheld Title Deed & KES 520,000 deposit breach of undertaking',
        outcome: 'ADT Cause No. 41/2024 — Restitution orders issued & advocate struck off',
      },
      {
        caseId: 'case-004',
        fileRefNo: 'ACC/2026/KLF/0445',
        issue: 'Conveyancing fee computation dispute under Remuneration Order',
        outcome: 'Redirected to High Court Deputy Registrar for Taxation',
      },
    ];
  }
  return [
    {
      caseId: 'case-007',
      fileRefNo: 'ACC/2026/NYR/0174',
      issue: 'File handover delay following mutual discharge in ELC matter',
      outcome: 'Resolved via IHADR mediation with signed file-transfer settlement',
    },
    {
      caseId: 'case-002',
      fileRefNo: 'ACC/2026/KSM/0389',
      issue: '8-month delay in filing succession petition after retainer paid',
      outcome: 'Active IHADR mediation session scheduled',
    },
  ];
}

function extractAmountFromText(text: string): number | null {
  const match = text.match(/(?:KES|Kshs?|Ksh)\s*([0-9,]{3,})/i);
  if (!match) return null;
  const num = Number(match[1].replace(/,/g, ''));
  return Number.isNaN(num) ? null : num;
}

export function generateNoticeToAdvocate(caseItem: CaseRecord, dueDate: string): string {
  return `REPUBLIC OF KENYA
OFFICE OF THE ATTORNEY GENERAL & DEPARTMENT OF JUSTICE
ADVOCATES COMPLAINTS COMMISSION
Co-operative Bank House, 20th Floor, Haile Selassie Avenue
P.O. Box 48048–00100, Nairobi · Tel. +254-20-2224029, 251915 · acc@ag.go.ke

STATUTORY NOTICE FOR EXPLANATION (SECTION 53 ADVOCATES ACT, CAP 16)

File Reference: ${caseItem.fileRefNo}
Date: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}

TO:
${caseItem.respondentNameRaw}
LSK Roll No: ${caseItem.respondentLskRaw || 'Pending Roll Verification'}
${caseItem.county} County

Dear Counsel,

RE: COMPLAINT BY ${caseItem.complainantName.toUpperCase()}

Take notice that the Advocates Complaints Commission is in receipt of a formal complaint against you alleging:
${caseItem.aiAssessment.misconductCategories.map((c, idx) => `  ${idx + 1}. ${c}`).join('\n')}
Applicable Standards: ${caseItem.aiAssessment.soppecCodes.join(', ') || 'Advocates Act (Cap 16)'}

Summary of Complaint:
"${caseItem.aiAssessment.summaryEn}"

Pursuant to Section 53(4) of the Advocates Act and the ACC (Structure and Procedure) Rules 2003, you are hereby required to submit a comprehensive written explanation, accompanied by certified client account ledgers and proof of accounting/handover, on or before the discretionary deadline of:

  RESPONSE DEADLINE: ${dueDate || 'To be confirmed by State Counsel'}

Be advised that failure to respond may result in forwarding to the Prosecution Division and filing of an Affidavit of Charge before the Advocates Disciplinary Tribunal (ADT).

Signed:
Review & Investigation Division (State Counsel)
For: The Secretary, Advocates Complaints Commission`;
}

export function generateAffidavitOfCharge(caseItem: CaseRecord): string {
  return `REPUBLIC OF KENYA
IN THE ADVOCATES DISCIPLINARY TRIBUNAL AT NAIROBI
${caseItem.adtCauseNumber ? caseItem.adtCauseNumber.toUpperCase() : 'DISCIPLINARY CAUSE NO. [PENDING ADT REGISTRY]'}

IN THE MATTER OF THE ADVOCATES ACT (CAP 16 LAWS OF KENYA)
AND
IN THE MATTER OF ${caseItem.respondentNameRaw.toUpperCase()} (AN ADVOCATE OF THE HIGH COURT OF KENYA)

BETWEEN
ADVOCATES COMPLAINTS COMMISSION ............................ PROSECUTOR
VERSUS
${caseItem.respondentNameRaw.toUpperCase()} (${caseItem.respondentLskRaw || 'UNVERIFIED'}) ............ RESPONDENT

DRAFT STATEMENT & AFFIDAVIT OF CHARGE (SECTION 60(1) ADVOCATES ACT)

COUNT I: PROFESSIONAL MISCONDUCT CONTRARY TO SECTION 60(1) OF THE ADVOCATES ACT READ WITH ${caseItem.aiAssessment.soppecCodes.join(' & ') || 'LSK CODE OF CONDUCT'}

PARTICULARS OF OFFENCE:
${caseItem.respondentNameRaw}, being an Advocate of the High Court of Kenya, while retained by ${caseItem.complainantName} in respect of ${caseItem.matterCategory.replace('_', ' ')} instructions (${caseItem.fileRefNo}), ${caseItem.aiAssessment.summaryEn}

STATUTORY & REGULATORY CITATIONS:
${caseItem.aiAssessment.citedStatutes.map((s) => `- ${s.statute}, ${s.section}: ${s.relevance}`).join('\n')}

EVIDENCE SCHEDULE ATTACHED:
${caseItem.evidenceFiles.map((e, i) => `${i + 1}. ${e.docType} — ${e.fileName} (${e.isVerified ? 'Verified' : 'Pending Verification'})`).join('\n')}

SWORN at Nairobi this _____ day of ____________, 2026.

______________________________
PROSECUTION DIVISION COUNSEL (ADT LIAISON)
ADVOCATES COMPLAINTS COMMISSION`;
}
