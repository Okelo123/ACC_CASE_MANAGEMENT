import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import {
  Advocate,
  AdvocateApplication,
  AdvocateDashboardResponse,
  UserProfile,
} from '../types/acc';

export const advocatesService = {
  listAdvocates: () => apiFetch<{ advocates: Advocate[] }>('/api/advocates'),
  verifyAdvocate: (query: string) =>
    apiFetch<{ query: string; results: Advocate[] }>('/api/verify-advocate', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),
  getAdvocateById: (id: string) =>
    apiFetch<{ advocate: Advocate }>(`/api/advocates/${encodeURIComponent(id)}`),
  listApplications: () =>
    apiFetch<{ applications: AdvocateApplication[] }>('/api/advocates/applications'),
  registerAdvocate: (formData: FormData) =>
    apiFetch<{
      application: AdvocateApplication;
      token?: string;
      user?: UserProfile;
    }>('/api/advocates/register', {
      method: 'POST',
      body: formData,
    }),
  reviewApplication: (params: {
    id: string;
    decision: 'Approved' | 'Rejected';
    reviewNote: string;
  }) =>
    apiFetch<{ application: AdvocateApplication; advocate?: Advocate }>(
      `/api/advocates/applications/${encodeURIComponent(params.id)}/review`,
      {
        method: 'POST',
        body: JSON.stringify({
          decision: params.decision,
          reviewNote: params.reviewNote,
        }),
      }
    ),
  runAiVerify: (id: string) =>
    apiFetch<{ application: AdvocateApplication }>(
      `/api/advocates/applications/${encodeURIComponent(id)}/ai-verify`,
      { method: 'POST' }
    ),
  getDashboard: () => apiFetch<AdvocateDashboardResponse>('/api/advocate/dashboard'),
  respondToInquiry: (payload: { caseId: string; responseText: string }) =>
    apiFetch<{ ok: boolean; fileRefNo: string }>('/api/advocate/respond', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export function useAdvocatesQuery() {
  return useQuery({
    queryKey: ['advocates'],
    queryFn: async () => (await advocatesService.listAdvocates()).advocates,
  });
}

export function useAdvocateQuery(id: string | null) {
  return useQuery({
    queryKey: ['advocate', id],
    queryFn: async () => (await advocatesService.getAdvocateById(id!)).advocate,
    enabled: Boolean(id),
  });
}

export function useVerifyAdvocateMutation() {
  return useMutation({
    mutationFn: (query: string) => advocatesService.verifyAdvocate(query),
  });
}

export function useAdvocateApplicationsQuery(enabled: boolean) {
  return useQuery({
    queryKey: ['advocates', 'applications'],
    queryFn: async () => (await advocatesService.listApplications()).applications,
    enabled,
  });
}

export function useRegisterAdvocateMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fd: FormData) => advocatesService.registerAdvocate(fd),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['advocates'] });
      qc.invalidateQueries({ queryKey: ['advocates', 'applications'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useReviewApplicationMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: advocatesService.reviewApplication,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['advocates'] });
      qc.invalidateQueries({ queryKey: ['advocates', 'applications'] });
      qc.invalidateQueries({ queryKey: ['analytics'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useRunAiVerifyApplicationMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => advocatesService.runAiVerify(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['advocates', 'applications'] });
    },
  });
}

export function useAdvocateDashboardQuery(enabled: boolean) {
  return useQuery({
    queryKey: ['advocate', 'dashboard'],
    queryFn: advocatesService.getDashboard,
    enabled,
  });
}

export function useRespondToInquiryMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: advocatesService.respondToInquiry,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['advocate', 'dashboard'] });
      qc.invalidateQueries({ queryKey: ['cases'] });
    },
  });
}

