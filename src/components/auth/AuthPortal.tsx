import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AnimatePresence, motion } from 'motion/react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Gavel,
  HelpCircle,
  KeyRound,
  Lock,
  Scale,
  SearchCheck,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { setAccessToken } from '../../lib/api';
import { getRoleLabel } from '../../lib/caseHelpers';
import {
  AccountCheckResponse,
  authService,
  useBootstrapStatus,
} from '../../services/auth.service';
import { RecoveryIssueType, ScreenRoute, UserProfile, UserRole } from '../../types/acc';
import { PortalAuthRoleChoice } from '../home/LandingPage';
import { HumanVerificationBox } from './HumanVerificationBox';

interface AuthPortalProps {
  initialRole?: PortalAuthRoleChoice;
  initialMode?: 'login' | 'register';
  onAuthenticated: (user: UserProfile) => void;
  onNavigate: (screen: ScreenRoute) => void;
}

const standardLoginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'PIN or Password is required'),
});

const advocateLoginSchema = z.object({
  nationalId: z.string().min(5, 'National ID Number is required'),
  admissionNumber: z.string().min(3, 'Advocate Admission Number is required'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  fullName: z.string().min(3, 'Full legal name is required'),
  email: z.string().email('Enter a valid email address'),
  phone: z.string().min(9, 'Enter a valid Kenyan mobile number'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

const staffRequestSchema = z.object({
  fullName: z.string().min(3, 'Full legal name is required'),
  email: z.string().email('Enter an official Commission email'),
  phone: z.string().min(9, 'Enter a valid phone number'),
  staffNumber: z.string().min(3, 'Staff / PF Number is required'),
  requestedStaffRole: z.enum([
    'acc_officer',
    'investigator',
    'mediator',
    'adt_prosecutor',
    'commissioner',
    'admin',
  ]),
  password: z.string().min(8, 'Password / PIN must be at least 8 characters'),
});

type StandardLoginForm = z.infer<typeof standardLoginSchema>;
type AdvocateLoginForm = z.infer<typeof advocateLoginSchema>;
type RegisterForm = z.infer<typeof registerSchema>;
type StaffRequestForm = z.infer<typeof staffRequestSchema>;

const OFFICIAL_DIVISIONS: { role: UserRole; label: string; desc: string }[] = [
  {
    role: 'admin',
    label: 'System Admin',
    desc: 'Approve advocates & staff, troubleshoot PIN/username tickets, manage RBAC',
  },
  {
    role: 'acc_officer',
    label: 'ACC Officer / Commissioner',
    desc: 'Registry intake, Section 53 notices, executive oversight',
  },
  {
    role: 'investigator',
    label: 'Investigator (Counsel)',
    desc: 'Review unmasked case files, evidence verification & legal analysis',
  },
  {
    role: 'mediator',
    label: 'IHADR Mediator',
    desc: 'In-House Alternative Dispute Resolution & amicable settlements',
  },
  {
    role: 'adt_prosecutor',
    label: 'ADT Prosecutor',
    desc: 'Affidavits of Charge & Advocates Disciplinary Tribunal prosecution',
  },
];

export function AuthPortal({
  initialRole = 'citizen',
  initialMode = 'login',
  onAuthenticated,
  onNavigate,
}: AuthPortalProps) {
  const { data: bootstrap } = useBootstrapStatus();
  const [selectedRole, setSelectedRole] = useState<PortalAuthRoleChoice>(initialRole);
  const [selectedOfficialDivision, setSelectedOfficialDivision] = useState<UserRole>('admin');
  const [citizenAction, setCitizenAction] = useState<'login' | 'register'>(initialMode);
  const [officialPanel, setOfficialPanel] = useState<'login' | 'request' | 'bootstrap'>('login');
  const [utilityDrawer, setUtilityDrawer] = useState<'none' | 'status_check' | 'recovery'>('none');

  const [humanCheck, setHumanCheck] = useState({ challengeToken: '', answer: '' });
  const [humanRefreshKey, setHumanRefreshKey] = useState(0);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Account Status Check state
  const [checkIdentifier, setCheckIdentifier] = useState('');
  const [checkLoading, setCheckLoading] = useState(false);
  const [checkResult, setCheckResult] = useState<AccountCheckResponse | null>(null);

  // Forgot PIN / Username Troubleshooting state
  const [recIssueType, setRecIssueType] = useState<RecoveryIssueType>('forgot_pin_password');
  const [recRole, setRecRole] = useState<UserRole | 'unknown'>('citizen');
  const [recIdentifier, setRecIdentifier] = useState('');
  const [recName, setRecName] = useState('');
  const [recContact, setRecContact] = useState('');
  const [recNotes, setRecNotes] = useState('');
  const [recLoading, setRecLoading] = useState(false);

  useEffect(() => {
    setSelectedRole(initialRole);
  }, [initialRole]);

  useEffect(() => {
    setCitizenAction(initialMode);
  }, [initialMode]);

  const bumpHumanChallenge = () => setHumanRefreshKey((k) => k + 1);

  const loginForm = useForm<StandardLoginForm>({
    resolver: zodResolver(standardLoginSchema),
    defaultValues: { email: '', password: '' },
  });

  const advocateLoginForm = useForm<AdvocateLoginForm>({
    resolver: zodResolver(advocateLoginSchema),
    defaultValues: { nationalId: '', admissionNumber: '', password: '' },
  });

  const registerForm = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', phone: '', password: '' },
  });

  const staffRequestForm = useForm<StaffRequestForm>({
    resolver: zodResolver(staffRequestSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '+2547',
      staffNumber: '',
      requestedStaffRole: 'acc_officer',
      password: '',
    },
  });

  const bootstrapForm = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', phone: '+254202224029', password: '' },
  });

  const handleRolePick = (role: PortalAuthRoleChoice) => {
    setSelectedRole(role);
    setErrorMsg(null);
    setSuccessMsg(null);
    setUtilityDrawer('none');
    setOfficialPanel('login');
  };

  const ensureHumanAnswered = (): boolean => {
    if (!humanCheck.challengeToken || !humanCheck.answer.trim()) {
      setErrorMsg('Please complete the "Are you human?" security check before continuing.');
      return false;
    }
    return true;
  };

  const handleLogin = async (values: StandardLoginForm) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!ensureHumanAnswered()) return;
    try {
      const res = await authService.login({
        authType: 'standard',
        email: values.email,
        password: values.password,
        humanChallengeToken: humanCheck.challengeToken,
        humanAnswer: humanCheck.answer,
      });
      setAccessToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      bumpHumanChallenge();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    }
  };

  const handleAdvocateLogin = async (values: AdvocateLoginForm) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!ensureHumanAnswered()) return;
    try {
      const res = await authService.login({
        authType: 'advocate',
        nationalId: values.nationalId,
        admissionNumber: values.admissionNumber,
        password: values.password,
        humanChallengeToken: humanCheck.challengeToken,
        humanAnswer: humanCheck.answer,
      });
      setAccessToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      bumpHumanChallenge();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify professional credentials.');
    }
  };

  const handleCitizenRegister = async (values: RegisterForm) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!ensureHumanAnswered()) return;
    try {
      const res = await authService.registerCitizen({
        ...values,
        humanChallengeToken: humanCheck.challengeToken,
        humanAnswer: humanCheck.answer,
      });
      setAccessToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      bumpHumanChallenge();
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed.');
    }
  };

  const handleStaffAccessRequest = async (values: StaffRequestForm) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!ensureHumanAnswered()) return;
    try {
      const res = await authService.requestStaffAccess({
        ...values,
        humanChallengeToken: humanCheck.challengeToken,
        humanAnswer: humanCheck.answer,
      });
      bumpHumanChallenge();
      setSuccessMsg(res.message);
      staffRequestForm.reset();
    } catch (err) {
      bumpHumanChallenge();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit staff access request.');
    }
  };

  const handleBootstrapAdmin = async (values: RegisterForm) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await authService.bootstrapAdmin(values);
      setAccessToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Admin setup failed.');
    }
  };

  const handleAccountCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setCheckResult(null);
    if (!ensureHumanAnswered()) return;
    setCheckLoading(true);
    try {
      const res = await authService.checkAccountStatus({
        identifier: checkIdentifier,
        humanChallengeToken: humanCheck.challengeToken,
        humanAnswer: humanCheck.answer,
      });
      setCheckResult(res);
      bumpHumanChallenge();
    } catch (err) {
      bumpHumanChallenge();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to check account status.');
    } finally {
      setCheckLoading(false);
    }
  };

  const handleSubmitRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!ensureHumanAnswered()) return;
    setRecLoading(true);
    try {
      const res = await authService.submitRecoveryRequest({
        issueType: recIssueType,
        requestedRole: recRole,
        identifierProvided: recIdentifier,
        fullNameProvided: recName,
        contactEmailOrPhone: recContact,
        notes: recNotes,
        humanChallengeToken: humanCheck.challengeToken,
        humanAnswer: humanCheck.answer,
      });
      bumpHumanChallenge();
      setSuccessMsg(`${res.message} (Ticket: ${res.ticketId})`);
      setRecIdentifier('');
      setRecName('');
      setRecContact('');
      setRecNotes('');
    } catch (err) {
      bumpHumanChallenge();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to dispatch troubleshooting request.');
    } finally {
      setRecLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B1F3A]">
      {/* Standalone Gateway Header */}
      <header className="glass-panel border-b border-[#E2E8F0]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1F3A] hover:text-[#0F766E] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Landing Page</span>
          </button>

          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#0B1F3A] flex items-center justify-center">
              <Scale className="w-4 h-4 text-[#C9A227]" />
            </div>
            <span className="font-display text-sm font-bold text-[#0B1F3A]">
              ACC Legal Integrity Gateway
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('verify')}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F766E] surface-inset hover:bg-white rounded-lg whitespace-nowrap"
          >
            <BadgeCheck className="w-3.5 h-3.5" />
            <span>Verify Advocate</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1160px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        {/* Step 1: Role Selection Strip */}
        <section className="space-y-3">
          <div className="text-center space-y-1">
            <div className="text-xs font-semibold text-[#0F766E]">
              Step 1 · Select Your Portal Role
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A]">
              Choose How You Are Accessing the Commission
            </h1>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
            {(
              [
                {
                  id: 'citizen' as const,
                  title: 'Citizen Portal',
                  subtitle: 'Sign in or register a complainant account to lodge & track cases.',
                  icon: <Users className="w-5 h-5" />,
                },
                {
                  id: 'advocate' as const,
                  title: 'Advocate',
                  subtitle:
                    'No public registration — direct onboarding & National ID + Admission No. sign-in.',
                  icon: <Briefcase className="w-5 h-5" />,
                },
                {
                  id: 'official' as const,
                  title: 'ACC Official & System Admin',
                  subtitle:
                    'System Admin, ACC Officer, Investigator (Counsel), IHADR Mediator, ADT Prosecutor.',
                  icon: <Gavel className="w-5 h-5" />,
                },
              ] as const
            ).map((roleCard) => {
              const active = selectedRole === roleCard.id;
              return (
                <button
                  key={roleCard.id}
                  type="button"
                  onClick={() => handleRolePick(roleCard.id)}
                  className={`text-left rounded-2xl p-5 transition-all border flex items-start gap-3.5 ${
                    active
                      ? 'bg-[#0B1F3A] text-white border-[#0B1F3A] shadow-lg'
                      : 'glass-panel text-[#0B1F3A] hover:border-[#0F766E]/40'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      active ? 'bg-[#C9A227] text-[#0B1F3A]' : 'neu-soft text-[#0F766E]'
                    }`}
                  >
                    {roleCard.icon}
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="font-display text-base font-bold flex items-center gap-2">
                      <span>{roleCard.title}</span>
                    </div>
                    <p
                      className={`text-xs leading-relaxed ${
                        active ? 'text-[#CBD5E1]' : 'text-[#475569]'
                      }`}
                    >
                      {roleCard.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Step 2: Role-Specific Gateway */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Security & Account Self-Service Context */}
          <div className="lg:col-span-5 glass-navy text-white rounded-2xl p-7 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#C9A227]">
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {selectedRole === 'citizen'
                    ? 'Citizen Accountability Portal'
                    : selectedRole === 'advocate'
                    ? 'Advocate Verification & Direct Onboarding'
                    : 'Commission Staff & System Admin Clearance'}
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold leading-tight">
                {selectedRole === 'citizen'
                  ? 'Free Statutory Redress & Case Tracking'
                  : selectedRole === 'advocate'
                  ? 'Direct Onboarding & Professional Identity Login'
                  : 'Division Sign-In, Staff Approval & Troubleshooting'}
              </h2>
              <p className="text-xs text-[#CBD5E1] leading-relaxed">
                {selectedRole === 'citizen'
                  ? 'Switch smoothly between Citizen Sign In and Citizen Registration. Every sign-in is protected by server-verified human verification.'
                  : selectedRole === 'advocate'
                  ? 'Advocates do not register publicly. Submit certificates via Direct Onboarding, check your approval status anytime, and sign in with National ID + Admission No. once approved.'
                  : 'Select your ACC division (System Admin, ACC Officer / Commissioner, Investigator, IHADR Mediator, or ADT Prosecutor) to sign in or request staff approval.'}
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-white/10 border border-white/15 rounded-xl p-3.5 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-[#5EEAD4] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-white">
                    Human Check &amp; Tiered Rate Limits
                  </div>
                  <div className="text-[#CBD5E1] mt-0.5">
                    Server-verified Are-You-Human challenge + lockout caps (Citizen 10/15m, Advocate 5/15m, Staff 3/15m).
                  </div>
                </div>
              </div>

              {selectedRole === 'advocate' && (
                <div className="bg-white/10 border border-white/15 rounded-xl p-3.5 flex items-start gap-2.5">
                  <BadgeCheck className="w-4 h-4 text-[#C9A227] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-white">Direct Onboarding Required First</div>
                    <div className="text-[#CBD5E1] mt-0.5">
                      Submit National ID, Admission Certificate, and Practicing Certificate directly—no public registration form.
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('advocate_register')}
                      className="inline-flex items-center gap-1.5 text-[#C9A227] font-semibold hover:underline mt-2"
                    >
                      <span>Proceed Directly to Advocate Onboarding</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Quick Access: Check Account Status & Forgot PIN / Username */}
              <div className="bg-white/10 border border-white/15 rounded-xl p-3.5 space-y-2.5">
                <div className="font-semibold text-white">Account Verification &amp; Support</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUtilityDrawer((d) => (d === 'status_check' ? 'none' : 'status_check'));
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                      utilityDrawer === 'status_check'
                        ? 'bg-[#C9A227] text-[#0B1F3A]'
                        : 'bg-white/15 hover:bg-white/25 text-white'
                    }`}
                  >
                    <SearchCheck className="w-3.5 h-3.5" />
                    <span>Check Approval Status</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUtilityDrawer((d) => (d === 'recovery' ? 'none' : 'recovery'));
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                      utilityDrawer === 'recovery'
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-white/15 hover:bg-white/25 text-white'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>Forgot PIN / Username</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Collapsible Auth Form + Status Check / Forgot PIN Panel */}
          <div className="lg:col-span-7 glass-panel rounded-2xl p-6 sm:p-7 space-y-5 overflow-hidden">
            {errorMsg && (
              <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E] rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Collapsible Utility Drawer: Check Account Approval Status OR Forgot PIN / Username */}
            <AnimatePresence initial={false}>
              {utilityDrawer === 'status_check' && (
                <motion.div
                  key="drawer-status-check"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="overflow-hidden"
                >
                  <form
                    onSubmit={handleAccountCheck}
                    className="border border-[#0F766E]/30 bg-[#F0FDFA]/60 rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-bold text-[#0B1F3A]">
                          Check Account Approval &amp; Sign-In Readiness
                        </h3>
                        <p className="text-xs text-[#475569]">
                          Advocates and Commission Staff can confirm System Admin approval or lock status before signing in.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUtilityDrawer('none')}
                        className="text-xs font-semibold text-[#64748B] hover:text-[#0B1F3A]"
                      >
                        Close
                      </button>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={checkIdentifier}
                        onChange={(e) => setCheckIdentifier(e.target.value)}
                        placeholder="Enter Email, National ID, Admission No., or Staff PF No."
                        className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-xl"
                      />
                      <button
                        type="submit"
                        disabled={checkLoading}
                        className="px-4 py-2.5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl whitespace-nowrap shrink-0 disabled:opacity-60"
                      >
                        {checkLoading ? 'Checking...' : 'Check Status'}
                      </button>
                    </div>

                    <HumanVerificationBox
                      value={humanCheck}
                      onChange={setHumanCheck}
                      refreshTrigger={humanRefreshKey}
                    />

                    {checkResult && (
                      <div className="bg-white border border-[#CBD5E1] rounded-xl p-4 text-xs space-y-2">
                        {!checkResult.found ? (
                          <div className="text-[#475569]">{checkResult.message}</div>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono font-bold text-[#0B1F3A]">
                                Account: {checkResult.maskedEmail}
                              </span>
                              <span
                                className={`font-mono font-bold ${
                                  checkResult.isRateLocked
                                    ? 'text-[#B91C1C]'
                                    : checkResult.verificationStatus === 'Verified'
                                    ? 'text-[#0F766E]'
                                    : 'text-[#B45309]'
                                }`}
                              >
                                {checkResult.isRateLocked
                                  ? 'RATE LOCKED'
                                  : checkResult.verificationStatus}
                              </span>
                            </div>
                            <div className="text-[#334155]">
                              Role: <strong>{getRoleLabel(checkResult.assignedRole!)}</strong>
                              {checkResult.requestedStaffRole && (
                                <span>
                                  {' '}
                                  · Requested Staff Role:{' '}
                                  <strong>{getRoleLabel(checkResult.requestedStaffRole)}</strong>
                                </span>
                              )}
                            </div>
                            <p className="text-[#0F766E] font-medium">{checkResult.guidance}</p>
                            {checkResult.statusNote && (
                              <p className="text-[#64748B] italic">
                                Admin Note: {checkResult.statusNote}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </form>
                </motion.div>
              )}

              {utilityDrawer === 'recovery' && (
                <motion.div
                  key="drawer-recovery"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="overflow-hidden"
                >
                  <form
                    onSubmit={handleSubmitRecovery}
                    className="border border-[#C9A227]/50 bg-[#FFFBEB]/70 rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-bold text-[#0B1F3A]">
                          Forgot PIN / Password or Username Troubleshooting
                        </h3>
                        <p className="text-xs text-[#475569]">
                          Submit a verified recovery request directly to the System Admin troubleshooting desk.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUtilityDrawer('none')}
                        className="text-xs font-semibold text-[#64748B] hover:text-[#0B1F3A]"
                      >
                        Close
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold text-[#0B1F3A] mb-1">Issue Type</label>
                        <select
                          value={recIssueType}
                          onChange={(e) => setRecIssueType(e.target.value as RecoveryIssueType)}
                          className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl"
                        >
                          <option value="forgot_pin_password">Forgot PIN / Password</option>
                          <option value="forgot_username">Forgot Username / Email / Admission No.</option>
                          <option value="account_locked">Account Locked / Too Many Attempts</option>
                          <option value="approval_check">Pending Staff / Advocate Approval Help</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-[#0B1F3A] mb-1">Account Role</label>
                        <select
                          value={recRole}
                          onChange={(e) => setRecRole(e.target.value as UserRole | 'unknown')}
                          className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl"
                        >
                          <option value="citizen">Citizen Portal</option>
                          <option value="advocate">Advocate</option>
                          <option value="acc_officer">ACC Officer / Commissioner</option>
                          <option value="investigator">Investigator (Counsel)</option>
                          <option value="mediator">IHADR Mediator</option>
                          <option value="adt_prosecutor">ADT Prosecutor</option>
                          <option value="admin">System Admin</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold text-[#0B1F3A] mb-1">
                          Last Known Email / National ID / Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={recIdentifier}
                          onChange={(e) => setRecIdentifier(e.target.value)}
                          placeholder="e.g. name@acc.go.ke or 24591023"
                          className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#0B1F3A] mb-1">
                          Callback Email or Mobile Phone *
                        </label>
                        <input
                          type="text"
                          required
                          value={recContact}
                          onChange={(e) => setRecContact(e.target.value)}
                          placeholder="+254712345678 or alt@email.ke"
                          className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold text-[#0B1F3A] mb-1">Full Name</label>
                        <input
                          type="text"
                          value={recName}
                          onChange={(e) => setRecName(e.target.value)}
                          placeholder="Full registered name"
                          className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#0B1F3A] mb-1">
                          Troubleshooting Details
                        </label>
                        <input
                          type="text"
                          value={recNotes}
                          onChange={(e) => setRecNotes(e.target.value)}
                          placeholder="Describe PIN, username, or lock error"
                          className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-xl"
                        />
                      </div>
                    </div>

                    <HumanVerificationBox
                      value={humanCheck}
                      onChange={setHumanCheck}
                      refreshTrigger={humanRefreshKey}
                    />

                    <button
                      type="submit"
                      disabled={recLoading}
                      className="w-full py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl disabled:opacity-60"
                    >
                      {recLoading
                        ? 'Dispatching Troubleshooting Ticket...'
                        : 'Submit Recovery Ticket to System Admin'}
                    </button>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence mode="wait">
              {/* CITIZEN: Collapsing Interchange Between Sign In <-> Register */}
              {selectedRole === 'citizen' && (
                <motion.div
                  key="role-citizen"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4"
                >
                  {/* Collapsible Bar 1: Citizen Sign In */}
                  <div className="border border-[#E2E8F0] rounded-2xl bg-white/80 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setCitizenAction('login');
                        setErrorMsg(null);
                      }}
                      className={`w-full px-5 py-4 flex items-center justify-between text-left transition-colors ${
                        citizenAction === 'login'
                          ? 'bg-[#0B1F3A] text-white'
                          : 'bg-[#F8FAFC] text-[#0B1F3A] hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <KeyRound
                          className={`w-4 h-4 ${
                            citizenAction === 'login' ? 'text-[#C9A227]' : 'text-[#0F766E]'
                          }`}
                        />
                        <div>
                          <div className="text-sm font-bold">Citizen Sign In</div>
                          <div
                            className={`text-[11px] ${
                              citizenAction === 'login' ? 'text-[#CBD5E1]' : 'text-[#64748B]'
                            }`}
                          >
                            Already registered? Sign in to track complaints and notifications
                          </div>
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-200 ${
                          citizenAction === 'login' ? 'rotate-180 text-[#C9A227]' : 'text-[#64748B]'
                        }`}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {citizenAction === 'login' && (
                        <motion.div
                          key="citizen-login-collapse"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                          className="overflow-hidden"
                        >
                          <form
                            onSubmit={loginForm.handleSubmit(handleLogin)}
                            className="p-5 space-y-4 border-t border-[#E2E8F0]"
                          >
                            <div>
                              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                Email Address
                              </label>
                              <input
                                type="email"
                                {...loginForm.register('email')}
                                placeholder="citizen@domain.ke"
                                className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                              />
                              {loginForm.formState.errors.email && (
                                <p className="text-[11px] text-[#DC2626] mt-1">
                                  {loginForm.formState.errors.email.message}
                                </p>
                              )}
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                Password / PIN
                              </label>
                              <input
                                type="password"
                                {...loginForm.register('password')}
                                placeholder="Enter your password or PIN"
                                className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                              />
                              {loginForm.formState.errors.password && (
                                <p className="text-[11px] text-[#DC2626] mt-1">
                                  {loginForm.formState.errors.password.message}
                                </p>
                              )}
                            </div>

                            <HumanVerificationBox
                              value={humanCheck}
                              onChange={setHumanCheck}
                              refreshTrigger={humanRefreshKey}
                            />

                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                              <button
                                type="submit"
                                disabled={loginForm.formState.isSubmitting}
                                className="px-6 py-3 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl transition-colors flex items-center justify-center gap-2 min-h-[44px] disabled:opacity-60"
                              >
                                <KeyRound className="w-4 h-4 text-[#C9A227]" />
                                <span>
                                  {loginForm.formState.isSubmitting ? 'Signing In...' : 'Sign In'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCitizenAction('register');
                                  setErrorMsg(null);
                                }}
                                className="text-xs font-semibold text-[#0F766E] hover:underline text-left sm:text-right"
                              >
                                Need an account? Switch to Citizen Registration →
                              </button>
                            </div>
                          </form>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Collapsible Bar 2: Citizen Registration */}
                  <div className="border border-[#E2E8F0] rounded-2xl bg-white/80 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setCitizenAction('register');
                        setErrorMsg(null);
                      }}
                      className={`w-full px-5 py-4 flex items-center justify-between text-left transition-colors ${
                        citizenAction === 'register'
                          ? 'bg-[#0F766E] text-white'
                          : 'bg-[#F8FAFC] text-[#0B1F3A] hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <UserPlus
                          className={`w-4 h-4 ${
                            citizenAction === 'register' ? 'text-[#5EEAD4]' : 'text-[#0F766E]'
                          }`}
                        />
                        <div>
                          <div className="text-sm font-bold">Citizen Registration</div>
                          <div
                            className={`text-[11px] ${
                              citizenAction === 'register' ? 'text-[#E2E8F0]' : 'text-[#64748B]'
                            }`}
                          >
                            First time here? Create a public Citizen portal account
                          </div>
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-200 ${
                          citizenAction === 'register' ? 'rotate-180 text-white' : 'text-[#64748B]'
                        }`}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {citizenAction === 'register' && (
                        <motion.div
                          key="citizen-register-collapse"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                          className="overflow-hidden"
                        >
                          <form
                            onSubmit={registerForm.handleSubmit(handleCitizenRegister)}
                            className="p-5 space-y-4 border-t border-[#E2E8F0]"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                  Full Legal Name
                                </label>
                                <input
                                  type="text"
                                  {...registerForm.register('fullName')}
                                  placeholder="Brian Juma"
                                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                                />
                                {registerForm.formState.errors.fullName && (
                                  <p className="text-[11px] text-[#DC2626] mt-1">
                                    {registerForm.formState.errors.fullName.message}
                                  </p>
                                )}
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                  Mobile Phone
                                </label>
                                <input
                                  type="text"
                                  {...registerForm.register('phone')}
                                  placeholder="+254712345678"
                                  className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                                />
                                {registerForm.formState.errors.phone && (
                                  <p className="text-[11px] text-[#DC2626] mt-1">
                                    {registerForm.formState.errors.phone.message}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                Email Address
                              </label>
                              <input
                                type="email"
                                {...registerForm.register('email')}
                                placeholder="citizen@example.ke"
                                className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                              />
                              {registerForm.formState.errors.email && (
                                <p className="text-[11px] text-[#DC2626] mt-1">
                                  {registerForm.formState.errors.email.message}
                                </p>
                              )}
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                Password (minimum 8 characters)
                              </label>
                              <input
                                type="password"
                                {...registerForm.register('password')}
                                placeholder="Create a strong password"
                                className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                              />
                              {registerForm.formState.errors.password && (
                                <p className="text-[11px] text-[#DC2626] mt-1">
                                  {registerForm.formState.errors.password.message}
                                </p>
                              )}
                            </div>

                            <HumanVerificationBox
                              value={humanCheck}
                              onChange={setHumanCheck}
                              refreshTrigger={humanRefreshKey}
                            />

                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                              <button
                                type="submit"
                                disabled={registerForm.formState.isSubmitting}
                                className="px-6 py-3 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl transition-colors flex items-center justify-center gap-2 min-h-[44px] disabled:opacity-60"
                              >
                                <UserPlus className="w-4 h-4" />
                                <span>
                                  {registerForm.formState.isSubmitting
                                    ? 'Creating Citizen Account...'
                                    : 'Create Citizen Account'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCitizenAction('login');
                                  setErrorMsg(null);
                                }}
                                className="text-xs font-semibold text-[#0B1F3A] hover:underline text-left sm:text-right"
                              >
                                Already registered? Switch to Sign In →
                              </button>
                            </div>
                          </form>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              )}

              {/* ADVOCATE: Direct Onboarding + National ID & Admission No. Sign In */}
              {selectedRole === 'advocate' && (
                <motion.div
                  key="role-advocate"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-5"
                >
                  <div className="bg-[#F0FDFA] border border-[#99F6E4] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#0F766E]">
                        <UserCheck className="w-4 h-4" />
                        <span>Direct Advocate Onboarding (No Public Registration)</span>
                      </div>
                      <p className="text-xs text-[#334155] leading-relaxed">
                        Submit National ID, Admission Certificate, and Practicing Certificate for AI verification and System Admin approval.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('advocate_register')}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl whitespace-nowrap shrink-0"
                    >
                      <span>Start Direct Onboarding</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <form
                    onSubmit={advocateLoginForm.handleSubmit(handleAdvocateLogin)}
                    className="space-y-4 border-t border-[#E2E8F0] pt-4"
                  >
                    <div>
                      <h3 className="font-display text-base font-bold text-[#0B1F3A]">
                        Already Onboarded? Advocate Professional Sign In
                      </h3>
                      <p className="text-xs text-[#64748B]">
                        Authenticate using your National ID Number, Advocate Admission Number, and password.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                          National ID Number *
                        </label>
                        <input
                          type="text"
                          {...advocateLoginForm.register('nationalId')}
                          placeholder="e.g. 24591023"
                          className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                        />
                        {advocateLoginForm.formState.errors.nationalId && (
                          <p className="text-[11px] text-[#DC2626] mt-1">
                            {advocateLoginForm.formState.errors.nationalId.message}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                          Advocate Admission Number *
                        </label>
                        <input
                          type="text"
                          {...advocateLoginForm.register('admissionNumber')}
                          placeholder="e.g. ADM/2018/4921"
                          className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                        />
                        {advocateLoginForm.formState.errors.admissionNumber && (
                          <p className="text-[11px] text-[#DC2626] mt-1">
                            {advocateLoginForm.formState.errors.admissionNumber.message}
                          </p>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                        Portal Password / PIN *
                      </label>
                      <input
                        type="password"
                        {...advocateLoginForm.register('password')}
                        placeholder="Enter your Advocate password"
                        className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                      />
                      {advocateLoginForm.formState.errors.password && (
                        <p className="text-[11px] text-[#DC2626] mt-1">
                          {advocateLoginForm.formState.errors.password.message}
                        </p>
                      )}
                    </div>

                    <HumanVerificationBox
                      value={humanCheck}
                      onChange={setHumanCheck}
                      refreshTrigger={humanRefreshKey}
                    />

                    <button
                      type="submit"
                      disabled={advocateLoginForm.formState.isSubmitting}
                      className="w-full py-3 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl transition-colors flex items-center justify-center gap-2 min-h-[44px] disabled:opacity-60"
                    >
                      <BadgeCheck className="w-4 h-4 text-[#C9A227]" />
                      <span>
                        {advocateLoginForm.formState.isSubmitting
                          ? 'Verifying Credentials...'
                          : 'Sign In to Advocate Portal'}
                      </span>
                    </button>
                  </form>
                </motion.div>
              )}

              {/* ACC OFFICIAL & SYSTEM ADMIN: Division Selector + Collapsing Login / Staff Request / Admin Bootstrap */}
              {selectedRole === 'official' && (
                <motion.div
                  key="role-official"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4"
                >
                  {/* Commission Division Dropdown */}
                  <div className="surface-inset rounded-xl p-3.5 space-y-1.5">
                    <label className="block text-xs font-semibold text-[#0B1F3A]">
                      Commission Division / Staff Role
                    </label>
                    <select
                      value={selectedOfficialDivision}
                      onChange={(e) => {
                        const next = e.target.value as UserRole;
                        setSelectedOfficialDivision(next);
                        if (next !== 'commissioner') {
                          staffRequestForm.setValue(
                            'requestedStaffRole',
                            next as StaffRequestForm['requestedStaffRole']
                          );
                        }
                      }}
                      className="w-full px-3.5 py-2.5 text-sm font-semibold bg-white border border-[#CBD5E1] rounded-xl text-[#0B1F3A]"
                    >
                      {OFFICIAL_DIVISIONS.map((div) => (
                        <option key={div.role} value={div.role}>
                          {div.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-[#64748B]">
                      {OFFICIAL_DIVISIONS.find((d) => d.role === selectedOfficialDivision)?.desc}
                    </p>
                  </div>

                  {/* Collapsible Bar 1: Commission Staff & System Admin Sign In */}
                  <div className="border border-[#E2E8F0] rounded-2xl bg-white/80 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setOfficialPanel('login');
                        setErrorMsg(null);
                      }}
                      className={`w-full px-5 py-4 flex items-center justify-between text-left transition-colors ${
                        officialPanel === 'login'
                          ? 'bg-[#0B1F3A] text-white'
                          : 'bg-[#F8FAFC] text-[#0B1F3A] hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Gavel
                          className={`w-4 h-4 ${
                            officialPanel === 'login' ? 'text-[#C9A227]' : 'text-[#0B1F3A]'
                          }`}
                        />
                        <div>
                          <div className="text-sm font-bold">
                            {OFFICIAL_DIVISIONS.find((d) => d.role === selectedOfficialDivision)
                              ?.label || 'Commission Staff'}{' '}
                            Sign In
                          </div>
                          <div
                            className={`text-[11px] ${
                              officialPanel === 'login' ? 'text-[#CBD5E1]' : 'text-[#64748B]'
                            }`}
                          >
                            Sign in with approved Commission Staff or System Admin credentials
                          </div>
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-200 ${
                          officialPanel === 'login' ? 'rotate-180 text-[#C9A227]' : 'text-[#64748B]'
                        }`}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {officialPanel === 'login' && (
                        <motion.div
                          key="official-login-collapse"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                          className="overflow-hidden"
                        >
                          <form
                            onSubmit={loginForm.handleSubmit(handleLogin)}
                            className="p-5 space-y-4 border-t border-[#E2E8F0]"
                          >
                            <div>
                              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                Official Commission Email
                              </label>
                              <input
                                type="email"
                                {...loginForm.register('email')}
                                placeholder={
                                  selectedOfficialDivision === 'admin'
                                    ? 'admin@acc.go.ke'
                                    : 'officer@acc.go.ke'
                                }
                                className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                              />
                              {loginForm.formState.errors.email && (
                                <p className="text-[11px] text-[#DC2626] mt-1">
                                  {loginForm.formState.errors.email.message}
                                </p>
                              )}
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                Password / PIN
                              </label>
                              <input
                                type="password"
                                {...loginForm.register('password')}
                                placeholder="Enter Commission password or PIN"
                                className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                              />
                              {loginForm.formState.errors.password && (
                                <p className="text-[11px] text-[#DC2626] mt-1">
                                  {loginForm.formState.errors.password.message}
                                </p>
                              )}
                            </div>

                            <HumanVerificationBox
                              value={humanCheck}
                              onChange={setHumanCheck}
                              refreshTrigger={humanRefreshKey}
                            />

                            <button
                              type="submit"
                              disabled={loginForm.formState.isSubmitting}
                              className="w-full py-3 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl transition-colors flex items-center justify-center gap-2 min-h-[44px] disabled:opacity-60"
                            >
                              <KeyRound className="w-4 h-4 text-[#C9A227]" />
                              <span>
                                {loginForm.formState.isSubmitting
                                  ? 'Signing In...'
                                  : 'Sign In to Commission Workspace'}
                              </span>
                            </button>
                          </form>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Collapsible Bar 2: Staff Member Onboarding Request (Admin Approval Required) */}
                  <div className="border border-[#E2E8F0] rounded-2xl bg-white/80 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setOfficialPanel('request');
                        setErrorMsg(null);
                      }}
                      className={`w-full px-5 py-4 flex items-center justify-between text-left transition-colors ${
                        officialPanel === 'request'
                          ? 'bg-[#0F766E] text-white'
                          : 'bg-[#F8FAFC] text-[#0B1F3A] hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <UserPlus
                          className={`w-4 h-4 ${
                            officialPanel === 'request' ? 'text-[#5EEAD4]' : 'text-[#0F766E]'
                          }`}
                        />
                        <div>
                          <div className="text-sm font-bold">
                            Request Staff Member Account (Admin Approval)
                          </div>
                          <div
                            className={`text-[11px] ${
                              officialPanel === 'request' ? 'text-[#E2E8F0]' : 'text-[#64748B]'
                            }`}
                          >
                            ACC Officers, Investigators, Mediators &amp; ADT Prosecutors await System Admin approval
                          </div>
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-200 ${
                          officialPanel === 'request' ? 'rotate-180 text-white' : 'text-[#64748B]'
                        }`}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {officialPanel === 'request' && (
                        <motion.div
                          key="official-request-collapse"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                          className="overflow-hidden"
                        >
                          <form
                            onSubmit={staffRequestForm.handleSubmit(handleStaffAccessRequest)}
                            className="p-5 space-y-4 border-t border-[#E2E8F0]"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                  Full Legal Name
                                </label>
                                <input
                                  type="text"
                                  {...staffRequestForm.register('fullName')}
                                  placeholder="Grace Wambui"
                                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                  Staff / PF Number
                                </label>
                                <input
                                  type="text"
                                  {...staffRequestForm.register('staffNumber')}
                                  placeholder="PF-2026-0419"
                                  className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                  Official Commission Email
                                </label>
                                <input
                                  type="email"
                                  {...staffRequestForm.register('email')}
                                  placeholder="staff@acc.go.ke"
                                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                  Mobile Phone
                                </label>
                                <input
                                  type="text"
                                  {...staffRequestForm.register('phone')}
                                  className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                  Requested Commission Role
                                </label>
                                <select
                                  {...staffRequestForm.register('requestedStaffRole')}
                                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                                >
                                  <option value="acc_officer">ACC Officer</option>
                                  <option value="commissioner">Commissioner</option>
                                  <option value="investigator">Investigator (Counsel)</option>
                                  <option value="mediator">IHADR Mediator</option>
                                  <option value="adt_prosecutor">ADT Prosecutor</option>
                                  <option value="admin">System Admin</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                  Password / PIN (min 8 chars)
                                </label>
                                <input
                                  type="password"
                                  {...staffRequestForm.register('password')}
                                  placeholder="Create staff password"
                                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                                />
                              </div>
                            </div>

                            <HumanVerificationBox
                              value={humanCheck}
                              onChange={setHumanCheck}
                              refreshTrigger={humanRefreshKey}
                            />

                            <button
                              type="submit"
                              disabled={staffRequestForm.formState.isSubmitting}
                              className="w-full py-3 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl transition-colors min-h-[44px] disabled:opacity-60"
                            >
                              {staffRequestForm.formState.isSubmitting
                                ? 'Submitting for Admin Approval...'
                                : 'Submit Staff Request for System Admin Approval'}
                            </button>
                          </form>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Collapsible Bar 3: First-Run System Admin Setup */}
                  {bootstrap?.needsAdminBootstrap && (
                    <div className="border border-[#FDE68A] rounded-2xl bg-[#FFFBEB] overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          setOfficialPanel((p) => (p === 'bootstrap' ? 'login' : 'bootstrap'))
                        }
                        className="w-full px-5 py-3.5 flex items-center justify-between text-left text-[#92400E]"
                      >
                        <span className="text-xs font-bold">
                          First-Run System Admin Setup (No System Admin Configured Yet)
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-200 ${
                            officialPanel === 'bootstrap' ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      <AnimatePresence initial={false}>
                        {officialPanel === 'bootstrap' && (
                          <motion.div
                            key="official-bootstrap-collapse"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                            className="overflow-hidden"
                          >
                            <form
                              onSubmit={bootstrapForm.handleSubmit(handleBootstrapAdmin)}
                              className="p-5 space-y-4 bg-white border-t border-[#FDE68A]"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                    Administrator Name
                                  </label>
                                  <input
                                    type="text"
                                    {...bootstrapForm.register('fullName')}
                                    placeholder="System Administrator"
                                    className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                    Official Phone
                                  </label>
                                  <input
                                    type="text"
                                    {...bootstrapForm.register('phone')}
                                    className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                  Admin Email
                                </label>
                                <input
                                  type="email"
                                  {...bootstrapForm.register('email')}
                                  placeholder="admin@acc.go.ke"
                                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-[#0B1F3A] mb-1">
                                  Admin Password (min 8 chars)
                                </label>
                                <input
                                  type="password"
                                  {...bootstrapForm.register('password')}
                                  className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
                                />
                              </div>

                              <button
                                type="submit"
                                disabled={bootstrapForm.formState.isSubmitting}
                                className="w-full py-3 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl min-h-[44px]"
                              >
                                {bootstrapForm.formState.isSubmitting
                                  ? 'Configuring System Admin...'
                                  : 'Claim System Admin Access'}
                              </button>
                            </form>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>
    </div>
  );
}
