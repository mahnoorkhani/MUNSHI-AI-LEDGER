import { useState } from 'react';
import { CheckCircle2, ClipboardCheck, RefreshCw, XCircle } from 'lucide-react';
import type { Language } from '../types';
import type { Translations } from '../lib/i18n';
import {
  EVALUATION_SAMPLE_CUSTOMERS,
  type EvaluationSuiteReport,
  runEvaluationSuite,
} from '../lib/evaluationData';
import { formatPkr } from '../lib/numberToWords';

interface EvaluationScreenProps {
  t: Translations;
  lang: Language;
}

export function EvaluationScreen({ t, lang }: EvaluationScreenProps) {
  const [report, setReport] = useState<EvaluationSuiteReport>(() =>
    runEvaluationSuite(EVALUATION_SAMPLE_CUSTOMERS)
  );
  const [lastRunAtMs, setLastRunAtMs] = useState<number>(() => Date.now());

  const handleRerun = () => {
    setReport(runEvaluationSuite(EVALUATION_SAMPLE_CUSTOMERS));
    setLastRunAtMs(Date.now());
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
            {t.evaluationTitle}
          </h1>
          <p className="text-sm text-[#57534E] mt-1">{t.evaluationSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={handleRerun}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs sm:text-sm font-semibold hover:bg-[#0D5C54] inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          <span>{t.rerunEvaluation}</span>
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white border border-[#E6E1D6] rounded-2xl p-4 sm:p-5">
          <span className="text-xs font-medium text-[#57534E] block">
            {t.evalPassedLabel}
          </span>
          <p className="font-tabular text-2xl font-bold text-[#15803D] mt-1">
            {report.passedCount} / {report.totalCount}
          </p>
        </div>

        <div className="bg-[#F0FDF4]/70 border border-[#15803D]/30 rounded-2xl p-4 sm:p-5">
          <span className="text-xs font-medium text-[#57534E] block">
            {t.evalPassRateLabel}
          </span>
          <p className="font-tabular text-2xl font-bold text-[#0D5C54] mt-1">
            {report.passRatePercent}%
          </p>
        </div>

        <div className="bg-white border border-[#E6E1D6] rounded-2xl p-4 sm:p-5">
          <span className="text-xs font-medium text-[#57534E] flex items-center gap-1.5">
            <ClipboardCheck className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
            <span>{t.freeQuickParserBadge}</span>
          </span>
          <p className="text-sm font-semibold text-[#1C1B18] mt-1.5 tabular-nums">
            {new Date(lastRunAtMs).toLocaleTimeString(lang === 'ur' ? 'ur-PK' : 'en-PK', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}
          </p>
        </div>
      </div>

      {/* 20 Test Phrases Results Table (Responsive Cards on Mobile + Table on Desktop) */}
      <section
        aria-label={t.evaluationTitle}
        className="bg-white border border-[#E6E1D6] rounded-3xl overflow-hidden"
      >
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-start border-collapse">
            <thead>
              <tr className="border-b border-[#E6E1D6] bg-[#FAF8F4] text-xs font-semibold text-[#57534E]">
                <th className="py-3 px-4 text-start w-12">#</th>
                <th className="py-3 px-4 text-start">{t.evalPhraseLabel}</th>
                <th className="py-3 px-4 text-start">{t.evalExpectedLabel}</th>
                <th className="py-3 px-4 text-start">{t.evalActualLabel}</th>
                <th className="py-3 px-4 text-end w-28">{t.evalStatusLabel}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E1D6] text-xs">
              {report.rows.map((row) => (
                <tr key={row.testCase.id} className="hover:bg-[#FAF8F4]/70">
                  <td className="py-3 px-4 font-tabular font-bold text-[#57534E]">
                    {row.testCase.id}
                  </td>
                  <td className="py-3 px-4 space-y-0.5">
                    <p dir="auto" className="text-sm font-medium text-[#1C1B18]">
                      {row.testCase.phrase}
                    </p>
                    <p className="text-[11px] text-[#57534E]">{row.testCase.category}</p>
                  </td>
                  <td className="py-3 px-4 font-tabular text-[#44403C] space-y-0.5">
                    <p>
                      <span className="font-semibold">{row.testCase.expected.customer_name || '—'}</span>
                      {' · '}
                      <span>{row.testCase.expected.intent}</span>
                    </p>
                    <p>{formatPkr(row.testCase.expected.amount_pkr)}</p>
                  </td>
                  <td className="py-3 px-4 font-tabular text-[#1C1B18] space-y-0.5">
                    <p>
                      <span className="font-semibold">{row.actual.customer_name || '—'}</span>
                      {' · '}
                      <span>{row.actual.intent}</span>
                      {' · '}
                      <span className="text-[#57534E]">
                        {Math.round(row.actual.confidence * 100)}%
                      </span>
                    </p>
                    <p>{formatPkr(row.actual.amount_pkr)}</p>
                    {!row.passed && row.failureReasons.length > 0 && (
                      <p className="text-[11px] text-[#B91C1C]">
                        {row.failureReasons.join('; ')}
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-4 text-end">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-[11px] ${
                        row.passed
                          ? 'bg-[#F0FDF4] text-[#15803D] border border-[#15803D]/25'
                          : 'bg-[#FEF2F2] text-[#B91C1C] border border-[#DC2626]/25'
                      }`}
                    >
                      {row.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{row.passed ? t.evalPassBadge : t.evalFailBadge}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Card Stack */}
        <ul className="md:hidden divide-y divide-[#E6E1D6]">
          {report.rows.map((row) => (
            <li key={row.testCase.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <span className="text-[11px] font-tabular font-semibold text-[#57534E]">
                    #{row.testCase.id} · {row.testCase.category}
                  </span>
                  <p dir="auto" className="text-sm font-semibold text-[#1C1B18]">
                    {row.testCase.phrase}
                  </p>
                </div>
                <span
                  className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-bold text-[11px] ${
                    row.passed
                      ? 'bg-[#F0FDF4] text-[#15803D] border border-[#15803D]/25'
                      : 'bg-[#FEF2F2] text-[#B91C1C] border border-[#DC2626]/25'
                  }`}
                >
                  {row.passed ? t.evalPassBadge : t.evalFailBadge}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-[#FAF8F4] rounded-xl p-2.5">
                <div>
                  <span className="text-[11px] font-semibold text-[#57534E] block">
                    {t.evalExpectedLabel}
                  </span>
                  <span className="font-tabular text-[#1C1B18]">
                    {row.testCase.expected.customer_name || '—'} · {row.testCase.expected.intent} ·{' '}
                    {formatPkr(row.testCase.expected.amount_pkr)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-[#57534E] block">
                    {t.evalActualLabel}
                  </span>
                  <span className="font-tabular text-[#1C1B18]">
                    {row.actual.customer_name || '—'} · {row.actual.intent} ·{' '}
                    {formatPkr(row.actual.amount_pkr)}
                  </span>
                </div>
              </div>

              {!row.passed && row.failureReasons.length > 0 && (
                <p className="text-xs text-[#B91C1C]">{row.failureReasons.join('; ')}</p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
