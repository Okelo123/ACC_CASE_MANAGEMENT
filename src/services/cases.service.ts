import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import {
  CaseRecord,
  CaseStatus,
  CaseTrack,
  CitizenCaseView,
  MatterCategory,
} from '../types/acc';

export interface VoiceTranscriptionResult {
  transcript: string;
  detectedLanguage: 'English' | 'Kiswahili' | 'Sheng' | 'Mixed';
  suggestedAdvocateName: string | null;
  suggestedMatterCategory: MatterCategory;
  suggestedCounty: string | null;
  summaryNarrative: string;
}

export const casesService = {
  listCases: (params?: { status?: string; track?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.track) qs.set('track', params.track);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{ cases: (CaseRecord | CitizenCaseView)[] }>(`/api/cases${suffix}`);
  },
  getCitizenCase: (ref: string) =>
    apiFetch<{ citizenView: CitizenCaseView }>(
      `/api/cases/${encodeURIComponent(ref)}?view=citizen`
    ),
  getOfficerCase: (ref: string) =>
    apiFetch<{ caseRecord: CaseRecord }>(
      `/api/cases/${encodeURIComponent(ref)}?view=officer`
    ),
  submitCase: (payload: Record<string, unknown>, files: { file: File; docType: string }[]) => {
    const fd = new FormData();
    fd.append(
      'payload',
      JSON.stringify({
        ...payload,
        docTypes: files.map((f) => f.docType),
      })
    );
    files.forEach((f) => fd.append('files', f.file, f.file.name));
    return apiFetch<{ caseRecord: CaseRecord; citizenView: CitizenCaseView }>(
      '/api/submit-case',
      { method: 'POST', body: fd }
    );
  },
  transcribeVoice: (audioBlob: Blob, languageHint = 'auto') => {
    const fd = new FormData();
    fd.append('audio', audioBlob, 'complaint-audio.webm');
    fd.append('languageHint', languageHint);
    return apiFetch<VoiceTranscriptionResult>('/api/transcribe', {
      method: 'POST',
      body: fd,
    });
  },
  uploadCaseEvidence: (params: {
    caseId: string;
    docType: string;
    file?: File;
  }) => {
    const fd = new FormData();
    fd.append('docType', params.docType);
    if (params.file) {
      fd.append('file', params.file, params.file.name);
    }
    return apiFetch<{ caseRecord?: CaseRecord; citizenView: CitizenCaseView }>(
      `/api/cases/${encodeURIComponent(params.caseId)}/evidence`,
      { method: 'POST', body: fd }
    );
  },
  addInvestigationNote: (params: { caseId: string; note: string }) =>
    apiFetch<{ caseRecord: CaseRecord }>(
      `/api/cases/${encodeURIComponent(params.caseId)}/notes`,
      { method: 'POST', body: JSON.stringify({ note: params.note }) }
    ),
  applyOfficerDecision: (payload: {
    caseId: string;
    decisionAction?: 'Approve' | 'Reject' | 'Request evidence' | 'Escalate' | 'Close case' | 'Update';
    newStatus?: CaseStatus;
    assignedTrack?: CaseTrack;
    assignedOfficer?: string;
    hearingDate?: string | null;
    actionLabel?: string;
    overrideReason?: string;
    dueDate?: string;
    adtCauseNumber?: string;
    adtComplianceStatus?: CaseRecord['adtComplianceStatus'];
    smsMessageEn?: string;
    smsMessageSw?: string;
  }) =>
    apiFetch<{ caseRecord: CaseRecord }>('/api/officer-decision', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  runGeminiAnalysis: (caseId: string) =>
    apiFetch<{ caseRecord: CaseRecord }>('/api/triage/analyze', {
      method: 'POST',
      body: JSON.stringify({ caseId }),
    }),
  draftDocument: (payload: {
    caseId: string;
    documentType: 'notice_to_advocate' | 'affidavit_of_charge';
    deadlineDate?: string;
  }) =>
    apiFetch<{ title: string; body: string }>('/api/draft-document', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  askAiAssistant: (payload: { question: string; caseId?: string }) =>
    apiFetch<{ answer: string }>('/api/ai/assistant', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export function useCasesQuery(
  enabled: boolean,
  filters?: { status?: string; track?: string; search?: string }
) {
  return useQuery({
    queryKey: ['cases', filters ?? {}],
    queryFn: async () => (await casesService.listCases(filters)).cases,
    enabled,
  });
}

export function useCitizenCaseQuery(ref: string | null) {
  return useQuery({
    queryKey: ['case', 'citizen', ref],
    queryFn: async () => (await casesService.getCitizenCase(ref!)).citizenView,
    enabled: Boolean(ref && ref.trim()),
    retry: false,
  });
}

export function useOfficerCaseQuery(ref: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['case', 'officer', ref],
    queryFn: async () => (await casesService.getOfficerCase(ref!)).caseRecord,
    enabled: Boolean(ref && enabled),
  });
}

export function useSubmitCaseMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      payload,
      files,
    }: {
      payload: Record<string, unknown>;
      files: { file: File; docType: string }[];
    }) => casesService.submitCase(payload, files),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cases'] });
      qc.invalidateQueries({ queryKey: ['analytics'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['advocates'] });
    },
  });
}

export function useOfficerDecisionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: casesService.applyOfficerDecision,
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['cases'] });
      qc.invalidateQueries({ queryKey: ['case', 'officer', vars.caseId] });
      qc.invalidateQueries({ queryKey: ['case', 'citizen'] });
      qc.invalidateQueries({ queryKey: ['analytics'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useAddNoteMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: casesService.addInvestigationNote,
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['cases'] });
      qc.invalidateQueries({ queryKey: ['case', 'officer', vars.caseId] });
      qc.invalidateQueries({ queryKey: ['analytics'] });
    },
  });
}

export function useUploadEvidenceMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: casesService.uploadCaseEvidence,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cases'] });
      qc.invalidateQueries({ queryKey: ['case'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useRunGeminiAnalysisMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: casesService.runGeminiAnalysis,
    onSuccess: (_data, caseId) => {
      qc.invalidateQueries({ queryKey: ['cases'] });
      qc.invalidateQueries({ queryKey: ['case', 'officer', caseId] });
      qc.invalidateQueries({ queryKey: ['analytics'] });
    },
  });
}
