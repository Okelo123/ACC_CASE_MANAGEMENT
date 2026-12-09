import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Calendar,
  Clock,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  getAssignedOfficerName,
  getCaseClassificationCategory,
  getCaseDeadline,
  getCasePriorityScore,
  getCaseSeverity,
} from '../../lib/caseHelpers';
import { useAdvocatesQuery } from '../../services/advocates.service';
import { useCasesQuery } from '../../services/cases.service';
import { CaseRecord, Language, SeverityLevel } from '../../types/acc';

interface InvestigatorWorkspaceProps {
  lang: Language;
  onOpenDossier: (caseId: string) => void;
  onViewAdvocateProfile: (advocateId: string) => void;
}

export function InvestigatorWorkspace({
  onOpenDossier,
  onViewAdvocateProfile,
}: InvestigatorWorkspaceProps) {
  const [severityFilter, setSeverityFilter] = useState<'ALL' | SeverityLevel>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const { data: casesRaw = [], isLoading, error } = useCasesQuery(true);
  const { data: advocates = [] } = useAdvocatesQuery();
  const cases = casesRaw as CaseRecord[];

  const assignedCases = [...cases]
    .filter((c) => {
      const sev = getCaseSeverity(c);
      const matchesSev = severityFilter === 'ALL' || sev === severityFilter;
      const q = searchQuery.trim().toLowerCase();
      const cat = getCaseClassificationCategory(c).toLowerCase();
      const matchesSearch =
        !q ||
        c.fileRefNo.toLowerCase().includes(q) ||
        c.respondentNameRaw.toLowerCase().includes(q) ||
        c.complainantName.toLowerCase().includes(q) ||
        cat.includes(q);
      return matchesSev && matchesSearch;
    })
    .sort((a, b) => getCasePriorityScore(b) - getCasePriorityScore(a));

  const renderRiskColor = (sev: SeverityLevel) => {
    if (sev === 'High') return 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]';
    if (sev === 'Medium') return 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]';
    return 'text-[#0F766E] bg-[#F0FDFA] border-[#99F6E4]';
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Workspace Header */}
      <div className="surface-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#0F766E] flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5" />
              <span>Investigator Workspace · Review &amp; Investigation Division</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A]">
              Assigned Investigation Docket
            </h1>
            <p className="text-xs sm:text-sm text-[#475569]">
              Prioritized docket ordered by AI severity &amp; statutory response deadlines. Click any card to open the 3-panel legal workspace.
            </p>
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Case ID, Advocate, Category..."
              className="w-full pl-10 pr-3 py-2.5 text-sm surface-inset rounded-xl text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E2E8F0]">
          {(['ALL', 'High', 'Medium', 'Low'] as const).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setSeverityFilter(level)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                severityFilter === level
                  ? 'bg-[#0B1F3A] text-white'
                  : 'surface-inset text-[#475569] hover:text-[#0B1F3A]'
              }`}
            >
              {level === 'ALL'
                ? `All Assigned (${cases.length})`
                : `${level} Risk (${cases.filter((c) => getCaseSeverity(c) === level).length})`}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-2xl p-5 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error instanceof Error ? error.message : 'Unable to load assigned cases.'}</span>
        </div>
      )}

      {isLoading ? (
        <div className="surface-card rounded-2xl p-10 text-center text-sm text-[#64748B]">
          Loading assigned statutory files...
        </div>
      ) : assignedCases.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center text-sm text-[#64748B]">
          No assigned cases match your selected risk filter or search query.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {assignedCases.map((c) => {
            const sev = getCaseSeverity(c);
            const priority = getCasePriorityScore(c);
            const category = getCaseClassificationCategory(c);
            const deadline = getCaseDeadline(c);
            const assignedDate = c.assignedDate || c.createdAt.slice(0, 10);
            const officer = getAssignedOfficerName(c);
            const adv = c.advocateId ? advocates.find((a) => a.id === c.advocateId) : null;

            return (
              <div
                key={c.id}
                onClick={() => onOpenDossier(c.id)}
                className="surface-card rounded-2xl p-5 flex flex-col justify-between space-y-4 hover:border-[#0F766E]/60 cursor-pointer transition-all"
              >
                <div className="space-y-3">
                  {/* Top Row: Case ID & Risk Level */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#0B1F3A] tabular-nums">
                      {c.fileRefNo}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold rounded-md border ${renderRiskColor(
                        sev
                      )}`}
                    >
                      {sev === 'High' && <ShieldAlert className="w-3 h-3" />}
                      <span>{sev} Risk</span>
                    </span>
                  </div>

                  {/* Category & Matter */}
                  <div>
                    <div className="text-xs font-semibold text-[#0F766E]">{category}</div>
                    <h2 className="font-display text-base font-bold text-[#0B1F3A] mt-0.5">
                      {c.complainantName} vs. {c.respondentNameRaw}
                    </h2>
                    <p className="text-xs text-[#475569] mt-1 line-clamp-2 leading-relaxed">
                      {c.aiAssessment.summaryEn}
                    </p>
                  </div>

                  {/* Key Investigator Metrics Grid */}
                  <div className="grid grid-cols-2 gap-2.5 text-xs surface-inset rounded-xl p-3">
                    <div>
                      <div className="text-[11px] text-[#64748B]">Priority Score</div>
                      <div className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                        {priority} / 100
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">Current Stage</div>
                      <div className="font-mono font-semibold text-[#0B1F3A] truncate">
                        {c.status.replace(/_/g, ' ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-[#334155]">
                      <Calendar className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                      <div>
                        <div className="text-[10px] text-[#64748B]">Assigned</div>
                        <div className="font-mono text-[11px] tabular-nums">{assignedDate}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-[#334155]">
                      <Clock className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" />
                      <div>
                        <div className="text-[10px] text-[#64748B]">Deadline</div>
                        <div className="font-mono text-[11px] font-semibold text-[#991B1B] tabular-nums">
                          {deadline}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Footer */}
                <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2 text-xs">
                  <div className="truncate text-[#64748B]">
                    <span>{officer}</span>
                    {adv && (
                      <>
                        <span className="mx-1.5">·</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onViewAdvocateProfile(adv.id);
                          }}
                          className="font-medium text-[#0B1F3A] hover:text-[#0F766E] underline"
                        >
                          Advocate Profile
                        </button>
                      </>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#0F766E] shrink-0">
                    <span>Open Workspace</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
