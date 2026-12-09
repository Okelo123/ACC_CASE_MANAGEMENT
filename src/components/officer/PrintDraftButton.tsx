import { useState } from 'react';
import { Check, Copy, Printer } from 'lucide-react';

interface PrintDraftButtonProps {
  title: string;
  body: string;
}

export function PrintDraftButton({ title, body }: PrintDraftButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${title}\n\n${body}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] surface-inset hover:bg-white rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
      >
        {copied ? (
          <Check className="w-3.5 h-3.5 text-[#0F766E]" />
        ) : (
          <Copy className="w-3.5 h-3.5 text-[#64748B]" />
        )}
        <span>{copied ? 'Copied Draft' : 'Copy Text'}</span>
      </button>

      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
      >
        <Printer className="w-3.5 h-3.5" />
        <span>Print / Export Official Draft</span>
      </button>
    </div>
  );
}
