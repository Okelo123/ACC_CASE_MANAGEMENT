export type Language = 'en' | 'sw';

export type DemoRole = 'complainant' | 'state_counsel' | 'ihadr_mediator' | 'prosecutor' | 'admin';

export type ScreenRoute =
  // Citizen Portal routes
  | 'home'
  | 'file'
  | 'track'
  | 'notifications'
  | 'profile'
  // ACC Staff / Officer / Investigator / Commissioner routes
  | 'dashboard'
  | 'officer'
  | 'cases'
  | 'complaints'
  | 'investigations'
  | 'dossier'
  | 'advocates'
  | 'advocate_profile'
  | 'ai_intelligence'
  | 'analytics'
  | 'staff_notifications'
  | 'audit_logs'
  | 'settings';

export type AdvocatePcStatus =
  | 'active'
  | 'inactive'
  | 'struck_off'
  | 'unregistered_suspect';

export type RespondentCategory =
  | 'private_advocate'
  | 'judicial_officer'
  | 'court_staff'
  | 'state_counsel';

export type CaseStatus =
  | 'RECEIVED'
  | 'UNDER_REVIEW'
  | 'AWAITING_ADVOCATE_RESPONSE'
  | 'IHADR_MEDIATION'
  | 'PROSECUTION_ADT'
  | 'ADT_HEARING_AND_COMPLIANCE'
  | 'REJECTED_CLOSED'
  | 'RESOLVED';

export type CaseTrack =
  | 'REJECT_OR_REDIRECT'
  | 'ADR_RECONCILIATION'
  | 'INVESTIGATION_TO_ADT'
  | 'PENDING_MANUAL_REVIEW';

export type MatterCategory =
  | 'general'
  | 'succession'
  | 'road_accident'
  | 'conveyancing'
  | 'other';

export type FeeDisputeRoute =
  | 'acc_misconduct'
  | 'high_court_taxation'
  | 'not_applicable';

export type SoppecCode =
  | 'SOPPEC-1'
  | 'SOPPEC-2'
  | 'SOPPEC-3'
  | 'SOPPEC-4'
  | 'SOPPEC-5'
  | 'SOPPEC-6'
  | 'SOPPEC-7'
  | 'SOPPEC-8'
  | 'SOPPEC-9'
  | 'SOPPEC-10'
  | 'SOPPEC-11'
  | 'SOPPEC-12';

export type SeverityLevel = 'High' | 'Medium' | 'Low';

export interface DisciplinaryActionRecord {
  year: number;
  causeNo: string;
  outcome: string;
}

export interface Advocate {
  id: string;
  lskPNumber: string | null;
  fullName: string;
  firmName: string;
  county: string;
  practiceArea?: string;
  integrityScore?: number;
  disciplinaryActions?: DisciplinaryActionRecord[];
  pcStatus: AdvocatePcStatus;
  admissionYear: number;
  riskScore: number;
  activeComplaints: number;
  resolvedComplaints: number;
  adtPendingCount: number;
  goodStandingEligible: 'eligible' | 'hold_inquiry' | 'ineligible';
  goodStandingNote: string;
}

export interface CitedStatute {
  statute: string;
  section: string;
  relevance: string;
  verbatimExcerpt: string;
}

export interface SimilarCaseMatch {
  caseId: string;
  fileRefNo: string;
  issue: string;
  outcome: string;
}

export interface EvidenceFile {
  id: string;
  docType: string;
  fileName: string;
  uploadedAt: string;
  fileSizeKb: number;
  ocrTextRaw: string;
  isVerified: boolean;
  previewUrl?: string;
}

export interface AiAssessment {
  recommendedTrack: CaseTrack;
  confidence: number;
  classificationCategory?: string;
  severity?: SeverityLevel;
  priorityScore?: number;
  jurisdictionValid: boolean;
  redirectInstitution: string | null;
  matterCategory: MatterCategory;
  admissibilityFlags: {
    advocateSuedForFees: boolean;
    thirdPartyAuthorizationNeeded: boolean;
  };
  summaryEn: string;
  summarySw: string;
  keyIssues?: string[];
  recommendedActions?: string[];
  similarCases?: SimilarCaseMatch[];
  misconductCategories: string[];
  soppecCodes: SoppecCode[];
  feeDisputeRoute: FeeDisputeRoute;
  extractedEntities: {
    advocateName: string;
    amountKes: number | null;
    keyDates: string[];
    detectedDocTypes: string[];
  };
  missingDocs: string[];
  citedStatutes: CitedStatute[];
  modelVersion: string;
}

export interface AuditLogEntry {
  id: string;
  actorName: string;
  actorRole: DemoRole;
  action: string;
  previousState: CaseStatus | null;
  newState: CaseStatus;
  overrideReason?: string;
  createdAt: string;
}

export interface SmsDispatchEntry {
  id: string;
  channel: 'SMS' | 'WhatsApp';
  recipientMasked: string;
  messageEn: string;
  messageSw: string;
  sentAt: string;
}

export interface InvestigationNote {
  id: string;
  authorName: string;
  authorRole: DemoRole;
  note: string;
  createdAt: string;
}

export interface StructuredMatterDetails {
  // Help Form Section 1 & 2 extended fields
  complainantTitle?: string;
  complainantPostalAddress?: string;
  subCounty?: string;
  relationshipToAdvocate?: 'client' | 'former_client' | 'opposing_party' | 'opposing_advocate' | 'other';
  lawFirmSize?: 'sole' | '2_to_10' | 'above_11' | 'unknown';
  writtenFeeAgreement?: boolean;
  newAdvocateName?: string;
  newAdvocateFirm?: string;
  // Road accident (Section 4 Item 21 / 25)
  insuranceCompany?: string;
  policyOrClaimNumber?: string;
  policeAbstractRef?: string;
  courtCaseNumber?: string;
  amountAwardedKes?: string;
  amountPaidToClientKes?: string;
  // Succession (Section 4 Items 16–20 / 20–24)
  deceasedFullName?: string;
  dateOfDeath?: string;
  successionCauseNumber?: string;
  estateAssetsWithheld?: string;
  // Conveyancing
  titleLrNumber?: string;
  transactionValueKes?: string;
  undertakingDate?: string;
}

export interface CaseRecord {
  id: string;
  fileRefNo: string;
  trackingCode: string;
  complainantName: string;
  complainantPhone: string;
  complainantIdNumber: string;
  county: string;
  advocateId: string | null;
  respondentNameRaw: string;
  respondentLskRaw: string;
  respondentPcStatus: AdvocatePcStatus;
  respondentCategory: RespondentCategory;
  complaintText: string;
  language: Language;
  status: CaseStatus;
  aiRecommendedTrack: CaseTrack;
  officerAssignedTrack: CaseTrack | null;
  assignedOfficer?: string;
  assignedDate?: string;
  deadlineDate?: string;
  priorityScore?: number;
  severity?: SeverityLevel;
  hearingDate?: string | null;
  investigationNotes?: InvestigationNote[];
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
  declarationSignedAt: string;
  declarationSignature: string;
  adtCauseNumber: string | null;
  adtPleaHearingDate?: string | null;
  adtComplianceStatus?: 'pending_filing' | 'plea_taken' | 'hearing_ongoing' | 'orders_issued' | 'complied';
  advocateResponseDueAt: string | null;
  createdAt: string;
  updatedAt: string;
  evidenceFiles: EvidenceFile[];
  aiAssessment: AiAssessment;
  auditLogs: AuditLogEntry[];
  smsFeed: SmsDispatchEntry[];
}

export interface SoppecDefinition {
  code: SoppecCode;
  titleEn: string;
  titleSw: string;
  statutoryBasis: string;
  indicators: string;
  typicalTrack: CaseTrack;
}
