import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Database,
  Mic,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AuditLog, DashboardMetrics, Language } from '../types';
import type { Translations } from '../lib/i18n';
import {
  type AiUsageStats,
  ApiError,
  extractAiUsageFromPayload,
  parseApiJsonResponse,
} from '../lib/apiClient';
import { dashboardSummaryCache } from '../lib/clientCache';
import { buildLocalDashboardSummary } from '../lib/ledger';
import { formatPkr } from '../lib/numberToWords';
import { DashboardSkeleton, SummaryLinesSkeleton } from './Skeletons';

interface DashboardScreenProps {
  t: Translations;
  lang: Language;
  userId: string;
  metrics: DashboardMetrics;
  auditLogs: AuditLog[];
  dataLoading?: boolean;
  aiUsage: AiUsageStats;
  onAiUsageUpdate: (usage: AiUsageStats) => void;
  onSelectCustomer: (customerId: string) => void;
  onLoadDemo: () => Promise<void>;
  onClearDemo: () => Promise<void>;
  onGoHome?: () => void;
  hasDemoData: boolean;
  loadingDemo: boolean;
  clearingDemo: boolean;
}

export function DashboardScreen({
  t,
  lang,
  userId,
  metrics,
  auditLogs,
  dataLoading = false,
  aiUsage,
  onAiUsageUpdate,
  onSelectCustomer,
  onLoadDemo,
  onClearDemo,
  onGoHome,
  hasDemoData,
  loadingDemo,
  clearingDemo,
}: DashboardScreenProps) {
  const aiLimitReached = aiUsage.used >= aiUsage.cap;
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [summaryFallbackNotice, setSummaryFallbackNotice] = useState<string | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<{ code?: string; message: string } | null>(
    null
  );
  const requestSeqRef = useRef(0);

  const topDebtorsPayload = useMemo(
    () =>
      metrics.topDebtors.map((d) => ({
        name: d.customer.name,
        balancePkr: d.balancePkr,
      })),
    [metrics.topDebtors]
  );

  const summarySignature = useMemo(() => {
    if (metrics.customerSummaries.length === 0) return '';
    return JSON.stringify({
      lang,
      totalOutstandingPkr: metrics.totalOutstandingPkr,
      overdueCount: metrics.overdueCount,
      collectedThisWeekPkr: metrics.collectedThisWeekPkr,
      topDebtors: topDebtorsPayload,
    });
  }, [
    lang,
    metrics.customerSummaries.length,
    metrics.totalOutstandingPkr,
    metrics.overdueCount,
    metrics.collectedThisWeekPkr,
    topDebtorsPayload,
  ]);

  const isTransientOrQuotaCode = (code?: string) =>
    code === 'QUOTA_EXCEEDED' ||
    code === 'RATE_LIMITED' ||
    code === 'SERVICE_UNAVAILABLE' ||
    code === 'TIMEOUT' ||
    code === 'CLIENT_TIMEOUT' ||
    code === 'DAILY_CAP_REACHED' ||
    code === 'USER_RATE_LIMITED';

  const fetchSummary = useCallback(async () => {
    if (!summarySignature || metrics.customerSummaries.length === 0) {
      setAiSummary(null);
      setSummaryFallbackNotice(null);
      setSummaryError(null);
      return;
    }

    const cached = dashboardSummaryCache.get(summarySignature);
    if (cached) {
      setAiSummary(cached);
      setSummaryFallbackNotice(null);
      setSummaryError(null);
      return;
    }

    if (aiLimitReached) {
      setAiSummary(buildLocalDashboardSummary(metrics, lang));
      setSummaryFallbackNotice(t.aiLimitReachedNote);
      setSummaryError(null);
      return;
    }

    const seq = ++requestSeqRef.current;
    setLoadingSummary(true);
    setSummaryFallbackNotice(null);
    setSummaryError(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 35_000);

    try {
      const response = await fetch('/api/dashboard-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          userId,
          totalOutstandingPkr: metrics.totalOutstandingPkr,
          overdueCount: metrics.overdueCount,
          collectedThisWeekPkr: metrics.collectedThisWeekPkr,
          topDebtors: topDebtorsPayload,
          language: lang,
        }),
      });
      const data = await parseApiJsonResponse<{ summary?: string }>(
        response,
        t.summaryFailedError
      );
      const usage = extractAiUsageFromPayload(data);
      if (usage) onAiUsageUpdate(usage);
      if (seq !== requestSeqRef.current) return;
      const summaryText = String(data.summary ?? '');
      dashboardSummaryCache.set(summarySignature, summaryText);
      setAiSummary(summaryText);
      setSummaryFallbackNotice(null);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      if (err instanceof ApiError && err.dailyCallsUsed !== null && err.dailyCallsCap !== null) {
        onAiUsageUpdate({ used: err.dailyCallsUsed, cap: err.dailyCallsCap });
      }
      const errCode =
        err instanceof Error && err.name === 'AbortError'
          ? 'CLIENT_TIMEOUT'
          : err instanceof ApiError
            ? err.code || `HTTP_${err.status}`
            : 'CLIENT_ERROR';

      if (isTransientOrQuotaCode(errCode)) {
        setAiSummary(buildLocalDashboardSummary(metrics, lang));
        setSummaryFallbackNotice(
          errCode === 'DAILY_CAP_REACHED' ? t.aiLimitReachedNote : t.summaryFallbackNote
        );
        setSummaryError(null);
      } else {
        setSummaryError({
          code: errCode,
          message: err instanceof Error ? err.message : t.summaryFailedError,
        });
      }
    } finally {
      window.clearTimeout(timer);
      if (seq === requestSeqRef.current) {
        setLoadingSummary(false);
      }
    }
  }, [
    lang,
    userId,
    aiLimitReached,
    onAiUsageUpdate,
    metrics,
    summarySignature,
    topDebtorsPayload,
    t.aiLimitReachedNote,
    t.summaryFailedError,
    t.summaryFallbackNote,
  ]);

  // Never auto-call AI on page load; only restore an existing <10m cached summary if available.
  useEffect(() => {
    requestSeqRef.current += 1;
    setLoadingSummary(false);
    setSummaryFallbackNotice(null);
    setSummaryError(null);
    if (!summarySignature) {
      setAiSummary(null);
      return;
    }
    const cached = dashboardSummaryCache.get(summarySignature);
    setAiSummary(cached);
  }, [summarySignature]);

  const maxDebtorBalance = metrics.topDebtors[0]?.balancePkr || 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1
          className={`font-display text-2xl font-bold text-[#1C1B18] ${
            lang === 'ur' ? 'font-urdu-nastaliq' : ''
          }`}
        >
          {t.dashboardTitle}
        </h1>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void onLoadDemo()}
            disabled={loadingDemo || clearingDemo}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E6E1D6] bg-white text-xs font-semibold text-[#1C1B18] hover:bg-[#F2EFE8] inline-flex items-center gap-2 disabled:opacity-60"
          >
            <Database className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
            <span>{loadingDemo ? t.loadingDemo : t.loadDemoData}</span>
          </button>

          <button
            type="button"
            onClick={() => void onClearDemo()}
            disabled={!hasDemoData || clearingDemo || loadingDemo}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DC2626]/30 bg-white text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] inline-flex items-center gap-2 disabled:opacity-45 disabled:hover:bg-white"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>{clearingDemo ? t.clearingDemo : t.clearDemoData}</span>
          </button>
        </div>
      </div>

      {dataLoading ? (
        <DashboardSkeleton />
      ) : (
        <>
          {/* Computed KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="bg-white border border-[#E6E1D6] rounded-2xl p-4 sm:p-5">
              <span className="text-xs font-medium text-[#57534E] block">
                {t.totalOutstanding}
              </span>
              <p className="font-tabular text-xl sm:text-2xl font-bold text-[#1C1B18] mt-1.5">
                {formatPkr(metrics.totalOutstandingPkr)}
              </p>
            </div>

            <div
              className={`border rounded-2xl p-4 sm:p-5 ${
                metrics.overdueCount > 0
                  ? 'bg-[#FEF2F2]/75 border-[#DC2626]/35'
                  : 'bg-[#F0FDF4]/70 border-[#15803D]/30'
              }`}
            >
              <span className="text-xs font-medium text-[#57534E] flex items-center gap-1">
                {metrics.overdueCount > 0 ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-[#B91C1C]" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                )}
                {t.overdueCountLabel}
              </span>
              <p
                className={`font-tabular text-xl sm:text-2xl font-bold mt-1.5 ${
                  metrics.overdueCount > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
                }`}
              >
                {metrics.overdueCount}
              </p>
            </div>

            <div className="bg-[#F0FDF4]/70 border border-[#15803D]/30 rounded-2xl p-4 sm:p-5">
              <span className="text-xs font-medium text-[#57534E] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                {t.collectedThisWeek}
              </span>
              <p className="font-tabular text-xl sm:text-2xl font-bold text-[#15803D] mt-1.5">
                {formatPkr(metrics.collectedThisWeekPkr)}
              </p>
            </div>
          </div>

          {/* 3-Sentence AI Summary Card */}
          <section
            aria-label={t.aiSummaryTitle}
            className="bg-white border border-[#E6E1D6] rounded-3xl p-5 sm:p-6 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-[#1C1B18]">
                  {t.aiSummaryTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => void fetchSummary()}
                disabled={loadingSummary || metrics.customerSummaries.length === 0}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E6E1D6] text-xs font-semibold text-[#1C1B18] hover:bg-[#FAF8F4] inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingSummary ? 'animate-spin motion-reduce:animate-none' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {aiLimitReached
                    ? t.aiLimitReachedNote
                    : aiSummary
                      ? t.refreshSummary
                      : t.generateSummaryButton}
                </span>
              </button>
            </div>

            {metrics.customerSummaries.length === 0 ? (
              <div className="space-y-3">
                <p className="text-sm text-[#57534E]">
                  {lang === 'ur'
                    ? 'خلاصہ دیکھنے کے لیے کم از کم ایک اندراج شامل کریں یا ڈیمو ڈیٹا لوڈ کریں۔'
                    : 'Add an entry or load demo data to generate your 3-sentence Munshi summary.'}
                </p>
                {onGoHome && (
                  <button
                    type="button"
                    onClick={onGoHome}
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] text-xs font-semibold text-[#1C1B18] hover:bg-[#F2EFE8] inline-flex items-center gap-1.5"
                  >
                    <Mic className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                    <span>{t.goToHomeButton}</span>
                  </button>
                )}
              </div>
            ) : loadingSummary ? (
              <SummaryLinesSkeleton label={t.generatingSummary} />
            ) : summaryError ? (
              <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#991B1B] flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-0.5 min-w-0">
                    {summaryError.code && (
                      <span className="font-mono text-[11px] font-bold block">
                        {t.errorCodeLabel}: {summaryError.code}
                      </span>
                    )}
                    <span>{summaryError.message}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchSummary()}
                  className="min-h-[36px] px-3 py-1 rounded-lg bg-white border border-[#DC2626]/30 font-semibold text-[#991B1B] hover:bg-[#FEE2E2] shrink-0"
                >
                  {t.retryButton}
                </button>
              </div>
            ) : aiSummary ? (
              <div className="space-y-2">
                {summaryFallbackNotice && (
                  <p className="text-xs font-medium text-[#92400E] bg-[#FEF3C7]/70 border border-[#D97706]/25 rounded-lg px-2.5 py-1.5 inline-block">
                    {summaryFallbackNotice}
                  </p>
                )}
                <p className={`text-sm text-[#292524] leading-relaxed ${lang === 'ur' ? 'font-urdu-nastaliq' : ''}`}>
                  {aiSummary}
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 py-1">
                <p className="text-sm text-[#57534E]">{t.summaryPromptHint}</p>
                <button
                  type="button"
                  onClick={() => void fetchSummary()}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D5C54] inline-flex items-center gap-1.5 shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{aiLimitReached ? t.aiLimitReachedNote : t.generateSummaryButton}</span>
                </button>
              </div>
            )}
          </section>

          {/* Top 5 Debtors + Audit Log Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section
              aria-label={t.topDebtorsTitle}
              className="lg:col-span-7 bg-white border border-[#E6E1D6] rounded-3xl p-5 sm:p-6 space-y-4"
            >
              <h2 className="font-display text-base font-bold text-[#1C1B18]">
                {t.topDebtorsTitle}
              </h2>

              {metrics.topDebtors.length === 0 ? (
                <p className="text-sm text-[#57534E]">
                  {lang === 'ur' ? 'کوئی بقایا رقم نہیں۔' : 'No outstanding customer balances.'}
                </p>
              ) : (
                <ul className="space-y-3">
                  {metrics.topDebtors.map((d, idx) => {
                    const pct = Math.max(8, Math.round((d.balancePkr / maxDebtorBalance) * 100));
                    return (
                      <li key={d.customer.id}>
                        <button
                          type="button"
                          onClick={() => onSelectCustomer(d.customer.id)}
                          className={`w-full p-3 rounded-2xl border text-start space-y-2 transition-colors ${
                            d.isOverdue
                              ? 'border-[#DC2626]/25 bg-[#FEF2F2]/40 hover:bg-[#FEE2E2]/40'
                              : 'border-[#E6E1D6] hover:bg-[#FAF8F4]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-baseline gap-2 min-w-0">
                              <span className="font-tabular text-xs font-bold text-[#57534E]">
                                0{idx + 1}.
                              </span>
                              <span className="font-display text-sm font-bold text-[#1C1B18] truncate">
                                {d.customer.name}
                              </span>
                            </div>
                            <span
                              className={`font-tabular text-sm font-bold shrink-0 ${
                                d.isOverdue ? 'text-[#B91C1C]' : 'text-[#1C1B18]'
                              }`}
                            >
                              {formatPkr(d.balancePkr)}
                            </span>
                          </div>

                          <div className="h-1.5 rounded-full bg-[#F2EFE8] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                d.isOverdue ? 'bg-[#DC2626]' : 'bg-[#0F766E]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <div className="flex items-center justify-between text-xs text-[#57534E]">
                            <span>
                              {d.isOverdue ? (
                                <span className="text-[#B91C1C] font-semibold">
                                  {t.overdueLabel} · {d.daysUnpaid}
                                  {t.daysUnpaidSuffix}
                                </span>
                              ) : (
                                <span>
                                  {d.daysUnpaid}
                                  {t.daysUnpaidSuffix}
                                </span>
                              )}
                            </span>
                            <span className="tabular-nums">
                              {d.entryCount} {lang === 'ur' ? 'اندراجات' : 'entries'}
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section
              aria-label={t.recentAuditLogs}
              className="lg:col-span-5 bg-white border border-[#E6E1D6] rounded-3xl p-5 sm:p-6 space-y-3"
            >
              <h2 className="font-display text-base font-bold text-[#1C1B18]">
                {t.recentAuditLogs}
              </h2>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-[#57534E]">
                  {lang === 'ur' ? 'کوئی آڈٹ ریکارڈ نہیں۔' : 'Audit logs appear as you confirm entries.'}
                </p>
              ) : (
                <ul className="divide-y divide-[#E6E1D6]">
                  {auditLogs.slice(0, 10).map((log) => (
                    <li key={log.id} className="py-2.5 text-xs space-y-0.5">
                      <p className="text-[#1C1B18] font-medium">{log.summary}</p>
                      <p className="text-[#57534E] tabular-nums">
                        {new Date(log.createdAtMs).toLocaleString(lang === 'ur' ? 'ur-PK' : 'en-PK')}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
