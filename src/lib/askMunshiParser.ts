import type { Customer, LedgerEntry, Language } from '../types';
import { computeLedgerSummary } from './ledger';

export type LedgerQueryType =
  | 'customer_balance'
  | 'top_debtors'
  | 'overdue'
  | 'total_outstanding'
  | 'collections'
  | 'customer_history'
  | 'unknown';

export interface LedgerQueryResult {
  type: LedgerQueryType;
  queryText: string;
  confidence: number;
  customerQueryName?: string;
  answerTitleEn: string;
  answerTitleUr: string;
  answerTextEn: string;
  answerTextUr: string;
  primaryValue?: string;
  sourceEntries: LedgerEntry[];
  rankedList?: Array<{
    name: string;
    amountPkr: number;
    meta?: string;
    customerId?: string;
  }>;
  customerSummaryData?: {
    customer: Customer;
    balancePkr: number;
    lastCreditDate: string | null;
    lastPaymentDate: string | null;
    daysUnpaid: number;
    isOverdue: boolean;
  };
}

const QUESTION_KEYWORDS_EN = [
  'kitna',
  'kitne',
  'kaun',
  'kon',
  'kis',
  'batao',
  'bataen',
  'dikhao',
  'hisaab',
  'baqaya',
  'baaqi',
  'total',
  'zyada',
  'overdue',
  'late',
  'how much',
  'who owes',
  'show',
  'balance',
  'debtors',
  'collections',
  'wasool',
  'week',
];

const QUESTION_KEYWORDS_UR = [
  'کتنا',
  'کتنے',
  'کون',
  'بتاؤ',
  'بتائیں',
  'دکھاؤ',
  'حساب',
  'باقی',
  'بقایا',
  'سب سے زیادہ',
  'کل',
  'وصول',
];

export function isLedgerQuery(text: string): boolean {
  const norm = text.toLowerCase().trim();
  if (!norm) return false;
  if (norm.endsWith('?') || norm.startsWith('kya') || norm.startsWith('kahan')) {
    return true;
  }
  const words = norm.split(/\s+/);
  const hasKeyword = QUESTION_KEYWORDS_EN.some((kw) => norm.includes(kw)) ||
    QUESTION_KEYWORDS_UR.some((kw) => norm.includes(kw));
  return hasKeyword && words.length <= 12;
}

export function parseLedgerQuery(
  text: string,
  customers: Customer[],
  entries: LedgerEntry[],
  lang: Language
): LedgerQueryResult {
  const norm = text.toLowerCase().trim();
  const summary = computeLedgerSummary(customers, entries, 7);

  // 1. Top Debtors
  if (
    norm.includes('top') ||
    norm.includes('zyada') ||
    norm.includes('sab se zyada') ||
    norm.includes('سب سے زیادہ') ||
    norm.includes('debtors')
  ) {
    const top = summary.topDebtors.slice(0, 5);
    const rankedList = top.map((d) => ({
      name: d.customer.name,
      amountPkr: d.balancePkr,
      meta: `${d.customer.phone || 'No phone'} · ${d.daysUnpaid}d unpaid`,
      customerId: d.customer.id,
    }));
    const totalTop = rankedList.reduce((acc, x) => acc + x.amountPkr, 0);
    return {
      type: 'top_debtors',
      queryText: text,
      confidence: 0.95,
      answerTitleEn: 'Top Debtors',
      answerTitleUr: 'سب سے زیادہ ادھاری',
      answerTextEn: `Top ${rankedList.length} debtors owe a total of PKR ${totalTop.toLocaleString()}`,
      answerTextUr: `سرفہرست ${rankedList.length} گاہکوں پر کل ${totalTop.toLocaleString()} روپے بقایا ہیں`,
      primaryValue: `PKR ${totalTop.toLocaleString()}`,
      rankedList,
      sourceEntries: entries.filter((e) => e.type === 'credit'),
    };
  }

  // 2. Overdue
  if (
    norm.includes('overdue') ||
    norm.includes('late') ||
    norm.includes('kaun late') ||
    norm.includes('zayd al-miad') ||
    norm.includes('زائد')
  ) {
    const overdueList = summary.overdueCustomers;
    const rankedList = overdueList.map((d) => ({
      name: d.customer.name,
      amountPkr: d.balancePkr,
      meta: `${d.daysUnpaid} days overdue`,
      customerId: d.customer.id,
    }));
    return {
      type: 'overdue',
      queryText: text,
      confidence: 0.95,
      answerTitleEn: 'Overdue Accounts',
      answerTitleUr: 'زائد المیعاد کھاتے',
      answerTextEn: `${overdueList.length} customers have overdue balances exceeding the threshold.`,
      answerTextUr: `${overdueList.length} گاہکوں کے کھاتے زائد المیعاد ہیں۔`,
      primaryValue: String(overdueList.length),
      rankedList,
      sourceEntries: entries.filter((e) => e.type === 'credit'),
    };
  }

  // 3. Collections (this week / aaj)
  if (
    norm.includes('collections') ||
    norm.includes('wasool') ||
    norm.includes('wasli') ||
    norm.includes('aaj') ||
    norm.includes('week') ||
    norm.includes('collected') ||
    norm.includes('وصول')
  ) {
    const totalCollected = summary.collectedThisWeekPkr;
    const paymentEntries = entries.filter((e) => e.type === 'payment' && !summary.reversedEntryIds.has(e.id));
    return {
      type: 'collections',
      queryText: text,
      confidence: 0.92,
      answerTitleEn: "This Week's Collections",
      answerTitleUr: 'اس ہفتے کی وصولیاں',
      answerTextEn: `Total PKR ${totalCollected.toLocaleString()} collected in recent payments.`,
      answerTextUr: `حالیہ دنوں میں کل ${totalCollected.toLocaleString()} روپے وصول ہوئے ہیں۔`,
      primaryValue: `PKR ${totalCollected.toLocaleString()}`,
      sourceEntries: paymentEntries,
    };
  }

  // 4. Total Outstanding
  if (
    norm.includes('total') ||
    norm.includes('kul') ||
    norm.includes('outstanding') ||
    norm.includes('کل') ||
    norm.includes('sab ka')
  ) {
    const totalOut = summary.totalOutstandingPkr;
    const activeCount = summary.activeDebtorsCount;
    return {
      type: 'total_outstanding',
      queryText: text,
      confidence: 0.96,
      answerTitleEn: 'Total Outstanding Balance',
      answerTitleUr: 'کل بقایا رقم',
      answerTextEn: `Total outstanding across ${activeCount} active customer accounts is PKR ${totalOut.toLocaleString()}.`,
      answerTextUr: `${activeCount} فعال گاہکوں پر کل بقایا رقم ${totalOut.toLocaleString()} روپے ہے۔`,
      primaryValue: `PKR ${totalOut.toLocaleString()}`,
      sourceEntries: entries.filter((e) => !summary.reversedEntryIds.has(e.id)),
    };
  }

  // 5. Customer Specific Balance or History ("Ahmed ka hisaab" or "Ahmed owes")
  const matchedCustomer = customers.find((c) => {
    const nameLower = c.name.toLowerCase();
    const urduName = c.urduName.toLowerCase();
    const matchesAlias = c.aliases.some((a) => norm.includes(a.toLowerCase()));
    return norm.includes(nameLower) || (urduName && norm.includes(urduName)) || matchesAlias;
  });

  if (matchedCustomer) {
    const cSum = summary.customerSummaries.find((s) => s.customer.id === matchedCustomer.id);
    const balance = cSum ? cSum.balancePkr : 0;
    const custEntries = entries.filter((e) => e.customerId === matchedCustomer.id && !summary.reversedEntryIds.has(e.id));
    const lastCredit = custEntries.find((e) => e.type === 'credit');
    const lastPayment = custEntries.find((e) => e.type === 'payment');

    const isHistory = norm.includes('hisaab') || norm.includes('dikhao') || norm.includes('history');

    return {
      type: isHistory ? 'customer_history' : 'customer_balance',
      queryText: text,
      confidence: 0.94,
      customerQueryName: matchedCustomer.name,
      answerTitleEn: `${matchedCustomer.name} Balance`,
      answerTitleUr: `${matchedCustomer.name} کا کھاتہ`,
      answerTextEn: `${matchedCustomer.name} currently owes PKR ${balance.toLocaleString()}.${
        lastCredit ? ` Last credit on ${new Date(lastCredit.entryDateMs).toLocaleDateString()}.` : ''
      }`,
      answerTextUr: `${matchedCustomer.name} کے ذمے کل ${balance.toLocaleString()} روپے بقایا ہیں۔`,
      primaryValue: `PKR ${balance.toLocaleString()}`,
      sourceEntries: custEntries,
      customerSummaryData: cSum
        ? {
            customer: cSum.customer,
            balancePkr: cSum.balancePkr,
            lastCreditDate: lastCredit ? new Date(lastCredit.entryDateMs).toLocaleDateString() : null,
            lastPaymentDate: lastPayment ? new Date(lastPayment.entryDateMs).toLocaleDateString() : null,
            daysUnpaid: cSum.daysUnpaid,
            isOverdue: cSum.isOverdue,
          }
        : undefined,
    };
  }

  // Unknown query fallback
  return {
    type: 'unknown',
    queryText: text,
    confidence: 0.3,
    answerTitleEn: 'Question Not Recognized',
    answerTitleUr: 'سوال سمجھ نہیں آیا',
    answerTextEn: 'I can answer about balances, top debtors, overdue customers, totals and collections.',
    answerTextUr: 'میں بقایا جات، سرفہرست ادھاریوں، زائد المیعاد گاہکوں اور کل وصولیوں کے بارے میں بتا سکتا ہوں۔',
    sourceEntries: [],
  };
}
