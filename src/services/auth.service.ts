import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, setAccessToken } from '../lib/api';
import {
  AdminOverviewResponse,
  HumanChallenge,
  RecoveryIssueType,
  RecoveryTicket,
  UserProfile,
  UserRole,
} from '../types/acc';

export interface BootstrapStatus {
  needsAdminBootstrap: boolean;
  passcodeConfigured: boolean;
}

export interface AccountCheckResponse {
  found: boolean;
  message?: string;
  verificationStatus?: 'Verified' | 'Pending' | 'Unverified';
  assignedRole?: UserRole;
  requestedStaffRole?: UserRole | null;
  maskedEmail?: string;
  isAdvocateIdentity?: boolean;
  isRateLocked?: boolean;
  lockedUntil?: string | null;
  openRecoveryTickets?: number;
  statusNote?: string | null;
  guidance?: string;
}

export const authService = {
  getBootstrapStatus: () => apiFetch<BootstrapStatus>('/api/auth/bootstrap-status'),
  getHumanChallenge: () => apiFetch<HumanChallenge>('/api/auth/human-challenge'),
  bootstrapAdmin: (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
  }) =>
    apiFetch<{ token: string; user: UserProfile }>('/api/auth/bootstrap-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  registerCitizen: (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    humanChallengeToken: string;
    humanAnswer: string;
  }) =>
    apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  requestStaffAccess: (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    requestedStaffRole: UserRole;
    staffNumber?: string;
    humanChallengeToken: string;
    humanAnswer: string;
  }) =>
    apiFetch<{ ok: boolean; message: string; user: UserProfile }>('/api/auth/staff-request', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  checkAccountStatus: (payload: {
    identifier: string;
    humanChallengeToken: string;
    humanAnswer: string;
  }) =>
    apiFetch<AccountCheckResponse>('/api/auth/account-check', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitRecoveryRequest: (payload: {
    issueType: RecoveryIssueType;
    requestedRole: UserRole | 'unknown';
    identifierProvided: string;
    fullNameProvided?: string;
    contactEmailOrPhone: string;
    notes: string;
    humanChallengeToken: string;
    humanAnswer: string;
  }) =>
    apiFetch<{ ok: boolean; ticketId: string; message: string }>('/api/auth/recover-request', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: {
    authType?: 'standard' | 'advocate';
    email?: string;
    nationalId?: string;
    admissionNumber?: string;
    password: string;
    humanChallengeToken: string;
    humanAnswer: string;
  }) =>
    apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  getMe: () => apiFetch<{ user: UserProfile }>('/api/auth/me'),
  updateProfile: (payload: { fullName?: string; phone?: string }) =>
    apiFetch<{ user: UserProfile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  uploadAvatar: (file: Blob, fileName: string) => {
    const fd = new FormData();
    fd.append('avatar', file, fileName);
    return apiFetch<{ user: UserProfile }>('/api/profile/avatar', {
      method: 'POST',
      body: fd,
    });
  },
  getAdminOverview: () => apiFetch<AdminOverviewResponse>('/api/admin/overview'),
  listUsers: () => apiFetch<{ users: UserProfile[] }>('/api/admin/users'),
  provisionUser: (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    role: UserRole;
  }) =>
    apiFetch<{ user: UserProfile }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  reviewStaffRequest: (payload: {
    userId: string;
    decision: 'Approved' | 'Rejected';
    assignedRole?: UserRole;
    note?: string;
  }) =>
    apiFetch<{ user: UserProfile }>(
      `/api/admin/staff/${encodeURIComponent(payload.userId)}/review`,
      {
        method: 'POST',
        body: JSON.stringify({
          decision: payload.decision,
          assignedRole: payload.assignedRole,
          note: payload.note,
        }),
      }
    ),
  adminResetUserPassword: (payload: {
    userId: string;
    newPassword: string;
    note?: string;
    ticketId?: string;
  }) =>
    apiFetch<{ ok: boolean; user: UserProfile }>(
      `/api/admin/users/${encodeURIComponent(payload.userId)}/reset-password`,
      {
        method: 'POST',
        body: JSON.stringify({
          newPassword: payload.newPassword,
          note: payload.note,
          ticketId: payload.ticketId,
        }),
      }
    ),
  adminUnlockUser: (userId: string) =>
    apiFetch<{ ok: boolean; clearedBuckets: number }>(
      `/api/admin/users/${encodeURIComponent(userId)}/unlock`,
      { method: 'POST' }
    ),
  adminUpdateUserStatus: (payload: {
    userId: string;
    verificationStatus: 'Verified' | 'Pending' | 'Unverified';
    note?: string;
  }) =>
    apiFetch<{ user: UserProfile }>(
      `/api/admin/users/${encodeURIComponent(payload.userId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          verificationStatus: payload.verificationStatus,
          note: payload.note,
        }),
      }
    ),
  resolveRecoveryTicket: (payload: {
    ticketId: string;
    status: 'Resolved' | 'Dismissed';
    resolutionNote?: string;
  }) =>
    apiFetch<{ ticket: RecoveryTicket }>(
      `/api/admin/recovery-tickets/${encodeURIComponent(payload.ticketId)}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify({
          status: payload.status,
          resolutionNote: payload.resolutionNote,
        }),
      }
    ),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    apiFetch<{ ok: boolean; message: string }>('/api/profile/password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateUserRole: (userId: string, role: UserRole) =>
    apiFetch<{ user: UserProfile }>(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  getSecurityStatus: () =>
    apiFetch<import('../types/acc').SecurityStatusResponse>('/api/security/status'),
  listSecurityAuditLogs: (params?: {
    eventType?: string;
    severity?: string;
    search?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params?.eventType) sp.set('eventType', params.eventType);
    if (params?.severity) sp.set('severity', params.severity);
    if (params?.search) sp.set('search', params.search);
    const qs = sp.toString();
    return apiFetch<{ logs: import('../types/acc').SecurityAuditEvent[] }>(
      `/api/security/audit-logs${qs ? `?${qs}` : ''}`
    );
  },
};

export function useBootstrapStatus() {
  return useQuery({
    queryKey: ['auth', 'bootstrap'],
    queryFn: authService.getBootstrapStatus,
    staleTime: 1000 * 30,
  });
}

export function useAdminOverviewQuery(enabled: boolean) {
  return useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: authService.getAdminOverview,
    enabled,
    refetchInterval: 20_000,
  });
}

export function useReviewStaffRequestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: authService.reviewStaffRequest,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['security'] });
    },
  });
}

export function useAdminResetPasswordMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: authService.adminResetUserPassword,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['security'] });
    },
  });
}

export function useAdminUnlockUserMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: authService.adminUnlockUser,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['security'] });
    },
  });
}

export function useAdminUpdateUserStatusMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: authService.adminUpdateUserStatus,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['security'] });
    },
  });
}

export function useResolveRecoveryTicketMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: authService.resolveRecoveryTicket,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] });
    },
  });
}

export function useUpdateProfileMutation(onUserUpdated: (u: UserProfile) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: authService.updateProfile,
    onSuccess: (res) => {
      onUserUpdated(res.user);
      qc.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
}

export function useUploadAvatarMutation(onUserUpdated: (u: UserProfile) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, fileName }: { file: Blob; fileName: string }) =>
      authService.uploadAvatar(file, fileName),
    onSuccess: (res) => {
      onUserUpdated(res.user);
      qc.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
}

export function useChangePasswordMutation() {
  return useMutation({
    mutationFn: authService.changePassword,
  });
}

export function useAdminUsersQuery(enabled: boolean) {
  return useQuery({
    queryKey: ['admin', 'users'],
    queryFn: async () => (await authService.listUsers()).users,
    enabled,
  });
}

export function useProvisionUserMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: authService.provisionUser,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['security'] });
    },
  });
}

export function useUpdateUserRoleMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: UserRole }) =>
      authService.updateUserRole(userId, role),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['security'] });
    },
  });
}

export function useSecurityStatusQuery(enabled: boolean) {
  return useQuery({
    queryKey: ['security', 'status'],
    queryFn: authService.getSecurityStatus,
    enabled,
    refetchInterval: 30_000,
  });
}

export function useSecurityAuditLogsQuery(
  enabled: boolean,
  filters: { eventType?: string; severity?: string; search?: string }
) {
  return useQuery({
    queryKey: ['security', 'audit-logs', filters],
    queryFn: async () => (await authService.listSecurityAuditLogs(filters)).logs,
    enabled,
  });
}

export function clearClientSession(qc: ReturnType<typeof useQueryClient>) {
  setAccessToken(null);
  qc.clear();
}


