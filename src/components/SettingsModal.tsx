import { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Laptop,
  Loader2,
  Mic,
  Moon,
  Play,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import type { AppTheme, Language, ReminderTone } from '../types';
import type { Translations } from '../lib/i18n';
import {
  type AiUsageStats,
  extractAiUsageFromPayload,
  parseApiJsonResponse,
} from '../lib/apiClient';

interface SettingsModalProps {
  open: boolean;
  t: Translations;
  lang: Language;
  theme: AppTheme;
  shopName: string;
  overdueDaysThreshold: number;
  reminderTone: ReminderTone;
  useGeminiAudio: boolean;
  aiUsage: AiUsageStats;
  onSetTheme: (theme: AppTheme) => void;
  onReplayIntro?: () => void;
  onToggleGeminiAudio: (enabled: boolean) => void;
  onAiUsageUpdate: (usage: AiUsageStats) => void;
  onClose: () => void;
  onSave: (updates: {
    shopName: string;
    language: Language;
    overdueDaysThreshold: number;
    reminderTone: ReminderTone;
  }) => Promise<void>;
}

interface AttemptDetail {
  model: string;
  attempt: number;
  ok: boolean;
  errorCode: string | null;
  httpStatus: number | null;
  ms: number;
}

interface DiagnosticsResult {
  ok: boolean;
  ms: number;
  model: string;
  models_tried?: string[];
  attempt_details?: AttemptDetail[];
  fallback_used?: boolean;
  reply?: string;
  error_code?: string | null;
  message?: string | null;
  error?: string | null;
  retry_after_seconds?: number | null;
  daily_calls_used?: number;
  daily_calls_cap?: number;
}

export function SettingsModal({
  open,
  t,
  lang,
  theme,
  shopName,
  overdueDaysThreshold,
  reminderTone,
  useGeminiAudio,
  aiUsage,
  onSetTheme,
  onReplayIntro,
  onToggleGeminiAudio,
  onAiUsageUpdate,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [nameInput, setNameInput] = useState(shopName);
  const [langInput, setLangInput] = useState<Language>(lang);
  const [daysInput, setDaysInput] = useState(String(overdueDaysThreshold));
  const [toneInput, setToneInput] = useState<ReminderTone>(reminderTone);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runningDiagnostics, setRunningDiagnostics] = useState(false);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsResult | null>(null);

  useEffect(() => {
    if (open) {
      setNameInput(shopName);
      setLangInput(lang);
      setDaysInput(String(overdueDaysThreshold));
      setToneInput(reminderTone);
      setError(null);
      setDiagnostics(null);

      fetch('/api/health')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          const usage = extractAiUsageFromPayload(data);
          if (usage) onAiUsageUpdate(usage);
        })
        .catch(() => {
          // Ignore transient health refresh errors
        });
    }
  }, [open, shopName, lang, overdueDaysThreshold, reminderTone, onAiUsageUpdate]);

  if (!open) return null;

  const aiLimitReached = aiUsage.used >= aiUsage.cap;

  const handleRunDiagnostics = async () => {
    if (aiLimitReached) return;
    setRunningDiagnostics(true);
    const startedAt = Date.now();
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 60_000);
    try {
      const response = await fetch('/api/test-gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
      });
      const result = await parseApiJsonResponse<DiagnosticsResult>(
        response,
        'Diagnostics request failed'
      );
      const usage = extractAiUsageFromPayload(result);
      if (usage) onAiUsageUpdate(usage);
      setDiagnostics(result);
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      setDiagnostics({
        ok: false,
        ms: Date.now() - startedAt,
        model: 'none',
        models_tried: [],
        fallback_used: false,
        error_code: isAbort ? 'CLIENT_TIMEOUT' : 'REQUEST_ERROR',
        message: isAbort
          ? 'Diagnostics timed out after 60s.'
          : err instanceof Error
            ? err.message
            : 'Diagnostics failed.',
      });
    } finally {
      window.clearTimeout(timer);
      setRunningDiagnostics(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedDays = Math.round(Number(daysInput));
    if (!Number.isFinite(parsedDays) || parsedDays < 1 || parsedDays > 365) {
      setError(
        lang === 'ur'
          ? 'دنوں کی تعداد 1 سے 365 کے درمیان ہونی چاہیے۔'
          : 'Overdue threshold must be between 1 and 365 days.'
      );
      return;
    }
    if (!nameInput.trim()) {
      setError(lang === 'ur' ? 'دکان کا نام ضروری ہے۔' : 'Shop name is required.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        shopName: nameInput.trim(),
        language: langInput,
        overdueDaysThreshold: parsedDays,
        reminderTone: toneInput,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-heading"
    >
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl border border-[#E6E1D6] p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#0F766E]" aria-hidden="true" />
            <h2
              id="settings-modal-heading"
              className="font-display text-lg font-bold text-[#1C1B18]"
            >
              {t.settingsTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancelButton}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#57534E] hover:bg-[#F2EFE8]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="block text-xs font-semibold text-[#57534E] mb-1.5">
              {t.shopNameLabel}
            </span>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              maxLength={120}
              className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] text-sm text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-[#57534E] mb-1.5">
              {t.overdueThresholdLabel} ({t.daysLabel})
            </span>
            <input
              type="number"
              min={1}
              max={365}
              value={daysInput}
              onChange={(e) => setDaysInput(e.target.value)}
              className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] font-tabular text-sm font-semibold text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
            />
          </label>

          <div>
            <span className="block text-xs font-semibold text-[#57534E] mb-1.5">
              {t.reminderToneLabel}
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F2EFE8] rounded-xl">
              {(
                [
                  { id: 'gentle', label: t.toneGentle },
                  { id: 'firm', label: t.toneFirm },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setToneInput(opt.id)}
                  className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                    toneInput === opt.id
                      ? 'bg-white text-[#1C1B18] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1B18]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#57534E] mb-1.5">
              {t.appLanguageLabel}
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F2EFE8] rounded-xl">
              {(
                [
                  { id: 'en', label: 'English' },
                  { id: 'ur', label: 'اردو' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLangInput(opt.id)}
                  className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                    langInput === opt.id
                      ? 'bg-white text-[#1C1B18] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1B18]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Theme Selector (Light / Dark / System) */}
          <div>
            <span className="block text-xs font-semibold text-[#57534E] mb-1.5">
              {t.themeTitle}
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F2EFE8] rounded-xl">
              {[
                { id: 'light', label: t.themeLight, icon: Sun },
                { id: 'dark', label: t.themeDark, icon: Moon },
                { id: 'system', label: t.themeSystem, icon: Laptop },
              ].map((opt) => {
                const Icon = opt.icon;
                const isSelected = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSetTheme(opt.id as AppTheme)}
                    className={`min-h-[42px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      isSelected
                        ? 'bg-white text-[#0B4A45] shadow-xs dark:bg-[#0E201E] dark:text-[#6FD8C0]'
                        : 'text-[#57534E] hover:text-[#1C1B18]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Replay Intro Shortcut */}
          {onReplayIntro && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onReplayIntro();
              }}
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#0B4A45]/30 bg-white/70 text-xs font-semibold text-[#0B4A45] dark:text-[#6FD8C0] hover:bg-[#F0FDFA] flex items-center justify-center gap-2 transition-colors"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.replayIntro}</span>
            </button>
          )}

          {/* Voice Mode & Daily AI Call Quota */}
          <div className="rounded-2xl border border-[#E6E1D6] bg-[#FAF8F4] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#57534E]">{t.aiCallsTodayLabel}</span>
              <span
                className={`font-tabular font-bold ${
                  aiLimitReached ? 'text-[#B91C1C]' : 'text-[#0D5C54]'
                }`}
              >
                {aiUsage.used} / {aiUsage.cap}
              </span>
            </div>

            {aiLimitReached && (
              <p className="text-xs font-semibold text-[#B91C1C]">{t.aiLimitReachedNote}</p>
            )}

            <div className="border-t border-[#E6E1D6] pt-2.5 flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-xs font-semibold text-[#1C1B18] flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                  <span>{t.useGeminiAudioLabel}</span>
                </span>
                <p className="text-[11px] text-[#57534E] leading-snug">{t.useGeminiAudioHint}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={useGeminiAudio}
                aria-label={t.useGeminiAudioLabel}
                onClick={() => onToggleGeminiAudio(!useGeminiAudio)}
                className={`w-12 h-7 rounded-full transition-colors p-0.5 shrink-0 flex items-center ${
                  useGeminiAudio ? 'bg-[#0F766E] justify-end' : 'bg-[#D6D0C4] justify-start'
                }`}
              >
                <span className="w-6 h-6 rounded-full bg-white shadow-xs" />
              </button>
            </div>
          </div>

          {/* Gemini Diagnostics Section */}
          <div className="rounded-2xl border border-[#E6E1D6] bg-[#FAF8F4] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1C1B18] flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                <span>{t.diagnosticsTitle}</span>
              </span>
              <button
                type="button"
                onClick={() => void handleRunDiagnostics()}
                disabled={runningDiagnostics || aiLimitReached}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#0F766E]/35 bg-white text-xs font-semibold text-[#0D5C54] hover:bg-[#F0FDFA] inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {runningDiagnostics && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>
                  {aiLimitReached
                    ? t.aiLimitReachedNote
                    : runningDiagnostics
                      ? t.runningDiagnostics
                      : t.runDiagnosticsButton}
                </span>
              </button>
            </div>

            {diagnostics && (
              <div
                aria-live="polite"
                className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                  diagnostics.ok
                    ? 'bg-[#F0FDF4] border-[#15803D]/30 text-[#14532D]'
                    : 'bg-[#FEF2F2] border-[#DC2626]/30 text-[#991B1B]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    {diagnostics.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-[#DC2626]" aria-hidden="true" />
                    )}
                    <span>
                      {diagnostics.ok ? t.diagnosticsOkLabel : t.diagnosticsFailedLabel}
                      {!diagnostics.ok && diagnostics.error_code
                        ? ` (${diagnostics.error_code})`
                        : ''}
                    </span>
                  </span>
                  <span className="font-tabular">
                    {t.diagnosticsTimeLabel}: {diagnostics.ms} ms
                  </span>
                </div>
                <p>
                  <strong>{t.diagnosticsModelLabel}:</strong>{' '}
                  <span className="font-mono">{diagnostics.model}</span>
                  {diagnostics.fallback_used && (
                    <span className="ms-1.5 text-[11px] font-semibold">
                      ({t.diagnosticsFallbackUsedLabel})
                    </span>
                  )}
                </p>
                {Array.isArray(diagnostics.models_tried) && diagnostics.models_tried.length > 0 && (
                  <p className="break-words">
                    <strong>{t.diagnosticsModelsTriedLabel}:</strong>{' '}
                    <span className="font-mono">{diagnostics.models_tried.join(' → ')}</span>
                  </p>
                )}
                {Array.isArray(diagnostics.attempt_details) &&
                  diagnostics.attempt_details.length > 0 && (
                    <ul className="space-y-0.5 text-[11px] font-mono opacity-90">
                      {diagnostics.attempt_details.map((a, idx) => (
                        <li key={`${a.model}-${a.attempt}-${idx}`}>
                          {a.model} #{a.attempt}: {a.ok ? 'OK' : a.errorCode || a.httpStatus} ({a.ms}ms)
                        </li>
                      ))}
                    </ul>
                  )}
                {(diagnostics.message || diagnostics.error) && !diagnostics.ok && (
                  <p className="break-words">
                    <strong>{t.diagnosticsErrorLabel}:</strong>{' '}
                    {diagnostics.message || diagnostics.error}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Browser Speech Privacy Note */}
          <div className="rounded-xl bg-[#F0FDFA] border border-[#0F766E]/25 p-3 text-xs text-[#0D5C54] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{t.privacyVoiceNote}</span>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#DC2626]">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-4 py-2 rounded-xl border border-[#E6E1D6] text-sm font-medium text-[#57534E]"
            >
              {t.cancelButton}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[46px] px-5 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D5C54] disabled:opacity-60"
            >
              {saving ? t.saving : t.saveSettings}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
