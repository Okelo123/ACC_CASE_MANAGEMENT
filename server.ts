import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { runStatutoryTriage } from './src/lib/triageEngine';
import { CaseRecord, CaseStatus, CaseTrack, DemoRole } from './src/types/acc';
import { dbRepo } from './server/db';
import { analyzeComplaintWithGemini, queryAiAssistant } from './server/geminiTriage';

dotenv.config();

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Health Check & DB Status
  app.get('/api/health', (_req, res) => {
    const cases = dbRepo.listCases();
    const advocates = dbRepo.getAdvocates();
    res.json({
      status: 'ok',
      registryCases: cases.length,
      rollAdvocates: advocates.length,
      geminiConfigured:
        Boolean(process.env.GEMINI_API_KEY) &&
        process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
    });
  });

  // LSK Roll Verification Adapter
  app.get('/api/advocates', (_req, res) => {
    res.json({ advocates: dbRepo.getAdvocates() });
  });

  app.get('/api/verify-advocate', (req, res) => {
    const query = String(req.query.q ?? '');
    const results = dbRepo.verifyAdvocates(query);
    res.json({ query, results });
  });

  // Cases CRUD & Statutory Workflow
  app.get('/api/cases', (_req, res) => {
    res.json({ cases: dbRepo.listCases() });
  });

  app.get('/api/cases/:ref', (req, res) => {
    const found = dbRepo.getCaseByRefOrId(req.params.ref);
    if (!found) {
      res.status(404).json({ error: 'No registry file found for that reference or tracking code.' });
      return;
    }
    res.json({ caseRecord: found });
  });

  app.post('/api/cases', (req, res) => {
    const body = req.body as Partial<CaseRecord>;
    if (
      !body.complainantName ||
      !body.complainantPhone ||
      !body.respondentNameRaw ||
      !body.complaintText ||
      !body.declarationSignature
    ) {
      res.status(400).json({
        error:
          'Missing required statutory fields (complainantName, complainantPhone, respondentNameRaw, complaintText, declarationSignature).',
      });
      return;
    }

    const advocates = dbRepo.getAdvocates();
    const matchedAdvocate =
      (body.advocateId ? advocates.find((a) => a.id === body.advocateId) : null) ?? null;

    const assessment =
      body.aiAssessment ??
      runStatutoryTriage({
        complainantName: body.complainantName,
        complainantPhone: body.complainantPhone,
        complainantIdNumber: body.complainantIdNumber || 'Pending ID',
        county: body.county || 'Nairobi',
        respondentCategory: body.respondentCategory || 'private_advocate',
        advocateMatched: matchedAdvocate,
        respondentNameRaw: body.respondentNameRaw,
        respondentLskRaw: body.respondentLskRaw || '',
        complaintText: body.complaintText,
        language: body.language || 'en',
        isThirdPartyFiling: Boolean(body.isThirdPartyFiling),
        thirdPartyRelation: body.thirdPartyRelation,
        authorizationLetterAttached: Boolean(body.authorizationLetterAttached),
        matterCategory: body.matterCategory || 'general',
        priorWrittenComplaint: Boolean(body.priorWrittenComplaint),
        advocateSuedForFees: body.advocateSuedForFees || 'no',
        feeDisputeOnlyAmount: Boolean(body.feeDisputeOnlyAmount),
        newAdvocateContactConsent: Boolean(body.newAdvocateContactConsent),
        desiredRemedies: body.desiredRemedies || [],
        structuredMatterDetails: body.structuredMatterDetails || {},
        uploadedDocTypes: (body.evidenceFiles || []).map((e) => e.docType),
      });

    const nowIso = new Date().toISOString();
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    const trackingCode = body.trackingCode || `ACC-TRK-${randomDigits}`;
    const countyPrefix = (body.county || 'NRB').slice(0, 3).toUpperCase();
    const fileRefNo =
      body.fileRefNo || `ACC/2026/${countyPrefix}/0${Math.floor(470 + Math.random() * 500)}`;

    const initialStatus: CaseStatus =
      assessment.recommendedTrack === 'REJECT_OR_REDIRECT' ? 'UNDER_REVIEW' : 'RECEIVED';

    const assignedOfficer =
      assessment.recommendedTrack === 'ADR_RECONCILIATION'
        ? 'IHADR Mediator S. Kiptoo'
        : 'State Counsel M. Ndungu';

    const deadlineDt = new Date();
    deadlineDt.setDate(deadlineDt.getDate() + 14);

    const createdCase: CaseRecord = {
      id: body.id || `case-${Date.now()}`,
      fileRefNo,
      trackingCode,
      complainantName: body.complainantName,
      complainantPhone: body.complainantPhone,
      complainantIdNumber: body.complainantIdNumber || 'Pending ID',
      county: body.county || 'Nairobi',
      advocateId: matchedAdvocate?.id ?? body.advocateId ?? null,
      respondentNameRaw: body.respondentNameRaw,
      respondentLskRaw: body.respondentLskRaw || matchedAdvocate?.lskPNumber || 'Pending Verification',
      respondentPcStatus:
        matchedAdvocate?.pcStatus ?? body.respondentPcStatus ?? 'unregistered_suspect',
      respondentCategory: body.respondentCategory || 'private_advocate',
      complaintText: body.complaintText,
      language: body.language || 'en',
      status: initialStatus,
      aiRecommendedTrack: assessment.recommendedTrack,
      officerAssignedTrack: null,
      assignedOfficer,
      assignedDate: nowIso.slice(0, 10),
      deadlineDate: deadlineDt.toISOString().slice(0, 10),
      priorityScore: assessment.priorityScore ?? 72,
      severity: assessment.severity ?? 'Medium',
      investigationNotes: [],
      isThirdPartyFiling: Boolean(body.isThirdPartyFiling),
      thirdPartyRelation: body.thirdPartyRelation,
      authorizationLetterAttached: Boolean(body.authorizationLetterAttached),
      matterCategory: body.matterCategory || 'general',
      priorWrittenComplaint: Boolean(body.priorWrittenComplaint),
      advocateSuedForFees: body.advocateSuedForFees || 'no',
      feeDisputeOnlyAmount: Boolean(body.feeDisputeOnlyAmount),
      newAdvocateContactConsent: Boolean(body.newAdvocateContactConsent),
      desiredRemedies: body.desiredRemedies || [],
      structuredMatterDetails: body.structuredMatterDetails || {},
      declarationSignedAt: body.declarationSignedAt || nowIso,
      declarationSignature: body.declarationSignature,
      adtCauseNumber: null,
      advocateResponseDueAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      evidenceFiles: body.evidenceFiles || [],
      aiAssessment: assessment,
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          actorName: 'ACC Digital Registry',
          actorRole: 'complainant',
          action:
            assessment.recommendedTrack === 'PENDING_MANUAL_REVIEW'
              ? 'Complaint Registered (Confidence < 0.65 — Routed to Manual Review)'
              : `Complaint Registered & AI Triaged (${assessment.recommendedTrack} · Priority ${assessment.priorityScore ?? 72})`,
          previousState: null,
          newState: initialStatus,
          createdAt: nowIso,
        },
      ],
      smsFeed: [
        {
          id: `sms-${Date.now()}`,
          channel: 'SMS',
          recipientMasked:
            body.complainantPhone.slice(0, 6) + ' *** ' + body.complainantPhone.slice(-3),
          messageEn: `ACC Registry: Complaint ${fileRefNo} registered. Tracking Code: ${trackingCode}. Assigned Officer: ${assignedOfficer}.`,
          messageSw: `Tume ya ACC: Malalamishi ${fileRefNo} yamesajiliwa. Nambari ya ufuatiliaji: ${trackingCode}.`,
          sentAt: nowIso,
        },
      ],
    };

    const saved = dbRepo.createCase(createdCase);
    res.status(201).json({ caseRecord: saved });
  });

  app.post('/api/cases/:id/evidence', (req, res) => {
    const { docType, fileName, fileSizeKb } = req.body as {
      docType?: string;
      fileName?: string;
      fileSizeKb?: number;
    };
    if (!docType) {
      res.status(400).json({ error: 'docType is required.' });
      return;
    }
    const updated = dbRepo.addEvidence(req.params.id, docType, fileName, fileSizeKb);
    if (!updated) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    res.json({ caseRecord: updated });
  });

  app.post('/api/cases/:id/notes', (req, res) => {
    const { authorName, authorRole, note } = req.body as {
      authorName?: string;
      authorRole?: DemoRole;
      note?: string;
    };
    if (!note || !note.trim()) {
      res.status(400).json({ error: 'Investigation note text is required.' });
      return;
    }
    const updated = dbRepo.addInvestigationNote(
      req.params.id,
      authorName || 'State Counsel',
      authorRole || 'state_counsel',
      note.trim()
    );
    if (!updated) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    res.json({ caseRecord: updated });
  });

  app.post('/api/cases/:id/decision', (req, res) => {
    const body = req.body as {
      role?: DemoRole;
      actorName?: string;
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
    };

    if (!body.newStatus || !body.actionLabel) {
      res.status(400).json({ error: 'newStatus and actionLabel are required.' });
      return;
    }

    const updated = dbRepo.applyDecision(req.params.id, {
      role: body.role || 'state_counsel',
      actorName: body.actorName || 'State Counsel',
      newStatus: body.newStatus,
      assignedTrack: body.assignedTrack,
      assignedOfficer: body.assignedOfficer,
      hearingDate: body.hearingDate,
      actionLabel: body.actionLabel,
      overrideReason: body.overrideReason,
      dueDate: body.dueDate,
      adtCauseNumber: body.adtCauseNumber,
      adtComplianceStatus: body.adtComplianceStatus,
      smsMessageEn: body.smsMessageEn,
      smsMessageSw: body.smsMessageSw,
    });

    if (!updated) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    res.json({ caseRecord: updated });
  });

  // Server-Side Gemini Statutory Assessment Endpoint
  app.post('/api/triage/analyze', async (req, res) => {
    const { caseId } = req.body as { caseId?: string };
    const existing = caseId ? dbRepo.getCaseByRefOrId(caseId) : null;
    if (!existing) {
      res.status(404).json({ error: 'Case not found for analysis.' });
      return;
    }

    try {
      const assessment = await analyzeComplaintWithGemini({
        complaintText: existing.complaintText,
        respondentNameRaw: existing.respondentNameRaw,
        respondentPcStatus: existing.respondentPcStatus,
        matterCategory: existing.matterCategory,
        uploadedDocTypes: existing.evidenceFiles.map((e) => e.docType),
        advocateSuedForFees: existing.advocateSuedForFees,
        feeDisputeOnlyAmount: existing.feeDisputeOnlyAmount,
        isThirdPartyFiling: existing.isThirdPartyFiling,
        authorizationLetterAttached: existing.authorizationLetterAttached,
      });

      const updatedCase = dbRepo.updateAssessment(existing.id, assessment);
      res.json({ assessment, caseRecord: updatedCase });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to complete statutory triage analysis.';
      const statusCode = message.includes('GEMINI_API_KEY') ? 503 : 502;
      res.status(statusCode).json({ error: message });
    }
  });

  // Server-Side Floating AI Assistant Endpoint
  app.post('/api/ai/assistant', async (req, res) => {
    const { question, caseId } = req.body as { question?: string; caseId?: string };
    if (!question || !question.trim()) {
      res.status(400).json({ error: 'A question is required for the AI assistant.' });
      return;
    }

    try {
      const allCases = dbRepo.listCases();
      const activeCase = caseId ? dbRepo.getCaseByRefOrId(caseId) : allCases[0] ?? null;
      const answer = await queryAiAssistant({
        question: question.trim(),
        activeCase,
        allCases,
      });
      res.json({ answer });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach Gemini AI assistant.';
      const statusCode = message.includes('GEMINI_API_KEY') ? 503 : 502;
      res.status(statusCode).json({ error: message });
    }
  });

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ACC Case Management Server listening on http://0.0.0.0:${port}`);
  });
}

createApp();
