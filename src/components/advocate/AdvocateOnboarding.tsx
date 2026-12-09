import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Upload,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { setAccessToken } from '../../lib/api';
import { isStaffRole } from '../../lib/caseHelpers';
import {
  useAdvocateApplicationsQuery,
  useRegisterAdvocateMutation,
  useReviewApplicationMutation,
  useRunAiVerifyApplicationMutation,
} from '../../services/advocates.service';
import { AdvocateApplication, Language, ScreenRoute, UserProfile } from '../../types/acc';

interface AdvocateOnboardingProps {
  lang: Language;
  currentUser: UserProfile | null;
  onAuthenticated: (user: UserProfile) => void;
  onNavigate?: (screen: ScreenRoute) => void;
}

const onboardingSchema = z.object({
  nationalId: z.string().min(5, 'National ID Number is required'),
  fullName: z.string().min(3, 'Full legal name is required'),
  email: z.string().email('Enter a valid email address'),
  phone: z.string().optional(),
  password: z.string().optional(),
  admissionNumber: z.string().min(3, 'Advocate Admission Number is required'),
  lskMembershipNumber: z.string().min(3, 'Law Society membership number is required'),
  lskNumber: z.string().min(4, 'Practicing certificate number is required'),
  lawFirm: z.string().min(2, 'Law firm or chambers name is required'),
  practiceArea: z.string().min(3, 'Practice area is required'),
  county: z.string().min(2, 'County of practice is required'),
  yearsOfPractice: z.number().min(0).max(65),
});

type OnboardingFormValues = z.infer<typeof onboardingSchema>;

const WORKFLOW_STEPS = [
  'Professional Registration',
  'Pending Verification',
  'AI Verification + Admin Review',
  'Advocate Role & Dashboard Enabled',
];

function AiVerificationPanel({
  app,
  isAdmin,
  onReverify,
  isRunning,
}: {
  app: AdvocateApplication;
  isAdmin: boolean;
  onReverify: () => void;
  isRunning: boolean;
}) {
  const ai = app.aiVerification;

  return (
    <div className="bg-white border border-[#CBD5E1] rounded-xl p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A]">
          <Bot className="w-4 h-4 text-[#0F766E]" />
          <span>Gemini AI Document &amp; Identity Verification Assistant</span>
        </div>
        {isAdmin && (
          <button
            type="button"
            disabled={isRunning}
            onClick={onReverify}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[#0B1F3A] bg-[#F8FAFC] border border-[#CBD5E1] hover:border-[#0F766E] rounded-lg whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
            <span>{isRunning ? 'Verifying Documents...' : 'Run AI Verification Check'}</span>
          </button>
        )}
      </div>

      {app.aiVerificationError && !ai && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] rounded-lg p-3 text-xs">
          AI Verification Notice: {app.aiVerificationError}
        </div>
      )}

      {!ai ? (
        <div className="text-xs text-[#64748B]">
          No AI verification report generated yet. System Admin can trigger AI document cross-verification above.
        </div>
      ) : (
        <div className="space-y-3 text-xs">
          {/* Confidence Scores */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="surface-inset rounded-lg p-3">
              <div className="text-[#64748B]">Overall Confidence</div>
              <div className="font-mono text-lg font-bold text-[#0F766E] tabular-nums mt-0.5">
                {ai.overallConfidenceScore}%
              </div>
            </div>
            <div className="surface-inset rounded-lg p-3">
              <div className="text-[#64748B]">Identity Match Score</div>
              <div className="font-mono text-lg font-bold text-[#0B1F3A] tabular-nums mt-0.5">
                {ai.identityMatchScore}%
              </div>
            </div>
            <div className="surface-inset rounded-lg p-3">
              <div className="text-[#64748B]">Document Integrity</div>
              <div className="font-mono text-lg font-bold text-[#0B1F3A] tabular-nums mt-0.5">
                {ai.documentAuthenticityScore}%
              </div>
            </div>
          </div>

          <p className="text-[#334155] leading-relaxed">{ai.summary}</p>

          {/* Identity Cross-Match Matrix */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {(
              [
                ['Full Name', ai.matchedDetails.fullNameMatches],
                ['National ID', ai.matchedDetails.nationalIdMatches],
                ['Admission No.', ai.matchedDetails.admissionNumberMatches],
                ['Practicing Cert', ai.matchedDetails.practicingCertMatches],
                ['LSK Membership', ai.matchedDetails.lskMembershipMatches],
              ] as const
            ).map(([label, matched]) => (
              <div
                key={label}
                className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-1 ${
                  matched
                    ? 'bg-[#F0FDFA] border-[#99F6E4] text-[#0F766E]'
                    : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                }`}
              >
                <span className="font-semibold truncate">{label}</span>
                {matched ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                )}
              </div>
            ))}
          </div>

          {/* Per-document inspection */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {(
              [
                ['National ID Doc', ai.documentChecks.nationalIdDoc],
                ['Admission Certificate', ai.documentChecks.admissionCertDoc],
                ['Practicing Certificate', ai.documentChecks.practicingCertDoc],
              ] as const
            ).map(([title, check]) => (
              <div key={title} className="surface-inset rounded-lg p-2.5 space-y-1">
                <div className="font-semibold text-[#0B1F3A] flex items-center justify-between">
                  <span>{title}</span>
                  <span className={check.valid ? 'text-[#0F766E]' : 'text-[#B91C1C]'}>
                    {check.valid ? 'Verified' : 'Flagged'}
                  </span>
                </div>
                <p className="text-[11px] text-[#475569]">{check.summary}</p>
              </div>
            ))}
          </div>

          {/* Highlighted Missing Information */}
          {ai.missingInformation.length > 0 && (
            <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-lg p-3 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>AI Highlighted Missing / Discrepant Information:</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                {ai.missingInformation.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] text-[#64748B]">
            <span>
              AI Advisory Recommendation:{' '}
              <strong className="text-[#0B1F3A]">
                {ai.recommendation.replace(/_/g, ' ')}
              </strong>
            </span>
            <span className="font-mono">Model: {ai.modelVersion}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdvocateOnboarding({
  currentUser,
  onAuthenticated,
  onNavigate,
}: AdvocateOnboardingProps) {
  const isStaff = isStaffRole(currentUser?.role);
  const isAdmin = currentUser?.role === 'admin';
  const { data: applications = [] } = useAdvocateApplicationsQuery(Boolean(currentUser));
  const registerMutation = useRegisterAdvocateMutation();
  const reviewMutation = useReviewApplicationMutation();
  const aiVerifyMutation = useRunAiVerifyApplicationMutation();

  const [practicingCertFile, setPracticingCertFile] = useState<File | null>(null);
  const [admissionCertFile, setAdmissionCertFile] = useState<File | null>(null);
  const [idDocFile, setIdDocFile] = useState<File | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedApp, setSubmittedApp] = useState<AdvocateApplication | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const form = useForm<OnboardingFormValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      nationalId: currentUser?.nationalId || '',
      fullName: currentUser?.fullName || '',
      email: currentUser?.email || '',
      phone: currentUser?.phone || '+2547',
      password: '',
      admissionNumber: currentUser?.admissionNumber || '',
      lskMembershipNumber: currentUser?.lskMembershipNumber || '',
      lskNumber: '',
      lawFirm: '',
      practiceArea: 'Conveyancing & Commercial Practice',
      county: 'Nairobi',
      yearsOfPractice: 5,
    },
  });

  const onSubmit = async (values: OnboardingFormValues) => {
    setSubmitError(null);
    if (!currentUser && (!values.password || values.password.length < 8)) {
      setSubmitError('Create a password of at least 8 characters for your Advocate authentication.');
      return;
    }
    if (!practicingCertFile || !admissionCertFile || !idDocFile) {
      setSubmitError(
        'Please upload all three required documents: National ID, Admission Certificate, and Practicing Certificate.'
      );
      return;
    }

    const fd = new FormData();
    Object.entries(values).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        fd.append(k, String(v));
      }
    });
    fd.append('practicingCert', practicingCertFile, practicingCertFile.name);
    fd.append('admissionCert', admissionCertFile, admissionCertFile.name);
    fd.append('identificationDoc', idDocFile, idDocFile.name);

    try {
      const res = await registerMutation.mutateAsync(fd);
      if (res.token && res.user) {
        setAccessToken(res.token);
        onAuthenticated(res.user);
      }
      setSubmittedApp(res.application);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to submit Advocate verification application.'
      );
    }
  };

  const handleAdminDecision = async (id: string, decision: 'Approved' | 'Rejected') => {
    setSubmitError(null);
    try {
      await reviewMutation.mutateAsync({
        id,
        decision,
        reviewNote:
          reviewNotes[id]?.trim() ||
          (decision === 'Approved'
            ? 'Verified National ID, Admission Certificate & Practicing Certificate. Advocate role approved.'
            : 'Documents incomplete or failed identity cross-match.'),
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to record System Admin decision.');
    }
  };

  const activeApplication = submittedApp || applications[0] || null;
  const activeWorkflowIdx = !activeApplication
    ? -1
    : activeApplication.status === 'Approved'
    ? 3
    : 2;

  const isApprovedAdvocate =
    currentUser?.role === 'advocate' && currentUser?.verificationStatus === 'Verified';
  const hasPendingApplication =
    !isStaff && (activeApplication?.status === 'Pending' || currentUser?.verificationStatus === 'Pending');

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header & Verification Workflow Pipeline */}
      <div className="glass-navy text-white rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#C9A227]">
              <UserCheck className="w-4 h-4" />
              <span>Advocate Professional Authentication &amp; Verification</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">
              {isAdmin
                ? 'System Admin · Advocate Verification Review'
                : 'Advocate Registration & Verification Status'}
            </h1>
            <p className="text-xs sm:text-sm text-[#CBD5E1] max-w-2xl">
              Advocates authenticate exclusively using National ID Number and Advocate Admission Number. AI assists document verification; System Admin issues final approval before enabling Advocate Dashboard access.
            </p>
          </div>

          {activeApplication && (
            <div className="bg-white/10 border border-white/15 rounded-xl px-4 py-3 text-xs shrink-0">
              <div className="text-[#CBD5E1]">Verification Status</div>
              <div className="font-mono text-base font-bold text-[#C9A227] mt-0.5">
                {activeApplication.status === 'Pending'
                  ? 'Pending Verification'
                  : activeApplication.status}{' '}
                · {activeApplication.admissionNumber}
              </div>
            </div>
          )}
        </div>

        {/* Workflow Pipeline */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2 border-t border-white/15">
          {WORKFLOW_STEPS.map((label, idx) => {
            const done = activeWorkflowIdx >= idx;
            return (
              <div
                key={label}
                className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold border flex items-center justify-between gap-2 ${
                  done
                    ? 'bg-[#0F766E]/40 border-[#5EEAD4]/50 text-white'
                    : 'bg-white/5 border-white/10 text-[#CBD5E1]'
                }`}
              >
                <span className="truncate">
                  0{idx + 1}. {label}
                </span>
                {done ? (
                  <CheckCircle2 className="w-4 h-4 text-[#5EEAD4] shrink-0" />
                ) : (
                  <Clock className="w-3.5 h-3.5 opacity-60 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {submitError && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Approved Advocate Banner */}
      {isApprovedAdvocate && onNavigate && (
        <div className="bg-[#F0FDFA] border border-[#99F6E4] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0F766E]">
              <BadgeCheck className="w-4 h-4" />
              <span>Verified Advocate Role Active</span>
            </div>
            <p className="text-xs text-[#334155]">
              Your professional credentials have been approved by System Admin. Your Advocate Dashboard is now enabled.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('advocate_dashboard')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl whitespace-nowrap shrink-0"
          >
            <span>Open Advocate Dashboard</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pending Verification Card for Applicant */}
      {hasPendingApplication && activeApplication && (
        <div className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] px-3 py-1 rounded-lg">
                <Clock className="w-3.5 h-3.5" />
                <span>Status: Pending Verification</span>
              </div>
              <h2 className="font-display text-lg font-bold text-[#0B1F3A] mt-2">
                {activeApplication.fullName} · Admission {activeApplication.admissionNumber}
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                National ID: <span className="font-mono">{activeApplication.nationalId}</span> · LSK Membership:{' '}
                <span className="font-mono">{activeApplication.lskMembershipNumber}</span> · PC:{' '}
                <span className="font-mono">{activeApplication.lskNumber}</span>
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 rounded-xl shrink-0">
              <Lock className="w-4 h-4 text-[#0F766E]" />
              <span>Advocate Dashboard locked pending System Admin approval</span>
            </div>
          </div>

          <AiVerificationPanel
            app={activeApplication}
            isAdmin={false}
            isRunning={false}
            onReverify={() => {}}
          />
        </div>
      )}

      {/* System Admin Verification & Approval Queue */}
      {isStaff && (
        <div className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B1F3A] flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#0F766E]" />
                <span>System Admin Advocate Verification Queue</span>
              </h2>
              <p className="text-xs text-[#64748B]">
                AI verifies uploaded documents, matches identity details, generates confidence scores, and flags missing info. Only System Admin grants final approval.
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-[#0B1F3A] tabular-nums">
              {applications.length} application(s)
            </span>
          </div>

          {applications.length === 0 ? (
            <div className="surface-inset rounded-xl p-6 text-xs text-[#64748B] text-center">
              No advocate onboarding applications submitted yet.
            </div>
          ) : (
            <div className="space-y-5">
              {applications.map((app) => (
                <div key={app.id} className="surface-inset rounded-xl p-5 space-y-4 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-display text-base font-bold text-[#0B1F3A]">
                        {app.fullName} ·{' '}
                        <span className="font-mono text-[#0F766E]">{app.admissionNumber}</span>
                      </div>
                      <div className="text-[#475569] mt-0.5">
                        ID: <span className="font-mono">{app.nationalId}</span> · LSK Member:{' '}
                        <span className="font-mono">{app.lskMembershipNumber}</span> · PC:{' '}
                        <span className="font-mono">{app.lskNumber}</span> · {app.lawFirm} ({app.practiceArea})
                      </div>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-lg font-mono font-semibold border shrink-0 ${
                        app.status === 'Approved'
                          ? 'bg-[#F0FDFA] border-[#99F6E4] text-[#0F766E]'
                          : app.status === 'Rejected'
                          ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                          : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                      }`}
                    >
                      {app.status === 'Pending' ? 'Pending Verification' : app.status}
                    </span>
                  </div>

                  {/* Signed Document Inspection Links */}
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ['National ID', app.documents.identificationDoc],
                        ['Admission Certificate', app.documents.admissionCert],
                        ['Practicing Certificate', app.documents.practicingCert],
                      ] as const
                    ).map(([label, doc]) => (
                      <a
                        key={label}
                        href={doc.signedUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#CBD5E1] rounded-lg hover:border-[#0F766E] text-[#0B1F3A] font-medium"
                      >
                        <FileCheck2 className="w-3.5 h-3.5 text-[#0F766E]" />
                        <span>
                          {label} ({doc.fileName})
                        </span>
                        <ExternalLink className="w-3 h-3 text-[#64748B]" />
                      </a>
                    ))}
                  </div>

                  {/* AI Assistance Breakdown */}
                  <AiVerificationPanel
                    app={app}
                    isAdmin={isAdmin}
                    isRunning={aiVerifyMutation.isPending}
                    onReverify={() => aiVerifyMutation.mutate(app.id)}
                  />

                  {/* Final Approval Controls (System Admin ONLY) */}
                  {app.status === 'Pending' && isAdmin && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-[#E2E8F0]">
                      <input
                        type="text"
                        value={reviewNotes[app.id] || ''}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({ ...prev, [app.id]: e.target.value }))
                        }
                        placeholder="System Admin approval / rejection note..."
                        className="flex-1 px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg"
                      />
                      <button
                        type="button"
                        disabled={reviewMutation.isPending}
                        onClick={() => handleAdminDecision(app.id, 'Approved')}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-lg whitespace-nowrap"
                      >
                        <BadgeCheck className="w-3.5 h-3.5" />
                        <span>Approve &amp; Enable Advocate Role</span>
                      </button>
                      <button
                        type="button"
                        disabled={reviewMutation.isPending}
                        onClick={() => handleAdminDecision(app.id, 'Rejected')}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 font-semibold text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] rounded-lg whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  )}

                  {app.status === 'Pending' && !isAdmin && (
                    <div className="text-[#64748B] italic border-t border-[#E2E8F0] pt-2">
                      Read-only preview: Final Advocate role approval is restricted to System Admin.
                    </div>
                  )}

                  {app.reviewNote && (
                    <div className="text-[#475569] italic">
                      Admin Decision Note ({app.reviewedBy}): {app.reviewNote}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Advocate Registration Application Form */}
      {!isStaff && !hasPendingApplication && !isApprovedAdvocate && (
        <form onSubmit={form.handleSubmit(onSubmit)} className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
          {/* Section 1: Personal Identity Info */}
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-2">
              1. Personal Identity Information
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  National ID Number *
                </label>
                <input
                  type="text"
                  {...form.register('nationalId')}
                  placeholder="24591023"
                  className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                />
                {form.formState.errors.nationalId && (
                  <p className="text-[11px] text-[#DC2626] mt-1">
                    {form.formState.errors.nationalId.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Full Legal Name *
                </label>
                <input
                  type="text"
                  {...form.register('fullName')}
                  placeholder="Wanjiku Kamau"
                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                />
                {form.formState.errors.fullName && (
                  <p className="text-[11px] text-[#DC2626] mt-1">
                    {form.formState.errors.fullName.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  {...form.register('email')}
                  placeholder="advocate@chambers.co.ke"
                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                />
                {form.formState.errors.email && (
                  <p className="text-[11px] text-[#DC2626] mt-1">
                    {form.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Mobile Phone
                </label>
                <input
                  type="text"
                  {...form.register('phone')}
                  placeholder="+254722111222"
                  className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                />
              </div>
            </div>

            {!currentUser && (
              <div className="max-w-md">
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Portal Password (min 8 chars, paired with National ID &amp; Admission No.) *
                </label>
                <input
                  type="password"
                  {...form.register('password')}
                  placeholder="Used with your National ID & Admission No. to sign in"
                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                />
              </div>
            )}
          </div>

          {/* Section 2: Professional Info */}
          <div className="space-y-4 pt-2 border-t border-[#E2E8F0]">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-2">
              2. Professional &amp; Law Society Information
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Admission Number *
                </label>
                <input
                  type="text"
                  {...form.register('admissionNumber')}
                  placeholder="ADM/2018/4921"
                  className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                />
                {form.formState.errors.admissionNumber && (
                  <p className="text-[11px] text-[#DC2626] mt-1">
                    {form.formState.errors.admissionNumber.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Law Society Membership Number *
                </label>
                <input
                  type="text"
                  {...form.register('lskMembershipNumber')}
                  placeholder="LSK/2018/14520"
                  className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                />
                {form.formState.errors.lskMembershipNumber && (
                  <p className="text-[11px] text-[#DC2626] mt-1">
                    {form.formState.errors.lskMembershipNumber.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Practicing Certificate Number *
                </label>
                <input
                  type="text"
                  {...form.register('lskNumber')}
                  placeholder="P.105/8921/18"
                  className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                />
                {form.formState.errors.lskNumber && (
                  <p className="text-[11px] text-[#DC2626] mt-1">
                    {form.formState.errors.lskNumber.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Law Firm *
                </label>
                <input
                  type="text"
                  {...form.register('lawFirm')}
                  placeholder="Kamau & Associates Advocates"
                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                />
                {form.formState.errors.lawFirm && (
                  <p className="text-[11px] text-[#DC2626] mt-1">
                    {form.formState.errors.lawFirm.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Practice Area *
                </label>
                <input
                  type="text"
                  {...form.register('practiceArea')}
                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                />
                {form.formState.errors.practiceArea && (
                  <p className="text-[11px] text-[#DC2626] mt-1">
                    {form.formState.errors.practiceArea.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    County
                  </label>
                  <input
                    type="text"
                    {...form.register('county')}
                    className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Years Practiced
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={65}
                    {...form.register('yearsOfPractice', { valueAsNumber: true })}
                    className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Statutory Certificate Uploads */}
          <div className="space-y-4 pt-2 border-t border-[#E2E8F0]">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-2">
              3. Required Document Uploads (Verified by AI &amp; System Admin)
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {(
                [
                  {
                    label: 'National ID Copy',
                    file: idDocFile,
                    onPick: (f: File | null) => setIdDocFile(f),
                  },
                  {
                    label: 'Admission Certificate',
                    file: admissionCertFile,
                    onPick: (f: File | null) => setAdmissionCertFile(f),
                  },
                  {
                    label: 'Practicing Certificate',
                    file: practicingCertFile,
                    onPick: (f: File | null) => setPracticingCertFile(f),
                  },
                ] as const
              ).map((item) => (
                <label
                  key={item.label}
                  className="surface-inset rounded-xl p-4 flex flex-col justify-between gap-3 cursor-pointer hover:border-[#0F766E] transition-colors"
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-[#0B1F3A]">{item.label} *</div>
                    <div className="text-[#64748B] truncate font-mono">
                      {item.file ? item.file.name : 'Click to choose PDF / JPG / PNG'}
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-[#0F766E] font-semibold">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{item.file ? 'Replace File' : 'Upload Copy'}</span>
                  </div>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => item.onPick(e.target.files?.[0] ?? null)}
                    className="sr-only"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
            <p className="text-xs text-[#64748B]">
              Upon submission, your status is set to <strong>Pending Verification</strong>. Advocates cannot self-assign roles.
            </p>
            <button
              type="submit"
              disabled={registerMutation.isPending}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl min-h-[44px] disabled:opacity-60 whitespace-nowrap"
            >
              <BadgeCheck className="w-4 h-4 text-[#C9A227]" />
              <span>
                {registerMutation.isPending
                  ? 'Running AI Check & Submitting...'
                  : 'Submit for System Admin Verification'}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
