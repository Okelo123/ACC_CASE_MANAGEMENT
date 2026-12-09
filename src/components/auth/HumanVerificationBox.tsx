import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { authService } from '../../services/auth.service';
import { HumanChallenge } from '../../types/acc';

interface HumanVerificationBoxProps {
  value: { challengeToken: string; answer: string };
  onChange: (next: { challengeToken: string; answer: string }) => void;
  refreshTrigger?: number;
}

export function HumanVerificationBox({
  value,
  onChange,
  refreshTrigger = 0,
}: HumanVerificationBoxProps) {
  const [challenge, setChallenge] = useState<HumanChallenge | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  const loadChallenge = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await authService.getHumanChallenge();
      setChallenge(data);
      onChange({ challengeToken: data.challengeToken, answer: '' });
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load human verification check.'
      );
    } finally {
      setLoading(false);
    }
  }, [onChange]);

  useEffect(() => {
    loadChallenge();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTrigger]);

  const handleToggle = (nextChecked: boolean) => {
    setChecked(nextChecked);
    if (nextChecked && !challenge) {
      loadChallenge();
    }
    if (!nextChecked) {
      onChange({ challengeToken: challenge?.challengeToken || '', answer: '' });
    }
  };

  const answered = checked && value.answer.trim().length > 0 && Boolean(value.challengeToken);

  return (
    <div className="surface-inset rounded-xl p-3.5 space-y-2.5 text-xs border border-[#CBD5E1]">
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2.5 cursor-pointer select-none font-semibold text-[#0B1F3A]">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => handleToggle(e.target.checked)}
            className="w-4 h-4 rounded border-[#94A3B8] text-[#0F766E] focus:ring-[#0F766E]"
          />
          <ShieldCheck
            className={`w-4 h-4 shrink-0 ${answered ? 'text-[#0F766E]' : 'text-[#64748B]'}`}
          />
          <span>Are you human? Security verification</span>
        </label>

        <button
          type="button"
          onClick={() => {
            setChecked(true);
            loadChallenge();
          }}
          disabled={loading}
          title="Refresh security check"
          className="p-1.5 rounded-lg text-[#475569] hover:text-[#0B1F3A] hover:bg-white transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loadError && <div className="text-[11px] text-[#DC2626]">{loadError}</div>}

      {checked && challenge && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1 border-t border-[#E2E8F0]">
          <span className="font-mono font-semibold text-[#0B1F3A]">{challenge.prompt}</span>
          <input
            type="text"
            inputMode="numeric"
            value={value.answer}
            onChange={(e) =>
              onChange({
                challengeToken: challenge.challengeToken,
                answer: e.target.value.replace(/[^\d]/g, '').slice(0, 3),
              })
            }
            placeholder="Answer"
            className="w-28 px-3 py-1.5 text-xs font-mono bg-white border border-[#CBD5E1] rounded-lg text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 tabular-nums"
          />
        </div>
      )}
    </div>
  );
}
