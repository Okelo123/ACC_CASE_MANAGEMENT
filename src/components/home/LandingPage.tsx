import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Bot,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileCheck2,
  FileText,
  Gavel,
  Globe,
  KeyRound,
  Landmark,
  Lock,
  LogIn,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { DICTIONARY } from '../../i18n/dictionary';
import { useVerifyAdvocateMutation } from '../../services/advocates.service';
import { Advocate, Language, ScreenRoute } from '../../types/acc';
import { AdvocateTrustCard } from '../advocate/AdvocateTrustCard';

export type PortalAuthRoleChoice = 'citizen' | 'advocate' | 'official';

interface LandingPageProps {
  lang: Language;
  onLanguageChange: (lang: Language) => void;
  onNavigate: (screen: ScreenRoute) => void;
  onGoToAuth: (roleChoice?: PortalAuthRoleChoice, mode?: 'login' | 'register') => void;
  onStartComplaintWithAdvocate: (advocate: Advocate | null, rawQuery?: string) => void;
  onTrackCode: (code: string) => void;
}

export function LandingPage({
  lang,
  onLanguageChange,
  onNavigate,
  onGoToAuth,
  onStartComplaintWithAdvocate,
  onTrackCode,
}: LandingPageProps) {
  const t = DICTIONARY[lang];
  const [advQuery, setAdvQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Advocate[] | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [trackingInput, setTrackingInput] = useState('');

  const verifyMutation = useVerifyAdvocateMutation();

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

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B1F3A]">
      {/* Standalone Official Government Header */}
      <header className="sticky top-0 z-40 glass-panel border-b border-[#E2E8F0]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0B1F3A] border border-[#C9A227]/40 flex items-center justify-center shrink-0">
              <Scale className="w-5 h-5 text-[#C9A227]" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm sm:text-base font-bold text-[#0B1F3A] truncate">
                {t.institutionName}
              </div>
              <div className="text-[11px] text-[#64748B] truncate hidden sm:block">
                {t.ministryLine}
              </div>
            </div>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-semibold text-[#334155]">
            <a href="#roles" className="hover:text-[#0F766E] transition-colors">
              Portals
            </a>
            <a href="#trust" className="hover:text-[#0F766E] transition-colors">
              Trust
            </a>
            <a href="#how-it-works" className="hover:text-[#0F766E] transition-colors">
              How It Works
            </a>
            <a href="#ai-engine" className="hover:text-[#0F766E] transition-colors">
              AI Integrity
            </a>
            <a href="#verify-preview" className="hover:text-[#0F766E] transition-colors">
              Verify Advocate
            </a>
            <a href="#security" className="hover:text-[#0F766E] transition-colors">
              Security
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-1 bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg p-0.5">
              <Globe className="w-3.5 h-3.5 text-[#64748B] ml-1.5 shrink-0" />
              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                  lang === 'en' ? 'bg-[#0B1F3A] text-white' : 'text-[#475569]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('sw')}
                className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                  lang === 'sw' ? 'bg-[#0B1F3A] text-white' : 'text-[#475569]'
                }`}
              >
                SW
              </button>
            </div>

            <button
              type="button"
              onClick={() => onGoToAuth('citizen', 'login')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <LogIn className="w-3.5 h-3.5 text-[#C9A227]" />
              <span>{lang === 'en' ? 'Sign In / Portal' : 'Ingia'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
        {/* 1. HERO SECTION */}
        <section className="relative overflow-hidden rounded-3xl glass-navy text-white p-6 sm:p-10 lg:p-12">
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#C9A227]">
                <Landmark className="w-4 h-4 text-[#C9A227] shrink-0" />
                <span>Republic of Kenya · Advocates Complaints Commission (Cap 16)</span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[46px] font-extrabold leading-[1.1] tracking-tight text-white">
                Transparent Justice. Verified Advocates. Trusted Legal Services.
              </h1>

              <p className="text-sm sm:text-base leading-relaxed text-[#CBD5E1] max-w-2xl">
                {lang === 'en'
                  ? 'Official national legal integrity platform uniting AI-powered complaint intelligence, Law Society of Kenya advocate verification, and transparent oversight from Registry intake through mediation and Advocates Disciplinary Tribunal enforcement.'
                  : t.home.heroSubtitle}
              </p>

              {/* Primary Actions */}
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

            {/* Statutory Assurance Card */}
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
                      Filing, review, IHADR mediation, and Tribunal prosecution are strictly free of charge.
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#C9A227] mt-0.5 shrink-0" />
                  <div>
                    <div className="font-semibold text-white">Data Protection Act 2019</div>
                    <div className="text-[#CBD5E1] mt-0.5">
                      Citizen identifiers are masked in public views with strict role-enforced clearance.
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#C9A227] mt-0.5 shrink-0" />
                  <div>
                    <div className="font-semibold text-white">Direct Advocate Onboarding</div>
                    <div className="text-[#CBD5E1] mt-0.5">
                      Enrolled advocates onboard directly with AI document checks and System Admin approval.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. ROLE ACCESS CARDS (Redirect directly to Role Selection Login or Direct Advocate Onboarding) */}
        <section id="roles" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[#0F766E]">Choose Your Access Portal</div>
              <h2 className="font-display text-2xl font-bold text-[#0B1F3A] mt-0.5">
                Dedicated Role Entry &amp; Verification Pathways
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onGoToAuth('citizen', 'login')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
            >
              <span>Proceed to Role Sign-In Page</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Citizen Card */}
            <div className="glass-panel rounded-2xl p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-xl neu-soft flex items-center justify-center text-[#0F766E]">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-[#0B1F3A]">Citizen</h3>
                  <p className="text-xs text-[#475569] leading-relaxed mt-1">
                    Register or sign in to submit complaints, upload supporting copies, receive live alerts, and monitor resolution progress.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => onGoToAuth('citizen', 'login')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl whitespace-nowrap"
                >
                  Citizen Sign In / Register
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('file')}
                  className="px-4 py-2 text-xs font-semibold text-[#0B1F3A] surface-inset hover:bg-white rounded-xl whitespace-nowrap"
                >
                  Submit Complaint
                </button>
              </div>
            </div>

            {/* Advocate Card (Direct Onboarding — no public registration) */}
            <div className="glass-panel rounded-2xl p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-xl neu-soft flex items-center justify-center text-[#C9A227]">
                  <Briefcase className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-[#0B1F3A]">Advocate</h3>
                  <p className="text-xs text-[#475569] leading-relaxed mt-1">
                    Advocates do not register as standard public users. Onboard directly with National ID, Admission Certificate, and Practicing Certificate, or sign in once approved.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => onNavigate('advocate_register')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl whitespace-nowrap"
                >
                  Direct Advocate Onboarding
                </button>
                <button
                  type="button"
                  onClick={() => onGoToAuth('advocate', 'login')}
                  className="px-4 py-2 text-xs font-semibold text-[#0B1F3A] surface-inset hover:bg-white rounded-xl whitespace-nowrap"
                >
                  Advocate Sign In
                </button>
              </div>
            </div>

            {/* ACC Official Card */}
            <div className="glass-panel rounded-2xl p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-xl neu-soft flex items-center justify-center text-[#0B1F3A]">
                  <Gavel className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-[#0B1F3A]">ACC Official</h3>
                  <p className="text-xs text-[#475569] leading-relaxed mt-1">
                    Investigators, State Counsel, IHADR Mediators, ADT Prosecutors, Commissioners, and System Administrators managing triage and enforcement.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => onGoToAuth('official', 'login')}
                  className="px-4 py-2 text-xs font-semibold text-[#0B1F3A] bg-[#C9A227] hover:bg-[#B48E1E] rounded-xl whitespace-nowrap"
                >
                  ACC Official Sign In
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 3. TRUST SECTION */}
        <section id="trust" className="space-y-4">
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
                Direct credential onboarding verifying National ID, Admission Certificate, and Practicing Certificate prior to Admin approval.
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5 space-y-2.5">
              <div className="w-10 h-10 rounded-xl neu-soft flex items-center justify-center text-[#C9A227]">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="font-display text-base font-bold text-[#0B1F3A]">AI Complaint Intelligence</h3>
              <p className="text-xs text-[#475569] leading-relaxed">
                Automated SOPPEC 1–12 classification, jurisdictional admissibility gates, and English/Kiswahili case summarization.
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5 space-y-2.5">
              <div className="w-10 h-10 rounded-xl neu-soft flex items-center justify-center text-[#0B1F3A]">
                <Lock className="w-5 h-5" />
              </div>
              <h3 className="font-display text-base font-bold text-[#0B1F3A]">Secure Case Management</h3>
              <p className="text-xs text-[#475569] leading-relaxed">
                HMAC-signed evidence URLs, strict no-cache privacy boundaries on case files, and server-enforced RBAC.
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5 space-y-2.5">
              <div className="w-10 h-10 rounded-xl neu-soft flex items-center justify-center text-[#0F766E]">
                <Eye className="w-5 h-5" />
              </div>
              <h3 className="font-display text-base font-bold text-[#0B1F3A]">Transparent Resolution</h3>
              <p className="text-xs text-[#475569] leading-relaxed">
                Real-time milestone tracking across Registry intake, Section 53 notices, IHADR mediation, and ADT compliance.
              </p>
            </div>
          </div>
        </section>

        {/* 4. HOW IT WORKS TIMELINE */}
        <section id="how-it-works" className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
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
                desc: 'Complete the bilingual guided Help Form, upload supporting copies, sign the declaration, and receive a File Reference and Tracking Code.',
                icon: <FileText className="w-4 h-4 text-[#0F766E]" />,
              },
              {
                step: '02',
                title: 'Analyze',
                desc: 'The AI Integrity Engine screens statutory jurisdiction, assigns SOPPEC misconduct codes, computes severity risk, and retrieves precedents.',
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
                desc: 'Matters conclude through IHADR mediation settlement or Advocates Disciplinary Tribunal (ADT) prosecution and sentence monitoring.',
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
        <section id="ai-engine" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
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
                Every AI recommendation operates strictly as an advisory safeguard under human Commission authority, with mandatory reason logging whenever an officer overrides a track.
              </p>
            </div>

            <div className="bg-white/10 border border-white/15 rounded-xl p-4 text-xs text-[#E2E8F0] space-y-1.5">
              <div className="font-semibold text-white">PII-Redacted Processing</div>
              <p className="text-[#CBD5E1] leading-relaxed">
                National IDs, telephone numbers, and account numbers are masked server-side before AI statutory analysis under the Data Protection Act, 2019.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {
                title: 'Complaint prioritization',
                desc: 'Computes 0–100 urgency scores based on withheld client funds, vulnerable estate beneficiaries, and repeat practitioner alerts.',
                icon: <Activity className="w-5 h-5 text-[#0F766E]" />,
              },
              {
                title: 'Risk detection',
                desc: 'Detects unlicensed suspects, struck-off practitioners, overdue Section 53 responses, and repeat complaint clusters.',
                icon: <ShieldAlert className="w-5 h-5 text-[#B91C1C]" />,
              },
              {
                title: 'Case summarization',
                desc: 'Produces concise English and Kiswahili statutory briefs, extracts financial figures and dates, and flags missing documents.',
                icon: <FileCheck2 className="w-5 h-5 text-[#0B1F3A]" />,
              },
              {
                title: 'Advocate verification',
                desc: 'Cross-checks uploaded National ID, Admission Certificate, and Practicing Certificate against submitted details for Admin review.',
                icon: <UserCheck className="w-5 h-5 text-[#C9A227]" />,
              },
            ].map((cap) => (
              <div key={cap.title} className="surface-card rounded-2xl p-6 space-y-3">
                <div className="w-10 h-10 rounded-xl neu-soft flex items-center justify-center">
                  {cap.icon}
                </div>
                <h3 className="font-display text-base font-bold text-[#0B1F3A]">{cap.title}</h3>
                <p className="text-xs text-[#475569] leading-relaxed">{cap.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 6. ADVOCATE VERIFICATION PREVIEW */}
        <section id="verify-preview" className="space-y-4">
          <div>
            <div className="text-xs font-semibold text-[#0F766E]">Live Public Roll Search</div>
            <h2 className="font-display text-2xl font-bold text-[#0B1F3A] mt-0.5">
              Advocate Verification Preview &amp; Trust Indicator
            </h2>
          </div>

          <div className="glass-navy text-white rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#C9A227]">
                <BadgeCheck className="w-4 h-4 shrink-0" />
                <span>LSK Roll &amp; Professional Trust Indicator</span>
              </div>
              <h3 className="font-display text-xl font-bold text-white">{t.home.verifyTitle}</h3>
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

            <div className="bg-white/10 border border-white/15 rounded-xl p-5 min-h-[170px] flex flex-col justify-center">
              {!hasSearched ? (
                <div className="space-y-3 text-xs text-[#CBD5E1]">
                  <div className="flex items-center gap-2 text-white font-semibold">
                    <ShieldCheck className="w-4 h-4 text-[#5EEAD4] shrink-0" />
                    <span>Instant Practicing Certificate &amp; Trust Indicator Verification</span>
                  </div>
                  <p className="leading-relaxed">
                    Search any advocate by surname, law firm, or LSK P.105 number to view active verification status, disciplinary history, and Professional Trust Indicator score.
                  </p>
                </div>
              ) : searchResults && searchResults.length === 0 ? (
                <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-xl p-4 space-y-2 text-xs">
                  <div className="font-semibold flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>No Matching Advocate Found on LSK Roll</span>
                  </div>
                  <p>
                    No enrolled practitioner matched &ldquo;{advQuery}&rdquo;. Verify credentials or report suspected unlicensed practice.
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
                      compact
                      onStartComplaint={(chosen) => onStartComplaintWithAdvocate(chosen)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 7. SECURITY SECTION */}
        <section id="security" className="surface-card rounded-2xl p-6 sm:p-8 space-y-6">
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
                Server-enforced 8-role permission matrix with tiered authentication rate limits and temporary lockout protection.
              </p>
            </div>

            <div className="surface-inset rounded-2xl p-5 space-y-2.5">
              <div className="flex items-center gap-2 font-display text-base font-bold text-[#0B1F3A]">
                <Lock className="w-4 h-4 text-[#C9A227]" />
                <span>Encrypted records</span>
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">
                Scrypt salted password hashing, HMAC-SHA256 signed document links, and strict no-store cache protection on sensitive records.
              </p>
            </div>

            <div className="surface-inset rounded-2xl p-5 space-y-2.5">
              <div className="flex items-center gap-2 font-display text-base font-bold text-[#0B1F3A]">
                <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
                <span>Audit trails</span>
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">
                Every login event, password change, role update, case action, and sensitive dossier access is logged in an immutable audit trail.
              </p>
            </div>
          </div>
        </section>

        {/* FINAL REDIRECT CALLOUT TO ROLE LOGIN / ONBOARDING */}
        <section className="glass-navy text-white rounded-3xl p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-semibold text-[#C9A227]">
              Portal Gateway · Role Selection &amp; Onboarding
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              Ready to Enter Your ACC Workspace?
            </h2>
            <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
              Proceed to the role gateway to sign in or register as a Citizen, onboard directly as an Advocate, or sign in with Commission Staff credentials.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onGoToAuth('citizen', 'login')}
              className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#0B1F3A] bg-[#C9A227] hover:bg-[#B48E1E] rounded-xl transition-colors whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              <span>Proceed to Login / Register</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('advocate_register')}
              className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl transition-colors whitespace-nowrap"
            >
              <UserCheck className="w-4 h-4" />
              <span>Direct Advocate Onboarding</span>
            </button>
          </div>
        </section>
      </main>

      <footer className="bg-[#0B1F3A] border-t-2 border-[#C9A227]/60 mt-8">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#CBD5E1]">
          <div className="flex flex-wrap items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
            <span className="font-semibold text-white">{t.footer.mandate}</span>
            <span className="text-[#94A3B8]" aria-hidden="true">·</span>
            <span className="text-[#CBD5E1]">{t.footer.copyright}</span>
          </div>
          <div className="text-[#E2E8F0] font-medium">{t.footer.privacy}</div>
        </div>
      </footer>
    </div>
  );
}
