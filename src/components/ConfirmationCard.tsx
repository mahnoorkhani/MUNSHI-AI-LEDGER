import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  Customer,
  CustomerMatchResult,
  EntrySource,
  Language,
  LedgerEntry,
  ParsedEntryResponse,
} from '../types';
import type { Translations } from '../lib/i18n';
import { validateLedgerEntryInput } from '../lib/ledger';
import { amountToEnglishWords, amountToUrduWords, formatPkr } from '../lib/numberToWords';

interface ConfirmationCardProps {
  t: Translations;
  lang: Language;
  parsed: ParsedEntryResponse;
  matchResult: CustomerMatchResult;
  needsClarification: boolean;
  source: EntrySource;
  uncertainFields?: {
    customer: boolean;
    amount: boolean;
    intent: boolean;
  };
  customers: Customer[];
  existingEntries: LedgerEntry[];
  aiLimitReached?: boolean;
  improvingWithAi?: boolean;
  improveNote?: string | null;
  onImproveWithAi?: (transcript: string) => Promise<void>;
  onConfirm: (payload: {
    existingCustomer: Customer | null;
    newCustomerName: string;
    newCustomerPhone: string;
    type: 'credit' | 'payment';
    amountPkr: number;
    items: string;
    transcript: string;
    source: EntrySource;
    confidence: number;
  }) => Promise<void>;
  onCancel: () => void;
}

export function ConfirmationCard({
  t,
  lang,
  parsed,
  matchResult,
  needsClarification,
  source,
  uncertainFields,
  customers,
  existingEntries,
  aiLimitReached = false,
  improvingWithAi = false,
  improveNote = null,
  onImproveWithAi,
  onConfirm,
  onCancel,
}: ConfirmationCardProps) {
  const [clarifying, setClarifying] = useState(needsClarification);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    matchResult.status === 'matched' && matchResult.bestMatch
      ? matchResult.bestMatch.id
      : '__new__'
  );
  const [newCustomerName, setNewCustomerName] = useState(parsed.customer_name || '');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [entryType, setEntryType] = useState<'credit' | 'payment' | 'unknown'>(parsed.intent);
  const [amountInput, setAmountInput] = useState<string>(
    parsed.amount_pkr > 0 ? String(Math.round(parsed.amount_pkr)) : ''
  );
  const [items, setItems] = useState(parsed.items || '');
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const selectedCustomer =
    selectedCustomerId !== '__new__'
      ? customers.find((c) => c.id === selectedCustomerId) ?? null
      : null;

  const displayCustomerName = selectedCustomer
    ? selectedCustomer.name
    : newCustomerName.trim();

  const parsedAmount = Number(amountInput);
  const validation = validateLedgerEntryInput(
    {
      intent: entryType,
      customerId: selectedCustomer?.id ?? null,
      customerName: displayCustomerName,
      amountPkr: parsedAmount,
    },
    existingEntries
  );

  const validationErrorMessage =
    validation.errorCode === 'INVALID_INTENT'
      ? lang === 'ur'
        ? 'براہ کرم ادھار یا واپسی منتخب کریں۔'
        : 'Please pick Credit or Payment.'
      : validation.errorCode === 'INVALID_AMOUNT'
        ? t.validationInvalidAmount
        : validation.errorCode === 'MISSING_CUSTOMER'
          ? t.validationMissingCustomer
          : validation.errorCode === 'DUPLICATE_WITHIN_2_MIN'
            ? t.validationDuplicateEntry
            : validation.message ?? '';

  const isLowConfidence = parsed.confidence < 0.7;
  const highlightCustomer =
    isLowConfidence &&
    Boolean(uncertainFields?.customer || !displayCustomerName || matchResult.status === 'ambiguous');
  const highlightAmount =
    isLowConfidence && Boolean(uncertainFields?.amount || !Number.isFinite(parsedAmount) || parsedAmount <= 0);
  const highlightIntent =
    isLowConfidence && Boolean(uncertainFields?.intent || entryType === 'unknown');

  const canShowImproveAi =
    Boolean(onImproveWithAi) &&
    Boolean(parsed.transcript.trim()) &&
    source === 'quick-parser' &&
    (parsed.confidence < 0.7 ||
      parsed.intent === 'unknown' ||
      parsed.amount_pkr <= 0 ||
      !parsed.customer_name.trim() ||
      matchResult.status === 'ambiguous');

  const handleProceedToConfirm = () => {
    setSubmitError(null);
    if (entryType !== 'credit' && entryType !== 'payment') {
      setSubmitError(
        lang === 'ur' ? 'براہ کرم ادھار یا واپسی منتخب کریں۔' : 'Please pick Credit or Payment.'
      );
      return;
    }
    if (!displayCustomerName) {
      setSubmitError(
        lang === 'ur'
          ? 'براہ کرم گاہک منتخب کریں یا نام لکھیں۔'
          : 'Please select a customer or enter a name.'
      );
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setSubmitError(
        lang === 'ur'
          ? 'براہ کرم صفر سے بڑی درست رقم درج کریں۔'
          : 'Please enter a positive PKR amount.'
      );
      return;
    }
    setClarifying(false);
  };

  const handleConfirmSave = async () => {
    setSubmitError(null);
    if (!validation.valid || (entryType !== 'credit' && entryType !== 'payment')) {
      setSubmitError(validationErrorMessage || 'Invalid entry.');
      return;
    }
    setSaving(true);
    try {
      await onConfirm({
        existingCustomer: selectedCustomer,
        newCustomerName: displayCustomerName,
        newCustomerPhone: newCustomerPhone.trim(),
        type: entryType,
        amountPkr: Math.round(parsedAmount),
        items: items.trim(),
        transcript: parsed.transcript || `${displayCustomerName} ${entryType} ${parsedAmount}`,
        source,
        confidence: parsed.confidence,
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to save entry.');
    } finally {
      setSaving(false);
    }
  };

  const candidatesList =
    matchResult.candidates.length > 0
      ? matchResult.candidates
      : customers.slice(0, 4).map((c) => ({ customer: c, score: 0, matchedOn: 'fuzzy' as const }));

  const addNewCustomerLabel = newCustomerName.trim()
    ? `${t.addNewCustomerPrefix} ${newCustomerName.trim()}`
    : t.newCustomerTag;

  const renderSourceBadge = () =>
    source === 'quick-parser' ? (
      <span className="text-[11px] font-semibold text-[#0D5C54] bg-[#F0FDFA] border border-[#0F766E]/25 px-2 py-0.5 rounded-md whitespace-nowrap">
        {t.freeQuickParserBadge}
      </span>
    ) : null;

  const renderImproveAiBar = () => {
    if (!canShowImproveAi && !improveNote) return null;
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {canShowImproveAi && onImproveWithAi && (
          <button
            type="button"
            disabled={improvingWithAi || aiLimitReached}
            onClick={() => void onImproveWithAi(parsed.transcript)}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#0F766E]/35 bg-[#F0FDFA] text-xs font-semibold text-[#0D5C54] hover:bg-[#CCFBF1]/50 disabled:opacity-55 inline-flex items-center gap-1.5"
          >
            {improvingWithAi ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>
              {aiLimitReached
                ? t.aiLimitReachedNote
                : improvingWithAi
                  ? t.improvingWithAi
                  : t.improveWithAiButton}
            </span>
          </button>
        )}
        {improveNote && (
          <p className="text-xs text-[#92400E] font-medium">{improveNote}</p>
        )}
      </div>
    );
  };

  if (clarifying) {
    return (
      <section
        aria-label={t.clarifyTitle}
        className="bg-white border border-[#D97706]/50 rounded-2xl p-5 space-y-4 shadow-sm"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold text-[#1C1B18]">
                  {t.clarifyTitle}
                </h2>
                {renderSourceBadge()}
              </div>
              <p className="text-xs text-[#57534E]">
                {t.clarifySubtitle}
                {parsed.confidence < 0.8 && (
                  <span>
                    {' · '}
                    {lang === 'ur'
                      ? `اعتماد ${Math.round(parsed.confidence * 100)}%`
                      : `Confidence ${Math.round(parsed.confidence * 100)}%`}
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#57534E] hover:bg-[#F2EFE8]"
            aria-label={t.cancelButton}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {parsed.transcript && (
          <div className="rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] px-3.5 py-2.5 text-sm text-[#44403C]">
            <span className="text-xs font-medium text-[#57534E] block mb-0.5">
              {t.transcriptLabel}
            </span>
            “{parsed.transcript}”
          </div>
        )}

        {renderImproveAiBar()}

        <div className="space-y-3">
          <div
            className={
              highlightCustomer
                ? 'rounded-xl border border-[#D97706] bg-[#FFFBEB]/60 p-3 space-y-2'
                : 'space-y-2'
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="block text-xs font-semibold text-[#57534E]">
                {matchResult.status === 'ambiguous'
                  ? `${t.customerLabel} · ${t.whichOneLabel}`
                  : t.customerLabel}
              </span>
              {highlightCustomer && (
                <span className="text-[11px] font-semibold text-[#B45309]">
                  {t.uncertainFieldHint}
                </span>
              )}
            </div>

            {candidatesList.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {candidatesList.map(({ customer }) => {
                  const active = selectedCustomerId === customer.id;
                  return (
                    <button
                      key={customer.id}
                      type="button"
                      onClick={() => setSelectedCustomerId(customer.id)}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-start text-sm transition-colors flex items-center justify-between gap-2 ${
                        active
                          ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0D5C54] font-semibold'
                          : 'border-[#E6E1D6] bg-white text-[#1C1B18] hover:bg-[#FAF8F4]'
                      }`}
                    >
                      <span className="truncate">{customer.name}</span>
                      {customer.urduName && (
                        <span className="text-xs text-[#57534E] shrink-0">
                          {customer.urduName}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => setSelectedCustomerId('__new__')}
              className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-start text-sm flex items-center gap-2 transition-colors ${
                selectedCustomerId === '__new__'
                  ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0D5C54] font-semibold'
                  : 'border-[#E6E1D6] bg-white text-[#57534E] hover:bg-[#FAF8F4]'
              }`}
            >
              <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{addNewCustomerLabel}</span>
            </button>

            {selectedCustomerId === '__new__' && (
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="block">
                  <span className="sr-only">{t.customerNameInput}</span>
                  <input
                    type="text"
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                    placeholder={t.customerNameInput}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] bg-white text-sm text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
                  />
                </label>
                <label className="block">
                  <span className="sr-only">{t.phoneOptional}</span>
                  <input
                    type="tel"
                    value={newCustomerPhone}
                    onChange={(e) => setNewCustomerPhone(e.target.value)}
                    placeholder={t.phoneOptional}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] bg-white text-sm text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
                  />
                </label>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              className={
                highlightIntent
                  ? 'rounded-xl border border-[#D97706] bg-[#FFFBEB]/60 p-2.5'
                  : ''
              }
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="block text-xs font-semibold text-[#57534E]">
                  {t.entryTypeLabel}
                </span>
                {highlightIntent && (
                  <span className="text-[11px] font-semibold text-[#B45309]">
                    {t.uncertainFieldHint}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 p-1 bg-[#F2EFE8] rounded-xl">
                <button
                  type="button"
                  onClick={() => setEntryType('credit')}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    entryType === 'credit'
                      ? 'bg-[#DC2626] text-white shadow-sm'
                      : 'text-[#57534E] hover:text-[#1C1B18]'
                  }`}
                >
                  {t.creditLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setEntryType('payment')}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    entryType === 'payment'
                      ? 'bg-[#15803D] text-white shadow-sm'
                      : 'text-[#57534E] hover:text-[#1C1B18]'
                  }`}
                >
                  {t.paymentLabel}
                </button>
              </div>
            </div>

            <label
              className={`block ${
                highlightAmount
                  ? 'rounded-xl border border-[#D97706] bg-[#FFFBEB]/60 p-2.5'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="block text-xs font-semibold text-[#57534E]">
                  {t.amountDigitsLabel}
                </span>
                {highlightAmount && (
                  <span className="text-[11px] font-semibold text-[#B45309]">
                    {t.uncertainFieldHint}
                  </span>
                )}
              </div>
              <input
                type="number"
                min={1}
                step={1}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="1500"
                className="w-full min-h-[48px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] bg-white font-tabular text-base font-semibold text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
              />
            </label>
          </div>

          {Number.isFinite(parsedAmount) && parsedAmount > 0 && (
            <p className="text-xs text-[#57534E] bg-[#FAF8F4] border border-[#E6E1D6] rounded-xl px-3.5 py-2">
              <span className="font-semibold">{t.amountWordsLabel}: </span>
              <span className={lang === 'ur' ? 'font-urdu-nastaliq' : ''}>
                {lang === 'ur'
                  ? amountToUrduWords(parsedAmount)
                  : amountToEnglishWords(parsedAmount)}
              </span>
            </p>
          )}

          <label className="block">
            <span className="block text-xs font-semibold text-[#57534E] mb-1.5">
              {t.itemsLabel}
            </span>
            <input
              type="text"
              value={items}
              onChange={(e) => setItems(e.target.value)}
              placeholder="Atta, Cheeni, Cash..."
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] bg-white text-sm text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
            />
          </label>
        </div>

        {submitError && (
          <div role="alert" className="text-xs font-medium text-[#B91C1C] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E6E1D6] text-sm font-medium text-[#57534E] hover:bg-[#FAF8F4]"
          >
            {t.cancelButton}
          </button>
          <button
            type="button"
            onClick={handleProceedToConfirm}
            className="flex-1 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D5C54]"
          >
            {lang === 'ur' ? 'تصدیقی کارڈ دیکھیں' : 'Review Confirmation Card'}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={t.confirmEntryTitle}
      className="bg-white border border-[#0F766E]/40 rounded-2xl p-5 space-y-4 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-[#0F766E] shrink-0" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-[#1C1B18]">
            {t.confirmEntryTitle}
          </h2>
          {renderSourceBadge()}
        </div>
        <button
          type="button"
          onClick={() => setClarifying(true)}
          className="min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium text-[#0F766E] hover:bg-[#F0FDFA] whitespace-nowrap shrink-0"
        >
          {t.editOrManual}
        </button>
      </div>

      {renderImproveAiBar()}

      <div className="rounded-2xl bg-[#FAF8F4] border border-[#E6E1D6] p-4 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <span className="text-xs font-medium text-[#57534E] block">{t.customerLabel}</span>
            <p className="font-display text-lg font-bold text-[#1C1B18]">
              {displayCustomerName}
              {!selectedCustomer && (
                <span className="ms-2 text-xs font-medium text-[#0D5C54]">
                  · {t.newCustomerTag}
                </span>
              )}
            </p>
          </div>
          <div className="text-end">
            <span className="text-xs font-medium text-[#57534E] block">{t.entryTypeLabel}</span>
            <span
              className={`font-display text-sm font-bold ${
                entryType === 'credit'
                  ? 'text-[#B91C1C]'
                  : entryType === 'payment'
                    ? 'text-[#15803D]'
                    : 'text-[#B45309]'
              }`}
            >
              {entryType === 'credit'
                ? t.creditLabel
                : entryType === 'payment'
                  ? t.paymentLabel
                  : t.uncertainFieldHint}
            </span>
          </div>
        </div>

        <div className="border-t border-[#E6E1D6] pt-3 space-y-1">
          <span className="text-xs font-medium text-[#57534E] block">{t.amountDigitsLabel}</span>
          <p
            className={`font-tabular text-2xl sm:text-3xl font-bold ${
              entryType === 'credit' ? 'text-[#B91C1C]' : 'text-[#15803D]'
            }`}
          >
            {formatPkr(parsedAmount)}
          </p>
          <p className="text-xs text-[#44403C] pt-0.5">
            <span className="font-semibold">{t.amountWordsLabel}: </span>
            <span className={lang === 'ur' ? 'font-urdu-nastaliq' : ''}>
              {lang === 'ur'
                ? amountToUrduWords(parsedAmount)
                : amountToEnglishWords(parsedAmount)}
            </span>
          </p>
        </div>

        {(items.trim() || parsed.transcript) && (
          <div className="border-t border-[#E6E1D6] pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#44403C]">
            {items.trim() && (
              <div>
                <span className="font-semibold text-[#57534E] block">{t.itemsLabel}</span>
                <span>{items}</span>
              </div>
            )}
            {parsed.transcript && (
              <div>
                <span className="font-semibold text-[#57534E] block">{t.transcriptLabel}</span>
                <span>“{parsed.transcript}”</span>
              </div>
            )}
          </div>
        )}
      </div>

      {!validation.valid && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 text-sm text-[#991B1B] flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{validationErrorMessage}</span>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 text-sm text-[#991B1B] flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="flex flex-col-reverse sm:flex-row gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-[48px] px-4 py-2.5 rounded-xl border border-[#E6E1D6] text-sm font-medium text-[#57534E] hover:bg-[#FAF8F4] disabled:opacity-50"
        >
          {t.cancelButton}
        </button>
        <button
          type="button"
          onClick={handleConfirmSave}
          disabled={saving || !validation.valid}
          className="flex-1 min-h-[50px] px-5 py-3 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D5C54] active:scale-[0.99] transition-all disabled:opacity-50"
        >
          {saving ? t.saving : t.confirmSaveButton}
        </button>
      </div>
    </section>
  );
}
