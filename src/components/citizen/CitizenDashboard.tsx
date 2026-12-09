import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Bell,
  Bot,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Gavel,
  KeyRound,
  Landmark,
  Lock,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { DICTIONARY } from '../../i18n/dictionary';
import { isStaffRole } from '../../lib/caseHelpers';
import { useVerifyAdvocateMutation } from '../../services/advocates.service';
import { useCasesQuery } from '../../services/cases.service';
import { useNotificationsQuery } from '../../services/notifications.service';
import {
  Advocate,
  CitizenCaseView,
  Language,
  ScreenRoute,
  UserProfile,
} from '../../types/acc';
import { AdvocateTrustCard } from '../advocate/AdvocateTrustCard';

interface CitizenDashboardProps {
  lang: Language;
  currentUser: UserProfile | null;
  verifyFocus?: boolean;
  onNavigate: (screen: ScreenRoute) => void;
  onStartComplaintWithAdvocate: (advocate: Advocate | null, rawQuery?: string) => void;
  onTrackCode: (code: string) => void;
}

export function CitizenDashboard({
  lang,
  currentUser,
  verifyFocus = false,
  onNavigate,
  onStartComplaintWithAdvocate,
  onTrackCode,
}: CitizenDashboardProps) {
  const t = DICTIONARY[lang];
  const [advQuery, setAdvQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Advocate[] | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [trackingInput, setTrackingInput] = useState('');

  const verifyMutation = useVerifyAdvocateMutation();
  const { data: myCasesRaw = [] } = useCasesQuery(Boolean(currentUser));
  const { data: notifications = [] } = useNotificationsQuery(Boolean(currentUser));

  const myCases = myCasesRaw as CitizenCaseView[];
  const isStaff = isStaffRole(currentUser?.role);
  const isVerifiedAdvocate =
    currentUser?.role === 'advocate' && currentUser?.verificationStatus === 'Verified';

  const handleAdvocateSearch = async (customQuery?: string) => {
    const q = (customQuery ?? advQuery).trim();
    if (customQuery !== undefined) {
      setAdvQuery(customQuery);
    }
    setVerifyError(null);
    if (!q) {
      setSearchResults(null);
      setHasSearched(false);
      return;
    }

    try {
      const res = await verifyMutation.mutateAsync(q);
      setSearchResults(res.results);
      setHasSearched(true);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Unable to verify advocate.');
    }
  };

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingInput.trim()) return;
    onTrackCode(trackingInput.trim().toUpperCase());
  };

  const verificationPreviewPanel = (
    <div className="glass-navy text-white rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-5">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#C9A227]">
          <BadgeCheck className="w-4 h-4 shrink-0" />
          <span>
            {lang === 'en'
              ? 'Advocate Verification Preview · LSK Roll & Trust Score'
              : 'Hakiki Usajili wa Wakili · LSK'}
          </span>
        </div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
          {t.home.verifyTitle}
        </h2>
        <p className="text-xs sm:text-sm leading-relaxed text-[#CBD5E1]">
          {t.home.verifySubtitle}
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAdvocateSearch();
        }}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={advQuery}
            onChange={(e) => setAdvQuery(e.target.value)}
            placeholder={t.home.verifyPlaceholder}
            className="w-full pl-10 pr-3.5 py-3 text-sm bg-white text-[#0B1F3A] rounded-xl placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#C9A227] min-h-[46px]"
          />
        </div>
        <button
          type="submit"
          disabled={verifyMutation.isPending}
          className="px-5 py-3 text-xs font-semibold bg-[#C9A227] hover:bg-[#B48E1E] text-[#0B1F3A] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[46px] disabled:opacity-60"
        >
          {verifyMutation.isPending ? 'Verifying...' : t.home.verifyButton}
        </button>
      </form>

      {verifyError && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-xl px-4 py-3 text-xs font-semibold">
          {verifyError}
        </div>
      )}

      <div className="bg-white/10 border border-white/15 rounded-xl p-5 min-h-[190px] flex flex-col justify-center">
        {!hasSearched ? (
          <div className="space-y-4 text-xs text-[#CBD5E1]">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#0F766E]/30 border border-[#5EEAD4]/30 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-[#5EEAD4]" />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-semibold text-white">
                  {lang === 'en'
                    ? 'Verified Advocate Badge & Professional Trust Indicator'
                    : 'Beji ya Wakili Aliyethibitishwa na Kipimo cha Uaminifu'}
                </div>
                <p className="leading-relaxed">
                  {lang === 'en'
                    ? 'Enter an advocate name, law firm, or Practicing Certificate number (e.g., P.105/...) to inspect active LSK licensing, disciplinary history, and computed Professional Trust Indicator.'
                    : 'Andika jina la wakili, kampuni ya sheria, au nambari ya P.105 kukagua leseni ya LSK na kiashiria cha uaminifu.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-white/10 text-[11px]">
              <div className="bg-white/5 rounded-lg px-3 py-2 flex items-center gap-2 text-white">
                <BadgeCheck className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
                <span>Practicing Certificate Status</span>
              </div>
              <div className="bg-white/5 rounded-lg px-3 py-2 flex items-center gap-2 text-white">
                <Scale className="w-3.5 h-3.5 text-[#C9A227] shrink-0" />
                <span>ADT Disciplinary Standing</span>
              </div>
              <div className="bg-white/5 rounded-lg px-3 py-2 flex items-center gap-2 text-white">
                <Activity className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
                <span>0–100 Trust Score Breakdown</span>
              </div>
            </div>
          </div>
        ) : searchResults && searchResults.length === 0 ? (
          <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-xl p-4 space-y-2 text-xs">
            <div className="font-semibold flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>No Matching Advocate Found on LSK Roll</span>
            </div>
            <p>
              No enrolled practitioner matched &ldquo;{advQuery}&rdquo;. Verify credentials or report
              suspected unlicensed practice.
            </p>
            <button
              type="button"
              onClick={() => onStartComplaintWithAdvocate(null, advQuery)}
              className="font-semibold underline"
            >
              Report Unregistered Practice →
            </button>
          </div>
        ) : (
          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            {searchResults?.map((adv) => (
              <AdvocateTrustCard
                key={adv.id}
                advocate={adv}
                lang={lang}
                compact={!verifyFocus}
                onStartComplaint={(chosen) => onStartComplaintWithAdvocate(chosen)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );

  if (verifyFocus) {
    return (
      <div className="max-w-[1080px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="surface-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#0F766E] flex items-center gap-1.5">
              <BadgeCheck className="w-4 h-4" />
              <span>Public Registry Verification</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A] mt-1">
              Verify Advocate &amp; Professional Trust Indicator
            </h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('advocate_register')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0B1F3A] surface-inset hover:bg-white rounded-xl whitespace-nowrap shrink-0"
          >
            <UserCheck className="w-4 h-4 text-[#0F766E]" />
            <span>Advocate Onboarding</span>
          </button>
        </div>

        {verificationPreviewPanel}
      </div>
    );
  }

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden rounded-3xl glass-navy text-white p-6 sm:p-10 lg:p-12">
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-6">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[#C9A227]">
              <Landmark className="w-4 h-4 text-[#C9A227] shrink-0" />
              <span>Republic of Kenya · Advocates Complaints Commission (Cap 16)</span>
              {currentUser && (
                <>
                  <span className="text-white/40" aria-hidden="true">·</span>
                  <span className="text-[#5EEAD4]">
                    Signed in as {currentUser.fullName}
                  </span>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[46px] font-extrabold leading-[1.1] tracking-tight text-white">
              Transparent Justice. Verified Advocates. Trusted Legal Services.
            </h1>

            <p className="text-sm sm:text-base leading-relaxed text-[#CBD5E1] max-w-2xl">
              {lang === 'en'
                ? 'Official national legal integrity platform combining statutory complaint intake, Gemini AI-powered case triage, Law Society of Kenya advocate verification, and tamper-evident Commission accountability from registry to Advocates Disciplinary Tribunal.'
                : t.home.heroSubtitle}
            </p>

            {/* Primary Actions + Quick File Tracker */}
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('file')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#0B1F3A] bg-[#C9A227] hover:bg-[#B48E1E] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[48px]"
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>Submit Complaint</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('verify')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] border border-[#5EEAD4]/25 rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[48px]"
              >
                <BadgeCheck className="w-4 h-4 text-[#5EEAD4] shrink-0" />
                <span>Verify Advocate</span>
              </button>

              <form onSubmit={handleTrackSubmit} className="flex-1 min-w-[240px] flex items-center gap-2">
                <input
                  type="text"
                  value={trackingInput}
                  onChange={(e) => setTrackingInput(e.target.value)}
                  placeholder={t.home.trackPlaceholder}
                  className="w-full px-3.5 py-3 text-xs sm:text-sm font-mono bg-white/10 border border-white/20 rounded-xl text-white placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#C9A227] min-h-[48px]"
                />
                <button
                  type="submit"
                  className="px-4 py-3 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[48px]"
                >
                  {t.home.trackButton}
                </button>
              </form>
            </div>
          </div>

          {/* Right Constitutional Safeguard Summary Card */}
          <div className="lg:col-span-4 bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#5EEAD4]">
              <Scale className="w-4 h-4 shrink-0" />
              <span>Statutory Mandate &amp; Free Redress</span>
            </div>
            <div className="space-y-3 text-xs text-[#E2E8F0]">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#C9A227] mt-0.5 shrink-0" />
                <div>
                  <div className="font-semibold text-white">Zero-Fee Public Service</div>
                  <div className="text-[#CBD5E1] mt-0.5">
                    Filing, review, mediation (IHADR), and tribunal prosecution carry zero cost to citizens.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#C9A227] mt-0.5 shrink-0" />
                <div>
                  <div className="font-semibold text-white">Data Protection Act 2019</div>
                  <div className="text-[#CBD5E1] mt-0.5">
                    Personal identifiers are masked in public views and protected via strict role separation.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#C9A227] mt-0.5 shrink-0" />
                <div>
                  <div className="font-semibold text-white">Fair Administrative Action</div>
                  <div className="text-[#CBD5E1] mt-0.5">
                    Every notice, advocate response, and determination is recorded in an immutable audit log.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ROLE ACCESS CARDS (Citizen · Advocate · ACC Official) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-[#0F766E]">Role-Separated Portals</div>
            <h2 className="font-display text-2xl font-bold text-[#0B1F3A] mt-0.5">
              Dedicated Access for Every Legal Stakeholder
            </h2>
          </div>
          <div className="text-xs text-[#64748B]">
            Server-enforced privileges with zero client-side role elevation
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Citizen Access Card */}
          <div className="glass-panel rounded-2xl p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl neu-soft flex items-center justify-center text-[#0F766E]">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-[#0B1F3A]">Citizen</h3>
                <p className="text-xs text-[#475569] leading-relaxed mt-1">
                  Verify any legal practitioner before paying fees, submit the guided bilingual Help Form with supporting copies, and track live case progress.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => onNavigate('file')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl whitespace-nowrap"
              >
                Submit Complaint
              </button>
              <button
                type="button"
                onClick={() => onNavigate(currentUser ? 'track' : 'auth')}
                className="px-4 py-2 text-xs font-semibold text-[#0B1F3A] surface-inset hover:bg-white rounded-xl whitespace-nowrap"
              >
                {currentUser ? 'Track My Case' : 'Citizen Sign In'}
              </button>
            </div>
          </div>

          {/* Advocate Access Card */}
          <div className="glass-panel rounded-2xl p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl neu-soft flex items-center justify-center text-[#C9A227]">
                <Briefcase className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-[#0B1F3A]">Advocate</h3>
                <p className="text-xs text-[#475569] leading-relaxed mt-1">
                  Apply for roll verification using National ID, Admission Certificate, and Practicing Certificate, then respond to Section 53 notices securely.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() =>
                  onNavigate(isVerifiedAdvocate ? 'advocate_dashboard' : 'advocate_register')
                }
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl whitespace-nowrap"
              >
                {isVerifiedAdvocate ? 'Advocate Dashboard' : 'Advocate Verification'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="px-4 py-2 text-xs font-semibold text-[#0B1F3A] surface-inset hover:bg-white rounded-xl whitespace-nowrap"
              >
                Professional Sign In
              </button>
            </div>
          </div>

          {/* ACC Official Access Card */}
          <div className="glass-panel rounded-2xl p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl neu-soft flex items-center justify-center text-[#0B1F3A]">
                <Gavel className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-[#0B1F3A]">ACC Official</h3>
                <p className="text-xs text-[#475569] leading-relaxed mt-1">
                  Investigators, State Counsel, IHADR Mediators, ADT Prosecutors, Commissioners, and System Administrators managing triage, oversight, and Tribunal prosecution.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => onNavigate(isStaff ? 'dashboard' : 'auth')}
                className="px-4 py-2 text-xs font-semibold text-[#0B1F3A] bg-[#C9A227] hover:bg-[#B48E1E] rounded-xl whitespace-nowrap"
              >
                {isStaff ? 'Commission Workspace' : 'Official Staff Sign In'}
              </button>
              {isStaff && (
                <button
                  type="button"
                  onClick={() => onNavigate('security')}
                  className="px-4 py-2 text-xs font-semibold text-[#0B1F3A] surface-inset hover:bg-white rounded-xl whitespace-nowrap"
                >
                  Security Center
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. TRUST SECTION */}
      <section className="space-y-4">
        <div>
          <div className="text-xs font-semibold text-[#0F766E]">Institutional Trust Pillars</div>
          <h2 className="font-display text-2xl font-bold text-[#0B1F3A] mt-0.5">
            Built for Legal Accountability and Citizen Confidence
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="surface-card rounded-2xl p-5 space-y-2.5">
            <div className="w-10 h-10 rounded-xl neu-soft flex items-center justify-center text-[#0F766E]">
              <BadgeCheck className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-bold text-[#0B1F3A]">Verified Advocates</h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Multi-document verification of National ID, Admission Certificate, and Practicing Certificate with Admin final approval.
            </p>
          </div>

          <div className="surface-card rounded-2xl p-5 space-y-2.5">
            <div className="w-10 h-10 rounded-xl neu-soft flex items-center justify-center text-[#C9A227]">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-bold text-[#0B1F3A]">AI Complaint Intelligence</h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Structured statutory classification across SOPPEC 1–12, jurisdictional admissibility checks, and bilingual summaries.
            </p>
          </div>

          <div className="surface-card rounded-2xl p-5 space-y-2.5">
            <div className="w-10 h-10 rounded-xl neu-soft flex items-center justify-center text-[#0B1F3A]">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-bold text-[#0B1F3A]">Secure Case Management</h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              HMAC-signed evidence storage, strict no-cache privacy boundaries for complaints, and server-side RBAC.
            </p>
          </div>

          <div className="surface-card rounded-2xl p-5 space-y-2.5">
            <div className="w-10 h-10 rounded-xl neu-soft flex items-center justify-center text-[#0F766E]">
              <Eye className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-bold text-[#0B1F3A]">Transparent Resolution</h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Live tracking milestones, SLA deadlines, IHADR mediation outcomes, and ADT Disciplinary Tribunal compliance.
            </p>
          </div>
        </div>
      </section>

      {/* 4. HOW IT WORKS TIMELINE (Submit -> Analyze -> Investigate -> Resolve) */}
      <section className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[#E2E8F0] pb-4">
          <div>
            <div className="text-xs font-semibold text-[#0F766E]">How It Works</div>
            <h2 className="font-display text-2xl font-bold text-[#0B1F3A] mt-0.5">
              Four-Stage Statutory Case Lifecycle
            </h2>
          </div>
          <span className="text-xs text-[#64748B]">
            Advocates Act (Cap 16) · Fair Administrative Action Act (2015)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              step: '01',
              title: 'Submit',
              desc: 'Complete the bilingual guided Help Form, upload supporting copies, sign the statutory declaration, and receive a File Reference and Tracking Code.',
              icon: <FileText className="w-4 h-4 text-[#0F766E]" />,
            },
            {
              step: '02',
              title: 'Analyze',
              desc: 'The AI Integrity Engine screens statutory jurisdiction, assigns SOPPEC misconduct codes, computes severity risk, and surfaces similar precedents.',
              icon: <Bot className="w-4 h-4 text-[#C9A227]" />,
            },
            {
              step: '03',
              title: 'Investigate',
              desc: 'State Counsel and Investigators review unmasked evidence, issue Section 53 notices to the respondent advocate, and record formal findings.',
              icon: <ClipboardCheck className="w-4 h-4 text-[#0B1F3A]" />,
            },
            {
              step: '04',
              title: 'Resolve',
              desc: 'Matters conclude through IHADR mediation settlement or Advocates Disciplinary Tribunal (ADT) prosecution and monitored sentence compliance.',
              icon: <Scale className="w-4 h-4 text-[#0F766E]" />,
            },
          ].map((item) => (
            <div key={item.step} className="surface-inset rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#0F766E] tabular-nums">
                  STEP {item.step}
                </span>
                <div className="w-8 h-8 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center">
                  {item.icon}
                </div>
              </div>
              <h3 className="font-display text-lg font-bold text-[#0B1F3A]">{item.title}</h3>
              <p className="text-xs text-[#475569] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. AI INTEGRITY ENGINE SHOWCASE */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 glass-navy text-white rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#C9A227]">
              <Sparkles className="w-4 h-4" />
              <span>AI Integrity Engine</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight">
              Advisory Intelligence for Faster, Fairer Oversight
            </h2>
            <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
              Every AI recommendation operates strictly as an advisory safeguard under human Commission authority, with mandatory reason logging whenever an officer overrides a recommended track.
            </p>
          </div>

          <div className="bg-white/10 border border-white/15 rounded-xl p-4 text-xs text-[#E2E8F0] space-y-1.5">
            <div className="font-semibold text-white">PII-Redacted Processing</div>
            <p className="text-[#CBD5E1] leading-relaxed">
              National IDs, telephone numbers, and account numbers are masked server-side before AI statutory analysis in compliance with the Kenya Data Protection Act, 2019.
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            {
              title: 'Complaint prioritization',
              desc: 'Computes objective 0–100 urgency scores based on withheld client funds, vulnerable estate beneficiaries, and repeat practitioner flags.',
              icon: <Activity className="w-5 h-5 text-[#0F766E]" />,
            },
            {
              title: 'Risk detection',
              desc: 'Detects masquerader suspects, struck-off practitioners, overdue Section 53 responses, and multi-complaint patterns early.',
              icon: <ShieldAlert className="w-5 h-5 text-[#B91C1C]" />,
            },
            {
              title: 'Case summarization',
              desc: 'Produces concise English and Kiswahili statutory briefs, extracts key financial figures and dates, and highlights missing documents.',
              icon: <FileCheck2 className="w-5 h-5 text-[#0B1F3A]" />,
            },
            {
              title: 'Advocate verification',
              desc: 'Cross-checks uploaded National ID, Admission Certificate, and Practicing Certificate against submitted details for System Admin review.',
              icon: <UserCheck className="w-5 h-5 text-[#C9A227]" />,
            },
          ].map((cap) => (
            <div key={cap.title} className="surface-card rounded-2xl p-6 space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl neu-soft flex items-center justify-center">
                  {cap.icon}
                </div>
                <h3 className="font-display text-base font-bold text-[#0B1F3A]">{cap.title}</h3>
                <p className="text-xs text-[#475569] leading-relaxed">{cap.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6. ADVOCATE VERIFICATION PREVIEW */}
      <section className="space-y-4">
        <div>
          <div className="text-xs font-semibold text-[#0F766E]">Live Public Roll Search</div>
          <h2 className="font-display text-2xl font-bold text-[#0B1F3A] mt-0.5">
            Verify an Advocate Before Engagement
          </h2>
        </div>
        {verificationPreviewPanel}
      </section>

      {/* 7. SECURITY SECTION */}
      <section className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[#E2E8F0] pb-4">
          <div>
            <div className="text-xs font-semibold text-[#0F766E]">Platform Security Architecture</div>
            <h2 className="font-display text-2xl font-bold text-[#0B1F3A] mt-0.5">
              Zero-Trust Governance &amp; Tamper-Evident Controls
            </h2>
          </div>
          <span className="text-xs text-[#64748B]">
            Rate-limited authentication · Strict HTTP security headers
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="surface-inset rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center gap-2 font-display text-base font-bold text-[#0B1F3A]">
              <KeyRound className="w-4 h-4 text-[#0F766E]" />
              <span>Role-based access</span>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Server-enforced 8-role permission matrix with tiered authentication rate limits (Citizen 10/15m, Advocate 5/15m, Commission Staff 3/15m) and lockout protection.
            </p>
          </div>

          <div className="surface-inset rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center gap-2 font-display text-base font-bold text-[#0B1F3A]">
              <Lock className="w-4 h-4 text-[#C9A227]" />
              <span>Encrypted records</span>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Scrypt salted password hashing, HMAC-SHA256 signed evidence access URLs, no-cache enforcement on sensitive case files, and strict Content-Security-Policy &amp; HSTS headers.
            </p>
          </div>

          <div className="surface-inset rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center gap-2 font-display text-base font-bold text-[#0B1F3A]">
              <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
              <span>Audit trails</span>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Every login attempt, password update, role or permission change, officer case decision, and sensitive dossier inspection is logged with actor identity and source IP.
            </p>
          </div>
        </div>
      </section>

      {/* CITIZEN CASE FEED & NOTIFICATIONS (Live when authenticated or prompt to track/sign in) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                {lang === 'en' ? 'Your Registered Complaints' : 'Malalamishi Yako'}
              </h2>
              <p className="text-xs text-[#64748B]">
                {currentUser
                  ? 'Complaints linked to your authenticated Citizen account (DPA 2019 sanitized)'
                  : 'Sign in to view your complaint history or track any file with its tracking code above'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className="text-xs font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
            >
              {lang === 'en' ? 'Track a Case →' : 'Fuatilia Kesi →'}
            </button>
          </div>

          {!currentUser ? (
            <div className="surface-inset rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
              <div className="text-[#475569]">
                Sign in to access your persistent Citizen dossier list and notification feed, or enter a Tracking Code (ACC-TRK-...) to check any file update.
              </div>
              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="px-4 py-2 font-semibold text-white bg-[#0B1F3A] rounded-lg whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            </div>
          ) : myCases.length === 0 ? (
            <div className="surface-inset rounded-xl p-5 text-xs text-[#64748B]">
              You have not lodged any complaints under this account yet. Click &ldquo;Submit Complaint&rdquo; to begin.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {myCases.slice(0, 5).map((c) => (
                <div
                  key={c.id}
                  onClick={() => onTrackCode(c.trackingCode)}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer hover:bg-[#F8FAFC] px-2 -mx-2 rounded-lg transition-colors"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 text-xs font-mono text-[#0F766E] font-semibold tabular-nums">
                      <span>{c.trackingCode}</span>
                      <span className="text-[#94A3B8]">·</span>
                      <span className="text-[#475569]">{c.fileRefNo}</span>
                    </div>
                    <div className="text-sm font-semibold text-[#0B1F3A] truncate">
                      Respondent: {c.respondentName}
                    </div>
                    <div className="text-xs text-[#64748B]">
                      {c.county} County · {c.classificationCategory}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-xs font-semibold text-[#0B1F3A]">
                      {c.status.replace(/_/g, ' ')}
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#64748B]" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#C9A227]" />
              <span>{lang === 'en' ? 'Notifications' : 'Arifa za Hivi Punde'}</span>
            </h2>
            {currentUser && (
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="text-xs font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
              >
                {lang === 'en' ? 'All Alerts →' : 'Arifa Zote →'}
              </button>
            )}
          </div>

          {!currentUser ? (
            <div className="surface-inset rounded-xl p-5 text-xs text-[#64748B]">
              Sign in to view real-time Commission notifications for your complaints.
            </div>
          ) : notifications.length === 0 ? (
            <div className="surface-inset rounded-xl p-5 text-xs text-[#64748B]">
              No active notifications yet.
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.slice(0, 4).map((msg) => (
                <div
                  key={msg.id}
                  onClick={() =>
                    msg.trackingCode ? onTrackCode(msg.trackingCode) : onNavigate('notifications')
                  }
                  className="surface-inset rounded-xl p-3.5 space-y-1 cursor-pointer hover:border-[#0F766E]/40 transition-colors"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#64748B]">
                    <span className="font-semibold text-[#0F766E] truncate">{msg.title}</span>
                    <span>{msg.createdAt.slice(0, 10)}</span>
                  </div>
                  <p className="text-xs text-[#0B1F3A] leading-relaxed">{msg.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* OFFICIAL HELP FORMS & STATUTORY EXCLUSIONS */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 surface-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between space-y-5">
          <div className="space-y-1.5">
            <h2 className="font-display text-xl font-bold text-[#0B1F3A]">
              {lang === 'en' ? 'Justice Resources & Official Help Forms' : t.home.downloadsTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
              {t.home.downloadsSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href="/assets/aistudio/HELP-FORM-ENGLISH-1_35d5f6c6.pdf"
              download="ACC-Help-Form-English.pdf"
              className="surface-inset hover:bg-white rounded-xl px-4 py-3 flex items-center justify-between gap-2 text-xs font-semibold text-[#0B1F3A] transition-colors min-h-[44px]"
            >
              <span>{t.home.downloadEn}</span>
              <Download className="w-4 h-4 text-[#0F766E] shrink-0" />
            </a>
            <a
              href="/assets/aistudio/HELP-FORM-KISWAHILI_8eb8ab9b.pdf"
              download="ACC-Help-Form-Kiswahili.pdf"
              className="surface-inset hover:bg-white rounded-xl px-4 py-3 flex items-center justify-between gap-2 text-xs font-semibold text-[#0B1F3A] transition-colors min-h-[44px]"
            >
              <span>{t.home.downloadSw}</span>
              <Download className="w-4 h-4 text-[#0F766E] shrink-0" />
            </a>
          </div>

          <div className="pt-4 border-t border-[#E2E8F0] space-y-2">
            <div className="text-xs font-semibold text-[#0B1F3A]">{t.home.checklistTitle}</div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1.5 text-xs text-[#475569]">
              {t.home.checklistItems.map((item) => (
                <li key={item} className="flex items-start gap-1.5">
                  <span className="text-[#0F766E] font-bold" aria-hidden="true">·</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="lg:col-span-5 surface-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#B45309]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{lang === 'en' ? 'Jurisdiction Boundaries' : 'Mipaka ya Mamlaka'}</span>
            </div>
            <h2 className="font-display text-xl font-bold text-[#0B1F3A]">
              {t.home.exclusionsTitle}
            </h2>
            <ul className="space-y-2.5">
              {t.home.exclusionsList.map((item) => (
                <li
                  key={item}
                  className="surface-inset rounded-xl px-3.5 py-2.5 text-xs text-[#334155] leading-relaxed"
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] text-xs text-[#64748B]">
            {t.registryAddress} · {t.registryPhone}
          </div>
        </div>
      </section>
    </div>
  );
}
