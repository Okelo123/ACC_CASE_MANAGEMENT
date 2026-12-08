import {
  Advocate,
  CaseRecord,
  SeverityLevel,
  SimilarCaseMatch,
} from '../types/acc';

export function getAdvocatePracticeArea(adv: Advocate): string {
  if (adv.practiceArea) return adv.practiceArea;
  const firm = adv.firmName.toLowerCase();
  if (firm.includes('conveyanc')) return 'Conveyancing & Real Estate Law';
  if (firm.includes('coastal')) return 'Commercial & Maritime Practice';
  if (firm.includes('partners')) return 'Corporate & Banking Litigation';
  if (firm.includes('llp')) return 'Civil Litigation & Succession';
  if (adv.pcStatus === 'unregistered_suspect') return 'Unlicensed / Masquerader Risk';
  return 'General Practice & Personal Injury';
}

export function getAdvocateIntegrityScore(adv: Advocate): number {
  if (typeof adv.integrityScore === 'number') return adv.integrityScore;
  const raw = Math.round(100 - adv.riskScore * 68 - adv.adtPendingCount * 10);
  return Math.max(12, Math.min(99, raw));
}

export function getCaseSeverity(c: CaseRecord): SeverityLevel {
  if (c.severity) return c.severity;
  if (c.aiAssessment.severity) return c.aiAssessment.severity;
  const track = c.officerAssignedTrack ?? c.aiRecommendedTrack;
  if (track === 'INVESTIGATION_TO_ADT' || c.respondentPcStatus === 'struck_off' || c.respondentPcStatus === 'unregistered_suspect') {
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
    return 'ACC Prosecutor L. Wambua';
  }
  if (c.status === 'IHADR_MEDIATION' || c.status === 'RESOLVED') {
    return 'IHADR Mediator S. Kiptoo';
  }
  return 'State Counsel M. Ndungu';
}

export function getCaseDeadline(c: CaseRecord): string {
  if (c.deadlineDate) return c.deadlineDate;
  if (c.advocateResponseDueAt) return c.advocateResponseDueAt.slice(0, 10);
  const created = new Date(c.createdAt);
  created.setDate(created.getDate() + 14);
  return created.toISOString().slice(0, 10);
}

export function getSimilarCasesForRecord(c: CaseRecord, allCases: CaseRecord[]): SimilarCaseMatch[] {
  if (c.aiAssessment.similarCases && c.aiAssessment.similarCases.length > 0) {
    return c.aiAssessment.similarCases;
  }
  const cat = getCaseClassificationCategory(c);
  const matches = allCases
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
      issue: `${getCaseClassificationCategory(other)} — ${other.aiAssessment.misconductCategories[0] || other.matterCategory}`,
      outcome:
        other.status === 'RESOLVED'
          ? 'Resolved via IHADR Settlement'
          : other.adtCauseNumber
          ? `${other.adtCauseNumber} (${other.adtComplianceStatus?.replace(/_/g, ' ') || 'Active'})`
          : other.aiAssessment.redirectInstitution
          ? `Redirected: ${other.aiAssessment.redirectInstitution}`
          : `Active (${other.status.replace(/_/g, ' ')})`,
    }));

  return matches.length > 0
    ? matches
    : [
        {
          caseId: 'case-003',
          fileRefNo: 'ACC/2026/NKR/0298',
          issue: 'Client settlement proceeds withheld and dishonoured client-account cheque',
          outcome: 'ADT Cause No. 118/2026 — Plea taken',
        },
        {
          caseId: 'case-007',
          fileRefNo: 'ACC/2026/NYR/0174',
          issue: 'Client file handover delay following discharge',
          outcome: 'Resolved via IHADR mediation',
        },
      ];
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
