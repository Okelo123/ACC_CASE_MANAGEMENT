import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  KeyRound,
  LockOpen,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { getRoleLabel } from '../../lib/caseHelpers';
import {
  useReviewApplicationMutation,
  useRunAiVerifyApplicationMutation,
} from '../../services/advocates.service';
import {
  useAdminOverviewQuery,
  useAdminResetPasswordMutation,
  useAdminUnlockUserMutation,
  useAdminUpdateUserStatusMutation,
  useProvisionUserMutation,
  useResolveRecoveryTicketMutation,
  useReviewStaffRequestMutation,
  useUpdateUserRoleMutation,
} from '../../services/auth.service';
import {
  AdminManagedUser,
  AdvocateApplication,
  RecoveryTicket,
  UserProfile,
  UserRole,
} from '../../types/acc';

interface SystemAdminConsoleProps {
  currentUser: UserProfile;
  onOpenDossier: (caseId: string) => void;
  onViewAdvocateProfile: (advocateId: string) => void;
}

type AdminTab = 'overview' | 'troubleshooting' | 'approvals' | 'users' | 'cases_security';

const ALL_STAFF_ROLES: { value: UserRole; label: string }[] = [
  { value: 'acc_officer', label: 'ACC Officer' },
  { value: 'commissioner', label: 'Commissioner' },
  { value: 'investigator', label: 'Investigator (Counsel)' },
  { value: 'mediator', label: 'IHADR Mediator' },
  { value: 'adt_prosecutor', label: 'ADT Prosecutor' },
  { value: 'admin', label: 'System Admin' },
];

const ALL_ROLES: { value: UserRole; label: string }[] = [
  { value: 'citizen', label: 'Citizen' },
  { value: 'advocate', label: 'Advocate' },
  ...ALL_STAFF_ROLES,
];

export function SystemAdminConsole({
  currentUser,
  onOpenDossier,
  onViewAdvocateProfile,
}: SystemAdminConsoleProps) {
  const { data: overview, isLoading, isError, error, refetch, isFetching } = useAdminOverviewQuery(
    currentUser.role === 'admin'
  );

  const reviewAdvocate = useReviewApplicationMutation();
  const aiVerifyAdvocate = useRunAiVerifyApplicationMutation();
  const reviewStaff = useReviewStaffRequestMutation();
  const resetPassword = useAdminResetPasswordMutation();
  const unlockUser = useAdminUnlockUserMutation();
  const updateStatus = useAdminUpdateUserStatusMutation();
  const resolveTicket = useResolveRecoveryTicketMutation();
  const provisionUser = useProvisionUserMutation();
  const updateUserRole = useUpdateUserRoleMutation();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Selected user or ticket for PIN/Password Reset modal/drawer
  const [resetTarget, setResetTarget] = useState<{
    user: AdminManagedUser;
    ticketId?: string;
  } | null>(null);
  const [newPinValue, setNewPinValue] = useState('');
  const [resetNote, setResetNote] = useState('');

  // Staff role override selections before approval
  const [staffRoleChoice, setStaffRoleChoice] = useState<Record<string, UserRole>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [ticketNotes, setTicketNotes] = useState<Record<string, string>>({});

  // Direct staff provisioning form
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffPhone, setNewStaffPhone] = useState('+2547');
  const [newStaffRole, setNewStaffRole] = useState<UserRole>('acc_officer');
  const [newStaffPassword, setNewStaffPassword] = useState('');

  const users = overview?.users || [];
  const applications = overview?.advocateApplications || [];
  const tickets = overview?.recoveryTickets || [];
  const cases = overview?.cases || [];
  const securityLogs = overview?.securityLogs || [];

  const pendingStaffUsers = useMemo(
    () =>
      users.filter(
        (u) => u.requestedStaffRole && u.verificationStatus === 'Pending'
      ),
    [users]
  );

  const pendingAdvocateApps = useMemo(
    () => applications.filter((a) => a.status === 'Pending'),
    [applications]
  );

  const openTickets = useMemo(
    () => tickets.filter((t) => t.status === 'Open'),
    [tickets]
  );

  const lockedUsers = useMemo(
    () => users.filter((u) => u.isRateLocked),
    [users]
  );

  const q = searchQuery.trim().toLowerCase();

  const filteredUsers = useMemo(() => {
    if (!q) return users;
    return users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.nationalId || '').toLowerCase().includes(q) ||
        (u.admissionNumber || '').toLowerCase().includes(q) ||
        (u.staffNumber || '').toLowerCase().includes(q) ||
        getRoleLabel(u.role).toLowerCase().includes(q)
    );
  }, [users, q]);

  const filteredTickets = useMemo(() => {
    if (!q) return tickets;
    return tickets.filter(
      (t) =>
        t.id.toLowerCase().includes(q) ||
        t.identifierProvided.toLowerCase().includes(q) ||
        (t.fullNameProvided || '').toLowerCase().includes(q) ||
        (t.matchedUserEmail || '').toLowerCase().includes(q) ||
        t.notes.toLowerCase().includes(q)
    );
  }, [tickets, q]);

  const filteredCases = useMemo(() => {
    if (!q) return cases;
    return cases.filter(
      (c) =>
        c.fileRefNo.toLowerCase().includes(q) ||
        c.trackingCode.toLowerCase().includes(q) ||
        c.complainantName.toLowerCase().includes(q) ||
        c.respondentNameRaw.toLowerCase().includes(q) ||
        c.county.toLowerCase().includes(q)
    );
  }, [cases, q]);

  const findMatchedUser = (ticket: RecoveryTicket): AdminManagedUser | undefined => {
    if (ticket.matchedUserId) {
      const byId = users.find((u) => u.id === ticket.matchedUserId);
      if (byId) return byId;
    }
    const probe = ticket.identifierProvided.trim().toLowerCase();
    return users.find(
      (u) =>
        u.email.toLowerCase() === probe ||
        (u.nationalId || '').toLowerCase() === probe ||
        (u.admissionNumber || '').toLowerCase() === probe ||
        (u.staffNumber || '').toLowerCase() === probe
    );
  };

  const handleResetPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setBanner(null);
    try {
      await resetPassword.mutateAsync({
        userId: resetTarget.user.id,
        newPassword: newPinValue,
        note: resetNote || undefined,
        ticketId: resetTarget.ticketId,
      });
      setBanner({
        type: 'ok',
        text: `Temporary PIN / password issued for ${resetTarget.user.fullName} (${resetTarget.user.email}). Active sessions revoked and rate locks cleared.`,
      });
      setResetTarget(null);
      setNewPinValue('');
      setResetNote('');
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to reset PIN / password.',
      });
    }
  };

  const handleUnlock = async (user: AdminManagedUser) => {
    setBanner(null);
    try {
      const res = await unlockUser.mutateAsync(user.id);
      setBanner({
        type: 'ok',
        text: `Unlocked ${user.fullName} (${user.email}). Cleared ${res.clearedBuckets} active rate-limit bucket(s).`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to unlock account.',
      });
    }
  };

  const handleStaffDecision = async (
    user: AdminManagedUser,
    decision: 'Approved' | 'Rejected'
  ) => {
    setBanner(null);
    const chosenRole =
      staffRoleChoice[user.id] || user.requestedStaffRole || 'acc_officer';
    try {
      await reviewStaff.mutateAsync({
        userId: user.id,
        decision,
        assignedRole: decision === 'Approved' ? chosenRole : undefined,
        note: reviewNotes[user.id] || undefined,
      });
      setBanner({
        type: 'ok',
        text:
          decision === 'Approved'
            ? `Approved ${user.fullName} as ${getRoleLabel(chosenRole)}.`
            : `Declined staff access request for ${user.fullName}.`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to process staff request.',
      });
    }
  };

  const handleAdvocateDecision = async (
    app: AdvocateApplication,
    decision: 'Approved' | 'Rejected'
  ) => {
    setBanner(null);
    try {
      await reviewAdvocate.mutateAsync({
        id: app.id,
        decision,
        reviewNote:
          reviewNotes[app.id] ||
          (decision === 'Approved'
            ? 'Verified by System Admin against uploaded certificates.'
            : 'Application declined during System Admin review.'),
      });
      setBanner({
        type: 'ok',
        text:
          decision === 'Approved'
            ? `Approved advocate ${app.fullName} (${app.admissionNumber}) and enabled Advocate Dashboard access.`
            : `Rejected advocate application for ${app.fullName}.`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to review advocate application.',
      });
    }
  };

  const handleProvisionStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const res = await provisionUser.mutateAsync({
        fullName: newStaffName,
        email: newStaffEmail,
        phone: newStaffPhone,
        role: newStaffRole,
        password: newStaffPassword,
      });
      setBanner({
        type: 'ok',
        text: `Provisioned ${res.user.fullName} (${getRoleLabel(res.user.role)}) for immediate sign-in.`,
      });
      setNewStaffName('');
      setNewStaffEmail('');
      setNewStaffPhone('+2547');
      setNewStaffPassword('');
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to create staff member account.',
      });
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="surface-card rounded-2xl p-8 text-center text-sm text-[#475569]">
          Loading System Admin Command Center...
        </div>
      </div>
    );
  }

  if (isError || !overview) {
    return (
      <div className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="surface-card rounded-2xl p-6 space-y-3 border border-[#FECACA] bg-[#FEF2F2]">
          <div className="flex items-center gap-2 text-sm font-bold text-[#B91C1C]">
            <ShieldAlert className="w-5 h-5" />
            <span>Unable to load System Admin Overview</span>
          </div>
          <p className="text-xs text-[#7F1D1D]">
            {error instanceof Error ? error.message : 'Verify your System Admin session and try again.'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] rounded-xl"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0F766E]">
            <ShieldCheck className="w-4 h-4" />
            <span>System Administration &amp; Account Troubleshooting</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A]">
            System Admin Command Center
          </h1>
          <p className="text-xs sm:text-sm text-[#475569]">
            Inspect all Commission records, approve Advocates and Staff Members, unlock rate-limited accounts, and resolve forgotten PIN or username tickets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search user, ID, ticket, case ref..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-xl text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
            />
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B1F3A] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-xl whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            <span>Refresh Data</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 border ${
            banner.type === 'ok'
              ? 'bg-[#F0FDFA] border-[#99F6E4] text-[#0F766E]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {[
          {
            label: 'Pending Advocates',
            value: overview.summary.pendingAdvocates,
            tone: overview.summary.pendingAdvocates > 0 ? 'text-[#B45309]' : 'text-[#0B1F3A]',
            onClick: () => setActiveTab('approvals'),
          },
          {
            label: 'Pending Staff Requests',
            value: overview.summary.pendingStaff,
            tone: overview.summary.pendingStaff > 0 ? 'text-[#B45309]' : 'text-[#0B1F3A]',
            onClick: () => setActiveTab('approvals'),
          },
          {
            label: 'Open PIN / User Tickets',
            value: overview.summary.openRecoveryTickets,
            tone: overview.summary.openRecoveryTickets > 0 ? 'text-[#B91C1C]' : 'text-[#0F766E]',
            onClick: () => setActiveTab('troubleshooting'),
          },
          {
            label: 'Rate-Locked Accounts',
            value: overview.summary.lockedAccounts,
            tone: overview.summary.lockedAccounts > 0 ? 'text-[#B91C1C]' : 'text-[#0F766E]',
            onClick: () => setActiveTab('troubleshooting'),
          },
          {
            label: 'Registered Accounts',
            value: overview.summary.totalUsers,
            tone: 'text-[#0B1F3A]',
            onClick: () => setActiveTab('users'),
          },
          {
            label: 'Active Sessions / Cases',
            value: `${overview.summary.activeSessions} / ${overview.summary.totalCases}`,
            tone: 'text-[#0F766E]',
            onClick: () => setActiveTab('cases_security'),
          },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.onClick}
            className="text-left bg-white border border-[#E2E8F0] hover:border-[#0F766E]/40 rounded-2xl p-4 transition-colors"
          >
            <div className="text-[11px] font-semibold text-[#64748B] truncate">{kpi.label}</div>
            <div className={`font-display text-2xl font-bold mt-1 tabular-nums ${kpi.tone}`}>
              {kpi.value}
            </div>
          </button>
        ))}
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3">
        {(
          [
            { id: 'overview', label: 'Overview', icon: <Activity className="w-3.5 h-3.5" /> },
            {
              id: 'troubleshooting',
              label: `PIN / Username Help (${openTickets.length})`,
              icon: <KeyRound className="w-3.5 h-3.5" />,
            },
            {
              id: 'approvals',
              label: `Approvals Hub (${pendingAdvocateApps.length + pendingStaffUsers.length})`,
              icon: <BadgeCheck className="w-3.5 h-3.5" />,
            },
            {
              id: 'users',
              label: `All Users & RBAC (${users.length})`,
              icon: <Users className="w-3.5 h-3.5" />,
            },
            {
              id: 'cases_security',
              label: `All Cases & Security (${cases.length})`,
              icon: <FolderOpen className="w-3.5 h-3.5" />,
            },
          ] as { id: AdminTab; label: string; icon: React.ReactNode }[]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#0B1F3A] text-white'
                  : 'bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Inline PIN / Password Reset Drawer */}
      {resetTarget && (
        <form
          onSubmit={handleResetPinSubmit}
          className="bg-[#FFFBEB] border border-[#C9A227] rounded-2xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#0B1F3A]">
                Issue Temporary PIN / Password for {resetTarget.user.fullName}
              </h2>
              <div className="text-xs text-[#475569] mt-0.5 font-mono">
                Login Identity: {resetTarget.user.email}
                {resetTarget.user.nationalId ? ` · ID: ${resetTarget.user.nationalId}` : ''}
                {resetTarget.user.admissionNumber
                  ? ` · Adm: ${resetTarget.user.admissionNumber}`
                  : ''}
                {resetTarget.user.staffNumber ? ` · PF: ${resetTarget.user.staffNumber}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setResetTarget(null);
                setNewPinValue('');
                setResetNote('');
              }}
              className="text-xs font-semibold text-[#64748B] hover:text-[#0B1F3A]"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-[#0B1F3A] mb-1">
                New Temporary PIN / Password (min 8 chars)
              </label>
              <input
                type="text"
                required
                minLength={8}
                value={newPinValue}
                onChange={(e) => setNewPinValue(e.target.value)}
                placeholder="Enter temporary password/PIN"
                className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#0B1F3A] mb-1">
                Troubleshooting Resolution Note
              </label>
              <input
                type="text"
                value={resetNote}
                onChange={(e) => setResetNote(e.target.value)}
                placeholder="e.g. Verified identity via callback; issued temporary password and unlocked account"
                className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={resetPassword.isPending}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {resetPassword.isPending
                ? 'Updating Credentials...'
                : 'Reset PIN / Password & Clear Locks'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Action Queues Summary */}
          <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                Immediate Administrative Action Queues
              </h2>
              <span className="text-xs font-mono text-[#64748B] tabular-nums">
                Live Registry Snapshot
              </span>
            </div>

            <div className="divide-y divide-[#E2E8F0] text-xs">
              <div className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-[#0B1F3A]">
                    Pending Advocate Verification Applications
                  </div>
                  <div className="text-[#475569] mt-0.5">
                    Review uploaded National ID, Admission Certificate, Practicing Certificate &amp; Gemini AI match scores.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('approvals')}
                  className="px-3.5 py-2 font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl whitespace-nowrap shrink-0 tabular-nums"
                >
                  Review ({pendingAdvocateApps.length})
                </button>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-[#0B1F3A]">
                    Pending Commission Staff Member Requests
                  </div>
                  <div className="text-[#475569] mt-0.5">
                    Approve or decline pending ACC Officer, Investigator, IHADR Mediator, and ADT Prosecutor accounts.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('approvals')}
                  className="px-3.5 py-2 font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl whitespace-nowrap shrink-0 tabular-nums"
                >
                  Approve ({pendingStaffUsers.length})
                </button>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-[#0B1F3A]">
                    Open Forgot PIN / Username Troubleshooting Tickets
                  </div>
                  <div className="text-[#475569] mt-0.5">
                    Look up lost login identifiers, issue temporary credentials, and unlock locked accounts.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('troubleshooting')}
                  className="px-3.5 py-2 font-semibold text-[#0B1F3A] bg-[#FEF3C7] hover:bg-[#FDE68A] rounded-xl whitespace-nowrap shrink-0 tabular-nums"
                >
                  Troubleshoot ({openTickets.length})
                </button>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-[#0B1F3A]">
                    Rate-Limited / Locked Accounts
                  </div>
                  <div className="text-[#475569] mt-0.5">
                    Accounts currently locked by login brute-force thresholds (Citizen 10/15m, Advocate 5/15m, Staff 3/15m).
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('troubleshooting')}
                  className="px-3.5 py-2 font-semibold text-[#0B1F3A] border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-xl whitespace-nowrap shrink-0 tabular-nums"
                >
                  Inspect ({lockedUsers.length})
                </button>
              </div>
            </div>
          </div>

          {/* Right: Security & Telemetry Summary */}
          <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
              Platform Security &amp; Session Posture
            </h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[#64748B]">Failed Logins (24h)</div>
                <div className="font-display text-xl font-bold text-[#0B1F3A] mt-1 tabular-nums">
                  {overview.securityStatus.auditSummary.failedLogins24h}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[#64748B]">Suspicious Flags (24h)</div>
                <div className="font-display text-xl font-bold text-[#B45309] mt-1 tabular-nums">
                  {overview.securityStatus.auditSummary.suspiciousEvents24h}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[#64748B]">Cache Hit / Miss</div>
                <div className="font-display text-xl font-bold text-[#0F766E] mt-1 tabular-nums">
                  {overview.securityStatus.cache.hits} / {overview.securityStatus.cache.misses}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[#64748B]">Role Changes (24h)</div>
                <div className="font-display text-xl font-bold text-[#0B1F3A] mt-1 tabular-nums">
                  {overview.securityStatus.auditSummary.roleOrPermissionChanges24h}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[#E2E8F0] space-y-2 text-xs">
              <div className="font-bold text-[#0B1F3A]">Latest Security Events</div>
              {securityLogs.slice(0, 4).map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-2 py-1.5 border-b border-[#F1F5F9] last:border-b-0"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-[#0B1F3A] truncate">
                      {ev.eventType} · {ev.actorEmail || 'anonymous'}
                    </div>
                    <div className="text-[#64748B] truncate">{ev.details}</div>
                  </div>
                  <span className="font-mono text-[10px] text-[#64748B] shrink-0 tabular-nums">
                    {ev.createdAt.slice(11, 16)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FORGOT PIN / USERNAME TROUBLESHOOTING & LOCKOUTS */}
      {activeTab === 'troubleshooting' && (
        <div className="space-y-6">
          {/* Rate-Locked Accounts */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                  Rate-Limit Locked Accounts ({lockedUsers.length})
                </h2>
                <p className="text-xs text-[#475569]">
                  Accounts temporarily locked after exceeding failed login attempts. Clear lockout immediately after verifying the user.
                </p>
              </div>
            </div>

            {lockedUsers.length === 0 ? (
              <div className="text-xs text-[#64748B] py-3">
                No user accounts are currently rate-locked.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {lockedUsers.map((u) => (
                  <div
                    key={u.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#0B1F3A]">
                        {u.fullName} · {getRoleLabel(u.role)}
                      </div>
                      <div className="font-mono text-[#B91C1C] mt-0.5">
                        {u.email} · {u.failedAttemptsInWindow} failed attempts
                        {u.lockedUntil ? ` · Locked until ${u.lockedUntil.slice(0, 16).replace('T', ' ')}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleUnlock(u)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl whitespace-nowrap"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Unlock Account</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setResetTarget({ user: u })}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-[#0B1F3A] border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-xl whitespace-nowrap"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Reset PIN</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recovery Tickets Queue */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                Forgot PIN / Username &amp; Sign-In Recovery Tickets ({filteredTickets.length})
              </h2>
              <p className="text-xs text-[#475569]">
                Inspect user-submitted troubleshooting tickets, verify exact registered sign-in usernames, issue temporary PINs, or resolve tickets.
              </p>
            </div>

            {filteredTickets.length === 0 ? (
              <div className="text-xs text-[#64748B] py-4">
                No recovery tickets match your current filter.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {filteredTickets.map((ticket) => {
                  const matched = findMatchedUser(ticket);
                  return (
                    <div key={ticket.id} className="py-4 space-y-3 text-xs">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-[#0B1F3A]">{ticket.id}</span>
                            <span className="text-[#CBD5E1]">|</span>
                            <span className="font-semibold text-[#0F766E]">
                              {ticket.issueType.replace(/_/g, ' ').toUpperCase()}
                            </span>
                            <span className="text-[#CBD5E1]">|</span>
                            <span
                              className={`font-semibold ${
                                ticket.status === 'Open'
                                  ? 'text-[#B45309]'
                                  : ticket.status === 'Resolved'
                                  ? 'text-[#0F766E]'
                                  : 'text-[#64748B]'
                              }`}
                            >
                              {ticket.status}
                            </span>
                          </div>
                          <div className="text-[#334155]">
                            Provided Identifier: <strong className="font-mono">{ticket.identifierProvided}</strong>
                            {ticket.fullNameProvided && ` · Name: ${ticket.fullNameProvided}`}
                            {` · Contact: ${ticket.contactEmailOrPhone}`}
                          </div>
                          {ticket.notes && (
                            <p className="text-[#475569] italic">"{ticket.notes}"</p>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                          {ticket.createdAt.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>

                      {matched ? (
                        <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="font-semibold text-[#0B1F3A]">
                              Matched Account: {matched.fullName} ({getRoleLabel(matched.role)} · {matched.verificationStatus})
                            </div>
                            <div className="font-mono text-[#334155]">
                              Exact Sign-In Email: <strong>{matched.email}</strong>
                              {matched.nationalId ? ` · National ID: ${matched.nationalId}` : ''}
                              {matched.admissionNumber ? ` · Adm No: ${matched.admissionNumber}` : ''}
                              {matched.staffNumber ? ` · Staff PF: ${matched.staffNumber}` : ''}
                              {matched.isRateLocked ? ' · RATE LOCKED' : ''}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {matched.isRateLocked && (
                              <button
                                type="button"
                                onClick={() => handleUnlock(matched)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-[#0F766E] rounded-lg whitespace-nowrap"
                              >
                                <LockOpen className="w-3.5 h-3.5" />
                                <span>Unlock</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setResetTarget({ user: matched, ticketId: ticket.id })
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-[#0B1F3A] rounded-lg whitespace-nowrap"
                            >
                              <KeyRound className="w-3.5 h-3.5 text-[#C9A227]" />
                              <span>Reset PIN / Password</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E]">
                          No automatic account match for "{ticket.identifierProvided}". Search manually in the Users &amp; RBAC tab.
                        </div>
                      )}

                      {ticket.status === 'Open' ? (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={ticketNotes[ticket.id] || ''}
                            onChange={(e) =>
                              setTicketNotes((prev) => ({
                                ...prev,
                                [ticket.id]: e.target.value,
                              }))
                            }
                            placeholder="Resolution note (e.g. Confirmed sign-in username via callback)"
                            className="flex-1 px-3 py-1.5 bg-white border border-[#CBD5E1] rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              resolveTicket.mutate({
                                ticketId: ticket.id,
                                status: 'Resolved',
                                resolutionNote:
                                  ticketNotes[ticket.id] || 'Resolved by System Admin.',
                              })
                            }
                            className="px-3.5 py-1.5 font-semibold text-white bg-[#0F766E] rounded-lg whitespace-nowrap shrink-0"
                          >
                            Mark Resolved
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              resolveTicket.mutate({
                                ticketId: ticket.id,
                                status: 'Dismissed',
                                resolutionNote:
                                  ticketNotes[ticket.id] || 'Dismissed by System Admin.',
                              })
                            }
                            className="px-3.5 py-1.5 font-semibold text-[#475569] border border-[#CBD5E1] rounded-lg whitespace-nowrap shrink-0"
                          >
                            Dismiss
                          </button>
                        </div>
                      ) : (
                        <div className="text-[#475569] font-mono">
                          Closed by {ticket.resolvedBy || 'System Admin'} ·{' '}
                          {ticket.resolutionNote || 'No note'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: APPROVALS HUB (ADVOCATES & STAFF MEMBERS) */}
      {activeTab === 'approvals' && (
        <div className="space-y-6">
          {/* Section A: Staff Access Requests */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                Pending Commission Staff Member Requests ({pendingStaffUsers.length})
              </h2>
              <p className="text-xs text-[#475569]">
                Verify Staff / PF credentials and approve division access for ACC Officers, Investigators, IHADR Mediators, and ADT Prosecutors.
              </p>
            </div>

            {pendingStaffUsers.length === 0 ? (
              <div className="text-xs text-[#64748B] py-3">
                No pending staff access requests right now.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {pendingStaffUsers.map((u) => (
                  <div key={u.id} className="py-4 space-y-3 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-[#0B1F3A]">{u.fullName}</div>
                        <div className="font-mono text-[#475569] mt-0.5">
                          {u.email} · {u.phone} · Staff/PF: {u.staffNumber || 'N/A'} · Requested:{' '}
                          <strong className="text-[#0F766E]">
                            {getRoleLabel(u.requestedStaffRole || 'acc_officer')}
                          </strong>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-[#B45309] font-semibold">
                        Pending System Admin Approval
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <select
                        value={staffRoleChoice[u.id] || u.requestedStaffRole || 'acc_officer'}
                        onChange={(e) =>
                          setStaffRoleChoice((prev) => ({
                            ...prev,
                            [u.id]: e.target.value as UserRole,
                          }))
                        }
                        className="px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl"
                      >
                        {ALL_STAFF_ROLES.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={reviewNotes[u.id] || ''}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({ ...prev, [u.id]: e.target.value }))
                        }
                        placeholder="Approval / rejection note (optional)"
                        className="md:col-span-2 px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleStaffDecision(u, 'Approved')}
                        disabled={reviewStaff.isPending}
                        className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl whitespace-nowrap"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Approve &amp; Activate Staff Account</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStaffDecision(u, 'Rejected')}
                        disabled={reviewStaff.isPending}
                        className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] rounded-xl whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Decline Request</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section B: Advocate Verification Applications */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                Advocate Onboarding Applications ({applications.length})
              </h2>
              <p className="text-xs text-[#475569]">
                Inspect National ID, Admission Certificate, Practicing Certificate, and Gemini AI verification scores before granting Advocate Dashboard access.
              </p>
            </div>

            {applications.length === 0 ? (
              <div className="text-xs text-[#64748B] py-3">
                No advocate verification applications submitted yet.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {applications.map((app) => (
                  <div key={app.id} className="py-5 space-y-3 text-xs">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-[#0B1F3A] flex items-center gap-2">
                          <span>{app.fullName}</span>
                          <span className="font-mono text-xs text-[#0F766E]">
                            ({app.admissionNumber})
                          </span>
                        </div>
                        <div className="text-[#475569] mt-0.5">
                          ID: <strong className="font-mono">{app.nationalId}</strong> · LSK Member:{' '}
                          <strong className="font-mono">{app.lskMembershipNumber}</strong> · PC:{' '}
                          <strong className="font-mono">{app.lskNumber}</strong> · {app.lawFirm} ({app.county})
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold ${
                          app.status === 'Approved'
                            ? 'text-[#0F766E]'
                            : app.status === 'Pending'
                            ? 'text-[#B45309]'
                            : 'text-[#B91C1C]'
                        }`}
                      >
                        {app.status.toUpperCase()}
                      </span>
                    </div>

                    {/* Signed Evidence Document Links */}
                    <div className="flex flex-wrap gap-3 text-xs">
                      {[
                        { label: 'National ID Doc', doc: app.documents.identificationDoc },
                        { label: 'Admission Cert', doc: app.documents.admissionCert },
                        { label: 'Practicing Cert', doc: app.documents.practicingCert },
                      ].map((item) => (
                        <a
                          key={item.label}
                          href={item.doc.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] hover:border-[#0F766E] text-[#0B1F3A] font-medium"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-[#0F766E]" />
                          <span>
                            {item.label} ({item.doc.sizeKb} KB)
                          </span>
                        </a>
                      ))}
                    </div>

                    {/* AI Verification Insight */}
                    {app.aiVerification ? (
                      <div className="p-3.5 rounded-xl bg-[#F0FDFA] border border-[#99F6E4] space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[#0F766E]">
                          <span className="inline-flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>
                              AI Confidence: {app.aiVerification.overallConfidenceScore}% · Identity Match:{' '}
                              {app.aiVerification.identityMatchScore}%
                            </span>
                          </span>
                          <span className="font-mono">{app.aiVerification.recommendation}</span>
                        </div>
                        <p className="text-[#334155]">{app.aiVerification.summary}</p>
                        {app.aiVerification.missingInformation.length > 0 && (
                          <div className="text-[#B45309]">
                            Missing / Attention: {app.aiVerification.missingInformation.join(', ')}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-[#64748B]">
                        {app.aiVerificationError
                          ? `AI Note: ${app.aiVerificationError}`
                          : 'AI document check not yet run.'}
                      </div>
                    )}

                    {/* Controls */}
                    {app.status === 'Pending' ? (
                      <div className="flex flex-col md:flex-row gap-2.5 pt-1">
                        <input
                          type="text"
                          value={reviewNotes[app.id] || ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({ ...prev, [app.id]: e.target.value }))
                          }
                          placeholder="Verification review note..."
                          className="flex-1 px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl"
                        />
                        <button
                          type="button"
                          onClick={() => aiVerifyAdvocate.mutate(app.id)}
                          disabled={aiVerifyAdvocate.isPending}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-[#0B1F3A] border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-xl whitespace-nowrap shrink-0"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#0F766E]" />
                          <span>Run AI Verification</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdvocateDecision(app, 'Approved')}
                          disabled={reviewAdvocate.isPending}
                          className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl whitespace-nowrap shrink-0"
                        >
                          <BadgeCheck className="w-3.5 h-3.5" />
                          <span>Approve Advocate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdvocateDecision(app, 'Rejected')}
                          disabled={reviewAdvocate.isPending}
                          className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] rounded-xl whitespace-nowrap shrink-0"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-[#475569]">
                        <span>
                          Reviewed by {app.reviewedBy || 'System Admin'} ·{' '}
                          {app.reviewNote || 'No note'}
                        </span>
                        {app.advocateId && (
                          <button
                            type="button"
                            onClick={() => onViewAdvocateProfile(app.advocateId!)}
                            className="font-semibold text-[#0F766E] hover:underline"
                          >
                            View Advocate Integrity Profile →
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section C: Direct Staff Account Provisioning */}
          <form
            onSubmit={handleProvisionStaff}
            className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#0F766E]" />
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                Directly Provision Verified Commission Staff Account
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <input
                type="text"
                required
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                placeholder="Full Name"
                className="px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl"
              />
              <input
                type="email"
                required
                value={newStaffEmail}
                onChange={(e) => setNewStaffEmail(e.target.value)}
                placeholder="officer@acc.go.ke"
                className="px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl"
              />
              <input
                type="text"
                required
                value={newStaffPhone}
                onChange={(e) => setNewStaffPhone(e.target.value)}
                placeholder="+2547..."
                className="px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl font-mono"
              />
              <select
                value={newStaffRole}
                onChange={(e) => setNewStaffRole(e.target.value as UserRole)}
                className="px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl"
              >
                {ALL_STAFF_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
              <input
                type="password"
                required
                minLength={8}
                value={newStaffPassword}
                onChange={(e) => setNewStaffPassword(e.target.value)}
                placeholder="Initial Password (8+ chars)"
                className="px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={provisionUser.isPending}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {provisionUser.isPending ? 'Creating Account...' : 'Create Staff Account'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 4: ALL USERS & RBAC ROSTER */}
      {activeTab === 'users' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                All Platform Accounts &amp; RBAC Directory ({filteredUsers.length})
              </h2>
              <p className="text-xs text-[#475569]">
                Inspect login usernames, modify role clearances, suspend or verify accounts, unlock brute-force lockouts, and issue PIN resets.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="py-2.5 pr-4 font-semibold">User &amp; Identifiers</th>
                  <th className="py-2.5 pr-4 font-semibold">Role</th>
                  <th className="py-2.5 pr-4 font-semibold">Status</th>
                  <th className="py-2.5 text-right font-semibold">Admin Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 pr-4">
                      <div className="font-bold text-[#0B1F3A]">{u.fullName}</div>
                      <div className="font-mono text-[#475569]">
                        {u.email} · {u.phone}
                      </div>
                      {(u.nationalId || u.admissionNumber || u.staffNumber) && (
                        <div className="font-mono text-[11px] text-[#0F766E]">
                          {u.nationalId ? `ID:${u.nationalId} ` : ''}
                          {u.admissionNumber ? `Adm:${u.admissionNumber} ` : ''}
                          {u.staffNumber ? `PF:${u.staffNumber}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <select
                        value={u.role}
                        disabled={u.id === currentUser.id}
                        onChange={(e) =>
                          updateUserRole.mutate({
                            userId: u.id,
                            role: e.target.value as UserRole,
                          })
                        }
                        className="px-2.5 py-1.5 bg-white border border-[#CBD5E1] rounded-lg text-xs"
                      >
                        {ALL_ROLES.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 pr-4 font-mono">
                      <div
                        className={`font-semibold ${
                          u.isRateLocked
                            ? 'text-[#B91C1C]'
                            : u.verificationStatus === 'Verified'
                            ? 'text-[#0F766E]'
                            : u.verificationStatus === 'Pending'
                            ? 'text-[#B45309]'
                            : 'text-[#B91C1C]'
                        }`}
                      >
                        {u.isRateLocked ? 'RATE LOCKED' : u.verificationStatus}
                      </div>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {u.isRateLocked && (
                          <button
                            type="button"
                            onClick={() => handleUnlock(u)}
                            className="px-2.5 py-1 font-semibold text-white bg-[#0F766E] rounded-lg whitespace-nowrap"
                          >
                            Unlock
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setResetTarget({ user: u })}
                          className="px-2.5 py-1 font-semibold text-[#0B1F3A] border border-[#CBD5E1] hover:bg-white rounded-lg whitespace-nowrap"
                        >
                          Reset PIN
                        </button>
                        {u.id !== currentUser.id && (
                          <button
                            type="button"
                            onClick={() =>
                              updateStatus.mutate({
                                userId: u.id,
                                verificationStatus:
                                  u.verificationStatus === 'Verified'
                                    ? 'Unverified'
                                    : 'Verified',
                                note:
                                  u.verificationStatus === 'Verified'
                                    ? 'Suspended by System Admin.'
                                    : 'Reactivated by System Admin.',
                              })
                            }
                            className={`px-2.5 py-1 font-semibold rounded-lg whitespace-nowrap ${
                              u.verificationStatus === 'Verified'
                                ? 'text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2]'
                                : 'text-[#0F766E] border border-[#99F6E4] hover:bg-[#F0FDFA]'
                            }`}
                          >
                            {u.verificationStatus === 'Verified' ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: ALL CASES & SECURITY AUDIT MONITOR */}
      {activeTab === 'cases_security' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
              All Commission Cases ({filteredCases.length})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                    <th className="py-2.5 pr-4 font-semibold">File &amp; Tracking</th>
                    <th className="py-2.5 pr-4 font-semibold">Complainant &amp; Advocate</th>
                    <th className="py-2.5 pr-4 font-semibold">Stage</th>
                    <th className="py-2.5 pr-4 font-semibold">Severity</th>
                    <th className="py-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredCases.map((c) => (
                    <tr key={c.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 pr-4 font-mono">
                        <div className="font-bold text-[#0B1F3A]">{c.fileRefNo}</div>
                        <div className="text-[#64748B]">{c.trackingCode}</div>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-[#0B1F3A]">{c.complainantName}</div>
                        <div className="text-[#475569]">
                          vs. {c.respondentNameRaw} ({c.county})
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-[#0F766E] font-semibold">
                        {c.status.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 pr-4 font-mono tabular-nums">
                        {c.severity || 'Medium'} ({c.priorityScore ?? 50})
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenDossier(c.id)}
                          className="px-3 py-1.5 font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-lg whitespace-nowrap"
                        >
                          Open Dossier
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
              Live Security Audit Stream ({securityLogs.length})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                    <th className="py-2.5 pr-4 font-semibold">Timestamp</th>
                    <th className="py-2.5 pr-4 font-semibold">Event</th>
                    <th className="py-2.5 pr-4 font-semibold">Actor</th>
                    <th className="py-2.5 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {securityLogs.slice(0, 40).map((ev) => (
                    <tr key={ev.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 pr-4 font-mono text-[#64748B] whitespace-nowrap tabular-nums">
                        {ev.createdAt.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td
                        className={`py-2.5 pr-4 font-mono font-semibold whitespace-nowrap ${
                          ev.severity === 'critical'
                            ? 'text-[#B91C1C]'
                            : ev.severity === 'warning'
                            ? 'text-[#B45309]'
                            : 'text-[#0F766E]'
                        }`}
                      >
                        {ev.eventType}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-[#0B1F3A]">
                        {ev.actorEmail || 'anonymous'}
                      </td>
                      <td className="py-2.5 text-[#475569]">{ev.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
