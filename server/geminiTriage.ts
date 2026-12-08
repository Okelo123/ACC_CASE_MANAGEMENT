import { GoogleGenAI, Type } from '@google/genai';
import { maskKenyanPii } from '../src/lib/piiMasking';
import {
  AiAssessment,
  CaseRecord,
  CaseTrack,
  MatterCategory,
  SeverityLevel,
  SoppecCode,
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
      'GEMINI_API_KEY is not configured in Settings > Secrets. Please add a valid key to run live Gemini analysis.'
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

  // Mask Kenyan PII before sending complaint narrative externally under Kenya DPA 2019
  const masked = maskKenyanPii(input.complaintText);

  const systemInstruction = `You are a legal classification assistant for the Advocates Complaints Commission (ACC) of Kenya under the Advocates Act (Cap 16) and LSK Standards of Professional Practice and Ethical Conduct (SOPPEC 1-12, Gazette Notice 5212/2017).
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
          recommendedTrack: {
            type: Type.STRING,
            description:
              'One of REJECT_OR_REDIRECT, ADR_RECONCILIATION, INVESTIGATION_TO_ADT, PENDING_MANUAL_REVIEW',
          },
          confidence: {
            type: Type.NUMBER,
            description: 'Confidence score between 0.0 and 1.0',
          },
          classificationCategory: {
            type: Type.STRING,
            description:
              'Primary category e.g. Financial Misconduct, Client Care & Delay, Breach of Undertaking, Fee Dispute, Unqualified Practice',
          },
          severity: {
            type: Type.STRING,
            description: 'One of High, Medium, Low',
          },
          priorityScore: {
            type: Type.INTEGER,
            description: 'Priority score from 1 to 100',
          },
          jurisdictionValid: { type: Type.BOOLEAN },
          redirectInstitution: { type: Type.STRING },
          summaryEn: { type: Type.STRING },
          summarySw: { type: Type.STRING },
          keyIssues: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          recommendedActions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          misconductCategories: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          soppecCodes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          feeDisputeRoute: {
            type: Type.STRING,
            description: 'One of acc_misconduct, high_court_taxation, not_applicable',
          },
          amountKes: { type: Type.NUMBER },
          missingDocs: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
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
    classificationCategory: parsed.classificationCategory || parsed.misconductCategories?.[0] || 'Professional Conduct Review',
    severity,
    priorityScore: Math.min(100, Math.max(1, Number(parsed.priorityScore) || (severity === 'High' ? 88 : 62))),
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

export async function queryAiAssistant(params: {
  question: string;
  activeCase?: CaseRecord | null;
  allCases: CaseRecord[];
}): Promise<string> {
  const ai = getGeminiClient();

  const caseSnippet = params.activeCase
    ? `Active Case: ${params.activeCase.fileRefNo} (Status: ${params.activeCase.status}, Matter: ${params.activeCase.matterCategory})
Respondent: ${params.activeCase.respondentNameRaw} (${params.activeCase.respondentPcStatus})
SOPPEC: ${params.activeCase.aiAssessment.soppecCodes.join(', ')}
Masked Narrative: ${maskKenyanPii(params.activeCase.complaintText).maskedText}
Audit History: ${params.activeCase.auditLogs
        .slice(0, 5)
        .map((a) => `${a.createdAt.slice(0, 10)} ${a.actorName}: ${a.action}`)
        .join(' | ')}
Evidence on file: ${params.activeCase.evidenceFiles.map((e) => e.docType).join(', ') || 'None'}
Missing docs: ${params.activeCase.aiAssessment.missingDocs.join(', ') || 'None'}`
    : 'No single case selected; answering at Commission portfolio level.';

  const portfolioOverview = params.allCases
    .slice(0, 8)
    .map(
      (c) =>
        `${c.fileRefNo} | ${c.matterCategory} | ${c.status} | ${c.aiAssessment.soppecCodes.join('/')} | ${c.respondentNameRaw}`
    )
    .join('\n');

  const systemInstruction = `You are the Legal Integrity Assistant for Kenya's Advocates Complaints Commission (ACC) under the Advocates Act (Cap 16) and LSK SOPPEC 1-12.
Be concise, factual, structured (plain bullet points), and strictly grounded in Kenyan legal procedure (Review & Investigation, IHADR mediation, Advocates Disciplinary Tribunal). Never invent case numbers that are not in the registry context below.`;

  const prompt = `User Question: ${params.question}

${caseSnippet}

Commission Registry Snapshot (for similarity & context):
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
