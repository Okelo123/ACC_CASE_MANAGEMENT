export type Language = 'en' | 'sw';

export type UserRole =
  | 'citizen'
  | 'advocate'
  | 'investigator'
  | 'acc_officer'
  | 'mediator'
  | 'adt_prosecutor'
  | 'commissioner'
  | 'admin';

export type ScreenRoute =
  // Public & Citizen Portal routes
  | 'home'
  | 'auth'
  | 'file'
  | 'track'
  | 'verify'
  | 'advocate_register'
  | 'advocate_dashboard'
  | 'notifications'
  | 'profile'
  // Protected Commission & Staff routes
  | 'dashboard'
  | 'cases'
  | 'complaints'
  | 'investigations'
  | 'dossier'
  | 'advocates'
  | 'advocate_profile'
  | 'ai_intelligence'
  | 'analytics'
  | 'audit_logs'
  | 'security'
  | 'settings'
  | 'admin_console';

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

export interface AdvocateTrustBreakdown {
  verifiedAdvocate: boolean;
  trustScore: number;
  licenseVerified: boolean;
  activeCertificate: boolean;
  yearsOfPractice: number;
  complaintHistorySummary: string;
  disciplinaryOutcomesSummary: string;
  complianceBehaviourSummary: string;
  reasons: string[];
}

export interface Advocate {
  id: string;
  lskPNumber: string | null;
  admissionNumber?: string;
  lskMembershipNumber?: string;
  fullName: string;
  firmName: string;
  county: string;
  practiceArea?: string;
  integrityScore?: number;
  trustIndicator?: AdvocateTrustBreakdown;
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

export type AdvocateApplicationStatus = 'Pending' | 'Approved' | 'Rejected';

export interface UploadedDocumentRef {
  fileName: string;
  storedName?: string;
  signedUrl: string;
  sizeKb: number;
}

export interface AdvocateAiVerification {
  overallConfidenceScore: number;
  identityMatchScore: number;
  documentAuthenticityScore: number;
  matchedDetails: {
    fullNameMatches: boolean;
    nationalIdMatches: boolean;
    admissionNumberMatches: boolean;
    practicingCertMatches: boolean;
    lskMembershipMatches: boolean;
  };
  extractedFields: {
    extractedName?: string;
    extractedNationalId?: string;
    extractedAdmissionNumber?: string;
    extractedPcNumber?: string;
    extractedLskMembership?: string;
    practicingYear?: string;
  };
  documentChecks: {
    nationalIdDoc: { valid: boolean; summary: string };
    admissionCertDoc: { valid: boolean; summary: string };
    practicingCertDoc: { valid: boolean; summary: string };
  };
  missingInformation: string[];
  recommendation: 'APPROVE_CANDIDATE' | 'MANUAL_INSPECTION' | 'REJECT_CANDIDATE';
  summary: string;
  analyzedAt: string;
  modelVersion: string;
}

export interface AdvocateApplication {
  id: string;
  userId?: string;
  fullName: string;
  nationalId: string;
  phone: string;
  email: string;
  admissionNumber: string;
  lskMembershipNumber: string;
  lskNumber: string;
  lawFirm: string;
  county: string;
  practiceArea: string;
  yearsOfPractice: number;
  documents: {
    practicingCert: UploadedDocumentRef;
    admissionCert: UploadedDocumentRef;
    identificationDoc: UploadedDocumentRef;
  };
  aiVerification?: AdvocateAiVerification;
  aiVerificationError?: string;
  status: AdvocateApplicationStatus;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
  advocateId?: string;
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
  signedUrl?: string;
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
  actorRole: UserRole;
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
  authorRole: UserRole;
  note: string;
  createdAt: string;
}

export interface StructuredMatterDetails {
  complainantTitle?: string;
  complainantPostalAddress?: string;
  subCounty?: string;
  relationshipToAdvocate?: 'client' | 'former_client' | 'opposing_party' | 'opposing_advocate' | 'other';
  lawFirmSize?: 'sole' | '2_to_10' | 'above_11' | 'unknown';
  writtenFeeAgreement?: boolean;
  newAdvocateName?: string;
  newAdvocateFirm?: string;
  insuranceCompany?: string;
  policyOrClaimNumber?: string;
  policeAbstractRef?: string;
  courtCaseNumber?: string;
  amountAwardedKes?: string;
  amountPaidToClientKes?: string;
  deceasedFullName?: string;
  dateOfDeath?: string;
  successionCauseNumber?: string;
  estateAssetsWithheld?: string;
  titleLrNumber?: string;
  transactionValueKes?: string;
  undertakingDate?: string;
}

export interface CaseRecord {
  id: string;
  submittedByUserId?: string;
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

export interface CitizenCaseView {
  id: string;
  fileRefNo: string;
  trackingCode: string;
  complainantDisplay: string;
  county: string;
  respondentName: string;
  respondentLskRaw: string;
  respondentPcStatus: AdvocatePcStatus;
  matterCategory: MatterCategory;
  status: CaseStatus;
  classificationCategory: string;
  assignedDivisionLabel: string;
  expectedNextAction: string;
  deadlineDate: string;
  hearingDate: string | null;
  adtCauseNumber: string | null;
  summaryEn: string;
  summarySw: string;
  redirectInstitution: string | null;
  missingDocs: string[];
  evidenceFiles: {
    id: string;
    docType: string;
    fileName: string;
    uploadedAt: string;
    fileSizeKb: number;
    signedUrl?: string;
  }[];
  timeline: {
    stage: string;
    labelEn: string;
    labelSw: string;
    completed: boolean;
    current: boolean;
    timestamp?: string;
  }[];
  updates: {
    id: string;
    action: string;
    status: CaseStatus;
    createdAt: string;
  }[];
  communicationHistory: SmsDispatchEntry[];
  declarationSignature: string;
  declarationSignedAt: string;
  createdAt: string;
  updatedAt: string;
  dpaProtected: true;
}

export interface UserActivityEntry {
  id: string;
  action: string;
  timestamp: string;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  verificationStatus: 'Verified' | 'Pending' | 'Unverified';
  nationalId?: string;
  admissionNumber?: string;
  lskMembershipNumber?: string;
  requestedStaffRole?: UserRole;
  staffNumber?: string;
  accountStatusNote?: string;
  avatarUrl: string | null;
  advocateId?: string | null;
  pendingAdvocateApplicationId?: string | null;
  createdAt: string;
  activityHistory: UserActivityEntry[];
}

export interface AdvocateDashboardResponse {
  advocate: Advocate | null;
  application: AdvocateApplication | null;
  cases: {
    id: string;
    fileRefNo: string;
    trackingCode: string;
    matterCategory: MatterCategory;
    county: string;
    status: CaseStatus;
    classificationCategory: string;
    expectedNextAction: string;
    deadlineDate: string;
    hearingDate: string | null;
    adtCauseNumber: string | null;
    advocateResponseDueAt: string | null;
    summaryEn: string;
    soppecCodes: SoppecCode[];
    createdAt: string;
    updatedAt: string;
  }[];
  stats: {
    activeInquiries: number;
    awaitingResponse: number;
    resolvedMatters: number;
    trustScore: number;
  };
}

export interface AppNotification {
  id: string;
  userId?: string;
  roleTargets: UserRole[];
  type: 'urgent' | 'case_update' | 'advocate_onboarding' | 'evidence_request' | 'system';
  title: string;
  message: string;
  caseId?: string;
  fileRefNo?: string;
  trackingCode?: string;
  read: boolean;
  createdAt: string;
}

export interface AnalyticsResponse {
  kpis: {
    totalComplaints: number;
    pendingReview: number;
    highRiskCases: number;
    resolvedCases: number;
    activeAdtProsecutions: number;
    ihadrRoutingRate: number;
    resolutionRate: number;
    overdueDeadlines: number;
    verifiedAdvocatesCount: number;
    pendingAdvocateApplications: number;
  };
  byCategory: { category: string; count: number }[];
  byTrack: { track: CaseTrack; count: number }[];
  bySoppec: { code: SoppecCode; title: string; count: number }[];
  monthlyTrends: { month: string; label: string; count: number; resolvedCount: number }[];
  repeatOffenders: Advocate[];
  recentActivity: {
    id: string;
    caseId: string;
    fileRefNo: string;
    respondentName: string;
    actorName: string;
    actorRole: UserRole;
    action: string;
    previousState: CaseStatus | null;
    newState: CaseStatus;
    createdAt: string;
  }[];
}

export interface SoppecDefinition {
  code: SoppecCode;
  titleEn: string;
  titleSw: string;
  statutoryBasis: string;
  indicators: string;
  typicalTrack: CaseTrack;
}

export type SecurityAuditEventType =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'ACCOUNT_LOCKED'
  | 'SUSPICIOUS_ACTIVITY'
  | 'PASSWORD_CHANGED'
  | 'ROLE_CHANGED'
  | 'PERMISSION_CHANGED'
  | 'SENSITIVE_DATA_ACCESS'
  | 'SESSION_REVOKED';

export interface SecurityAuditEvent {
  id: string;
  eventType: SecurityAuditEventType;
  severity: 'info' | 'warning' | 'critical';
  actorUserId?: string | null;
  actorEmail?: string;
  actorName?: string;
  actorRole?: UserRole | 'anonymous';
  targetResource?: string;
  targetUserId?: string;
  ipAddress: string;
  userAgent?: string;
  details: string;
  createdAt: string;
}

export interface SecurityStatusResponse {
  headersEnforced: {
    contentSecurityPolicy: string;
    strictTransportSecurity: string;
    xFrameOptions: string;
    xContentTypeOptions: string;
  };
  rateLimits: {
    citizen: { maxAttempts: number; windowMinutes: number; lockoutMinutes: number };
    advocate: { maxAttempts: number; windowMinutes: number; lockoutMinutes: number };
    staff: { maxAttempts: number; windowMinutes: number; lockoutMinutes: number };
    activeIpBuckets: number;
    activeAccountBuckets: number;
    currentlyLockedCount: number;
    suspiciousFlagsCount: number;
  };
  cache: {
    backend: string;
    entriesCount: number;
    hits: number;
    misses: number;
    invalidations: number;
    ttlPolicies: {
      publicAdvocateVerifyMinutes: number;
      executiveAnalyticsMinutes: number;
      userSessionVerifyMinutes: number;
    };
    strictlyExcluded: string[];
  };
  auditSummary: {
    totalEvents: number;
    failedLogins24h: number;
    suspiciousEvents24h: number;
    sensitiveAccesses24h: number;
    roleOrPermissionChanges24h: number;
  };
}

export interface HumanChallenge {
  prompt: string;
  challengeToken: string;
  expiresAt: string;
}

export type RecoveryIssueType =
  | 'forgot_pin_password'
  | 'forgot_username'
  | 'account_locked'
  | 'approval_check';

export type RecoveryTicketStatus = 'Open' | 'Resolved' | 'Dismissed';

export interface RecoveryTicket {
  id: string;
  issueType: RecoveryIssueType;
  requestedRole: UserRole | 'unknown';
  identifierProvided: string;
  fullNameProvided?: string;
  contactEmailOrPhone: string;
  notes: string;
  matchedUserId?: string | null;
  matchedUserEmail?: string | null;
  matchedUserRole?: UserRole | null;
  status: RecoveryTicketStatus;
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface AdminManagedUser extends UserProfile {
  isRateLocked: boolean;
  lockedUntil: string | null;
  failedAttemptsInWindow: number;
}

export interface AdminOverviewResponse {
  summary: {
    totalUsers: number;
    pendingAdvocates: number;
    pendingStaff: number;
    openRecoveryTickets: number;
    lockedAccounts: number;
    totalCases: number;
    activeSessions: number;
  };
  users: AdminManagedUser[];
  advocateApplications: AdvocateApplication[];
  recoveryTickets: RecoveryTicket[];
  cases: CaseRecord[];
  securityLogs: SecurityAuditEvent[];
  securityStatus: SecurityStatusResponse;
}


