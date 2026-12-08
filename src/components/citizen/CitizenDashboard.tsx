import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Download,
  FileText,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { DICTIONARY } from '../../i18n/dictionary';
import { getAdvocateIntegrityScore } from '../../lib/caseHelpers';
import { verifyAdvocateQuery } from '../../lib/triageEngine';
import { Advocate, CaseRecord, Language, ScreenRoute } from '../../types/acc';

interface CitizenDashboardProps {
  lang: Language;
  advocates: Advocate[];
  cases: CaseRecord[];
  onNavigate: (screen: ScreenRoute) => void;
  onStartComplaintWithAdvocate: (advocate: Advocate | null, rawQuery?: string) => void;
  onTrackCode: (code: string) => void;
  onViewAdvocateProfile?: (advocateId: string) => void;
}

const SAMPLE_SEARCHES = [
  { label: 'Wanjiku Kamau', query: 'Wanjiku Kamau' },
  { label: 'Samuel Korir (Struck Off)', query: 'P.105/4105/08' },
  { label: 'David Musyoka (Inactive PC)', query: 'Musyoka' },
  { label: 'Peter Njoroge (Unregistered)', query: 'Wakili Mtaani' },
];

export function CitizenDashboard({
  lang,
  advocates,
  cases,
  onNavigate,
  onStartComplaintWithAdvocate,
  onTrackCode,
}: CitizenDashboardProps) {
  const t = DICTIONARY[lang];
  const [advQuery, setAdvQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Advocate[] | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [trackingInput, setTrackingInput] = useState('');
  const [isSearchingAdv, setIsSearchingAdv] = useState(false);

  const recentCases = cases.slice(0, 4);
  const recentNotifications = cases
    .flatMap((c) =>
      c.smsFeed.map((msg) => ({
        ...msg,
        fileRefNo: c.fileRefNo,
        trackingCode: c.trackingCode,
      }))
    )
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
    .slice(0, 4);

  const handleAdvocateSearch = async (customQuery?: string) => {
    const q = (customQuery ?? advQuery).trim();
    if (customQuery !== undefined) {
      setAdvQuery(customQuery);
    }
    if (!q) {
      setSearchResults(null);
      setHasSearched(false);
      return;
    }

    setIsSearchingAdv(true);
    try {
      const res = await fetch(`/api/verify-advocate?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = (await res.json()) as { results: Advocate[] };
        setSearchResults(data.results);
      } else {
        setSearchResults(verifyAdvocateQuery(q, advocates));
      }
    } catch {
      setSearchResults(verifyAdvocateQuery(q, advocates));
    } finally {
      setIsSearchingAdv(false);
      setHasSearched(true);
    }
  };

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingInput.trim()) return;
    onTrackCode(trackingInput.trim().toUpperCase());
  };

  const renderStatusGuidance = (adv: Advocate) => {
    if (adv.pcStatus === 'active') {
      return {
        icon: <CheckCircle2 className="w-4 h-4 text-[#0F766E] shrink-0" />,
        textClass: 'text-[#0F766E]',
        boxClass: 'bg-white border-[#CBD5E1]',
        label: t.statusLabels.active,
        guidance:
          lang === 'en'
            ? 'Enrolled Advocate holding a valid 2026 Practicing Certificate.'
            : 'Wakili aliyesajiliwa na mwenye Cheti Halali cha Kuhudumu 2026.',
      };
    }
    if (adv.pcStatus === 'inactive') {
      return {
        icon: <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />,
        textClass: 'text-[#92400E]',
        boxClass: 'bg-[#FFFBEB] border-[#FDE68A]',
        label: t.statusLabels.inactive,
        guidance:
          lang === 'en'
            ? 'Enrolled on the LSK Roll, but no current annual Practicing Certificate renewed.'
            : 'Yuko kwenye sajili ya LSK lakini hana Cheti cha Kuhudumu cha mwaka huu.',
      };
    }
    if (adv.pcStatus === 'struck_off') {
      return {
        icon: <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0" />,
        textClass: 'text-[#991B1B]',
        boxClass: 'bg-[#FEF2F2] border-[#FECACA]',
        label: t.statusLabels.struck_off,
        guidance:
          lang === 'en'
            ? 'Struck Off the Roll of Advocates. Do not pay legal fees or hand over titles.'
            : 'Amefutwa kwenye sajili ya mawakili. Usilipe ada au kukabidhi hati.',
      };
    }
    return {
      icon: <ShieldAlert className="w-4 h-4 text-[#B91C1C] shrink-0" />,
      textClass: 'text-[#991B1B]',
      boxClass: 'bg-[#FEF2F2] border-[#FECACA]',
      label: t.statusLabels.unregistered_suspect,
      guidance:
        lang === 'en'
          ? 'Masquerader Alert: No LSK Admission Record found. Report immediately.'
          : 'Tahadhari ya Tapeli: Hakuna usajili wowote katika sajili ya LSK.',
    };
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* 1. Welcome Hero & Quick Tracking / LSK Lookup */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 surface-card rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#0F766E]">
              {lang === 'en'
                ? 'Accountability & Justice Rebooted · Kenya Legal Integrity Platform'
                : 'Uwajibikaji na Haki · Mfumo wa Uadilifu wa Sheria Kenya'}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0B1F3A]">
              {t.home.heroTitle}
            </h1>
            <p className="text-sm sm:text-[15px] leading-relaxed text-[#475569] max-w-2xl">
              {t.home.heroSubtitle}
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('file')}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[46px]"
              >
                <FileText className="w-4 h-4 text-[#C9A227]" />
                <span>{lang === 'en' ? 'Submit New Complaint' : t.home.lodgeButton}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <form onSubmit={handleTrackSubmit} className="flex-1 flex items-center gap-2">
                <input
                  type="text"
                  value={trackingInput}
                  onChange={(e) => setTrackingInput(e.target.value)}
                  placeholder={t.home.trackPlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl text-[#0B1F3A] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 min-h-[46px]"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 text-sm font-semibold text-[#0B1F3A] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[46px]"
                >
                  {t.home.trackButton}
                </button>
              </form>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#64748B]">
            <span>{t.ministryLine}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onTrackCode('ACC-TRK-8841')}
              className="font-mono text-[#0F766E] hover:underline font-semibold"
            >
              {lang === 'en' ? 'Track Demo Case: ACC-TRK-8841' : 'Mfano: ACC-TRK-8841'}
            </button>
          </div>
        </div>

        {/* Right: Deep Navy LSK Verification Panel */}
        <div className="lg:col-span-5 glass-navy text-white rounded-2xl p-6 sm:p-7 flex flex-col justify-between space-y-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#C9A227]">
              <Scale className="w-4 h-4 shrink-0" />
              <span>{lang === 'en' ? 'LSK Roll & Integrity Verification' : 'Ukaguzi wa Sajili ya LSK'}</span>
            </div>
            <h2 className="font-display text-xl font-bold text-white">{t.home.verifyTitle}</h2>
            <p className="text-xs leading-relaxed text-[#CBD5E1]">{t.home.verifySubtitle}</p>
          </div>

          <div className="space-y-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAdvocateSearch();
              }}
              className="flex items-center gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={advQuery}
                  onChange={(e) => setAdvQuery(e.target.value)}
                  placeholder={t.home.verifyPlaceholder}
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-white text-[#0B1F3A] rounded-xl placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#C9A227] min-h-[42px]"
                />
              </div>
              <button
                type="submit"
                disabled={isSearchingAdv}
                className="px-4 py-2.5 text-xs font-semibold bg-[#C9A227] hover:bg-[#B48E1E] text-[#0B1F3A] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
              >
                {isSearchingAdv ? '...' : t.home.verifyButton}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
              <span>{t.home.samplePrompt}</span>
              {SAMPLE_SEARCHES.map((s) => (
                <button
                  key={s.query}
                  type="button"
                  onClick={() => handleAdvocateSearch(s.query)}
                  className="underline decoration-[#475569] hover:text-white transition-colors"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white/10 border border-white/15 rounded-xl p-4 min-h-[152px] flex flex-col justify-center">
            {!hasSearched ? (
              <div className="text-xs text-[#CBD5E1] space-y-1.5">
                <div className="flex items-center gap-2 text-white font-semibold">
                  <ShieldCheck className="w-4 h-4 text-[#C9A227] shrink-0" />
                  <span>
                    {lang === 'en'
                      ? 'Practicing Certificate & Integrity Check'
                      : 'Ukaguzi wa Leseni na Uadilifu'}
                  </span>
                </div>
                <p className="leading-relaxed">
                  {lang === 'en'
                    ? 'Search any advocate by surname, law firm, or LSK P.105 number before entrusting client funds or title deeds.'
                    : 'Andika jina la wakili, kampuni, au nambari ya P.105 kabla ya kulipa ada au kukabidhi hati miliki.'}
                </p>
              </div>
            ) : searchResults && searchResults.length === 0 ? (
              <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-lg p-3 space-y-1.5 text-xs">
                <div className="font-semibold flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>No Matching Advocate Found on LSK Roll</span>
                </div>
                <p>No enrolled practitioner matched &ldquo;{advQuery}&rdquo;. Treat as masquerader risk.</p>
                <button
                  type="button"
                  onClick={() => onStartComplaintWithAdvocate(null, advQuery)}
                  className="font-semibold underline"
                >
                  Report Unregistered Practice →
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[210px] overflow-y-auto pr-1">
                {searchResults?.map((adv) => {
                  const st = renderStatusGuidance(adv);
                  const score = getAdvocateIntegrityScore(adv);
                  return (
                    <div key={adv.id} className={`border rounded-lg p-3 text-[#0B1F3A] space-y-1.5 ${st.boxClass}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-xs">{adv.fullName}</div>
                          <div className="text-[11px] text-[#475569] font-mono tabular-nums">
                            {adv.lskPNumber || 'NO LSK ADMISSION'} · Integrity {score}/100
                          </div>
                        </div>
                        <div className={`flex items-center gap-1 text-[11px] font-semibold shrink-0 ${st.textClass}`}>
                          {st.icon}
                          <span>{st.label}</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-[#334155] leading-relaxed">{st.guidance}</p>
                      <div className="flex items-center justify-between pt-1 border-t border-black/10 text-[11px]">
                        <span className="font-mono text-[#475569] tabular-nums">
                          Active Inquiries: {adv.activeComplaints}
                        </span>
                        <button
                          type="button"
                          onClick={() => onStartComplaintWithAdvocate(adv)}
                          className="font-semibold text-[#0F766E] hover:underline"
                        >
                          Submit Complaint →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Recent Complaints & Notifications */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recent Complaints */}
        <div className="lg:col-span-7 surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
                {lang === 'en' ? 'Recent Complaints' : 'Malalamishi ya Hivi Karibuni'}
              </h2>
              <p className="text-xs text-[#64748B]">
                {lang === 'en'
                  ? 'Select a file to view real-time investigation progress and timeline'
                  : 'Chagua jalada kuona maendeleo ya uchunguzi'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className="text-xs font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
            >
              {lang === 'en' ? 'View All Cases →' : 'Tazama Zote →'}
            </button>
          </div>

          <div className="divide-y divide-[#E2E8F0]">
            {recentCases.map((c) => (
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
                    {c.complainantName} vs. {c.respondentNameRaw}
                  </div>
                  <div className="text-xs text-[#64748B]">
                    {c.county} County · {c.matterCategory.replace('_', ' ')}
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
        </div>

        {/* Citizen Notifications Preview */}
        <div className="lg:col-span-5 surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#C9A227]" />
              <span>{lang === 'en' ? 'Notifications' : 'Arifa za Hivi Punde'}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
            >
              {lang === 'en' ? 'All Alerts →' : 'Arifa Zote →'}
            </button>
          </div>

          <div className="space-y-3">
            {recentNotifications.map((msg) => (
              <div
                key={msg.id}
                onClick={() => onTrackCode(msg.trackingCode)}
                className="surface-inset rounded-xl p-3.5 space-y-1 cursor-pointer hover:border-[#0F766E]/40 transition-colors"
              >
                <div className="flex items-center justify-between text-[11px] font-mono text-[#64748B]">
                  <span className="font-semibold text-[#0F766E]">
                    {msg.channel} · {msg.fileRefNo}
                  </span>
                  <span>{msg.sentAt.slice(0, 10)}</span>
                </div>
                <p className="text-xs text-[#0B1F3A] leading-relaxed">
                  {lang === 'en' ? msg.messageEn : msg.messageSw}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Justice Resources, Official Help Form PDFs & Statutory Exclusions */}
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

      {/* 4. Three-Stage Statutory Lifecycle */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B1F3A]">
              {t.home.procedureTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#475569]">{t.home.procedureSubtitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {t.home.procedureStages.map((stage) => (
            <div key={stage.stage} className="surface-card rounded-2xl p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="text-xs font-mono font-semibold text-[#0F766E]">{stage.stage}</div>
                <h3 className="font-display text-lg font-bold text-[#0B1F3A]">{stage.title}</h3>
                <p className="text-xs leading-relaxed text-[#475569]">{stage.summary}</p>
              </div>
              <ul className="pt-3 border-t border-[#E2E8F0] space-y-2 text-xs text-[#334155]">
                {stage.steps.map((stepLine) => (
                  <li key={stepLine} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E] mt-0.5 shrink-0" />
                    <span>{stepLine}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
