import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Mic, Square } from 'lucide-react';
import { casesService, VoiceTranscriptionResult } from '../../services/cases.service';
import { Language } from '../../types/acc';

interface VoiceIntakeButtonProps {
  lang: Language;
  onTranscribed: (result: VoiceTranscriptionResult) => void;
}

export function VoiceIntakeButton({ lang, onTranscribed }: VoiceIntakeButtonProps) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [languageHint, setLanguageHint] = useState<'auto' | 'English' | 'Kiswahili' | 'Sheng'>('auto');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const startRecording = async () => {
    setStatusMsg(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatusMsg({
        type: 'err',
        text: 'Microphone recording is not supported in this browser.',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 400) {
          setStatusMsg({
            type: 'err',
            text: 'Recording was too short. Please speak clearly and try again.',
          });
          return;
        }

        setTranscribing(true);
        try {
          const result = await casesService.transcribeVoice(blob, languageHint);
          onTranscribed(result);
          setStatusMsg({
            type: 'ok',
            text: `Transcribed (${result.detectedLanguage}) and auto-filled complaint fields.`,
          });
        } catch (err) {
          setStatusMsg({
            type: 'err',
            text:
              err instanceof Error
                ? err.message
                : 'Unable to transcribe audio complaint.',
          });
        } finally {
          setTranscribing(false);
        }
      };

      recorderRef.current = recorder;
      setSeconds(0);
      recorder.start();
      setRecording(true);
    } catch {
      setStatusMsg({
        type: 'err',
        text: 'Microphone permission denied. Please allow microphone access to dictate your complaint.',
      });
    }
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  return (
    <div className="surface-inset rounded-xl p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-xs font-semibold text-[#0B1F3A]">
            {lang === 'en'
              ? 'Voice Complaint Intake (English · Kiswahili · Sheng)'
              : 'Rekodi Malalamishi kwa Sauti (Kiswahili · English · Sheng)'}
          </div>
          <div className="text-[11px] text-[#64748B]">
            Speak naturally about what happened; Gemini transcribes and structures your complaint.
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={languageHint}
            disabled={recording || transcribing}
            onChange={(e) =>
              setLanguageHint(e.target.value as 'auto' | 'English' | 'Kiswahili' | 'Sheng')
            }
            className="px-2.5 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0B1F3A]"
          >
            <option value="auto">Auto Detect (EN/SW/Sheng)</option>
            <option value="English">English</option>
            <option value="Kiswahili">Kiswahili</option>
            <option value="Sheng">Sheng</option>
          </select>

          {!recording ? (
            <button
              type="button"
              disabled={transcribing}
              onClick={startRecording}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[38px] disabled:opacity-60"
            >
              {transcribing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Mic className="w-3.5 h-3.5" />
              )}
              <span>
                {transcribing
                  ? 'Transcribing...'
                  : lang === 'en'
                  ? 'Record Voice Complaint'
                  : 'Rekodi Sauti'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span className="font-mono tabular-nums">Stop ({formatTimer(seconds)})</span>
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div
          className={`px-3 py-2 rounded-lg text-xs flex items-center gap-2 ${
            statusMsg.type === 'err'
              ? 'bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]'
              : 'bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E]'
          }`}
        >
          {statusMsg.type === 'err' ? (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}
    </div>
  );
}
