import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Mic,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { CustomerSummary, Language } from '../types';
import type { Translations } from '../lib/i18n';
import { formatPkr } from '../lib/numberToWords';
import { CustomerListSkeleton } from './Skeletons';

interface CustomersScreenProps {
  t: Translations;
  lang: Language;
  summaries: CustomerSummary[];
  dataLoading?: boolean;
  onSelectCustomer: (customerId: string) => void;
  onAddCustomer: (input: {
    name: string;
    urduName: string;
    phone: string;
    aliases: string[];
  }) => Promise<void>;
  onLoadDemo: () => Promise<void>;
  onClearDemo: () => Promise<void>;
  onGoHome?: () => void;
  onModalVisibilityChange?: (open: boolean) => void;
  hasDemoData: boolean;
  loadingDemo: boolean;
  clearingDemo: boolean;
}

type FilterMode = 'all' | 'overdue' | 'settled';

export function CustomersScreen({
  t,
  lang,
  summaries,
  dataLoading = false,
  onSelectCustomer,
  onAddCustomer,
  onLoadDemo,
  onClearDemo,
  onGoHome,
  onModalVisibilityChange,
  hasDemoData,
  loadingDemo,
  clearingDemo,
}: CustomersScreenProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    onModalVisibilityChange?.(showAddModal);
  }, [showAddModal, onModalVisibilityChange]);

  const [name, setName] = useState('');
  const [urduName, setUrduName] = useState('');
  const [phone, setPhone] = useState('');
  const [aliasesText, setAliasesText] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summaries.filter((item) => {
      if (filter === 'overdue' && !item.isOverdue) return false;
      if (filter === 'settled' && item.balancePkr > 0) return false;
      if (!q) return true;
      const hay = [
        item.customer.name,
        item.customer.urduName,
        item.customer.phone,
        ...item.customer.aliases,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [summaries, search, filter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError(lang === 'ur' ? 'گاہک کا نام ضروری ہے۔' : 'Customer name is required.');
      return;
    }
    setSaving(true);
    try {
      const aliases = aliasesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);
      await onAddCustomer({
        name: name.trim(),
        urduName: urduName.trim(),
        phone: phone.trim(),
        aliases,
      });
      setName('');
      setUrduName('');
      setPhone('');
      setAliasesText('');
      setShowAddModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const Chevron = lang === 'ur' ? ChevronLeft : ChevronRight;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1
          className={`font-display text-2xl font-bold text-[#1C1B18] ${
            lang === 'ur' ? 'font-urdu-nastaliq' : ''
          }`}
        >
          {t.customersTitle}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onLoadDemo()}
            disabled={loadingDemo || clearingDemo}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6E1D6] bg-white text-xs font-semibold text-[#44403C] hover:bg-[#F2EFE8] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Database className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
            <span>{loadingDemo ? t.loadingDemo : t.loadDemoData}</span>
          </button>
          {hasDemoData && (
            <button
              type="button"
              onClick={() => void onClearDemo()}
              disabled={clearingDemo || loadingDemo}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DC2626]/30 bg-white text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>{clearingDemo ? t.clearingDemo : t.clearDemoData}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D5C54] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{t.addCustomer}</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Row */}
      <div className="flex flex-col sm:flex-row gap-3">
        <label className="relative flex-1 block">
          <span className="sr-only">{t.searchCustomersPlaceholder}</span>
          <Search
            className="w-4 h-4 text-[#57534E] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchCustomersPlaceholder}
            className="w-full min-h-[46px] ps-10 pe-4 py-2 rounded-xl border border-[#E6E1D6] bg-white text-sm text-[#1C1B18] placeholder:text-[#57534E] focus:outline-none focus:border-[#0F766E]"
          />
        </label>

        <div className="flex items-center gap-1 p-1 bg-[#F2EFE8] rounded-xl self-start sm:self-auto max-w-full overflow-x-auto">
          {(['all', 'overdue', 'settled'] as FilterMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilter(mode)}
              className={`min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filter === mode
                  ? 'bg-white text-[#1C1B18] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1B18]'
              }`}
            >
              {mode === 'all'
                ? t.filterAll
                : mode === 'overdue'
                  ? t.filterOverdue
                  : t.filterSettled}
            </button>
          ))}
        </div>
      </div>

      {/* Customer List */}
      {dataLoading ? (
        <CustomerListSkeleton />
      ) : summaries.length === 0 ? (
        <div className="bg-white border border-[#E6E1D6] rounded-3xl p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F0FDFA] text-[#0F766E] mx-auto flex items-center justify-center">
            <UserPlus className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <h2 className="font-display text-base font-bold text-[#1C1B18]">
              {t.noCustomersTitle}
            </h2>
            <p className="text-xs text-[#57534E]">{t.noCustomersHint}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {onGoHome && (
              <button
                type="button"
                onClick={onGoHome}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E6E1D6] bg-white text-xs sm:text-sm font-semibold text-[#1C1B18] hover:bg-[#FAF8F4] inline-flex items-center gap-2"
              >
                <Mic className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                <span>{t.goToHomeButton}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void onLoadDemo()}
              disabled={loadingDemo}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0F766E] text-white text-xs sm:text-sm font-semibold hover:bg-[#0D5C54] inline-flex items-center gap-2 disabled:opacity-60"
            >
              <Database className="w-4 h-4" aria-hidden="true" />
              <span>{loadingDemo ? t.loadingDemo : t.loadDemoData}</span>
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#E6E1D6] rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm text-[#57534E]">
            {lang === 'ur' ? 'کوئی گاہک نہیں ملا۔' : 'No matching customers found.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFilter('all');
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] text-xs font-semibold text-[#1C1B18] hover:bg-[#F2EFE8]"
          >
            {t.clearFiltersButton}
          </button>
        </div>
      ) : (
        <div className="bg-white border border-[#E6E1D6] rounded-3xl overflow-hidden">
          <ul className="divide-y divide-[#E6E1D6]">
            {filtered.map((item) => {
              const { customer, balancePkr, isOverdue, daysUnpaid, entryCount } = item;
              const isPaid = balancePkr === 0;
              return (
                <li key={customer.id}>
                  <button
                    type="button"
                    onClick={() => onSelectCustomer(customer.id)}
                    className={`w-full min-h-[72px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-start transition-colors ${
                      isOverdue
                        ? 'bg-[#FEF2F2]/75 hover:bg-[#FEE2E2]/65'
                        : isPaid
                          ? 'bg-[#F0FDF4]/60 hover:bg-[#DCFCE7]/50'
                          : 'hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span
                          className={`font-display text-sm sm:text-base font-bold truncate ${
                            isOverdue
                              ? 'text-[#991B1B]'
                              : isPaid
                                ? 'text-[#166534]'
                                : 'text-[#1C1B18]'
                          }`}
                        >
                          {customer.name}
                        </span>
                        {customer.urduName && (
                          <span className="text-xs text-[#57534E] font-medium font-urdu-nastaliq">
                            {customer.urduName}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#57534E]">
                        {isOverdue ? (
                          <span className="font-semibold text-[#B91C1C] inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              {t.overdueLabel} · {daysUnpaid}
                              {t.daysUnpaidSuffix}
                            </span>
                          </span>
                        ) : balancePkr > 0 ? (
                          <span className="tabular-nums">
                            {daysUnpaid}
                            {t.daysUnpaidSuffix}
                          </span>
                        ) : (
                          <span className="text-[#15803D] font-semibold inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{t.paidUpLabel}</span>
                          </span>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {entryCount} {lang === 'ur' ? 'اندراجات' : 'entries'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-end">
                        <span
                          className={`font-tabular text-sm sm:text-base font-bold ${
                            isOverdue
                              ? 'text-[#B91C1C]'
                              : balancePkr > 0
                                ? 'text-[#1C1B18]'
                                : 'text-[#15803D]'
                          }`}
                        >
                          {formatPkr(balancePkr)}
                        </span>
                      </div>
                      <Chevron className="w-4 h-4 text-[#57534E]" aria-hidden="true" />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Add Customer Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-customer-heading"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-[#E6E1D6] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 id="add-customer-heading" className="font-display text-lg font-bold text-[#1C1B18]">
                {t.addCustomer}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#57534E] hover:bg-[#F2EFE8]"
                aria-label={t.cancelButton}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3.5">
              <label className="block">
                <span className="block text-xs font-semibold text-[#57534E] mb-1">
                  {t.customerNameInput}
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] text-sm text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-semibold text-[#57534E] mb-1">
                  {t.customerUrduInput}
                </span>
                <input
                  type="text"
                  value={urduName}
                  onChange={(e) => setUrduName(e.target.value)}
                  dir="rtl"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] text-sm text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-semibold text-[#57534E] mb-1">
                  {t.customerPhoneInput}
                </span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+923001234567"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] text-sm text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-semibold text-[#57534E] mb-1">
                  {t.customerAliasesInput}
                </span>
                <input
                  type="text"
                  value={aliasesText}
                  onChange={(e) => setAliasesText(e.target.value)}
                  placeholder="Tariq bhai, Chacha"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] text-sm text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
                />
              </label>

              {formError && (
                <p role="alert" className="text-xs font-medium text-[#DC2626]">
                  {formError}
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="min-h-[46px] px-4 py-2 rounded-xl border border-[#E6E1D6] text-sm font-medium text-[#57534E]"
                >
                  {t.cancelButton}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-h-[46px] px-5 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D5C54] disabled:opacity-60"
                >
                  {saving ? t.saving : t.saveCustomer}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
