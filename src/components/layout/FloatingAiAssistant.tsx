import { useState } from 'react';
import { AlertTriangle, Bot, Send, Sparkles, X } from 'lucide-react';
import { CaseRecord } from '../../types/acc';

interface FloatingAiAssistantProps {
  isOpen: boolean;
  onToggle: () => void;
  cases: CaseRecord[];
  activeCaseId: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  caseRef?: string;
}

const QUICK_PROMPTS = [
  'Summarize this case',
  'Find similar complaints',
  'Recommend next action',
  'Explain case history',
];

export function FloatingAiAssistant({
  isOpen,
  onToggle,
  cases,
  activeCaseId,
}: FloatingAiAssistantProps) {
  const [selectedCaseId, setSelectedCaseId] = useState<string>(activeCaseId || cases[0]?.id || '');
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'I am the ACC Statutory Legal Assistant. Select a case file and choose a quick action or ask any question regarding Cap 16 procedures, SOPPEC charges, or case history.',
    },
  ]);

  const effectiveCaseId =
    cases.some((c) => c.id === selectedCaseId) ? selectedCaseId : activeCaseId || cases[0]?.id || '';
  const activeCase = cases.find((c) => c.id === effectiveCaseId) ?? cases[0];

  const sendQuery = async (promptText: string) => {
    const q = promptText.trim();
    if (!q || isLoading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: q,
      caseRef: activeCase?.fileRefNo,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          caseId: activeCase?.id,
        }),
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok || !data.answer) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'error',
            text: data.error || 'Unable to generate AI assistant response.',
          },
        ]);
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer!,
          caseRef: activeCase?.fileRefNo,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'error',
          text: 'Network error reaching /api/ai/assistant.',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="no-print fixed bottom-5 right-5 z-40">
      {!isOpen ? (
        <button
          type="button"
          onClick={onToggle}
          className="inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-[#0B1F3A] hover:bg-[#132E54] text-white shadow-xl border border-[#C9A227]/40 transition-all"
        >
          <Bot className="w-4 h-4 text-[#C9A227]" />
          <span className="text-xs font-semibold whitespace-nowrap">ACC Legal AI</span>
        </button>
      ) : (
        <div className="w-[360px] sm:w-[400px] max-w-[calc(100vw-2rem)] bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
          {/* Header */}
          <div className="bg-[#0B1F3A] text-white px-4 py-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#C9A227]/20 border border-[#C9A227]/40 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-[#C9A227]" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm font-bold truncate">ACC AI Legal Assistant</div>
                <div className="text-[11px] text-[#CBD5E1] truncate">
                  Advisory Statutory &amp; Case Co-Pilot
                </div>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close AI Assistant"
              onClick={onToggle}
              className="p-1.5 text-[#CBD5E1] hover:text-white rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Case Context Selector */}
          <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center gap-2 text-xs">
            <span className="text-[#64748B] font-medium shrink-0">Case File:</span>
            <select
              value={effectiveCaseId}
              onChange={(e) => setSelectedCaseId(e.target.value)}
              className="flex-1 min-w-0 px-2 py-1 bg-white border border-[#CBD5E1] rounded-lg font-mono text-xs text-[#0B1F3A] truncate"
            >
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fileRefNo} · {c.respondentNameRaw}
                </option>
              ))}
            </select>
          </div>

          {/* Quick Actions */}
          <div className="px-4 py-2.5 border-b border-[#E2E8F0] bg-white flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={isLoading}
                onClick={() => sendQuery(q)}
                className="px-2.5 py-1 text-[11px] font-semibold bg-[#F1F5F9] hover:bg-[#0B1F3A] hover:text-white text-[#0B1F3A] rounded-lg transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8FAFC] min-h-[220px]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-xl p-3 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[#0B1F3A] text-white ml-8'
                    : m.role === 'error'
                    ? 'bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] mr-4 flex items-start gap-2'
                    : 'bg-white border border-[#E2E8F0] text-[#0B1F3A] mr-4'
                }`}
              >
                {m.role === 'error' && <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
                <div className="space-y-1 min-w-0">
                  {m.caseRef && (
                    <div
                      className={`font-mono text-[10px] font-semibold ${
                        m.role === 'user' ? 'text-[#C9A227]' : 'text-[#0F766E]'
                      }`}
                    >
                      {m.caseRef}
                    </div>
                  )}
                  <div className="whitespace-pre-wrap">{m.text}</div>
                </div>
              </div>
            ))}
            {isLoading && (
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-3 text-xs text-[#64748B] mr-8">
                Reviewing statutory record and precedents...
              </div>
            )}
          </div>

          {/* Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuery(input);
            }}
            className="p-3 bg-white border-t border-[#E2E8F0] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about this case or Cap 16..."
              className="flex-1 px-3 py-2 text-xs surface-inset rounded-xl text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              aria-label="Send question"
              className="p-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
