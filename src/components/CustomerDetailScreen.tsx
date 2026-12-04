import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  MessageSquare,
  Phone,
  PlusCircle,
  RotateCcw,
} from 'lucide-react';
import type { AuditLog, Customer, CustomerSummary, Language, LedgerEntry } from '../types';
import type { Translations } from '../lib/i18n';
import { formatPkr } from '../lib/numberToWords';

interface CustomerDetailScreenProps {
  t: Translations;
  lang: Language;
  summary: CustomerSummary;
  entries: LedgerEntry[];
  reversedEntryIds: Set<string>;
  auditLogs: AuditLog[];
  onBack: () => void;
  onReverseEntry: (entry: LedgerEntry, reason: string) => Promise<void>;
  onNewEntryForCustomer: (customer: Customer) => void;
  onGoToReminders: () => void;
}

function formatDateTime(ms: number, lang: Language): string {
  return new Date(ms).toLocaleString(lang === 'ur' ? 'ur-PK' : 'en-PK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function CustomerDetailScreen({
  t,
  lang,
  summary,
  entries,
  reversedEntryIds,
  auditLogs,
  onBack,
  onReverseEntry,
  onNewEntryForCustomer,
  onGoToReminders,
}: CustomerDetailScreenProps) {
  const [reversalTarget, setReversalTarget] = useState<LedgerEntry | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const [submittingReversal, setSubmittingReversal] = useState(false);

  const { customer, balancePkr, isOverdue, daysUnpaid } = summary;
  const BackIcon = lang === 'ur' ? ArrowRight : ArrowLeft;

  const customerEntries = entries
    .filter((e) => e.customerId === customer.id)
    .slice()
    .sort((a, b) => b.entryDateMs - a.entryDateMs);

  const customerEntryIds = new Set(customerEntries.map((e) => e.id));
  const relatedLogs = auditLogs
    .filter((l) => l.targetId === customer.id || customerEntryIds.has(l.targetId))
    .slice(0, 12);

  const handleConfirmReversal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversalTarget) return;
    setSubmittingReversal(true);
    try {
      await onReverseEntry(reversalTarget, reversalReason.trim());
      setReversalTarget(null);
      setReversalReason('');
    } finally {
      setSubmittingReversal(false);
    }
  };

  const sourceLabel = (src: LedgerEntry['source']) => {
    switch (src) {
      case 'quick-parser':
        return t.sourceQuickParser;
      case 'voice':
        return t.sourceVoice;
      case 'text':
        return t.sourceText;
      case 'demo':
        return t.sourceDemo;
      case 'reversal':
        return t.sourceReversal;
      default:
        return t.sourceManual;
    }
  };

  const isSettled = balancePkr === 0 && customerEntries.length > 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E6E1D6] bg-white text-xs sm:text-sm font-medium text-[#1C1B18] hover:bg-[#F2EFE8] inline-flex items-center gap-2 whitespace-nowrap"
        >
          <BackIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t.backToCustomers}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {isOverdue && (
            <button
              type="button"
              onClick={onGoToReminders}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] text-xs font-semibold text-[#991B1B] inline-flex items-center gap-1.5 hover:bg-[#FEE2E2] whitespace-nowrap"
            >
              <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.draftReminderShortcut}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNewEntryForCustomer(customer)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D5C54] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.logEntryForCustomer}</span>
          </button>
        </div>
      </div>

      {/* Customer Balance Header Card */}
      <section
        className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${
          isOverdue
            ? 'bg-[#FEF2F2]/75 border-[#DC2626]/40'
            : isSettled
              ? 'bg-[#F0FDF4]/70 border-[#15803D]/30'
              : 'bg-white border-[#E6E1D6]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5">
              <h1 className="font-display text-2xl font-bold text-[#1C1B18]">
                {customer.name}
              </h1>
              {customer.urduName && (
                <span className="text-base text-[#57534E] font-medium font-urdu-nastaliq">
                  {customer.urduName}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 text-xs text-[#57534E]">
              {customer.phone && (
                <span className="inline-flex items-center gap-1 font-tabular">
                  <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                  {customer.phone}
                </span>
              )}
              {customer.aliases.length > 0 && (
                <>
                  {customer.phone && <span aria-hidden="true">·</span>}
                  <span>{customer.aliases.join(', ')}</span>
                </>
              )}
            </div>
          </div>

          <div className="text-start sm:text-end">
            <span className="text-xs font-medium text-[#57534E] block">
              {t.balanceLabel}
            </span>
            <p
              className={`font-tabular text-2xl sm:text-3xl font-bold ${
                isOverdue
                  ? 'text-[#B91C1C]'
                  : balancePkr > 0
                    ? 'text-[#1C1B18]'
                    : 'text-[#15803D]'
              }`}
            >
              {formatPkr(balancePkr)}
            </p>
            {isOverdue ? (
              <p className="text-xs font-semibold text-[#B91C1C] inline-flex items-center gap-1 mt-1">
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {t.overdueLabel} · {daysUnpaid}
                  {t.daysUnpaidSuffix}
                </span>
              </p>
            ) : isSettled ? (
              <p className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1 mt-1">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.paidUpLabel}</span>
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* Reversal Confirmation Sheet */}
      {reversalTarget && (
        <section
          aria-label={t.confirmReversalTitle}
          className="bg-white border border-[#D97706]/50 rounded-2xl p-5 space-y-3 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <RotateCcw className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-[#1C1B18]">
                {t.confirmReversalTitle}
              </h2>
              <p className="text-xs text-[#57534E] mt-0.5">{t.confirmReversalHint}</p>
            </div>
          </div>

          <form onSubmit={handleConfirmReversal} className="space-y-3">
            <p className="text-xs font-medium text-[#1C1B18]">
              {reversalTarget.type === 'credit' ? t.creditLabel : t.paymentLabel} ·{' '}
              <span className="font-tabular font-bold">{formatPkr(reversalTarget.amountPkr)}</span>
              {reversalTarget.items ? ` · ${reversalTarget.items}` : ''}
            </p>
            <input
              type="text"
              value={reversalReason}
              onChange={(e) => setReversalReason(e.target.value)}
              placeholder={
                lang === 'ur'
                  ? 'الٹ کرنے کی وجہ (مثلاً غلط رقم)'
                  : 'Reason for reversal (e.g. wrong amount entered)'
              }
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] text-sm focus:outline-none focus:border-[#0F766E]"
            />
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => setReversalTarget(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E6E1D6] text-xs font-semibold text-[#57534E]"
              >
                {t.cancelButton}
              </button>
              <button
                type="submit"
                disabled={submittingReversal}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#B45309] text-white text-xs font-semibold hover:bg-[#92400E] disabled:opacity-60"
              >
                {submittingReversal ? t.saving : t.confirmReversalAction}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Timeline + Audit Log Split on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-label={t.timelineTitle}
          className="lg:col-span-8 bg-white border border-[#E6E1D6] rounded-3xl p-5 space-y-4"
        >
          <h2 className="font-display text-base font-bold text-[#1C1B18]">
            {t.timelineTitle}
          </h2>

          {customerEntries.length === 0 ? (
            <p className="text-sm text-[#57534E] py-4">
              {lang === 'ur' ? 'ابھی تک کوئی اندراج نہیں۔' : 'No ledger entries recorded yet.'}
            </p>
          ) : (
            <ul className="divide-y divide-[#E6E1D6]">
              {customerEntries.map((entry) => {
                const isReversed = reversedEntryIds.has(entry.id);
                const canReverse =
                  (entry.type === 'credit' || entry.type === 'payment') && !isReversed;

                return (
                  <li key={entry.id} className="py-4 first:pt-1 last:pb-1 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#57534E]">
                          <span
                            className={`font-semibold ${
                              entry.type === 'credit'
                                ? 'text-[#B91C1C]'
                                : entry.type === 'payment'
                                  ? 'text-[#15803D]'
                                  : 'text-[#B45309]'
                            }`}
                          >
                            {entry.type === 'credit'
                              ? t.creditLabel
                              : entry.type === 'payment'
                                ? t.paymentLabel
                                : t.reversalLabel}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {formatDateTime(entry.entryDateMs, lang)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{sourceLabel(entry.source)}</span>
                          {isReversed && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[#B45309]">
                                {t.reversedBadge}
                              </span>
                            </>
                          )}
                        </div>
                        {entry.items && (
                          <p
                            className={`text-sm font-medium ${
                              isReversed ? 'line-through text-[#57534E]' : 'text-[#1C1B18]'
                            }`}
                          >
                            {entry.items}
                          </p>
                        )}
                        {entry.transcript && entry.transcript !== entry.items && (
                          <p className="text-xs text-[#57534E]">“{entry.transcript}”</p>
                        )}
                      </div>

                      <div className="text-end shrink-0 space-y-1.5">
                        <p
                          className={`font-tabular text-base font-bold ${
                            isReversed
                              ? 'line-through text-[#57534E]'
                              : entry.type === 'credit'
                                ? 'text-[#B91C1C]'
                                : entry.type === 'payment'
                                  ? 'text-[#15803D]'
                                  : 'text-[#B45309]'
                          }`}
                        >
                          {entry.type === 'payment' ? '-' : '+'}
                          {formatPkr(entry.amountPkr)}
                        </p>
                        {canReverse && (
                          <button
                            type="button"
                            onClick={() => setReversalTarget(entry)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#E6E1D6] text-xs font-medium text-[#57534E] hover:bg-[#FAF8F4] inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            <span>{t.reverseEntry}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          aria-label={t.auditTrailTitle}
          className="lg:col-span-4 bg-white border border-[#E6E1D6] rounded-3xl p-5 space-y-3"
        >
          <h2 className="font-display text-base font-bold text-[#1C1B18]">
            {t.auditTrailTitle}
          </h2>
          {relatedLogs.length === 0 ? (
            <p className="text-xs text-[#57534E]">
              {lang === 'ur' ? 'کوئی آڈٹ ریکارڈ نہیں۔' : 'No audit events recorded yet.'}
            </p>
          ) : (
            <ul className="divide-y divide-[#E6E1D6]">
              {relatedLogs.map((log) => (
                <li key={log.id} className="py-2.5 space-y-0.5 text-xs">
                  <p className="text-[#1C1B18] font-medium">{log.summary}</p>
                  <p className="text-[#57534E] tabular-nums">
                    {formatDateTime(log.createdAtMs, lang)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
