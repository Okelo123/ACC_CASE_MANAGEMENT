import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Download,
  Lock,
  MessageSquare,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { DICTIONARY } from '../../i18n/dictionary';
import { getCaseSeverity } from '../../lib/caseHelpers';
import { CaseRecord, Language, ScreenRoute } from '../../types/acc';

interface NotificationsViewProps {
  lang: Language;
  isStaff: boolean;
  cases: CaseRecord[];
  onOpenCase: (caseRecord: CaseRecord) => void;
}

export function NotificationsView({
  lang,
  isStaff,
  cases,
  onOpenCase,
}: NotificationsViewProps) {
  const [filter, setFilter] = useState<'all' | 'urgent' | 'sms'>('all');

  const items = isStaff
    ? cases.flatMap((c) => {
        const sev = getCaseSeverity(c);
        const list: {
          id: string;
          caseRef: CaseRecord;
          type: 'urgent' | 'sms';
          title: string;
          body: string;
          date: string;
        }[] = [];
        if (sev === 'High') {
          list.push({
            id: `alert-${c.id}`,
            caseRef: c,
            type: 'urgent',
            title: `High-Risk AI Alert · ${c.fileRefNo}`,
            body: `${c.respondentNameRaw} (${c.aiAssessment.classificationCategory || c.matterCategory}) — ${c.aiAssessment.summaryEn}`,
            date: c.updatedAt,
          });
        }
        c.auditLogs.slice(0, 1).forEach((log) => {
          list.push({
            id: `aud-${log.id}`,
            caseRef: c,
            type: 'sms',
            title: `${log.actorName} · ${c.fileRefNo}`,
            body: log.action,
            date: log.createdAt,
          });
        });
        return list;
      })
    : cases.flatMap((c) =>
        c.smsFeed.map((msg) => ({
          id: msg.id,
          caseRef: c,
          type: 'sms' as const,
          title: `${msg.channel} Dispatch · ${c.fileRefNo} (${c.trackingCode})`,
          body: lang === 'en' ? msg.messageEn : msg.messageSw,
          date: msg.sentAt,
        }))
      );

  const sorted = items
    .filter((i) => filter === 'all' || i.type === filter)
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="surface-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A] flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#C9A227]" />
            <span>{isStaff ? 'Commission Notifications & AI Alerts' : 'Citizen Notification Center'}</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            {isStaff
              ? 'Real-time high-risk triage alerts, statutory deadlines, and registry audit dispatches.'
              : 'SMS, WhatsApp, and official ACC Registry status notices for your complaints.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-xl border border-[#E2E8F0]">
          {(['all', 'urgent', 'sms'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                filter === tab ? 'bg-[#0B1F3A] text-white' : 'text-[#475569] hover:text-[#0B1F3A]'
              }`}
            >
              {tab === 'all' ? 'All' : tab === 'urgent' ? 'High Risk' : 'Registry & SMS'}
            </button>
          ))}
        </div>
      </div>

      <div className="surface-card rounded-2xl divide-y divide-[#E2E8F0]">
        {sorted.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            No notifications match this filter.
          </div>
        ) : (
          sorted.map((item) => (
            <div
              key={item.id}
              onClick={() => onOpenCase(item.caseRef)}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F8FAFC] cursor-pointer transition-colors"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs font-mono">
                  {item.type === 'urgent' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" />
                  ) : (
                    <MessageSquare className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                  )}
                  <span className="font-semibold text-[#0B1F3A]">{item.title}</span>
                  <span className="text-[#94A3B8]">·</span>
                  <span className="text-[#64748B]">{item.date.slice(0, 16).replace('T', ' ')}</span>
                </div>
                <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">{item.body}</p>
              </div>
              <button
                type="button"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] shrink-0"
              >
                <span>Open</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

interface CitizenProfileProps {
  lang: Language;
  cases: CaseRecord[];
  onNavigate: (screen: ScreenRoute) => void;
}

export function CitizenProfile({ lang, cases, onNavigate }: CitizenProfileProps) {
  const t = DICTIONARY[lang];
  const [smsConsent, setSmsConsent] = useState(true);
  const [whatsappConsent, setWhatsappConsent] = useState(true);

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="surface-card rounded-2xl p-6 sm:p-8 space-y-4">
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#0B1F3A] text-white flex items-center justify-center">
              <UserCheck className="w-6 h-6 text-[#C9A227]" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
                Citizen Account &amp; Privacy Profile
              </h1>
              <p className="text-xs text-[#64748B]">
                Protected under the Kenya Data Protection Act, 2019 · Free Statutory Service
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('file')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-lg whitespace-nowrap"
          >
            Submit New Complaint
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="surface-inset rounded-xl p-4">
            <div className="text-[#64748B]">Registered Complaints</div>
            <div className="font-mono text-2xl font-bold text-[#0B1F3A] mt-1 tabular-nums">
              {cases.length}
            </div>
          </div>
          <div className="surface-inset rounded-xl p-4">
            <div className="text-[#64748B]">Preferred Language</div>
            <div className="font-semibold text-base text-[#0B1F3A] mt-1">
              {lang === 'en' ? 'English (Kenya)' : 'Kiswahili'}
            </div>
          </div>
          <div className="surface-inset rounded-xl p-4">
            <div className="text-[#64748B]">Data Protection Status</div>
            <div className="font-semibold text-sm text-[#0F766E] mt-1 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>DPA 2019 Masking Active</span>
            </div>
          </div>
        </div>

        <div className="pt-2 space-y-3">
          <h2 className="font-display text-base font-bold text-[#0B1F3A]">
            Notification Preferences
          </h2>
          <label className="flex items-center gap-3 text-xs text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={smsConsent}
              onChange={(e) => setSmsConsent(e.target.checked)}
              className="h-4 w-4 rounded text-[#0F766E]"
            />
            <span>Receive instant SMS updates on stage transitions (AI Review → Investigation → Hearing → Resolution)</span>
          </label>
          <label className="flex items-center gap-3 text-xs text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={whatsappConsent}
              onChange={(e) => setWhatsappConsent(e.target.checked)}
              className="h-4 w-4 rounded text-[#0F766E]"
            />
            <span>Receive WhatsApp notices for missing document requests and hearing dates</span>
          </label>
        </div>

        <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
            <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
            <span>Commission Physical Registry &amp; Official Forms</span>
          </div>
          <p className="text-xs text-[#475569]">{t.registryAddress} · {t.registryPhone} · {t.registryEmail}</p>
          <div className="flex flex-wrap gap-3">
            <a
              href="/assets/aistudio/HELP-FORM-ENGLISH-1_35d5f6c6.pdf"
              download="ACC-Help-Form-English.pdf"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold surface-inset rounded-lg hover:bg-white"
            >
              <Download className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>{t.home.downloadEn}</span>
            </a>
            <a
              href="/assets/aistudio/HELP-FORM-KISWAHILI_8eb8ab9b.pdf"
              download="ACC-Help-Form-Kiswahili.pdf"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold surface-inset rounded-lg hover:bg-white"
            >
              <Download className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>{t.home.downloadSw}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
