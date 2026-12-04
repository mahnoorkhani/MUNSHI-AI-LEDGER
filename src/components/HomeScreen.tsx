import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Database,
  ExternalLink,
  Loader2,
  Mic,
  PenLine,
  RotateCcw,
  Send,
  Square,
} from 'lucide-react';
import type {
  Customer,
  CustomerMatchResult,
  DashboardMetrics,
  EntrySource,
  Language,
  LedgerEntry,
  ParsedEntryResponse,
  SpeechRecognitionLanguage,
} from '../types';
import type { Translations } from '../lib/i18n';
import { resolveCustomerMatch, shouldAskClarification } from '../lib/ledger';
import { parseEntryLocally } from '../lib/quickParser';
import {
  ApiError,
  type AiUsageStats,
  extractAiUsageFromPayload,
  parseApiJsonResponse,
  selectSupportedAudioMimeType,
} from '../lib/apiClient';
import { formatPkr } from '../lib/numberToWords';
import { ConfirmationCard } from './ConfirmationCard';
import { ManualEntryModal } from './ManualEntryModal';
import { ConfirmationSkeleton, TodaySummarySkeleton } from './Skeletons';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

interface HomeScreenProps {
  t: Translations;
  lang: Language;
  userId: string;
  customers: Customer[];
  entries: LedgerEntry[];
  metrics: DashboardMetrics;
  dataLoading?: boolean;
  floatingMicSignal?: number;
  preselectedCustomer: Customer | null;
  useGeminiAudio: boolean;
  aiUsage: AiUsageStats;
  onAiUsageUpdate: (usage: AiUsageStats) => void;
  onClearPreselectedCustomer: () => void;
  onConfirmEntry: (payload: {
    existingCustomer: Customer | null;
    newCustomerName: string;
    newCustomerPhone: string;
    type: 'credit' | 'payment';
    amountPkr: number;
    items: string;
    transcript: string;
    source: EntrySource;
    confidence: number;
  }) => Promise<LedgerEntry>;
  onOpenCustomer: (customerId: string) => void;
  onLoadDemo: () => Promise<void>;
  loadingDemo: boolean;
  onRecordingChange?: (recording: boolean, parsing: boolean, seconds: number) => void;
  onModalVisibilityChange?: (open: boolean) => void;
}

interface PendingReview {
  parsed: ParsedEntryResponse;
  matchResult: CustomerMatchResult;
  needsClarification: boolean;
  source: EntrySource;
  uncertainFields?: {
    customer: boolean;
    amount: boolean;
    intent: boolean;
  };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

const CLIENT_PARSE_TIMEOUT_MS = 60_000;
const CLIENT_ASSIST_TIMEOUT_MS = 25_000;
const MAX_RECORDING_SECONDS = 30;
const DEPLOYED_APP_URL =
  'https://ais-pre-sqw7rb7hphaadszwiwyj5o-492870977224.asia-southeast1.run.app';

type ParseStage = 'uploading' | 'transcribing' | 'understanding';

interface ParseErrorState {
  message: string;
  code: string;
  retryAfterSeconds: number | null;
  source?: EntrySource;
  retryBody?: Record<string, unknown>;
}

interface SpeechNotice {
  message: string;
  showIframeHelp?: boolean;
}

export function HomeScreen({
  t,
  lang,
  userId,
  customers,
  entries,
  metrics,
  dataLoading = false,
  floatingMicSignal = 0,
  preselectedCustomer,
  useGeminiAudio,
  aiUsage,
  onAiUsageUpdate,
  onClearPreselectedCustomer,
  onConfirmEntry,
  onOpenCustomer,
  onLoadDemo,
  loadingDemo,
  onRecordingChange,
  onModalVisibilityChange,
}: HomeScreenProps) {
  const [speechLang, setSpeechLang] = useState<SpeechRecognitionLanguage>('ur-PK');
  const [appMode, setAppMode] = useState<'entry' | 'ask'>('entry');
  const [queryResult, setQueryResult] = useState<import('../lib/askMunshiParser').LedgerQueryResult | null>(null);
  const [textInput, setTextInput] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [isParsing, setIsParsing] = useState(false);
  const [parseStage, setParseStage] = useState<ParseStage | null>(null);
  const [parseError, setParseError] = useState<ParseErrorState | null>(null);
  const [retryCountdown, setRetryCountdown] = useState(0);
  const [speechNotice, setSpeechNotice] = useState<SpeechNotice | null>(null);
  const [pending, setPending] = useState<PendingReview | null>(null);
  const [showManualModal, setShowManualModal] = useState(false);
  const [improvingWithAi, setImprovingWithAi] = useState(false);
  const [improveNote, setImproveNote] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechFinalTextRef = useRef('');
  const speechInterimTextRef = useRef('');
  const speechErrorAbortRef = useRef(false);
  const speechSupported = Boolean(getSpeechRecognitionCtor());
  const isEmbeddedIframe =
    typeof window !== 'undefined' && window.self !== window.top;

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const stageTimersRef = useRef<number[]>([]);
  const lastMicSignalRef = useRef<number>(floatingMicSignal);
  const customersRef = useRef<Customer[]>(customers);

  useEffect(() => {
    customersRef.current = customers;
  }, [customers]);

  useEffect(() => {
    if (preselectedCustomer) {
      setShowManualModal(true);
    }
  }, [preselectedCustomer]);

  useEffect(() => {
    onModalVisibilityChange?.(showManualModal);
  }, [showManualModal, onModalVisibilityChange]);

  useEffect(() => {
    onRecordingChange?.(isRecording, isParsing, recordSeconds);
  }, [isRecording, isParsing, recordSeconds, onRecordingChange]);

  const clearStageTimers = () => {
    stageTimersRef.current.forEach((id) => window.clearTimeout(id));
    stageTimersRef.current = [];
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      stageTimersRef.current.forEach((id) => window.clearTimeout(id));
      stageTimersRef.current = [];
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore unmount abort errors
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
      onRecordingChange?.(false, false, 0);
    };
  }, [onRecordingChange]);

  useEffect(() => {
    const initial = parseError?.retryAfterSeconds ?? 0;
    if (!Number.isFinite(initial) || initial <= 0) {
      setRetryCountdown(0);
      return;
    }
    setRetryCountdown(Math.ceil(initial));
    const timer = window.setInterval(() => {
      setRetryCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [parseError]);

  const runLocalParse = (rawTranscript: string) => {
    const clean = rawTranscript.trim();
    if (!clean) return;
    setParseError(null);
    setImproveNote(null);
    const localResult = parseEntryLocally(clean, customersRef.current);
    const needsClarification = shouldAskClarification(
      localResult.parsed,
      localResult.matchResult
    );
    setPending({
      parsed: localResult.parsed,
      matchResult: localResult.matchResult,
      needsClarification,
      source: 'quick-parser',
      uncertainFields: localResult.uncertainFields,
    });
  };

  const handleParsedApiPayload = (parsed: ParsedEntryResponse, source: EntrySource) => {
    const matchResult = resolveCustomerMatch(parsed.customer_name, customersRef.current);
    const needsClarification = shouldAskClarification(parsed, matchResult);
    setImproveNote(null);
    setPending({
      parsed,
      matchResult,
      needsClarification,
      source,
    });
  };

  // Optional Gemini Audio path ONLY when Settings toggle "Use Gemini audio (uses quota)" is ON
  const callGeminiAudioApi = async (body: Record<string, unknown>) => {
    clearStageTimers();
    setIsParsing(true);
    setParseStage('uploading');
    setParseError(null);

    stageTimersRef.current.push(
      window.setTimeout(() => setParseStage('transcribing'), 450),
      window.setTimeout(() => setParseStage('understanding'), 2200)
    );

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), CLIENT_PARSE_TIMEOUT_MS);
    try {
      const response = await fetch('/api/parse-entry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          ...body,
          userId,
          customerNames: customersRef.current.map((c) => c.name),
          language: lang,
        }),
      });
      const data = await parseApiJsonResponse<ParsedEntryResponse>(
        response,
        t.parseFailedError
      );
      const usage = extractAiUsageFromPayload(data);
      if (usage) onAiUsageUpdate(usage);
      handleParsedApiPayload(data, 'voice');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setParseError({
          code: 'CLIENT_TIMEOUT',
          message: t.parseTimeoutError,
          retryAfterSeconds: null,
          source: 'voice',
          retryBody: body,
        });
      } else if (err instanceof ApiError) {
        if (err.dailyCallsUsed !== null && err.dailyCallsCap !== null) {
          onAiUsageUpdate({ used: err.dailyCallsUsed, cap: err.dailyCallsCap });
        }
        setParseError({
          code: err.code || `HTTP_${err.status}`,
          message: err.message,
          retryAfterSeconds: err.retryAfterSeconds,
          source: 'voice',
          retryBody: body,
        });
      } else {
        setParseError({
          code: 'CLIENT_ERROR',
          message: err instanceof Error ? err.message : t.parseFailedError,
          retryAfterSeconds: null,
          source: 'voice',
          retryBody: body,
        });
      }
    } finally {
      window.clearTimeout(timer);
      clearStageTimers();
      setIsParsing(false);
      setParseStage(null);
    }
  };

  // Single-call text-only AI assist triggered ONLY when user clicks "Improve with AI"
  const handleImproveWithAi = async (transcript: string) => {
    const clean = transcript.trim();
    if (!clean || improvingWithAi) return;
    if (aiUsage.used >= aiUsage.cap) {
      setImproveNote(t.aiLimitReachedNote);
      return;
    }

    setImprovingWithAi(true);
    setImproveNote(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), CLIENT_ASSIST_TIMEOUT_MS);

    try {
      const response = await fetch('/api/improve-entry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          transcript: clean,
          customerNames: customersRef.current.map((c) => c.name),
          language: lang,
          userId,
        }),
      });
      const data = await parseApiJsonResponse<ParsedEntryResponse>(
        response,
        t.improveAiFailedNote
      );
      const usage = extractAiUsageFromPayload(data);
      if (usage) onAiUsageUpdate(usage);

      const matchResult = resolveCustomerMatch(data.customer_name, customersRef.current);
      const needsClarification = shouldAskClarification(data, matchResult);
      setPending({
        parsed: data,
        matchResult,
        needsClarification,
        source: 'text',
      });
      setImproveNote(null);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.dailyCallsUsed !== null && err.dailyCallsCap !== null) {
          onAiUsageUpdate({ used: err.dailyCallsUsed, cap: err.dailyCallsCap });
        }
        setImproveNote(
          err.code === 'DAILY_CAP_REACHED'
            ? t.aiLimitReachedNote
            : t.improveAiFailedNote
        );
      } else {
        setImproveNote(t.improveAiFailedNote);
      }
    } finally {
      window.clearTimeout(timer);
      setImprovingWithAi(false);
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || isParsing) return;
    // Typed entry uses free local parser (zero Gemini calls)
    runLocalParse(textInput.trim());
  };

  const clearRecordingTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const stopSpeechRecognition = () => {
    clearRecordingTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        setIsRecording(false);
      }
    } else {
      setIsRecording(false);
    }
  };

  const startSpeechRecognition = () => {
    setSpeechNotice(null);
    setParseError(null);
    setImproveNote(null);

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      setSpeechNotice({ message: t.speechUnsupported });
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = speechLang;
      recognition.interimResults = true;
      recognition.continuous = true;
      recognition.maxAlternatives = 1;

      speechFinalTextRef.current = '';
      speechInterimTextRef.current = '';
      speechErrorAbortRef.current = false;
      setInterimTranscript('');

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const txt = res[0]?.transcript ?? '';
          if (res.isFinal) {
            finalChunk += `${txt} `;
          } else {
            interimChunk += `${txt} `;
          }
        }
        speechFinalTextRef.current = finalChunk.trim();
        speechInterimTextRef.current = interimChunk.trim();
        const combined = [speechFinalTextRef.current, speechInterimTextRef.current]
          .filter(Boolean)
          .join(' ');
        setInterimTranscript(combined);
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        speechErrorAbortRef.current = true;
        clearRecordingTimer();
        setIsRecording(false);

        const code = (event.error || '').toLowerCase();
        if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
          setSpeechNotice({
            message: t.micPermissionError,
            showIframeHelp: isEmbeddedIframe,
          });
        } else if (code === 'no-speech') {
          setSpeechNotice({ message: t.speechNoSpeech });
        } else if (code === 'network') {
          setSpeechNotice({ message: t.speechNetworkError });
        } else if (code !== 'aborted') {
          setSpeechNotice({ message: event.message || t.micPermissionError });
        }
      };

      recognition.onend = () => {
        clearRecordingTimer();
        setIsRecording(false);
        recognitionRef.current = null;

        const captured = [speechFinalTextRef.current, speechInterimTextRef.current]
          .filter(Boolean)
          .join(' ')
          .trim();

        setInterimTranscript('');
        if (captured) {
          // Put final transcript into the editable text box, then parse locally (zero AI calls)
          setTextInput(captured);
          runLocalParse(captured);
        } else if (!speechErrorAbortRef.current) {
          setSpeechNotice({ message: t.speechNoSpeech });
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsRecording(true);
      setRecordSeconds(0);

      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const elapsed = Math.min(
          MAX_RECORDING_SECONDS,
          Math.floor((Date.now() - startedAt) / 1000)
        );
        setRecordSeconds(elapsed);
        if (elapsed >= MAX_RECORDING_SECONDS) {
          stopSpeechRecognition();
        }
      }, 250);
    } catch {
      setIsRecording(false);
      setSpeechNotice({
        message: t.micPermissionError,
        showIframeHelp: isEmbeddedIframe,
      });
    }
  };

  const stopGeminiAudioRecording = () => {
    clearRecordingTimer();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const startGeminiAudioRecording = async () => {
    setSpeechNotice(null);
    setParseError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setSpeechNotice({
        message: t.micPermissionError,
        showIframeHelp: isEmbeddedIframe,
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      audioChunksRef.current = [];

      const chosenMimeType = selectSupportedAudioMimeType();
      const recorder = chosenMimeType
        ? new MediaRecorder(stream, { mimeType: chosenMimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
        const chunks = audioChunksRef.current;
        if (chunks.length === 0) return;

        const audioMimeType = chosenMimeType || recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type: audioMimeType });
        try {
          const audioBase64 = await blobToBase64(blob);
          await callGeminiAudioApi({ audioBase64, audioMimeType });
        } catch (err) {
          setParseError({
            code: 'AUDIO_READ_ERROR',
            message: err instanceof Error ? err.message : t.voiceProcessError,
            retryAfterSeconds: null,
          });
        }
      };

      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const elapsed = Math.min(
          MAX_RECORDING_SECONDS,
          Math.floor((Date.now() - startedAt) / 1000)
        );
        setRecordSeconds(elapsed);
        if (elapsed >= MAX_RECORDING_SECONDS) {
          stopGeminiAudioRecording();
        }
      }, 250);
    } catch {
      setSpeechNotice({
        message: t.micPermissionError,
        showIframeHelp: isEmbeddedIframe,
      });
    }
  };

  const aiLimitReached = aiUsage.used >= aiUsage.cap;
  const usingGeminiAudioPath = useGeminiAudio && !aiLimitReached;

  const handleToggleMic = () => {
    if (isParsing) return;
    if (isRecording) {
      if (recognitionRef.current) {
        stopSpeechRecognition();
      } else {
        stopGeminiAudioRecording();
      }
      return;
    }

    if (usingGeminiAudioPath) {
      void startGeminiAudioRecording();
    } else {
      startSpeechRecognition();
    }
  };

  useEffect(() => {
    if (floatingMicSignal !== lastMicSignalRef.current) {
      lastMicSignalRef.current = floatingMicSignal;
      if (floatingMicSignal > 0) {
        handleToggleMic();
      }
    }
  });

  const samplePhrases =
    lang === 'ur'
      ? [
          'طارق بھائی نے پانچ سو کا سامان ادھار لیا',
          'بلال نے ڈیڑھ ہزار روپے دیے',
          'عثمان نے ڈھائی ہزار واپس کیے',
        ]
      : [
          'Ahmed ne paanch sau ka saman udhaar liya',
          'Bilal ne dedh hazar rupay diye',
          'Fatima ne paune do sau diye',
        ];

  const speechLanguages: ReadonlyArray<{ id: SpeechRecognitionLanguage; label: string }> = [
    { id: 'ur-PK', label: 'ur-PK' },
    { id: 'en-PK', label: 'en-PK' },
    { id: 'en-US', label: 'en-US' },
  ];

  return (
    <div className="space-y-6">
      {/* Main Capture Card + Today KPIs on Desktop 12-col Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Primary Capture Surface */}
        <section
          aria-label={t.voicePromptTitle}
          className="lg:col-span-7 bg-white border border-[#E6E1D6] rounded-3xl p-5 sm:p-7 space-y-5"
        >
          <div className="text-center space-y-1.5">
            <h1
              className={`font-display text-xl sm:text-2xl font-bold text-[#1C1B18] text-balance ${
                lang === 'ur' ? 'font-urdu-nastaliq leading-loose' : ''
              }`}
            >
              {t.voicePromptTitle}
            </h1>
            <p className="text-xs sm:text-sm text-[#57534E]">{t.voicePromptHint}</p>
          </div>

          {/* Speech Language Selector (ur-PK default, en-PK, en-US) */}
          {!usingGeminiAudioPath && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs font-semibold text-[#57534E]">
                {t.speechLangLabel}:
              </span>
              <div
                role="group"
                aria-label={t.speechLangLabel}
                className="inline-flex items-center p-1 rounded-xl bg-[#F2EFE8] gap-1"
              >
                {speechLanguages.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isRecording}
                    onClick={() => setSpeechLang(opt.id)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold font-mono transition-colors whitespace-nowrap disabled:opacity-60 ${
                      speechLang === opt.id
                        ? 'bg-white text-[#0B4A45] shadow-xs'
                        : 'text-[#57534E] hover:text-[#1C1B18]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Browser support fallback banner when SpeechRecognition is unavailable */}
          {!speechSupported && !usingGeminiAudioPath && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] text-xs text-[#44403C] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{t.speechUnsupported}</span>
            </div>
          )}

          {/* Large Thumb-Friendly Mic Button + Stop + Timer */}
          <div className="flex flex-col items-center justify-center py-1 space-y-3">
            <button
              type="button"
              onClick={handleToggleMic}
              disabled={isParsing}
              aria-label={isRecording ? t.tapToStop : t.tapToSpeak}
              className={`w-28 h-28 sm:w-32 sm:h-32 rounded-full flex flex-col items-center justify-center gap-1.5 font-semibold transition-all shadow-md active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B4A45] disabled:opacity-60 ${
                isRecording
                  ? 'bg-[#DC2626] text-white ring-8 ring-[#DC2626]/15'
                  : 'bg-[#0B4A45] text-white hover:bg-[#083A36]'
              }`}
            >
              {isParsing ? (
                <Loader2 className="w-9 h-9 animate-spin" aria-hidden="true" />
              ) : isRecording ? (
                <Square className="w-8 h-8 fill-current" aria-hidden="true" />
              ) : (
                <Mic className="w-10 h-10" aria-hidden="true" />
              )}
              <span className="text-[11px] font-semibold tabular-nums">
                {isRecording
                  ? `00:${String(recordSeconds).padStart(2, '0')} / 00:${MAX_RECORDING_SECONDS}`
                  : isParsing
                    ? parseStage === 'uploading'
                      ? t.stageUploading
                      : parseStage === 'transcribing'
                        ? t.stageTranscribing
                        : t.stageUnderstanding
                    : t.tapToSpeak}
              </span>
            </button>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <p className="text-xs font-medium text-[#57534E]">
                {isRecording
                  ? `${t.recordingNow} (${t.recordingLimitNote})`
                  : isParsing
                    ? t.analyzingVoice
                    : `${t.recordingLimitNote} · ${t.freeQuickParserBadge}`}
              </p>

              {isRecording && (
                <button
                  type="button"
                  onClick={handleToggleMic}
                  className="min-h-[36px] px-3 py-1 rounded-lg bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#B91C1C] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                  <span>{t.stopRecordingLabel}</span>
                </button>
              )}
            </div>
          </div>

          {/* Live Interim Speech Transcript while Listening */}
          {isRecording && !usingGeminiAudioPath && (
            <div
              aria-live="polite"
              className="p-3.5 rounded-2xl bg-[#F0FDFA] border border-[#0F766E]/30 space-y-1"
            >
              <span className="text-[11px] font-semibold text-[#0D5C54] block">
                {t.liveTranscriptLabel} ({speechLang})
              </span>
              <p className="text-sm text-[#1C1B18] min-h-[20px]">
                {interimTranscript || '…'}
              </p>
            </div>
          )}

          {/* Speech Permission / No-Speech / Network / Preview Iframe Notice */}
          {speechNotice && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#FEF3C7] border border-[#D97706]/30 text-xs text-[#92400E] space-y-1.5"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{speechNotice.message}</span>
              </div>
              {speechNotice.showIframeHelp && (
                <p className="ps-6 text-xs">
                  {t.speechPreviewIframeNote}{' '}
                  <a
                    href={DEPLOYED_APP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold underline inline-flex items-center gap-1"
                  >
                    <span>{t.openDeployedLinkLabel}</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </p>
              )}
            </div>
          )}

          {/* Editable Transcript / Typed Input + Local Quick Parser + Manual Fallback */}
          <form onSubmit={handleTextSubmit} className="space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="typed-entry-input"
                  className="block text-xs font-semibold text-[#57534E]"
                >
                  {t.orTypeEntry}
                </label>
                <span className="text-[11px] text-[#57534E]">{t.editableTranscriptHint}</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="typed-entry-input"
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder={t.typePlaceholder}
                  disabled={isParsing}
                  dir="auto"
                  className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl border border-[#D6D0C4] bg-[#FAF8F4] text-sm text-[#1C1B18] placeholder:text-[#57534E] focus:bg-white focus:outline-none focus:border-[#0F766E]"
                />
                <button
                  type="submit"
                  disabled={!textInput.trim() || isParsing}
                  className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#1C1B18] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#292524] disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>{isParsing ? t.parsing : t.parseButton}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[#57534E] me-1">
                  {t.sampleCommandsLabel}:
                </span>
                {samplePhrases.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => {
                      setTextInput(phrase);
                      runLocalParse(phrase);
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] text-xs text-[#44403C] hover:bg-[#F2EFE8] transition-colors text-start"
                  >
                    {phrase}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setParseError(null);
                  setShowManualModal(true);
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold text-[#0B4A45] hover:bg-[#F0FDFA] flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.manualFallbackButton}</span>
              </button>
            </div>
          </form>

          {/* Optional Gemini Audio Parse Error (only relevant when Gemini Audio toggle is enabled) */}
          {parseError && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#DC2626]/30 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#991B1B]">{t.geminiErrorTitle}</p>
                    {parseError.code && (
                      <span className="font-mono text-[11px] font-bold text-[#991B1B] bg-white border border-[#DC2626]/35 px-2 py-0.5 rounded-md">
                        {t.errorCodeLabel}: {parseError.code}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#7F1D1D] break-words">{parseError.message}</p>
                  {retryCountdown > 0 && retryCountdown <= 120 && (
                    <p className="text-xs font-semibold text-[#991B1B] font-tabular">
                      {t.retryAfterPrefix} {retryCountdown}s
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {parseError.retryBody && (
                  <button
                    type="button"
                    disabled={isParsing || (retryCountdown > 0 && retryCountdown <= 120)}
                    onClick={() => void callGeminiAudioApi(parseError.retryBody!)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#991B1B] text-white text-xs font-semibold hover:bg-[#7F1D1D] disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {retryCountdown > 0 && retryCountdown <= 120
                        ? `${t.retryButton} (${retryCountdown}s)`
                        : t.retryButton}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setParseError(null);
                    setShowManualModal(true);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#DC2626]/30 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
                >
                  {t.useManualFallback}
                </button>
              </div>
            </div>
          )}

          {/* Stage Progress & Skeleton Loader when optional Gemini Audio is used */}
          {isParsing && (
            <div className="space-y-3">
              <div
                aria-label="Parsing progress"
                className="grid grid-cols-3 gap-2 rounded-2xl border border-[#0F766E]/25 bg-[#F0FDFA]/70 p-2.5"
              >
                {(
                  [
                    { id: 'uploading', label: t.stageUploading },
                    { id: 'transcribing', label: t.stageTranscribing },
                    { id: 'understanding', label: t.stageUnderstanding },
                  ] as const
                ).map((step, idx) => {
                  const stageOrder = { uploading: 0, transcribing: 1, understanding: 2 };
                  const currentIdx = parseStage ? stageOrder[parseStage] : 0;
                  const isDone = idx < currentIdx;
                  const isActive = idx === currentIdx;
                  return (
                    <div
                      key={step.id}
                      className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition-colors ${
                        isActive
                          ? 'bg-[#0F766E] text-white'
                          : isDone
                            ? 'bg-white text-[#0D5C54] border border-[#0F766E]/30'
                            : 'text-[#57534E]'
                      }`}
                    >
                      {isDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : isActive ? (
                        <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" aria-hidden="true" />
                      ) : null}
                      <span className="truncate">{step.label}</span>
                    </div>
                  );
                })}
              </div>
              <ConfirmationSkeleton label={t.analyzingVoice} />
            </div>
          )}

          {/* Pending Confirmation / Clarification Card */}
          {!isParsing && pending && (
            <ConfirmationCard
              key={`${pending.parsed.transcript}-${pending.source}-${pending.parsed.confidence}-${pending.parsed.amount_pkr}-${pending.parsed.intent}-${pending.parsed.customer_name}`}
              t={t}
              lang={lang}
              parsed={pending.parsed}
              matchResult={pending.matchResult}
              needsClarification={pending.needsClarification}
              source={pending.source}
              uncertainFields={pending.uncertainFields}
              customers={customers}
              existingEntries={entries}
              aiLimitReached={aiLimitReached}
              improvingWithAi={improvingWithAi}
              improveNote={improveNote}
              onImproveWithAi={handleImproveWithAi}
              onConfirm={async (payload) => {
                await onConfirmEntry(payload);
                setPending(null);
                setTextInput('');
                setImproveNote(null);
              }}
              onCancel={() => {
                setPending(null);
                setImproveNote(null);
              }}
            />
          )}
        </section>

        {/* Right/Secondary: Today's Summary & Recent Feed */}
        <section aria-label={t.todaySummary} className="lg:col-span-5 space-y-4">
          {dataLoading ? (
            <TodaySummarySkeleton />
          ) : (
            <div className="bg-white border border-[#E6E1D6] rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-[#1C1B18]">
                  {t.todaySummary}
                </h2>
                <span className="text-xs font-medium text-[#57534E] tabular-nums">
                  {metrics.todaySummary.entryCount} {t.todayEntries}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[#FEF2F2]/75 border border-[#DC2626]/25 p-3.5">
                  <span className="text-xs font-medium text-[#57534E] flex items-center gap-1">
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#B91C1C]" aria-hidden="true" />
                    {t.todayCredit}
                  </span>
                  <p className="font-tabular text-lg sm:text-xl font-bold text-[#B91C1C] mt-1">
                    {formatPkr(metrics.todaySummary.creditPkr)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F0FDF4]/80 border border-[#15803D]/25 p-3.5">
                  <span className="text-xs font-medium text-[#57534E] flex items-center gap-1">
                    <ArrowDownLeft className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                    {t.todayPayment}
                  </span>
                  <p className="font-tabular text-lg sm:text-xl font-bold text-[#15803D] mt-1">
                    {formatPkr(metrics.todaySummary.paymentPkr)}
                  </p>
                </div>
              </div>

              {metrics.todaySummary.entries.length === 0 ? (
                <div className="py-6 text-center space-y-3 border-t border-[#E6E1D6]">
                  <p className="text-xs text-[#57534E]">{t.noEntriesToday}</p>
                  {customers.length === 0 && (
                    <button
                      type="button"
                      onClick={() => void onLoadDemo()}
                      disabled={loadingDemo}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-[#0F766E]/40 bg-[#F0FDFA] text-xs font-semibold text-[#0D5C54] inline-flex items-center gap-2 hover:bg-[#CCFBF1]/50 disabled:opacity-60"
                    >
                      <Database className="w-4 h-4" aria-hidden="true" />
                      <span>{loadingDemo ? t.loadingDemo : t.loadDemoData}</span>
                    </button>
                  )}
                </div>
              ) : (
                <ul className="divide-y divide-[#E6E1D6] border-t border-[#E6E1D6]">
                  {metrics.todaySummary.entries.slice(0, 6).map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => onOpenCustomer(entry.customerId)}
                        className="w-full min-h-[56px] py-3 flex items-center justify-between gap-3 text-start hover:bg-[#FAF8F4] px-2 -mx-2 rounded-xl transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1C1B18] truncate">
                            {entry.customerName}
                          </p>
                          <p className="text-xs text-[#57534E] truncate">
                            {entry.type === 'credit'
                              ? t.creditLabel
                              : entry.type === 'payment'
                                ? t.paymentLabel
                                : t.reversalLabel}
                            {entry.items ? ` · ${entry.items}` : ''}
                          </p>
                        </div>
                        <div className="text-end shrink-0 flex items-center gap-1.5">
                          {entry.type === 'reversal' && (
                            <RotateCcw className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
                          )}
                          <span
                            className={`font-tabular text-sm font-bold ${
                              entry.type === 'credit'
                                ? 'text-[#B91C1C]'
                                : entry.type === 'payment'
                                  ? 'text-[#15803D]'
                                  : 'text-[#B45309]'
                            }`}
                          >
                            {entry.type === 'payment' ? '-' : '+'}
                            {formatPkr(entry.amountPkr)}
                          </span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>

      {showManualModal && (
        <ManualEntryModal
          t={t}
          lang={lang}
          customers={customers}
          preselectedCustomer={preselectedCustomer}
          initialText={textInput}
          onReview={(parsed, chosenCustomer) => {
            setShowManualModal(false);
            onClearPreselectedCustomer();
            setImproveNote(null);
            setPending({
              parsed,
              matchResult: chosenCustomer
                ? {
                    status: 'matched',
                    bestMatch: chosenCustomer,
                    candidates: [{ customer: chosenCustomer, score: 1, matchedOn: 'exact' }],
                  }
                : { status: 'new_customer', bestMatch: null, candidates: [] },
              needsClarification: false,
              source: 'manual',
            });
          }}
          onClose={() => {
            setShowManualModal(false);
            onClearPreselectedCustomer();
          }}
        />
      )}
    </div>
  );
}
