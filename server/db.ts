import fs from 'fs';
import path from 'path';
import { MOCK_ADVOCATES, MOCK_CASES } from '../src/data/mockData';
import {
  Advocate,
  AiAssessment,
  AuditLogEntry,
  CaseRecord,
  CaseStatus,
  CaseTrack,
  DemoRole,
  EvidenceFile,
  InvestigationNote,
  SmsDispatchEntry,
} from '../src/types/acc';

interface RegistryDatabase {
  advocates: Advocate[];
  cases: CaseRecord[];
  updatedAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'acc_registry.json');

function hydrateAdvocates(advocates: Advocate[]): Advocate[] {
  return advocates.map((adv) => {
    const seed = MOCK_ADVOCATES.find((m) => m.id === adv.id);
    return {
      ...adv,
      practiceArea: adv.practiceArea ?? seed?.practiceArea ?? 'General Legal Practice',
      integrityScore:
        typeof adv.integrityScore === 'number'
          ? adv.integrityScore
          : seed?.integrityScore ?? Math.max(15, Math.round(100 - adv.riskScore * 68)),
      disciplinaryActions: adv.disciplinaryActions ?? seed?.disciplinaryActions ?? [],
    };
  });
}

function ensureDatabase(): RegistryDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial: RegistryDatabase = {
      advocates: hydrateAdvocates(MOCK_ADVOCATES),
      cases: MOCK_CASES,
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as RegistryDatabase;
    if (!Array.isArray(parsed.advocates) || !Array.isArray(parsed.cases)) {
      throw new Error('Invalid DB structure');
    }
    return {
      ...parsed,
      advocates: hydrateAdvocates(parsed.advocates),
    };
  } catch {
    const fallback: RegistryDatabase = {
      advocates: hydrateAdvocates(MOCK_ADVOCATES),
      cases: MOCK_CASES,
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(fallback, null, 2), 'utf8');
    return fallback;
  }
}

function saveDatabase(db: RegistryDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  db.updatedAt = new Date().toISOString();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

export const dbRepo = {
  getAdvocates(): Advocate[] {
    return ensureDatabase().advocates;
  },

  verifyAdvocates(query: string): Advocate[] {
    const q = query.trim().toLowerCase();
    const list = ensureDatabase().advocates;
    if (!q) return list;
    return list.filter(
      (adv) =>
        adv.fullName.toLowerCase().includes(q) ||
        adv.firmName.toLowerCase().includes(q) ||
        (adv.lskPNumber && adv.lskPNumber.toLowerCase().includes(q)) ||
        adv.county.toLowerCase().includes(q)
    );
  },

  listCases(): CaseRecord[] {
    return ensureDatabase().cases;
  },

  getCaseByRefOrId(refOrId: string): CaseRecord | null {
    const target = refOrId.trim().toLowerCase();
    const db = ensureDatabase();
    return (
      db.cases.find(
        (c) =>
          c.id.toLowerCase() === target ||
          c.trackingCode.toLowerCase() === target ||
          c.fileRefNo.toLowerCase() === target
      ) ?? null
    );
  },

  createCase(newCase: CaseRecord): CaseRecord {
    const db = ensureDatabase();
    db.cases = [newCase, ...db.cases];
    if (newCase.advocateId) {
      db.advocates = db.advocates.map((a) =>
        a.id === newCase.advocateId
          ? {
              ...a,
              activeComplaints: a.activeComplaints + 1,
              integrityScore: Math.max(10, (a.integrityScore ?? 75) - 4),
            }
          : a
      );
    }
    saveDatabase(db);
    return newCase;
  },

  addEvidence(caseId: string, docName: string, fileName?: string, fileSizeKb = 256): CaseRecord | null {
    const db = ensureDatabase();
    const nowIso = new Date().toISOString();
    let updated: CaseRecord | null = null;

    db.cases = db.cases.map((c) => {
      if (c.id !== caseId) return c;
      const newEvidence: EvidenceFile = {
        id: `ev-${Date.now()}`,
        docType: docName,
        fileName:
          fileName || `${docName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_copy.pdf`,
        uploadedAt: nowIso,
        fileSizeKb,
        ocrTextRaw: `Supplemental citizen copy for ${docName} logged at ACC Registry.`,
        isVerified: false,
      };
      const newAudit: AuditLogEntry = {
        id: `aud-${Date.now()}`,
        actorName: c.complainantName,
        actorRole: 'complainant',
        action: `Uploaded Requested Copy: ${docName}`,
        previousState: c.status,
        newState: c.status,
        createdAt: nowIso,
      };
      const newSms: SmsDispatchEntry = {
        id: `sms-${Date.now()}`,
        channel: 'SMS',
        recipientMasked: c.complainantPhone.slice(0, 6) + ' *** ' + c.complainantPhone.slice(-3),
        messageEn: `ACC Registry: Received your supplemental copy (${docName}) for ${c.fileRefNo}.`,
        messageSw: `Tume ya ACC: Tumepokea nakala ya ziada (${docName}) kwa ${c.fileRefNo}.`,
        sentAt: nowIso,
      };
      updated = {
        ...c,
        updatedAt: nowIso,
        evidenceFiles: [...c.evidenceFiles, newEvidence],
        aiAssessment: {
          ...c.aiAssessment,
          missingDocs: c.aiAssessment.missingDocs.filter((d) => d !== docName),
        },
        auditLogs: [newAudit, ...c.auditLogs],
        smsFeed: [newSms, ...c.smsFeed],
      };
      return updated;
    });

    if (updated) saveDatabase(db);
    return updated;
  },

  addInvestigationNote(
    caseId: string,
    authorName: string,
    authorRole: DemoRole,
    note: string
  ): CaseRecord | null {
    const db = ensureDatabase();
    const nowIso = new Date().toISOString();
    let updated: CaseRecord | null = null;

    db.cases = db.cases.map((c) => {
      if (c.id !== caseId) return c;
      const newNote: InvestigationNote = {
        id: `note-${Date.now()}`,
        authorName,
        authorRole,
        note,
        createdAt: nowIso,
      };
      const newAudit: AuditLogEntry = {
        id: `aud-${Date.now()}`,
        actorName: authorName,
        actorRole: authorRole,
        action: `Added Investigation Note: "${note.slice(0, 80)}${note.length > 80 ? '...' : ''}"`,
        previousState: c.status,
        newState: c.status,
        createdAt: nowIso,
      };
      updated = {
        ...c,
        updatedAt: nowIso,
        investigationNotes: [newNote, ...(c.investigationNotes ?? [])],
        auditLogs: [newAudit, ...c.auditLogs],
      };
      return updated;
    });

    if (updated) saveDatabase(db);
    return updated;
  },

  applyDecision(
    caseId: string,
    payload: {
      role: DemoRole;
      actorName: string;
      newStatus: CaseStatus;
      assignedTrack?: CaseTrack;
      assignedOfficer?: string;
      hearingDate?: string | null;
      actionLabel: string;
      overrideReason?: string;
      dueDate?: string;
      adtCauseNumber?: string;
      adtComplianceStatus?: CaseRecord['adtComplianceStatus'];
      smsMessageEn?: string;
      smsMessageSw?: string;
    }
  ): CaseRecord | null {
    const db = ensureDatabase();
    const nowIso = new Date().toISOString();
    let updated: CaseRecord | null = null;

    db.cases = db.cases.map((c) => {
      if (c.id !== caseId) return c;
      const newAudit: AuditLogEntry = {
        id: `aud-${Date.now()}`,
        actorName: payload.actorName,
        actorRole: payload.role,
        action: payload.actionLabel,
        previousState: c.status,
        newState: payload.newStatus,
        overrideReason: payload.overrideReason,
        createdAt: nowIso,
      };
      const newSms =
        payload.smsMessageEn && payload.smsMessageSw
          ? [
              {
                id: `sms-${Date.now()}`,
                channel: 'SMS' as const,
                recipientMasked:
                  c.complainantPhone.slice(0, 6) + ' *** ' + c.complainantPhone.slice(-3),
                messageEn: payload.smsMessageEn,
                messageSw: payload.smsMessageSw,
                sentAt: nowIso,
              },
              ...c.smsFeed,
            ]
          : c.smsFeed;

      updated = {
        ...c,
        status: payload.newStatus,
        officerAssignedTrack: payload.assignedTrack ?? c.officerAssignedTrack,
        assignedOfficer: payload.assignedOfficer ?? c.assignedOfficer,
        hearingDate: payload.hearingDate !== undefined ? payload.hearingDate : c.hearingDate,
        advocateResponseDueAt: payload.dueDate ?? c.advocateResponseDueAt,
        adtCauseNumber: payload.adtCauseNumber ?? c.adtCauseNumber,
        adtComplianceStatus: payload.adtComplianceStatus ?? c.adtComplianceStatus,
        updatedAt: nowIso,
        auditLogs: [newAudit, ...c.auditLogs],
        smsFeed: newSms,
      };
      return updated;
    });

    if (updated) saveDatabase(db);
    return updated;
  },

  updateAssessment(caseId: string, assessment: AiAssessment): CaseRecord | null {
    const db = ensureDatabase();
    const nowIso = new Date().toISOString();
    let updated: CaseRecord | null = null;

    db.cases = db.cases.map((c) => {
      if (c.id !== caseId) return c;
      updated = {
        ...c,
        aiRecommendedTrack: assessment.recommendedTrack,
        severity: assessment.severity ?? c.severity,
        priorityScore: assessment.priorityScore ?? c.priorityScore,
        aiAssessment: assessment,
        updatedAt: nowIso,
        auditLogs: [
          {
            id: `aud-${Date.now()}`,
            actorName: 'ACC AI Intelligence Service',
            actorRole: 'state_counsel',
            action: `Statutory AI Analysis Updated (${assessment.modelVersion})`,
            previousState: c.status,
            newState: c.status,
            createdAt: nowIso,
          },
          ...c.auditLogs,
        ],
      };
      return updated;
    });

    if (updated) saveDatabase(db);
    return updated;
  },
};
