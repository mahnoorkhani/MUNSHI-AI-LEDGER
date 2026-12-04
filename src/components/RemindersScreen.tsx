import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  Loader2,
  RefreshCw,
  Settings,
  Sparkles,
} from 'lucide-react';
import type {
  Customer,
  CustomerSummary,
  DailyCheckSummary,
  Language,
  LedgerEntry,
  ReminderLanguage,
  ReminderRecord,
  ReminderTone,
} from '../types';
import type { Translations } from '../lib/i18n';
import {
  buildWhatsAppLink,
  injectReminderAmount,
  normalizePakistanPhone,
} from '../lib/ledger';
import {
  type AiUsageStats,
  ApiError,
  extractAiUsageFromPayload,
  parseApiJsonResponse,
} from '../lib/apiClient';
import { reminderDraftCache } from '../lib/clientCache';
import { formatPkr } from '../lib/numberToWords';
import { ReminderDraftSkeleton, RemindersSkeleton } from './Skeletons';

interface RemindersScreenProps {
  t: Translations;
  lang: Language;
  userId: string;
  shopName: string;
  overdueDaysThreshold: number;
  reminderTone: ReminderTone;
  overdueCustomers: CustomerSummary[];
  entries: LedgerEntry[];
  savedReminders: ReminderRecord[];
  dailyCheckSummary: DailyCheckSummary | null;
  dataLoading?: boolean;
  aiUsage: AiUsageStats;
  onAiUsageUpdate: (usage: AiUsageStats) => void;
  onRunDailyCheck: () => void;
  onOpenSettings: () => void;
  onUpdateSettings: (threshold: number, tone: ReminderTone) => Promise<void>;
  onApproveReminder: (input: {
    customer: Customer;
    amountPkr: number;
    daysOverdue: number;
    language: ReminderLanguage;
    tone: ReminderTone;
    message: string;
    deliveryMethod: 'whatsapp' | 'clipboard';
  }) => Promise<void>;
}

interface DraftState {
  message: string;
  drafting: boolean;
  approving: boolean;
  error: string | null;
  approved: boolean;
  copied: boolean;
}

export function RemindersScreen({
  t,
  lang,
  userId,
  shopName,
  overdueDaysThreshold,
  reminderTone,
  overdueCustomers,
  entries,
  savedReminders,
  dailyCheckSummary,
  dataLoading = false,
  aiUsage,
  onAiUsageUpdate,
  onRunDailyCheck,
  onOpenSettings,
  onUpdateSettings,
  onApproveReminder,
}: RemindersScreenProps) {
  const aiLimitReached = aiUsage.used >= aiUsage.cap;
  const [thresholdInput, setThresholdInput] = useState(String(overdueDaysThreshold));
  const [tone, setTone] = useState<ReminderTone>(reminderTone);
  const [reminderLang, setReminderLang] = useState<ReminderLanguage>(
    lang === 'ur' ? 'ur' : 'roman_ur'
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});

  useEffect(() => {
    setThresholdInput(String(overdueDaysThreshold));
    setTone(reminderTone);
  }, [overdueDaysThreshold, reminderTone]);

  const handleSaveSettings = async (nextThreshold: number, nextTone: ReminderTone) => {
    const safe = Math.max(1, Math.min(365, Math.round(nextThreshold || 7)));
    setThresholdInput(String(safe));
    setTone(nextTone);
    setSavingSettings(true);
    try {
      await onUpdateSettings(safe, nextTone);
    } finally {
      setSavingSettings(false);
    }
  };

  const buildFallbackTemplate = (item: CustomerSummary) =>
    reminderLang === 'ur'
      ? `السلام علیکم ${item.customer.urduName || item.customer.name}، آپ کے کھاتے میں {amount} رقم واجب الادا ہے۔ برائے مہربانی سہولت کے مطابق ادائیگی کر دیں۔ شکریہ۔`
      : reminderLang === 'en'
        ? `Assalam o Alaikum ${item.customer.name}, this is a polite reminder that your balance of {amount} is overdue. Kindly arrange payment when convenient. Thank you.`
        : `Assalam o Alaikum ${item.customer.name}, aap ke khate mein {amount} baqaya hain. Meharbani farma kar waqt milte hi ada kar dein. Shukriya.`;

  const handleDraft = async (item: CustomerSummary) => {
    const cid = item.customer.id;
    const recentItems = entries
      .filter((e) => e.customerId === cid && e.type === 'credit' && e.items)
      .slice(-3)
      .map((e) => e.items)
      .join(', ');

    const cacheKey = JSON.stringify({
      customerId: cid,
      daysOverdue: item.daysUnpaid,
      onTimePaymentsCount: item.onTimePaymentsCount,
      reminderLang,
      tone,
      shopName,
      recentItems,
    });

    const cachedTemplate = reminderDraftCache.get(cacheKey);
    if (cachedTemplate) {
      setDrafts((prev) => ({
        ...prev,
        [cid]: {
          message: injectReminderAmount(cachedTemplate, item.balancePkr),
          drafting: false,
          approving: false,
          error: null,
          approved: false,
          copied: false,
        },
      }));
      return;
    }

    if (aiLimitReached) {
      setDrafts((prev) => ({
        ...prev,
        [cid]: {
          message: injectReminderAmount(buildFallbackTemplate(item), item.balancePkr),
          drafting: false,
          approving: false,
          error: t.aiLimitReachedNote,
          approved: false,
          copied: false,
        },
      }));
      return;
    }

    setDrafts((prev) => ({
      ...prev,
      [cid]: {
        message: prev[cid]?.message ?? '',
        drafting: true,
        approving: false,
        error: null,
        approved: false,
        copied: false,
      },
    }));

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 35_000);
    try {
      // Never send the real amount to Gemini: the model writes a template with {amount}
      // and code inserts the real PKR balance via injectReminderAmount.
      const response = await fetch('/api/draft-reminder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          userId,
          customerName: item.customer.name,
          urduName: item.customer.urduName,
          daysOverdue: item.daysUnpaid,
          onTimePaymentsCount: item.onTimePaymentsCount,
          language: reminderLang,
          tone,
          shopName,
          recentItems,
        }),
      });
      const data = await parseApiJsonResponse<{ template?: string; message?: string }>(
        response,
        'Could not draft reminder'
      );
      const usage = extractAiUsageFromPayload(data);
      if (usage) onAiUsageUpdate(usage);

      const template = String(data.template ?? data.message ?? '');
      reminderDraftCache.set(cacheKey, template);
      const finalMessage = injectReminderAmount(template, item.balancePkr);

      setDrafts((prev) => ({
        ...prev,
        [cid]: {
          message: finalMessage,
          drafting: false,
          approving: false,
          error: null,
          approved: false,
          copied: false,
        },
      }));
    } catch (err) {
      if (err instanceof ApiError && err.dailyCallsUsed !== null && err.dailyCallsCap !== null) {
        onAiUsageUpdate({ used: err.dailyCallsUsed, cap: err.dailyCallsCap });
      }
      const errMsg =
        err instanceof Error && err.name === 'AbortError'
          ? t.draftTimeoutNote
          : err instanceof ApiError
            ? `${err.code ? `[${err.code}] ` : ''}${err.message}`
            : err instanceof Error
              ? err.message
              : t.draftFallbackNote;

      setDrafts((prev) => ({
        ...prev,
        [cid]: {
          message: prev[cid]?.message || injectReminderAmount(buildFallbackTemplate(item), item.balancePkr),
          drafting: false,
          approving: false,
          error: errMsg,
          approved: false,
          copied: false,
        },
      }));
    } finally {
      window.clearTimeout(timer);
    }
  };

  const handleApproveClick = async (item: CustomerSummary, message: string) => {
    const cid = item.customer.id;
    const hasPhone = normalizePakistanPhone(item.customer.phone).length > 0;
    const cleanMessage = message.trim();
    if (!cleanMessage) return;

    setDrafts((prev) => ({
      ...prev,
      [cid]: {
        ...prev[cid],
        approving: true,
        error: null,
      },
    }));

    try {
      await onApproveReminder({
        customer: item.customer,
        amountPkr: item.balancePkr,
        daysOverdue: item.daysUnpaid,
        language: reminderLang,
        tone,
        message: cleanMessage,
        deliveryMethod: hasPhone ? 'whatsapp' : 'clipboard',
      });

      setDrafts((prev) => ({
        ...prev,
        [cid]: {
          ...prev[cid],
          approving: false,
          approved: true,
        },
      }));

      if (hasPhone) {
        const waUrl = buildWhatsAppLink(item.customer.phone, cleanMessage);
        const link = document.createElement('a');
        link.href = waUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
    } catch (err) {
      setDrafts((prev) => ({
        ...prev,
        [cid]: {
          ...prev[cid],
          approving: false,
          error: err instanceof Error ? err.message : 'Failed to save reminder.',
        },
      }));
    }
  };

  const handleCopyMessage = async (customerId: string, message: string) => {
    try {
      await navigator.clipboard.writeText(message.trim());
      setDrafts((prev) => ({
        ...prev,
        [customerId]: {
          ...prev[customerId],
          copied: true,
        },
      }));
      window.setTimeout(() => {
        setDrafts((prev) =>
          prev[customerId]
            ? { ...prev, [customerId]: { ...prev[customerId], copied: false } }
            : prev
        );
      }, 2500);
    } catch {
      setDrafts((prev) => ({
        ...prev,
        [customerId]: {
          ...prev[customerId],
          error: t.clipboardErrorNote,
        },
      }));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1
            className={`font-display text-2xl font-bold text-[#1C1B18] ${
              lang === 'ur' ? 'font-urdu-nastaliq' : ''
            }`}
          >
            {t.remindersTitle}
          </h1>
          <p className="text-sm text-[#57534E] mt-1">{t.remindersSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6E1D6] bg-white text-xs font-semibold text-[#1C1B18] hover:bg-[#FAF8F4] inline-flex items-center gap-1.5"
          >
            <Settings className="w-4 h-4 text-[#57534E]" aria-hidden="true" />
            <span>{t.settingsTitle}</span>
          </button>
          <button
            type="button"
            onClick={onRunDailyCheck}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs sm:text-sm font-semibold hover:bg-[#0D5C54] inline-flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>{t.runDailyCheck}</span>
          </button>
        </div>
      </div>

      {/* Daily Check Summary Banner */}
      {dailyCheckSummary && (
        <section
          aria-label={t.dailyCheckSummaryTitle}
          className="bg-white border border-[#0F766E]/35 rounded-3xl p-4 sm:p-5 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-[#0D5C54] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{t.dailyCheckSummaryTitle}</span>
            </h2>
            <span className="text-xs text-[#57534E] tabular-nums">
              {new Date(dailyCheckSummary.checkedAtMs).toLocaleTimeString(
                lang === 'ur' ? 'ur-PK' : 'en-PK',
                { hour: '2-digit', minute: '2-digit' }
              )}
            </span>
          </div>
          <p className="text-sm text-[#1C1B18]">
            {lang === 'ur' ? (
              <>
                {dailyCheckSummary.thresholdDays} دن سے زائد بقایا:{' '}
                <strong className="font-tabular">{dailyCheckSummary.overdueCount}</strong> گاہک · کل
                بقایا{' '}
                <strong className="font-tabular">
                  {formatPkr(dailyCheckSummary.totalOverduePkr)}
                </strong>
                {dailyCheckSummary.topOverdueCustomerName && (
                  <>
                    {' '}
                    · سب سے زیادہ بقایا: {dailyCheckSummary.topOverdueCustomerName} (
                    {formatPkr(dailyCheckSummary.topOverdueAmountPkr)})
                  </>
                )}
              </>
            ) : (
              <>
                Found <strong className="font-tabular">{dailyCheckSummary.overdueCount}</strong>{' '}
                overdue customer{dailyCheckSummary.overdueCount === 1 ? '' : 's'} (&gt;{' '}
                {dailyCheckSummary.thresholdDays} days) totaling{' '}
                <strong className="font-tabular">
                  {formatPkr(dailyCheckSummary.totalOverduePkr)}
                </strong>
                {dailyCheckSummary.topOverdueCustomerName && (
                  <>
                    {' '}
                    · Highest owed: <strong>{dailyCheckSummary.topOverdueCustomerName}</strong> (
                    <span className="font-tabular">
                      {formatPkr(dailyCheckSummary.topOverdueAmountPkr)}
                    </span>
                    )
                  </>
                )}
                .
              </>
            )}
          </p>
        </section>
      )}

      {/* Collection Settings Bar */}
      <section className="bg-white border border-[#E6E1D6] rounded-3xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
        <label className="block">
          <span className="block text-xs font-semibold text-[#57534E] mb-1.5">
            {t.overdueThresholdLabel} ({t.daysLabel})
          </span>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={365}
              value={thresholdInput}
              onChange={(e) => setThresholdInput(e.target.value)}
              onBlur={() => void handleSaveSettings(Number(thresholdInput), tone)}
              className="w-24 min-h-[44px] px-3 py-2 rounded-xl border border-[#D6D0C4] font-tabular text-sm font-semibold text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
            />
            <button
              type="button"
              disabled={savingSettings}
              onClick={() => void handleSaveSettings(Number(thresholdInput), tone)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] text-xs font-semibold text-[#1C1B18] hover:bg-[#F2EFE8]"
            >
              {lang === 'ur' ? 'محفوظ کریں' : 'Apply'}
            </button>
          </div>
        </label>

        <div>
          <span className="block text-xs font-semibold text-[#57534E] mb-1.5">
            {t.reminderLangLabel}
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F2EFE8] rounded-xl">
            {(
              [
                { id: 'ur', label: t.langUrdu },
                { id: 'roman_ur', label: t.langRomanUrdu },
                { id: 'en', label: t.langEnglish },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setReminderLang(opt.id)}
                className={`min-h-[38px] px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                  reminderLang === opt.id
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
            {t.reminderToneLabel}
          </span>
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F2EFE8] rounded-xl">
            {(
              [
                { id: 'gentle', label: t.toneGentle },
                { id: 'firm', label: t.toneFirm },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => void handleSaveSettings(Number(thresholdInput), opt.id)}
                className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  tone === opt.id
                    ? 'bg-white text-[#1C1B18] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1B18]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Overdue Customers Queue (Sorted by Amount Owed) */}
      {dataLoading ? (
        <RemindersSkeleton />
      ) : overdueCustomers.length === 0 ? (
        <div className="bg-white border border-[#E6E1D6] rounded-3xl p-6 sm:p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#F0FDF4] text-[#15803D] mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-[#1C1B18]">
              {t.noOverdueTitle}
            </h2>
            <p className="text-xs text-[#57534E] max-w-sm mx-auto">{t.noOverdueHint}</p>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] text-xs font-semibold text-[#1C1B18] hover:bg-[#F2EFE8] inline-flex items-center gap-1.5"
          >
            <Settings className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
            <span>{t.openSettingsButton}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {overdueCustomers.map((item) => {
            const draft = drafts[item.customer.id];
            const hasPhone = normalizePakistanPhone(item.customer.phone).length > 0;
            const waUrl =
              hasPhone && draft?.message
                ? buildWhatsAppLink(item.customer.phone, draft.message)
                : '';
            const latestSaved = savedReminders.find((r) => r.customerId === item.customer.id);

            return (
              <article
                key={item.customer.id}
                className="bg-white border border-[#DC2626]/30 rounded-3xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <h2 className="font-display text-base font-bold text-[#1C1B18] truncate">
                        {item.customer.name}
                      </h2>
                      {item.customer.urduName && (
                        <span className="text-xs text-[#57534E] font-medium font-urdu-nastaliq">
                          {item.customer.urduName}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#B91C1C] font-semibold mt-0.5 tabular-nums">
                      {t.overdueLabel} · {item.daysUnpaid}
                      {t.daysUnpaidSuffix}
                    </p>
                    <p className="text-xs text-[#57534E] mt-0.5 tabular-nums">
                      {item.onTimePaymentsCount} {t.pastOnTimePaymentsLabel} ·{' '}
                      {hasPhone ? item.customer.phone : t.noPhoneNote}
                    </p>
                  </div>
                  <div className="text-end shrink-0">
                    <span className="font-tabular text-lg font-bold text-[#B91C1C]">
                      {formatPkr(item.balancePkr)}
                    </span>
                    {latestSaved && (
                      <p className="text-[11px] font-semibold text-[#15803D] mt-0.5">
                        {t.approvedBadge}
                      </p>
                    )}
                  </div>
                </div>

                {!draft ? (
                  <button
                    type="button"
                    onClick={() => void handleDraft(item)}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D5C54] flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>{aiLimitReached ? t.aiLimitReachedNote : t.draftReminderButton}</span>
                  </button>
                ) : (
                  <div className="space-y-3">
                    {draft.drafting ? (
                      <ReminderDraftSkeleton label={t.draftingReminder} />
                    ) : (
                      <>
                        {draft.error && (
                          <div className="p-2.5 rounded-xl bg-[#FEF3C7] border border-[#D97706]/30 text-xs text-[#92400E] flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                            <span>{draft.error}</span>
                          </div>
                        )}
                        <label className="block">
                          <span className="sr-only">
                            Reminder message for {item.customer.name}
                          </span>
                          <textarea
                            rows={4}
                            value={draft.message}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [item.customer.id]: {
                                  ...prev[item.customer.id],
                                  message: e.target.value,
                                  approved: false,
                                  copied: false,
                                },
                              }))
                            }
                            dir={reminderLang === 'ur' ? 'rtl' : 'ltr'}
                            className={`w-full p-3.5 rounded-xl border border-[#D6D0C4] bg-[#FAF8F4] text-sm text-[#1C1B18] focus:bg-white focus:outline-none focus:border-[#0F766E] ${
                              reminderLang === 'ur' ? 'font-urdu-nastaliq' : ''
                            }`}
                          />
                        </label>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDraft(item)}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6E1D6] text-xs font-semibold text-[#57534E] hover:bg-[#FAF8F4]"
                          >
                            {aiLimitReached ? t.aiLimitReachedNote : t.redraftButton}
                          </button>

                          {!draft.approved ? (
                            <button
                              type="button"
                              disabled={draft.approving || !draft.message.trim()}
                              onClick={() => void handleApproveClick(item, draft.message)}
                              className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#15803D] text-white text-xs sm:text-sm font-semibold hover:bg-[#166534] inline-flex items-center justify-center gap-2 disabled:opacity-60"
                            >
                              {draft.approving ? (
                                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              ) : (
                                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                              )}
                              <span>{t.approveButton}</span>
                            </button>
                          ) : hasPhone ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#15803D] text-white text-xs sm:text-sm font-semibold hover:bg-[#166534] inline-flex items-center justify-center gap-2"
                            >
                              <span>{t.openWhatsAppLink}</span>
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(item.customer.id, draft.message)}
                              className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs sm:text-sm font-semibold hover:bg-[#0D5C54] inline-flex items-center justify-center gap-2"
                            >
                              {draft.copied ? (
                                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                              ) : (
                                <ClipboardCopy className="w-4 h-4 shrink-0" aria-hidden="true" />
                              )}
                              <span>
                                {draft.copied ? t.copiedBadge : t.copyToClipboardButton}
                              </span>
                            </button>
                          )}
                        </div>

                        {draft.approved && (
                          <p className="text-xs font-medium text-[#15803D] flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                            <span>{t.approvedBadge}</span>
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
