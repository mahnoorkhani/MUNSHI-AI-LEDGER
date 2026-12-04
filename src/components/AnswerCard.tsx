import { useState } from 'react';
import { Volume2, VolumeX, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import type { LedgerQueryResult } from '../lib/askMunshiParser';
import type { Language, LedgerEntry } from '../types';
import type { Translations } from '../lib/i18n';

interface AnswerCardProps {
  result: LedgerQueryResult;
  lang: Language;
  t: Translations;
  onSelectCustomer?: (customerId: string) => void;
  onSelectExample?: (example: string) => void;
}

export function AnswerCard({
  result,
  lang,
  t,
  onSelectCustomer,
  onSelectExample,
}: AnswerCardProps) {
  const [speaking, setSpeaking] = useState(false);
  const [showEntries, setShowEntries] = useState(false);

  const title = lang === 'ur' ? result.answerTitleUr : result.answerTitleEn;
  const text = lang === 'ur' ? result.answerTextUr : result.answerTextEn;

  const hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const handleSpeak = () => {
    if (!hasSpeech) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'ur' ? 'ur-PK' : 'en-US';
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const exampleQuestions =
    lang === 'ur'
      ? [
          'طارق بھائی کا کتنا بقایا ہے؟',
          'سب سے زیادہ ادھار کس کا ہے؟',
          'کل ادھار کتنا ہے؟',
          'کون لیٹ ہے؟',
        ]
      : [
          'How much does Tariq owe?',
          'Who are the top debtors?',
          'What is the total outstanding?',
          'Who is overdue?',
        ];

  return (
    <div className="bg-white dark:bg-[#0E201E] border border-[#0B4A45]/30 rounded-3xl p-6 shadow-sm space-y-4 animate-in fade-in duration-200">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#0B4A45] dark:text-[#6FD8C0]">
            Ask Munshi Answer
          </span>
          <h2 className="font-display text-xl font-bold text-[#1C1B18] dark:text-[#F7F3E8]">
            {title}
          </h2>
        </div>

        {hasSpeech && (
          <button
            type="button"
            onClick={handleSpeak}
            className="min-h-[40px] px-3 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] dark:bg-[#142927] text-xs font-semibold text-[#0B4A45] dark:text-[#6FD8C0] flex items-center gap-1.5 hover:bg-[#F2EFE8] transition-colors"
            aria-label={speaking ? 'Stop reading' : 'Read aloud'}
          >
            {speaking ? (
              <>
                <VolumeX className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4" aria-hidden="true" />
                <span>Read aloud</span>
              </>
            )}
          </button>
        )}
      </div>

      {result.primaryValue && (
        <div className="text-3xl sm:text-4xl font-tabular font-bold text-[#0B4A45] dark:text-[#6FD8C0]">
          {result.primaryValue}
        </div>
      )}

      <p className="text-sm sm:text-base text-[#44403C] dark:text-[#D2DCD9] leading-relaxed">
        {text}
      </p>

      {/* Ranked list for top debtors / overdue */}
      {result.rankedList && result.rankedList.length > 0 && (
        <div className="divide-y divide-[#E6E1D6] dark:divide-[#1E3835] border border-[#E6E1D6] dark:border-[#1E3835] rounded-2xl overflow-hidden bg-[#FAF8F4] dark:bg-[#0A1817]">
          {result.rankedList.map((item, idx) => (
            <div
              key={item.customerId || idx}
              className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white dark:hover:bg-[#142927] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-6 h-6 rounded-full bg-[#0B4A45]/10 text-[#0B4A45] dark:text-[#6FD8C0] text-xs font-tabular font-bold flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <span className="font-semibold text-sm text-[#1C1B18] dark:text-[#F7F3E8] block truncate">
                    {item.name}
                  </span>
                  {item.meta && (
                    <span className="text-[11px] text-[#57534E] block truncate">{item.meta}</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="font-tabular font-bold text-sm text-[#0B4A45] dark:text-[#6FD8C0]">
                  PKR {item.amountPkr.toLocaleString()}
                </span>
                {onSelectCustomer && item.customerId && (
                  <button
                    type="button"
                    onClick={() => onSelectCustomer(item.customerId!)}
                    className="min-h-[32px] px-2.5 rounded-lg border border-[#0B4A45]/30 text-xs font-semibold text-[#0B4A45] dark:text-[#6FD8C0] hover:bg-[#0B4A45] hover:text-white transition-colors"
                  >
                    View
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Unknown query suggestions */}
      {result.type === 'unknown' && onSelectExample && (
        <div className="space-y-2 pt-2">
          <p className="text-xs font-semibold text-[#57534E]">Try asking:</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {exampleQuestions.map((ex, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onSelectExample(ex)}
                className="text-start min-h-[38px] px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#1E3835] bg-[#FAF8F4] dark:bg-[#142927] text-xs font-medium text-[#1C1B18] dark:text-[#F7F3E8] hover:border-[#0B4A45] transition-colors truncate"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Footer metadata */}
      <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E1D6] dark:border-[#1E3835] text-xs text-[#57534E]">
        <span>Based on {result.sourceEntries.length} confirmed entries</span>
        {result.sourceEntries.length > 0 && (
          <button
            type="button"
            onClick={() => setShowEntries(!showEntries)}
            className="inline-flex items-center gap-1 font-semibold text-[#0B4A45] dark:text-[#6FD8C0] hover:underline"
          >
            <span>{showEntries ? 'Hide source entries' : 'Show source entries'}</span>
            {showEntries ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>

      {showEntries && result.sourceEntries.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-[#E6E1D6] dark:border-[#1E3835]">
          {result.sourceEntries.slice(0, 5).map((entry) => (
            <div
              key={entry.id}
              className="p-3 rounded-xl bg-[#FAF8F4] dark:bg-[#0A1817] border border-[#E6E1D6] dark:border-[#1E3835] text-xs flex items-center justify-between gap-3"
            >
              <div>
                <span className="font-semibold text-[#1C1B18] dark:text-[#F7F3E8]">
                  {entry.customerName}
                </span>
                <span className="text-[#57534E] ms-2">({entry.type})</span>
                {entry.items && <p className="text-[#57534E] mt-0.5">{entry.items}</p>}
              </div>
              <span className="font-tabular font-bold text-[#0B4A45] dark:text-[#6FD8C0]">
                PKR {entry.amountPkr.toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
