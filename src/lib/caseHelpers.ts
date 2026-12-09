import {
  Advocate,
  AdvocateTrustBreakdown,
  CaseRecord,
  SeverityLevel,
  SimilarCaseMatch,
  UserRole,
} from '../types/acc';

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'citizen':
      return 'Citizen';
    case 'advocate':
      return 'Advocate';
    case 'investigator':
      return 'Investigator';
    case 'acc_officer':
      return 'ACC Officer';
    case 'mediator':
      return 'Mediator';
    case 'adt_prosecutor':
      return 'ADT Prosecutor';
    case 'commissioner':
      return 'Commissioner';
    case 'admin':
      return 'Admin';
  }
}

export function isStaffRole(role: UserRole | null | undefined): boolean {
  return (
    role === 'investigator' ||
    role === 'acc_officer' ||
    role === 'mediator' ||
    role === 'adt_prosecutor' ||
    role === 'commissioner' ||
    role === 'admin'
  );
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getAdvocatePracticeArea(adv: Advocate): string {
  if (adv.practiceArea) return adv.practiceArea;
  const firm = adv.firmName.toLowerCase();
  if (firm.includes('conveyanc')) return 'Conveyancing & Real Estate Law';
  if (firm.includes('coastal')) return 'Commercial & Maritime Practice';
  if (firm.includes('partners')) return 'Corporate & Banking Litigation';
  if (firm.includes('llp')) return 'Civil Litigation & Succession';
  if (adv.pcStatus === 'unregistered_suspect') return 'Unlicensed Practice Alert';
  return 'General Practice & Litigation';
}

export function getAdvocateIntegrityScore(adv: Advocate): number {
  if (typeof adv.integrityScore === 'number') return adv.integrityScore;
  return computeTrustIndicator(adv).trustScore;
}

export function computeTrustIndicator(adv: Advocate): AdvocateTrustBreakdown {
  if (adv.trustIndicator) return adv.trustIndicator;

  const currentYear = 2026;
  const yearsOfPractice =
    adv.admissionYear > 0 ? Math.max(1, currentYear - adv.admissionYear) : 0;
  const licenseVerified = Boolean(adv.lskPNumber) && adv.pcStatus !== 'unregistered_suspect';
  const activeCertificate = adv.pcStatus === 'active';

  let score = 50;
  if (licenseVerified) score += 18;
  else score -= 35;

  if (activeCertificate) score += 20;
  else if (adv.pcStatus === 'inactive') score -= 8;
  else score -= 30;

  score += Math.min(10, Math.floor(yearsOfPractice * 0.7));
  score -= adv.activeComplaints * 8;
  score -= adv.adtPendingCount * 10;
  score += Math.min(4, adv.resolvedComplaints * 2);

  if (adv.pcStatus === 'struck_off' || adv.pcStatus === 'unregistered_suspect') {
    score = Math.min(score, 18);
  }

  const trustScore = Math.max(8, Math.min(99, Math.round(score)));
  const verifiedAdvocate = licenseVerified && activeCertificate && adv.pcStatus !== 'struck_off';

  const reasons: string[] = [];
  if (licenseVerified) reasons.push('License verified');
  else reasons.push('No valid LSK roll license found');

  if (activeCertificate) reasons.push('Active certificate');
  else if (adv.pcStatus === 'inactive') reasons.push('Current annual certificate not renewed');
  else if (adv.pcStatus === 'struck_off') reasons.push('Struck off the Roll of Advocates');

  if (yearsOfPractice > 0) {
    reasons.push(`${yearsOfPractice} years post-admission practice`);
  }
  reasons.push('Professional history reviewed');

  return {
    verifiedAdvocate,
    trustScore,
    licenseVerified,
    activeCertificate,
    yearsOfPractice,
    complaintHistorySummary: `${adv.activeComplaints} active · ${adv.resolvedComplaints} resolved`,
    disciplinaryOutcomesSummary:
      adv.adtPendingCount > 0 || (adv.disciplinaryActions?.length ?? 0) > 0
        ? `${adv.adtPendingCount} active ADT matter(s)`
        : 'No adverse ADT orders',
    complianceBehaviourSummary: adv.goodStandingNote,
    reasons,
  };
}

export function getCaseSeverity(c: CaseRecord): SeverityLevel {
  if (c.severity) return c.severity;
  if (c.aiAssessment.severity) return c.aiAssessment.severity;
  const track = c.officerAssignedTrack ?? c.aiRecommendedTrack;
  if (
    track === 'INVESTIGATION_TO_ADT' ||
    c.respondentPcStatus === 'struck_off' ||
    c.respondentPcStatus === 'unregistered_suspect'
  ) {
    return 'High';
  }
  if (track === 'ADR_RECONCILIATION') return 'Medium';
  return 'Low';
}

export function getCasePriorityScore(c: CaseRecord): number {
  if (typeof c.priorityScore === 'number') return c.priorityScore;
  if (typeof c.aiAssessment.priorityScore === 'number') return c.aiAssessment.priorityScore;
  const sev = getCaseSeverity(c);
  const amountBoost = (c.aiAssessment.extractedEntities.amountKes ?? 0) >= 500000 ? 7 : 0;
  return sev === 'High' ? Math.min(98, 84 + amountBoost) : sev === 'Medium' ? 64 : 38;
}

export function getCaseClassificationCategory(c: CaseRecord): string {
  if (c.aiAssessment.classificationCategory) return c.aiAssessment.classificationCategory;
  if (c.aiAssessment.soppecCodes.includes('SOPPEC-5')) return 'Financial Misconduct';
  if (c.aiAssessment.soppecCodes.includes('SOPPEC-9')) return 'Breach of Professional Undertaking';
  if (c.aiAssessment.soppecCodes.includes('SOPPEC-4')) return 'Professional Fee Dispute';
  if (c.aiAssessment.soppecCodes.includes('SOPPEC-1')) return 'Practicing Certificate Violation';
  if (!c.aiAssessment.jurisdictionValid) return 'Jurisdiction Redirection';
  return 'Client Care & Delay';
}

export function getAssignedOfficerName(c: CaseRecord): string {
  if (c.assignedOfficer) return c.assignedOfficer;
  if (c.status === 'PROSECUTION_ADT' || c.status === 'ADT_HEARING_AND_COMPLIANCE') {
    return 'ADT Prosecution Counsel';
  }
  if (c.status === 'IHADR_MEDIATION' || c.status === 'RESOLVED') {
    return 'IHADR Mediation Officer';
  }
  return 'Review & Investigation Counsel';
}

export function getCaseDeadline(c: CaseRecord): string {
  if (c.deadlineDate) return c.deadlineDate;
  if (c.advocateResponseDueAt) return c.advocateResponseDueAt.slice(0, 10);
  const created = new Date(c.createdAt);
  created.setDate(created.getDate() + 14);
  return created.toISOString().slice(0, 10);
}

export function getSimilarCasesForRecord(
  c: CaseRecord,
  allCases: CaseRecord[]
): SimilarCaseMatch[] {
  if (c.aiAssessment.similarCases && c.aiAssessment.similarCases.length > 0) {
    return c.aiAssessment.similarCases;
  }
  const cat = getCaseClassificationCategory(c);
  return allCases
    .filter((other) => other.id !== c.id)
    .filter(
      (other) =>
        other.matterCategory === c.matterCategory ||
        getCaseClassificationCategory(other) === cat ||
        other.aiAssessment.soppecCodes.some((s) => c.aiAssessment.soppecCodes.includes(s))
    )
    .slice(0, 3)
    .map((other) => ({
      caseId: other.id,
      fileRefNo: other.fileRefNo,
      issue: `${getCaseClassificationCategory(other)} — ${
        other.aiAssessment.misconductCategories[0] || other.matterCategory
      }`,
      outcome:
        other.status === 'RESOLVED'
          ? 'Resolved via IHADR Settlement'
          : other.adtCauseNumber
          ? `${other.adtCauseNumber} (${
              other.adtComplianceStatus?.replace(/_/g, ' ') || 'Active'
            })`
          : other.aiAssessment.redirectInstitution
          ? `Redirected: ${other.aiAssessment.redirectInstitution}`
          : `Active (${other.status.replace(/_/g, ' ')})`,
    }));
}

export function getKeyIssues(c: CaseRecord): string[] {
  if (c.aiAssessment.keyIssues && c.aiAssessment.keyIssues.length > 0) {
    return c.aiAssessment.keyIssues;
  }
  const list = [...c.aiAssessment.misconductCategories];
  if (c.aiAssessment.extractedEntities.amountKes) {
    list.push(`Disputed amount of KES ${c.aiAssessment.extractedEntities.amountKes.toLocaleString()}`);
  }
  if (c.aiAssessment.missingDocs.length > 0) {
    list.push(`Pending verification documents: ${c.aiAssessment.missingDocs.join(', ')}`);
  }
  return list;
}

export function getRecommendedActions(c: CaseRecord): string[] {
  if (c.aiAssessment.recommendedActions && c.aiAssessment.recommendedActions.length > 0) {
    return c.aiAssessment.recommendedActions;
  }
  const track = c.officerAssignedTrack ?? c.aiRecommendedTrack;
  if (track === 'INVESTIGATION_TO_ADT') {
    return [
      'Issue statutory Section 53 Notice demanding certified client-account ledger',
      'Verify bank / M-Pesa remittance records against settlement discharge voucher',
      'Draft Affidavit of Charge for Advocates Disciplinary Tribunal if unaddressed',
    ];
  }
  if (track === 'ADR_RECONCILIATION') {
    return [
      'Convene IHADR mediation session within 14 days',
      'Require advocate to provide written status report or release client file',
    ];
  }
  return [
    'Confirm statutory jurisdiction exclusion or fee-taxation boundary',
    'Dispatch formal redirection letter to complainant with receiving institution details',
  ];
}
