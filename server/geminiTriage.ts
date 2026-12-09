import { GoogleGenAI, Type } from '@google/genai';
import { maskKenyanPii } from '../src/lib/piiMasking';
import {
  Advocate,
  AdvocateAiVerification,
  AiAssessment,
  CaseRecord,
  CaseTrack,
  MatterCategory,
  SeverityLevel,
  SoppecCode,
  UserRole,
} from '../src/types/acc';

export interface GeminiTriageInput {
  complaintText: string;
  respondentNameRaw: string;
  respondentPcStatus: string;
  matterCategory: MatterCategory;
  uploadedDocTypes: string[];
  advocateSuedForFees: 'yes' | 'no' | 'unknown';
  feeDisputeOnlyAmount: boolean;
  isThirdPartyFiling: boolean;
  authorizationLetterAttached: boolean;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured in Settings > Secrets. Please add a valid key to run live Gemini AI.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function analyzeComplaintWithGemini(input: GeminiTriageInput): Promise<AiAssessment> {
  const ai = getGeminiClient();
  const masked = maskKenyanPii(input.complaintText);

  const systemInstruction = `You are a legal classification engine for the Advocates Complaints Commission (ACC) of Kenya under the Advocates Act (Cap 16) and LSK Standards of Professional Practice and Ethical Conduct (SOPPEC 1-12, Gazette Notice 5212/2017).
Rules:
- ACC does NOT handle complaints against State Counsel, Court Staff, Judges, or Magistrates.
- If the advocate has sued the complainant for unpaid legal fees (Item 11(i)), recommend REJECT_OR_REDIRECT.
- If the dispute strictly seeks cost calculation under the Advocates Remuneration Order without conversion/fraud, route feeDisputeRoute to 'high_court_taxation' and recommendedTrack to 'REJECT_OR_REDIRECT'.
- Misappropriation of client funds, dishonoured cheques, or withheld titles (SOPPEC-5 / SOPPEC-9) recommend 'INVESTIGATION_TO_ADT' with High severity.
- Service delays or communication breakdowns without conversion (SOPPEC-3) recommend 'ADR_RECONCILIATION' (IHADR) with Medium severity.
- Unregistered masqueraders (SOPPEC-1) recommend 'REJECT_OR_REDIRECT' to LSK Compliance & Police with High severity.
- Output strictly valid JSON matching the schema. Produce concise English and Kiswahili summaries.`;

  const prompt = `Analyze this Kenyan legal complaint (Kenya DPA 2019 masked):
Respondent: ${input.respondentNameRaw} (LSK Status: ${input.respondentPcStatus})
Matter Category: ${input.matterCategory}
Uploaded Document Types: ${input.uploadedDocTypes.join(', ') || 'None'}
Advocate Sued For Fees (Item 11(i)): ${input.advocateSuedForFees}
Pure Fee Amount Dispute Only: ${input.feeDisputeOnlyAmount}
Third-Party Filing: ${input.isThirdPartyFiling} (Authorization Attached: ${input.authorizationLetterAttached})

Masked Narrative:
${masked.maskedText}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          recommendedTrack: { type: Type.STRING },
          confidence: { type: Type.NUMBER },
          classificationCategory: { type: Type.STRING },
          severity: { type: Type.STRING },
          priorityScore: { type: Type.INTEGER },
          jurisdictionValid: { type: Type.BOOLEAN },
          redirectInstitution: { type: Type.STRING },
          summaryEn: { type: Type.STRING },
          summarySw: { type: Type.STRING },
          keyIssues: { type: Type.ARRAY, items: { type: Type.STRING } },
          recommendedActions: { type: Type.ARRAY, items: { type: Type.STRING } },
          misconductCategories: { type: Type.ARRAY, items: { type: Type.STRING } },
          soppecCodes: { type: Type.ARRAY, items: { type: Type.STRING } },
          feeDisputeRoute: { type: Type.STRING },
          amountKes: { type: Type.NUMBER },
          missingDocs: { type: Type.ARRAY, items: { type: Type.STRING } },
          statuteSection: { type: Type.STRING },
          statuteRelevance: { type: Type.STRING },
          statuteExcerpt: { type: Type.STRING },
        },
        required: [
          'recommendedTrack',
          'confidence',
          'classificationCategory',
          'severity',
          'priorityScore',
          'jurisdictionValid',
          'summaryEn',
          'summarySw',
          'keyIssues',
          'recommendedActions',
          'misconductCategories',
          'soppecCodes',
          'feeDisputeRoute',
          'missingDocs',
        ],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as {
    recommendedTrack: CaseTrack;
    confidence: number;
    classificationCategory?: string;
    severity?: SeverityLevel;
    priorityScore?: number;
    jurisdictionValid: boolean;
    redirectInstitution?: string;
    summaryEn: string;
    summarySw: string;
    keyIssues?: string[];
    recommendedActions?: string[];
    misconductCategories: string[];
    soppecCodes: SoppecCode[];
    feeDisputeRoute: 'acc_misconduct' | 'high_court_taxation' | 'not_applicable';
    amountKes?: number;
    missingDocs: string[];
    statuteSection?: string;
    statuteRelevance?: string;
    statuteExcerpt?: string;
  };

  const normalizedConfidence = Math.min(1, Math.max(0, Number(parsed.confidence) || 0.85));
  const finalTrack: CaseTrack =
    normalizedConfidence < 0.65 ? 'PENDING_MANUAL_REVIEW' : parsed.recommendedTrack;
  const severity: SeverityLevel =
    parsed.severity === 'High' || parsed.severity === 'Medium' || parsed.severity === 'Low'
      ? parsed.severity
      : finalTrack === 'INVESTIGATION_TO_ADT'
      ? 'High'
      : 'Medium';

  return {
    recommendedTrack: finalTrack,
    confidence: normalizedConfidence,
    classificationCategory:
      parsed.classificationCategory ||
      parsed.misconductCategories?.[0] ||
      'Professional Conduct Review',
    severity,
    priorityScore: Math.min(
      100,
      Math.max(1, Number(parsed.priorityScore) || (severity === 'High' ? 88 : 62))
    ),
    jurisdictionValid: parsed.jurisdictionValid,
    redirectInstitution: parsed.redirectInstitution || null,
    matterCategory: input.matterCategory,
    admissibilityFlags: {
      advocateSuedForFees: input.advocateSuedForFees === 'yes',
      thirdPartyAuthorizationNeeded:
        input.isThirdPartyFiling && !input.authorizationLetterAttached,
    },
    summaryEn: parsed.summaryEn,
    summarySw: parsed.summarySw,
    keyIssues: parsed.keyIssues ?? parsed.misconductCategories ?? [],
    recommendedActions: parsed.recommendedActions ?? [],
    misconductCategories: parsed.misconductCategories ?? [],
    soppecCodes: (parsed.soppecCodes ?? []).filter((c) => /^SOPPEC-\d+$/.test(c)),
    feeDisputeRoute: parsed.feeDisputeRoute ?? 'not_applicable',
    extractedEntities: {
      advocateName: input.respondentNameRaw,
      amountKes: parsed.amountKes && parsed.amountKes > 0 ? parsed.amountKes : null,
      keyDates: [new Date().toISOString().slice(0, 10)],
      detectedDocTypes: input.uploadedDocTypes,
    },
    missingDocs: parsed.missingDocs ?? [],
    citedStatutes: [
      {
        statute: 'Advocates Act (Cap 16) & LSK Code (2017)',
        section: parsed.statuteSection || 'Section 53 / Section 60(1)',
        relevance:
          parsed.statuteRelevance || 'Statutory assessment supporting Review & Investigation.',
        verbatimExcerpt:
          parsed.statuteExcerpt ||
          'Every complaint received by the Commission shall be assessed against Cap 16 and LSK Standards.',
      },
    ],
    modelVersion: 'gemini-4-hydrogen',
  };
}

export async function transcribeVoiceComplaint(params: {
  audioBuffer: Buffer;
  mimeType: string;
  languageHint?: string;
}): Promise<{
  transcript: string;
  detectedLanguage: 'English' | 'Kiswahili' | 'Sheng' | 'Mixed';
  suggestedAdvocateName: string | null;
  suggestedMatterCategory: MatterCategory;
  suggestedCounty: string | null;
  summaryNarrative: string;
}> {
  const ai = getGeminiClient();
  const base64Audio = params.audioBuffer.toString('base64');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      {
        inlineData: {
          data: base64Audio,
          mimeType: params.mimeType || 'audio/webm',
        },
      },
      {
        text: `Transcribe this spoken Kenyan legal complaint accurately. The speaker may speak English, Kiswahili, Sheng, or code-switch between them (hint: ${
          params.languageHint || 'auto'
        }). Then extract any mentioned advocate name, legal matter category (road_accident, succession, conveyancing, general, or other), Kenyan county, and a clean complaint narrative suitable for filing with the Advocates Complaints Commission.`,
      },
    ],
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          transcript: { type: Type.STRING },
          detectedLanguage: { type: Type.STRING },
          suggestedAdvocateName: { type: Type.STRING },
          suggestedMatterCategory: { type: Type.STRING },
          suggestedCounty: { type: Type.STRING },
          summaryNarrative: { type: Type.STRING },
        },
        required: ['transcript', 'detectedLanguage', 'suggestedMatterCategory', 'summaryNarrative'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    transcript: string;
    detectedLanguage?: string;
    suggestedAdvocateName?: string;
    suggestedMatterCategory?: string;
    suggestedCounty?: string;
    summaryNarrative: string;
  };

  const validCat: MatterCategory =
    parsed.suggestedMatterCategory === 'road_accident' ||
    parsed.suggestedMatterCategory === 'succession' ||
    parsed.suggestedMatterCategory === 'conveyancing' ||
    parsed.suggestedMatterCategory === 'general' ||
    parsed.suggestedMatterCategory === 'other'
      ? parsed.suggestedMatterCategory
      : 'general';

  const langLabel: 'English' | 'Kiswahili' | 'Sheng' | 'Mixed' =
    parsed.detectedLanguage === 'English' ||
    parsed.detectedLanguage === 'Kiswahili' ||
    parsed.detectedLanguage === 'Sheng'
      ? parsed.detectedLanguage
      : 'Mixed';

  return {
    transcript: parsed.transcript || '',
    detectedLanguage: langLabel,
    suggestedAdvocateName: parsed.suggestedAdvocateName || null,
    suggestedMatterCategory: validCat,
    suggestedCounty: parsed.suggestedCounty || null,
    summaryNarrative: parsed.summaryNarrative || parsed.transcript || '',
  };
}

export async function draftStatutoryDocumentWithGemini(params: {
  documentType: 'notice_to_advocate' | 'affidavit_of_charge';
  caseRecord: CaseRecord;
  advocate?: Advocate | null;
  deadlineDate?: string;
}): Promise<{ title: string; body: string }> {
  const ai = getGeminiClient();
  const maskedComplaint = maskKenyanPii(params.caseRecord.complaintText).maskedText;

  const isNotice = params.documentType === 'notice_to_advocate';
  const title = isNotice
    ? `Statutory Notice to Advocate — ${params.caseRecord.fileRefNo}`
    : `Draft Affidavit of Charge (ADT) — ${params.caseRecord.fileRefNo}`;

  const prompt = isNotice
    ? `Draft a formal Kenyan Advocates Complaints Commission (ACC) Section 53 Notice to Advocate under the Advocates Act (Cap 16).
File Reference: ${params.caseRecord.fileRefNo}
Complainant: ${params.caseRecord.complainantName}
Respondent Advocate: ${params.caseRecord.respondentNameRaw} (LSK: ${params.caseRecord.respondentLskRaw}, Firm: ${
        params.advocate?.firmName || 'On Record'
      })
Matter Category: ${params.caseRecord.matterCategory}
SOPPEC Codes: ${params.caseRecord.aiAssessment.soppecCodes.join(', ') || 'SOPPEC-3'}
Response Deadline Date: ${params.deadlineDate || params.caseRecord.deadlineDate || 'Within 14 days'}
Complaint Summary: ${maskedComplaint}
Registry Address: Cooperative Bank House, 20th Floor, Haile Selassie Avenue, P.O. Box 48048-00100, Nairobi.

Output plain formal legal letter text (no markdown backticks).`
    : `Draft a formal Statement & Affidavit of Charge for filing at the Advocates Disciplinary Committee / Tribunal (ADT) under Section 53(4) and Section 60(1) of the Advocates Act (Cap 16) and LSK Code of Conduct (Gazette Notice 5212/2017).
File Reference: ${params.caseRecord.fileRefNo}
ADT Cause Number: ${params.caseRecord.adtCauseNumber || 'Pending Assignment'}
Complainant: ${params.caseRecord.complainantName}
Respondent Advocate: ${params.caseRecord.respondentNameRaw} (LSK: ${params.caseRecord.respondentLskRaw})
SOPPEC Violations: ${params.caseRecord.aiAssessment.soppecCodes.join(', ') || 'SOPPEC-5'}
Disputed Sum: ${
        params.caseRecord.aiAssessment.extractedEntities.amountKes
          ? `KES ${params.caseRecord.aiAssessment.extractedEntities.amountKes.toLocaleString()}`
          : 'Particulars in complaint'
      }
Particulars: ${maskedComplaint}

Include numbered counts, statutory particulars, and verification jurat. Plain formal legal document text only (no markdown backticks).`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are Senior State Counsel at Kenya Advocates Complaints Commission drafting official statutory legal instruments under Cap 16.',
    },
  });

  const body = (response.text ?? '').trim();
  if (!body) {
    throw new Error('Gemini returned an empty statutory draft.');
  }

  return { title, body };
}

export async function queryAiAssistant(params: {
  question: string;
  userRole: UserRole;
  activeCase?: CaseRecord | null;
  allCases: CaseRecord[];
  advocates?: Advocate[];
}): Promise<string> {
  const ai = getGeminiClient();

  const roleDirective: Record<UserRole, string> = {
    citizen:
      'Focus on helping the citizen track their complaint, understand current statutory stage, explain advocate verification/Trust Indicator plainly, and highlight any missing documents. Never expose internal investigator notes or unmasked third-party PII.',
    advocate:
      'Focus on helping the advocate understand compliance obligations under Cap 16, practicing certificate rules, Section 53 response timelines, and IHADR mediation.',
    investigator:
      'Provide investigative triage: concise factual summary, missing evidentiary exhibits, Cap 16/SOPPEC elements, and recommended next investigative steps.',
    acc_officer:
      'Highlight critical complaints, priority scores, statutory timelines, and intake routing accuracy.',
    mediator:
      'Focus on IHADR amicable settlement options, restitution terms, and client-care reconciliation.',
    adt_prosecutor:
      'Focus on prosecutable SOPPEC charges, Section 60(1) evidentiary sufficiency, and Affidavit of Charge readiness.',
    commissioner:
      'Provide executive intelligence, portfolio risk trends, repeat-offender clusters, and institutional turnaround insights.',
    admin:
      'Provide operational, compliance, and audit intelligence across the entire ACC Legal Integrity Platform.',
  };

  const isPublicOrCitizen = params.userRole === 'citizen' || params.userRole === 'advocate';

  const caseSnippet = params.activeCase
    ? `Active Case: ${params.activeCase.fileRefNo} (Status: ${params.activeCase.status}, Matter: ${params.activeCase.matterCategory})
Respondent: ${params.activeCase.respondentNameRaw} (${params.activeCase.respondentPcStatus})
SOPPEC: ${params.activeCase.aiAssessment.soppecCodes.join(', ')}
Masked Narrative: ${maskKenyanPii(params.activeCase.complaintText).maskedText}
Timeline/Updates: ${params.activeCase.auditLogs
        .slice(0, 5)
        .map((a) => `${a.createdAt.slice(0, 10)}: ${a.action}`)
        .join(' | ')}
Evidence on file: ${params.activeCase.evidenceFiles.map((e) => e.docType).join(', ') || 'None'}
Missing docs: ${params.activeCase.aiAssessment.missingDocs.join(', ') || 'None'}`
    : 'No single case selected; answering at portfolio/statutory level.';

  const portfolioOverview = isPublicOrCitizen
    ? `Total registry files visible to role: ${params.allCases.length}`
    : params.allCases
        .slice(0, 10)
        .map(
          (c) =>
            `${c.fileRefNo} | ${c.matterCategory} | ${c.status} | Priority ${
              c.priorityScore ?? 70
            } | ${c.aiAssessment.soppecCodes.join('/')} | ${c.respondentNameRaw}`
        )
        .join('\n');

  const systemInstruction = `You are the AI Legal Integrity Assistant for Kenya's Advocates Complaints Commission (ACC) under the Advocates Act (Cap 16) and LSK SOPPEC 1-12.
Active Role Guidance (${params.userRole}): ${roleDirective[params.userRole]}
Be concise, structured (plain bullet points), and strictly grounded in the context provided. Never fabricate case numbers or unverified facts.`;

  const prompt = `User Question: ${params.question}

${caseSnippet}

Context:
${portfolioOverview}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Empty response received from Gemini assistant.');
  }
  return text;
}

export async function verifyAdvocateDocumentsWithGemini(params: {
  fullName: string;
  nationalId: string;
  email: string;
  admissionNumber: string;
  lskMembershipNumber: string;
  lskNumber: string;
  lawFirm: string;
  practiceArea: string;
  documents: {
    nationalIdDoc: { buffer: Buffer; mimeType: string; fileName: string };
    admissionCertDoc: { buffer: Buffer; mimeType: string; fileName: string };
    practicingCertDoc: { buffer: Buffer; mimeType: string; fileName: string };
  };
}): Promise<AdvocateAiVerification> {
  const ai = getGeminiClient();

  const supportedInlineMime = (m: string) =>
    m === 'application/pdf' ||
    m === 'image/png' ||
    m === 'image/jpeg' ||
    m === 'image/jpg' ||
    m === 'image/webp';

  const parts: Array<
    { text: string } | { inlineData: { data: string; mimeType: string } }
  > = [
    {
      text: `You are an AI verification assistant for the System Administrator of the Advocates Complaints Commission (ACC) of Kenya.
Your job is to inspect the uploaded Advocate onboarding documents (National ID, Admission Certificate, Practicing Certificate) and compare them against the submitted professional identity form:

Submitted Application Details:
- Full Legal Name: ${params.fullName}
- National ID Number: ${params.nationalId}
- Email: ${params.email}
- Advocate Admission Number: ${params.admissionNumber}
- Law Society Membership Number: ${params.lskMembershipNumber}
- Practicing Certificate Number: ${params.lskNumber}
- Law Firm: ${params.lawFirm}
- Practice Area: ${params.practiceArea}

Tasks:
1. Verify each document's visible or structural information (National ID, Admission Certificate, Practicing Certificate).
2. Match identity details (name, National ID number, admission number, LSK membership number, practicing certificate number) across the form and uploaded documents.
3. Generate realistic confidence scores (0-100): overallConfidenceScore, identityMatchScore, documentAuthenticityScore. If a document image/PDF cannot be read, lacks clear statutory text, or mismatches the submitted ID/Admission/PC numbers, lower the confidence score and list exact discrepancies in missingInformation.
4. Highlight any missing, unreadable, expired, or mismatched information in missingInformation.
5. Set recommendation to 'APPROVE_CANDIDATE', 'MANUAL_INSPECTION', or 'REJECT_CANDIDATE'.

Note: You are assisting the System Administrator; final approval rests exclusively with the System Admin.`,
    },
  ];

  const docEntries = [
    { label: 'Document 1: National ID', doc: params.documents.nationalIdDoc },
    { label: 'Document 2: Certificate of Admission', doc: params.documents.admissionCertDoc },
    { label: 'Document 3: Practicing Certificate', doc: params.documents.practicingCertDoc },
  ];

  for (const item of docEntries) {
    const normalizedMime =
      item.doc.mimeType === 'image/jpg' ? 'image/jpeg' : item.doc.mimeType;
    if (
      item.doc.buffer.length > 0 &&
      item.doc.buffer.length <= 6 * 1024 * 1024 &&
      supportedInlineMime(normalizedMime)
    ) {
      parts.push({
        text: `${item.label} (filename: ${item.doc.fileName}, size: ${Math.max(
          1,
          Math.round(item.doc.buffer.length / 1024)
        )} KB):`,
      });
      parts.push({
        inlineData: {
          data: item.doc.buffer.toString('base64'),
          mimeType: normalizedMime,
        },
      });
    } else {
      parts.push({
        text: `${item.label}: File "${item.doc.fileName}" (${normalizedMime || 'unknown'}, ${
          item.doc.buffer.length
        } bytes) — unsupported/oversized binary for direct visual inspection; flag for manual inspection.`,
      });
    }
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: parts,
    config: {
      systemInstruction:
        'Verify Kenyan Advocate statutory credentials strictly and objectively. Output strictly valid JSON matching the schema.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          overallConfidenceScore: { type: Type.INTEGER },
          identityMatchScore: { type: Type.INTEGER },
          documentAuthenticityScore: { type: Type.INTEGER },
          fullNameMatches: { type: Type.BOOLEAN },
          nationalIdMatches: { type: Type.BOOLEAN },
          admissionNumberMatches: { type: Type.BOOLEAN },
          practicingCertMatches: { type: Type.BOOLEAN },
          lskMembershipMatches: { type: Type.BOOLEAN },
          extractedName: { type: Type.STRING },
          extractedNationalId: { type: Type.STRING },
          extractedAdmissionNumber: { type: Type.STRING },
          extractedPcNumber: { type: Type.STRING },
          extractedLskMembership: { type: Type.STRING },
          practicingYear: { type: Type.STRING },
          nationalIdDocValid: { type: Type.BOOLEAN },
          nationalIdDocSummary: { type: Type.STRING },
          admissionCertDocValid: { type: Type.BOOLEAN },
          admissionCertDocSummary: { type: Type.STRING },
          practicingCertDocValid: { type: Type.BOOLEAN },
          practicingCertDocSummary: { type: Type.STRING },
          missingInformation: { type: Type.ARRAY, items: { type: Type.STRING } },
          recommendation: { type: Type.STRING },
          summary: { type: Type.STRING },
        },
        required: [
          'overallConfidenceScore',
          'identityMatchScore',
          'documentAuthenticityScore',
          'fullNameMatches',
          'nationalIdMatches',
          'admissionNumberMatches',
          'practicingCertMatches',
          'lskMembershipMatches',
          'nationalIdDocValid',
          'nationalIdDocSummary',
          'admissionCertDocValid',
          'admissionCertDocSummary',
          'practicingCertDocValid',
          'practicingCertDocSummary',
          'missingInformation',
          'recommendation',
          'summary',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    overallConfidenceScore?: number;
    identityMatchScore?: number;
    documentAuthenticityScore?: number;
    fullNameMatches?: boolean;
    nationalIdMatches?: boolean;
    admissionNumberMatches?: boolean;
    practicingCertMatches?: boolean;
    lskMembershipMatches?: boolean;
    extractedName?: string;
    extractedNationalId?: string;
    extractedAdmissionNumber?: string;
    extractedPcNumber?: string;
    extractedLskMembership?: string;
    practicingYear?: string;
    nationalIdDocValid?: boolean;
    nationalIdDocSummary?: string;
    admissionCertDocValid?: boolean;
    admissionCertDocSummary?: string;
    practicingCertDocValid?: boolean;
    practicingCertDocSummary?: string;
    missingInformation?: string[];
    recommendation?: string;
    summary?: string;
  };

  const clampPct = (val: unknown, fallback = 50) =>
    Math.min(100, Math.max(0, Math.round(Number(val) || fallback)));

  const rec: AdvocateAiVerification['recommendation'] =
    parsed.recommendation === 'APPROVE_CANDIDATE' ||
    parsed.recommendation === 'REJECT_CANDIDATE' ||
    parsed.recommendation === 'MANUAL_INSPECTION'
      ? parsed.recommendation
      : 'MANUAL_INSPECTION';

  return {
    overallConfidenceScore: clampPct(parsed.overallConfidenceScore, 60),
    identityMatchScore: clampPct(parsed.identityMatchScore, 60),
    documentAuthenticityScore: clampPct(parsed.documentAuthenticityScore, 60),
    matchedDetails: {
      fullNameMatches: Boolean(parsed.fullNameMatches),
      nationalIdMatches: Boolean(parsed.nationalIdMatches),
      admissionNumberMatches: Boolean(parsed.admissionNumberMatches),
      practicingCertMatches: Boolean(parsed.practicingCertMatches),
      lskMembershipMatches: Boolean(parsed.lskMembershipMatches),
    },
    extractedFields: {
      extractedName: parsed.extractedName || undefined,
      extractedNationalId: parsed.extractedNationalId || undefined,
      extractedAdmissionNumber: parsed.extractedAdmissionNumber || undefined,
      extractedPcNumber: parsed.extractedPcNumber || undefined,
      extractedLskMembership: parsed.extractedLskMembership || undefined,
      practicingYear: parsed.practicingYear || undefined,
    },
    documentChecks: {
      nationalIdDoc: {
        valid: Boolean(parsed.nationalIdDocValid),
        summary: parsed.nationalIdDocSummary || 'National ID attachment checked.',
      },
      admissionCertDoc: {
        valid: Boolean(parsed.admissionCertDocValid),
        summary: parsed.admissionCertDocSummary || 'Admission certificate attachment checked.',
      },
      practicingCertDoc: {
        valid: Boolean(parsed.practicingCertDocValid),
        summary: parsed.practicingCertDocSummary || 'Practicing certificate attachment checked.',
      },
    },
    missingInformation: Array.isArray(parsed.missingInformation)
      ? parsed.missingInformation
      : [],
    recommendation: rec,
    summary:
      parsed.summary ||
      'Gemini AI completed document cross-verification for System Admin review.',
    analyzedAt: new Date().toISOString(),
    modelVersion: 'gemini-4-hydrogen',
  };
}

