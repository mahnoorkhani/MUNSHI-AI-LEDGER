import { useState } from 'react';
import { X } from 'lucide-react';
import type { Customer, Language, ParsedEntryResponse } from '../types';
import type { Translations } from '../lib/i18n';

interface ManualEntryModalProps {
  t: Translations;
  lang: Language;
  customers: Customer[];
  preselectedCustomer?: Customer | null;
  initialText?: string;
  onReview: (parsed: ParsedEntryResponse, chosenCustomer: Customer | null) => void;
  onClose: () => void;
}

export function ManualEntryModal({
  t,
  lang,
  customers,
  preselectedCustomer,
  initialText = '',
  onReview,
  onClose,
}: ManualEntryModalProps) {
  const [selectedId, setSelectedId] = useState<string>(
    preselectedCustomer ? preselectedCustomer.id : customers[0]?.id ?? '__new__'
  );
  const [newName, setNewName] = useState('');
  const [type, setType] = useState<'credit' | 'payment'>('credit');
  const [amount, setAmount] = useState('');
  const [items, setItems] = useState(initialText);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const chosen =
      selectedId !== '__new__'
        ? customers.find((c) => c.id === selectedId) ?? null
        : null;
    const customerName = chosen ? chosen.name : newName.trim();
    const numericAmount = Number(amount);

    if (!customerName) {
      setError(lang === 'ur' ? 'گاہک کا نام ضروری ہے۔' : 'Customer name is required.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError(lang === 'ur' ? 'صفر سے بڑی رقم درج کریں۔' : 'Enter a positive PKR amount.');
      return;
    }

    onReview(
      {
        intent: type,
        customer_name: customerName,
        amount_pkr: Math.round(numericAmount),
        items: items.trim(),
        confidence: 1,
        transcript: `${customerName} ${type === 'credit' ? 'udhaar' : 'wapsi'} PKR ${Math.round(numericAmount)}${items.trim() ? ` - ${items.trim()}` : ''}`,
      },
      chosen
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-entry-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-[#E6E1D6] p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3">
          <h2 id="manual-entry-title" className="font-display text-lg font-bold text-[#1C1B18]">
            {t.manualEntryTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#57534E] hover:bg-[#F2EFE8]"
            aria-label={t.cancelButton}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="block text-xs font-semibold text-[#57534E] mb-1.5">
              {t.customerLabel}
            </span>
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full min-h-[48px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] bg-white text-sm text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.urduName ? `(${c.urduName})` : ''}
                </option>
              ))}
              <option value="__new__">+ {t.newCustomerTag}</option>
            </select>
          </label>

          {selectedId === '__new__' && (
            <label className="block">
              <span className="block text-xs font-semibold text-[#57534E] mb-1.5">
                {t.customerNameInput}
              </span>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t.customerNameInput}
                className="w-full min-h-[48px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] bg-white text-sm text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
              />
            </label>
          )}

          <div>
            <span className="block text-xs font-semibold text-[#57534E] mb-1.5">
              {t.entryTypeLabel}
            </span>
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#F2EFE8] rounded-xl">
              <button
                type="button"
                onClick={() => setType('credit')}
                className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                  type === 'credit'
                    ? 'bg-[#DC2626] text-white shadow-sm'
                    : 'text-[#57534E] hover:text-[#1C1B18]'
                }`}
              >
                {t.creditLabel}
              </button>
              <button
                type="button"
                onClick={() => setType('payment')}
                className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                  type === 'payment'
                    ? 'bg-[#15803D] text-white shadow-sm'
                    : 'text-[#57534E] hover:text-[#1C1B18]'
                }`}
              >
                {t.paymentLabel}
              </button>
            </div>
          </div>

          <label className="block">
            <span className="block text-xs font-semibold text-[#57534E] mb-1.5">
              {t.amountDigitsLabel}
            </span>
            <input
              type="number"
              min={1}
              step={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="1500"
              className="w-full min-h-[48px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] bg-white font-tabular text-base font-semibold text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-[#57534E] mb-1.5">
              {t.itemsLabel}
            </span>
            <input
              type="text"
              value={items}
              onChange={(e) => setItems(e.target.value)}
              placeholder="Atta, Cheeni, Cash..."
              className="w-full min-h-[48px] px-3.5 py-2 rounded-xl border border-[#D6D0C4] bg-white text-sm text-[#1C1B18] focus:outline-none focus:border-[#0F766E]"
            />
          </label>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#DC2626]">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-4 py-2.5 rounded-xl border border-[#E6E1D6] text-sm font-medium text-[#57534E] hover:bg-[#FAF8F4]"
            >
              {t.cancelButton}
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D5C54]"
            >
              {lang === 'ur' ? 'تصدیقی کارڈ کھولیں' : 'Review & Confirm'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
