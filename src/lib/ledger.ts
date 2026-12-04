import type {
  AuditLog,
  Customer,
  CustomerMatchCandidate,
  CustomerMatchResult,
  CustomerSummary,
  DailyCheckSummary,
  DashboardMetrics,
  LedgerEntry,
  ParsedIntent,
  ReminderTone,
} from '../types';
import { formatPkr } from './numberToWords';

const HONORIFIC_STOPWORDS = new Set([
  'bhai',
  'sahib',
  'sahab',
  'ji',
  'uncle',
  'aunty',
  'chacha',
  'baji',
  'api',
  'haji',
  'ustad',
  'sb',
  'بھائی',
  'باجی',
  'صاحب',
  'حاجی',
  'جی',
  'استاد',
  'چچا',
  'آنٹی',
]);

export function normalizeName(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  const tokens = cleaned.split(' ').filter((t) => t && !HONORIFIC_STOPWORDS.has(t));
  return (tokens.length > 0 ? tokens : cleaned.split(' ')).join(' ');
}

function phoneticKey(raw: string): string {
  return normalizeName(raw)
    .replace(/aa/g, 'a')
    .replace(/ee|ii/g, 'i')
    .replace(/oo|uu/g, 'u')
    .replace(/ph/g, 'f')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/q/g, 'k')
    .replace(/z/g, 'j')
    .replace(/(.)\1+/g, '$1');
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[b.length];
}

export function stringSimilarity(a: string, b: string): number {
  const left = normalizeName(a);
  const right = normalizeName(b);
  if (!left || !right) return 0;
  if (left === right) return 1;

  const maxLen = Math.max(left.length, right.length);
  const rawSim = 1 - levenshteinDistance(left, right) / maxLen;

  const leftP = phoneticKey(a);
  const rightP = phoneticKey(b);
  const phonSim =
    leftP && rightP
      ? 1 - levenshteinDistance(leftP, rightP) / Math.max(leftP.length, rightP.length)
      : 0;

  return Math.max(rawSim, phonSim * 0.96);
}

/**
 * Resolves a spoken or typed customer name against existing customers in code.
 * Never guesses blindly when matches are weak or multiple candidates tie closely.
 */
export function resolveCustomerMatch(
  queryName: string,
  customers: Customer[]
): CustomerMatchResult {
  const cleanQuery = queryName.trim();
  const normQuery = normalizeName(cleanQuery);
  if (!cleanQuery || !normQuery) {
    return { status: 'ambiguous', bestMatch: null, candidates: [] };
  }

  const scored: CustomerMatchCandidate[] = [];

  for (const customer of customers) {
    const names = [customer.name, customer.urduName, ...customer.aliases].filter(Boolean);
    let bestScore = 0;
    let matchedOn: CustomerMatchCandidate['matchedOn'] = 'fuzzy';

    for (let idx = 0; idx < names.length; idx++) {
      const target = names[idx];
      const normTarget = normalizeName(target);
      const exactRaw = cleanQuery.toLowerCase() === target.trim().toLowerCase();

      if (exactRaw || (normTarget && normTarget === normQuery)) {
        bestScore = 1;
        matchedOn = idx === 0 ? 'exact' : 'alias';
        break;
      }

      // First-token exact match (e.g. "Tariq" vs "Tariq General Store")
      const targetTokens = normTarget.split(' ').filter(Boolean);
      const queryTokens = normQuery.split(' ').filter(Boolean);
      if (
        queryTokens.length === 1 &&
        targetTokens.length > 1 &&
        targetTokens[0] === queryTokens[0]
      ) {
        const prefixScore = 0.87;
        if (prefixScore > bestScore) {
          bestScore = prefixScore;
          matchedOn = 'prefix';
        }
      } else if (normTarget.includes(normQuery) || normQuery.includes(normTarget)) {
        const subScore = Math.min(0.88, Math.min(normQuery.length, normTarget.length) / Math.max(normQuery.length, normTarget.length) + 0.25);
        if (subScore > bestScore) {
          bestScore = subScore;
          matchedOn = 'prefix';
        }
      }

      const sim = stringSimilarity(cleanQuery, target);
      if (sim > bestScore) {
        bestScore = sim;
        matchedOn = idx === 0 ? 'fuzzy' : 'alias';
      }
    }

    if (bestScore >= 0.48) {
      scored.push({ customer, score: Number(bestScore.toFixed(3)), matchedOn });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const second = scored[1];

  if (!top) {
    return { status: 'new_customer', bestMatch: null, candidates: [] };
  }

  // Exact full-name or exact alias match wins unless another customer also has >= 0.95
  if (top.score >= 0.96 && (!second || second.score < 0.92)) {
    return { status: 'matched', bestMatch: top.customer, candidates: scored.slice(0, 4) };
  }

  // Ambiguous if two candidates are close (e.g. two "Tariq"s or two "Aslam"s)
  if (second && top.score - second.score < 0.12 && second.score >= 0.65) {
    return { status: 'ambiguous', bestMatch: null, candidates: scored.slice(0, 4) };
  }

  // High-confidence single prefix/fuzzy match
  if (top.score >= 0.85) {
    return { status: 'matched', bestMatch: top.customer, candidates: scored.slice(0, 4) };
  }

  // Moderate match: ask shopkeeper to clarify (either pick candidate or create new)
  return { status: 'ambiguous', bestMatch: null, candidates: scored.slice(0, 4) };
}

export interface EntryValidationResult {
  valid: boolean;
  errorCode?:
    | 'INVALID_INTENT'
    | 'INVALID_AMOUNT'
    | 'AMOUNT_TOO_LARGE'
    | 'MISSING_CUSTOMER'
    | 'DUPLICATE_WITHIN_2_MIN';
  message?: string;
}

export const DUPLICATE_WINDOW_MS = 2 * 60 * 1000;

export function validateLedgerEntryInput(
  input: {
    intent: ParsedIntent;
    customerId: string | null;
    customerName: string;
    amountPkr: number;
  },
  existingEntries: LedgerEntry[],
  nowMs: number = Date.now()
): EntryValidationResult {
  if (input.intent !== 'credit' && input.intent !== 'payment') {
    return {
      valid: false,
      errorCode: 'INVALID_INTENT',
      message: 'Please choose whether this is Udhaar (Credit) or Wapsi (Payment).',
    };
  }

  if (!input.customerName.trim()) {
    return {
      valid: false,
      errorCode: 'MISSING_CUSTOMER',
      message: 'Customer name is required.',
    };
  }

  if (!Number.isFinite(input.amountPkr) || input.amountPkr <= 0) {
    return {
      valid: false,
      errorCode: 'INVALID_AMOUNT',
      message: 'Amount must be greater than PKR 0.',
    };
  }

  if (input.amountPkr > 100_000_000) {
    return {
      valid: false,
      errorCode: 'AMOUNT_TOO_LARGE',
      message: 'Amount exceeds the single-entry maximum (PKR 100,000,000).',
    };
  }

  const normalizedIncomingName = normalizeName(input.customerName);
  const roundedAmount = Math.round(input.amountPkr);

  const duplicate = existingEntries.find((entry) => {
    if (entry.type === 'reversal') return false;
    const withinWindow = Math.abs(nowMs - entry.createdAtMs) <= DUPLICATE_WINDOW_MS;
    if (!withinWindow) return false;

    const sameCustomer = input.customerId
      ? entry.customerId === input.customerId
      : normalizeName(entry.customerName) === normalizedIncomingName;

    return sameCustomer && Math.round(entry.amountPkr) === roundedAmount;
  });

  if (duplicate) {
    return {
      valid: false,
      errorCode: 'DUPLICATE_WITHIN_2_MIN',
      message: `Duplicate blocked: an entry of PKR ${roundedAmount.toLocaleString('en-PK')} for ${duplicate.customerName} was already logged within the last 2 minutes.`,
    };
  }

  return { valid: true };
}

export function shouldAskClarification(
  parsed: { intent: ParsedIntent; confidence: number; amount_pkr: number; customer_name: string },
  matchResult: CustomerMatchResult
): boolean {
  if (parsed.intent === 'unknown') return true;
  if (parsed.confidence < 0.8) return true;
  if (!Number.isFinite(parsed.amount_pkr) || parsed.amount_pkr <= 0) return true;
  if (!parsed.customer_name.trim()) return true;
  if (matchResult.status === 'ambiguous') return true;
  return false;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function isSameLocalDay(aMs: number, bMs: number): boolean {
  const a = new Date(aMs);
  const b = new Date(bMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Deterministically computes all balances, FIFO unpaid aging, overdue flags,
 * today's summary, and top 5 debtors from append-only ledger entries.
 */
export function computeLedgerSummary(
  customers: Customer[],
  entries: LedgerEntry[],
  overdueDaysThreshold: number = 7,
  nowMs: number = Date.now()
): DashboardMetrics {
  const reversedEntryIds = new Set<string>();
  for (const e of entries) {
    if (e.type === 'reversal' && e.reversesEntryId) {
      reversedEntryIds.add(e.reversesEntryId);
    }
  }

  const entriesByCustomer = new Map<string, LedgerEntry[]>();
  for (const entry of entries) {
    const list = entriesByCustomer.get(entry.customerId) ?? [];
    list.push(entry);
    entriesByCustomer.set(entry.customerId, list);
  }

  const customerSummaries: CustomerSummary[] = customers.map((customer) => {
    const custEntries = (entriesByCustomer.get(customer.id) ?? [])
      .slice()
      .sort((a, b) => a.entryDateMs - b.entryDateMs);

    let totalCreditPkr = 0;
    let totalPaymentPkr = 0;
    let lastEntryMs: number | null = null;
    let onTimePaymentsCount = 0;

    // Build chronological active credit slices for FIFO aging & on-time payment tracking
    const creditSlices: Array<{ remaining: number; dateMs: number }> = [];
    const activeAgingSlices: Array<{ remaining: number; dateMs: number }> = [];
    let paymentPool = 0;
    const thresholdMs = Math.max(1, overdueDaysThreshold) * MS_PER_DAY;

    for (const entry of custEntries) {
      if (lastEntryMs === null || entry.entryDateMs > lastEntryMs) {
        lastEntryMs = entry.entryDateMs;
      }

      if (entry.type === 'credit') {
        totalCreditPkr += entry.amountPkr;
        // Skip reversed credit in FIFO pool if reversed later
        if (!reversedEntryIds.has(entry.id)) {
          creditSlices.push({ remaining: entry.amountPkr, dateMs: entry.entryDateMs });
          activeAgingSlices.push({ remaining: entry.amountPkr, dateMs: entry.entryDateMs });
        }
      } else if (entry.type === 'payment') {
        totalPaymentPkr += entry.amountPkr;
        if (!reversedEntryIds.has(entry.id)) {
          paymentPool += entry.amountPkr;

          // Determine if this payment settled/paid against non-overdue credit at the time it was made
          const oldestActive = activeAgingSlices.find((s) => s.remaining > 0);
          if (!oldestActive || entry.entryDateMs - oldestActive.dateMs <= thresholdMs) {
            onTimePaymentsCount += 1;
          }

          let remainingPay = entry.amountPkr;
          for (const s of activeAgingSlices) {
            if (remainingPay <= 0) break;
            if (s.remaining <= 0) continue;
            const applied = Math.min(s.remaining, remainingPay);
            s.remaining -= applied;
            remainingPay -= applied;
          }
        }
      } else if (entry.type === 'reversal') {
        if (entry.reversesType === 'credit') {
          totalCreditPkr -= entry.amountPkr;
        } else if (entry.reversesType === 'payment') {
          totalPaymentPkr -= entry.amountPkr;
        }
      }
    }

    const balancePkr = Math.round(totalCreditPkr - totalPaymentPkr);

    // Apply payments against oldest active credit slices (FIFO)
    let oldestUnpaidMs: number | null = null;
    if (balancePkr > 0) {
      for (const slice of creditSlices) {
        if (paymentPool >= slice.remaining) {
          paymentPool -= slice.remaining;
          slice.remaining = 0;
        } else if (paymentPool > 0) {
          slice.remaining -= paymentPool;
          paymentPool = 0;
        }
        if (slice.remaining > 0) {
          oldestUnpaidMs = slice.dateMs;
          break;
        }
      }
    }

    const daysUnpaid =
      oldestUnpaidMs !== null ? Math.max(0, Math.floor((nowMs - oldestUnpaidMs) / MS_PER_DAY)) : 0;
    const isOverdue = balancePkr > 0 && daysUnpaid > overdueDaysThreshold;

    return {
      customer,
      balancePkr,
      totalCreditPkr: Math.round(totalCreditPkr),
      totalPaymentPkr: Math.round(totalPaymentPkr),
      entryCount: custEntries.length,
      onTimePaymentsCount,
      lastEntryMs,
      oldestUnpaidMs,
      daysUnpaid,
      isOverdue,
    };
  });

  // Sort customers: overdue first, then highest positive balance, then name
  customerSummaries.sort((a, b) => {
    if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
    if (a.balancePkr !== b.balancePkr) return b.balancePkr - a.balancePkr;
    return a.customer.name.localeCompare(b.customer.name);
  });

  const activeDebtors = customerSummaries.filter((c) => c.balancePkr > 0);
  const totalOutstandingPkr = activeDebtors.reduce((acc, c) => acc + c.balancePkr, 0);
  // Reminders screen lists overdue customers sorted by amount owed descending
  const overdueCustomers = activeDebtors
    .filter((c) => c.isOverdue)
    .sort((a, b) => {
      if (b.balancePkr !== a.balancePkr) return b.balancePkr - a.balancePkr;
      if (b.daysUnpaid !== a.daysUnpaid) return b.daysUnpaid - a.daysUnpaid;
      return a.customer.name.localeCompare(b.customer.name);
    });

  const topDebtors = activeDebtors
    .slice()
    .sort((a, b) => b.balancePkr - a.balancePkr)
    .slice(0, 5);

  const todayEntries = entries
    .filter((e) => isSameLocalDay(e.entryDateMs, nowMs))
    .slice()
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  let todayCredit = 0;
  let todayPayment = 0;
  for (const e of todayEntries) {
    if (e.type === 'credit') todayCredit += e.amountPkr;
    else if (e.type === 'payment') todayPayment += e.amountPkr;
    else if (e.type === 'reversal') {
      if (e.reversesType === 'credit') todayCredit -= e.amountPkr;
      else if (e.reversesType === 'payment') todayPayment -= e.amountPkr;
    }
  }

  const weekStartMs = nowMs - 7 * MS_PER_DAY;
  let collectedThisWeek = 0;
  for (const e of entries) {
    if (e.entryDateMs < weekStartMs || e.entryDateMs > nowMs) continue;
    if (e.type === 'payment') {
      collectedThisWeek += e.amountPkr;
    } else if (e.type === 'reversal' && e.reversesType === 'payment') {
      collectedThisWeek -= e.amountPkr;
    }
  }

  return {
    totalOutstandingPkr,
    overdueCount: overdueCustomers.length,
    collectedThisWeekPkr: Math.max(0, Math.round(collectedThisWeek)),
    activeDebtorsCount: activeDebtors.length,
    topDebtors,
    overdueCustomers,
    customerSummaries,
    todaySummary: {
      creditPkr: Math.max(0, Math.round(todayCredit)),
      paymentPkr: Math.max(0, Math.round(todayPayment)),
      entryCount: todayEntries.length,
      entries: todayEntries,
    },
    reversedEntryIds,
  };
}

export function normalizePakistanPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('92')) return digits;
  if (digits.startsWith('0') && digits.length >= 10) {
    return `92${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith('3')) {
    return `92${digits}`;
  }
  return digits;
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const normalized = normalizePakistanPhone(phone);
  const encoded = encodeURIComponent(message.trim());
  if (!normalized) {
    return `https://wa.me/?text=${encoded}`;
  }
  return `https://wa.me/${normalized}?text=${encoded}`;
}

export function normalizeReminderTone(raw: unknown): ReminderTone {
  return raw === 'firm' ? 'firm' : 'gentle';
}

/**
 * Replaces the {amount} placeholder in a Gemini-generated reminder template
 * with the exact PKR balance computed in code. Never lets the model supply the amount.
 */
export function injectReminderAmount(template: string, amountPkr: number): string {
  const formatted = formatPkr(Math.round(amountPkr));
  const clean = template.trim();
  if (/\{\s*amount\s*\}/i.test(clean)) {
    return clean.replace(/\{\s*amount\s*\}/gi, formatted);
  }
  return clean ? `${clean} (${formatted})` : formatted;
}

export function runOverdueDailyCheck(
  customers: Customer[],
  entries: LedgerEntry[],
  thresholdDays: number,
  nowMs: number = Date.now()
): DailyCheckSummary {
  const summary = computeLedgerSummary(customers, entries, thresholdDays, nowMs);
  const overdue = summary.overdueCustomers;
  const totalOverduePkr = overdue.reduce((acc, c) => acc + c.balancePkr, 0);
  const top = overdue[0] ?? null;

  return {
    checkedAtMs: nowMs,
    thresholdDays,
    overdueCount: overdue.length,
    totalOverduePkr,
    topOverdueCustomerName: top ? top.customer.name : null,
    topOverdueAmountPkr: top ? top.balancePkr : 0,
  };
}

function normalizeDigits(text: string): string {
  const urduDigits = '۰۱۲۳۴۵۶۷۸۹';
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  return text
    .replace(/[۰-۹]/g, (d) => String(urduDigits.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)))
    .replace(/٬/g, ',');
}

/**
 * Checks AI summary text for any number that was NOT explicitly provided in allowedNumbers.
 */
export function findUnprovidedNumbers(text: string, allowedNumbers: number[]): string[] {
  const normalized = normalizeDigits(text);
  const allowedSet = new Set(allowedNumbers.map((n) => Math.round(n)));
  const matches = normalized.match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
  const invalid: string[] = [];

  for (const raw of matches) {
    const cleaned = raw.replace(/,/g, '');
    const num = Number(cleaned);
    if (!Number.isFinite(num)) continue;
    if (!Number.isInteger(num) || !allowedSet.has(num)) {
      invalid.push(raw);
    }
  }
  return invalid;
}

/**
 * Generates a strictly grounded 3-sentence local summary using ONLY the exact
 * metrics already computed in code (zero unprovided numbers, zero AI quota used).
 */
export function buildLocalDashboardSummary(
  metrics: Pick<
    DashboardMetrics,
    'totalOutstandingPkr' | 'overdueCount' | 'collectedThisWeekPkr' | 'topDebtors'
  >,
  lang: 'en' | 'ur'
): string {
  const total = Math.max(0, Math.round(metrics.totalOutstandingPkr));
  const overdue = Math.max(0, Math.round(metrics.overdueCount));
  const collected = Math.max(0, Math.round(metrics.collectedThisWeekPkr));
  const top = metrics.topDebtors[0];

  if (lang === 'ur') {
    const s1 = `آپ کے کھاتے میں کل بقایا رقم ${total.toLocaleString('en-PK')} روپے ہے اور ${overdue} گاہک زائد المیعاد ہیں۔`;
    const s2 = `اس ہفتے ${collected.toLocaleString('en-PK')} روپے وصول ہوئے ہیں۔`;
    const s3 = top
      ? `سب سے زیادہ بقایا ${top.customer.urduName || top.customer.name} کے ذمے ${Math.round(top.balancePkr).toLocaleString('en-PK')} روپے ہے۔`
      : 'ابھی کوئی بقایا کھاتہ موجود نہیں ہے۔';
    return `${s1} ${s2} ${s3}`;
  }

  const s1 = `Your total outstanding udhaar is PKR ${total.toLocaleString('en-PK')} with ${overdue} overdue ${overdue === 1 ? 'account' : 'accounts'}.`;
  const s2 = `You collected PKR ${collected.toLocaleString('en-PK')} this week.`;
  const s3 = top
    ? `Highest balance is owed by ${top.customer.name} at PKR ${Math.round(top.balancePkr).toLocaleString('en-PK')}.`
    : 'All customer balances are currently settled.';
  return `${s1} ${s2} ${s3}`;
}

export function createDemoSeedData(
  ownerId: string,
  nowMs: number = Date.now()
): { customers: Customer[]; entries: LedgerEntry[]; auditLogs: AuditLog[] } {
  const day = MS_PER_DAY;
  const seedTag = Math.floor(nowMs / 1000).toString(36);

  const rawCustomers: Array<{
    slug: string;
    name: string;
    urduName: string;
    phone: string;
    aliases: string[];
  }> = [
    {
      slug: 'tariq_store',
      name: 'Tariq General Store',
      urduName: 'طارق جنرل اسٹور',
      phone: '+923004128901',
      aliases: ['Tariq bhai', 'Tariq', 'Tariq dukan'],
    },
    {
      slug: 'bilal_ahmed',
      name: 'Bilal Ahmed',
      urduName: 'بلال احمد',
      phone: '+923214872310',
      aliases: ['Bilal', 'Bilal bakery', 'Billo'],
    },
    {
      slug: 'haji_bashir',
      name: 'Haji Bashir',
      urduName: 'حاجی بشیر',
      phone: '+923339120451',
      aliases: ['Haji sahab', 'Bashir', 'Bashir sb'],
    },
    {
      slug: 'farhan_tailor',
      name: 'Farhan Tailor',
      urduName: 'فرحان ٹیلر',
      phone: '+923017765421',
      aliases: ['Farhan', 'Farhan darzi'],
    },
    {
      slug: 'usman_medical',
      name: 'Usman Medical',
      urduName: 'عثمان میڈیکل',
      phone: '+923458821904',
      aliases: ['Usman', 'Usman bhai', 'Doctor Usman'],
    },
    {
      slug: 'rizwan_mechanic',
      name: 'Rizwan Mechanic',
      urduName: 'رضوان مکینک',
      phone: '',
      aliases: ['Rizwan', 'Rizwan ustad', 'Ustad Rizwan'],
    },
    {
      slug: 'salma_baji',
      name: 'Salma Baji',
      urduName: 'سلمیٰ باجی',
      phone: '+923026654120',
      aliases: ['Salma', 'Salma bibi'],
    },
    {
      slug: 'kamran_chai',
      name: 'Kamran Chaiwala',
      urduName: 'کامران چائے والا',
      phone: '+923347781234',
      aliases: ['Kamran', 'Chai hotel', 'Kamran hotel'],
    },
    {
      slug: 'zubair_elec',
      name: 'Zubair Electric',
      urduName: 'زبیر الیکٹرک',
      phone: '+923069912345',
      aliases: ['Zubair', 'Zubair bijli'],
    },
    {
      slug: 'nadeem_milk',
      name: 'Nadeem Dairy',
      urduName: 'ندیم ڈیری',
      phone: '+923154432198',
      aliases: ['Nadeem', 'Nadeem doodh'],
    },
  ];

  const customers: Customer[] = rawCustomers.map((c, idx) => ({
    id: `demo_${seedTag}_c${idx + 1}_${c.slug}`,
    ownerId,
    name: c.name,
    urduName: c.urduName,
    phone: c.phone,
    aliases: c.aliases,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  }));

  const cid = (index: number) => customers[index];

  // 30 entries across 10 customers; exactly 3 customers (index 0, 2, 5) are > 7 days overdue
  const rawEntries: Array<{
    custIdx: number;
    type: 'credit' | 'payment';
    amountPkr: number;
    items: string;
    daysAgo: number;
  }> = [
    // 1. Tariq General Store (OVERDUE: 16 days unpaid, balance 14,200)
    { custIdx: 0, type: 'credit', amountPkr: 8500, items: 'Atta 4 bags, Cheeni 20kg', daysAgo: 18 },
    { custIdx: 0, type: 'credit', amountPkr: 6700, items: 'Cooking oil 2 cartons, Dal chana', daysAgo: 16 },
    { custIdx: 0, type: 'payment', amountPkr: 1000, items: 'Cash partial wapsi', daysAgo: 10 },

    // 2. Bilal Ahmed (Current: 3 days unpaid, balance 3,400)
    { custIdx: 1, type: 'credit', amountPkr: 4200, items: 'Maida 2 sacks, Ghee 5kg', daysAgo: 24 },
    { custIdx: 1, type: 'payment', amountPkr: 4200, items: 'Full cash settled', daysAgo: 19 },
    { custIdx: 1, type: 'credit', amountPkr: 3400, items: 'Eggs 6 trays, Milk packs', daysAgo: 3 },

    // 3. Haji Bashir (OVERDUE: 14 days unpaid, balance 9,800)
    { custIdx: 2, type: 'credit', amountPkr: 12800, items: 'Basmati rice 25kg, Tea patti', daysAgo: 14 },
    { custIdx: 2, type: 'payment', amountPkr: 3000, items: 'Cash wapsi', daysAgo: 9 },

    // 4. Farhan Tailor (Current: 2 days unpaid, balance 1,850)
    { custIdx: 3, type: 'credit', amountPkr: 1500, items: 'Cold drinks, Biscuits, Tea', daysAgo: 27 },
    { custIdx: 3, type: 'payment', amountPkr: 1500, items: 'Easypaisa transfer', daysAgo: 22 },
    { custIdx: 3, type: 'credit', amountPkr: 1850, items: 'Juice packs, Snacks', daysAgo: 2 },

    // 5. Usman Medical (Current: 4 days unpaid, balance 4,600)
    { custIdx: 4, type: 'credit', amountPkr: 3100, items: 'Mineral water 4 cartons', daysAgo: 26 },
    { custIdx: 4, type: 'payment', amountPkr: 3100, items: 'Cash payment', daysAgo: 20 },
    { custIdx: 4, type: 'credit', amountPkr: 4600, items: 'Tissue boxes, Dettol, Water', daysAgo: 4 },

    // 6. Rizwan Mechanic (OVERDUE: 11 days unpaid, balance 7,500)
    { custIdx: 5, type: 'credit', amountPkr: 5200, items: 'Surf, Soap, Cold drinks for workshop', daysAgo: 13 },
    { custIdx: 5, type: 'credit', amountPkr: 3800, items: 'Tea patti, Sugar, Biscuits', daysAgo: 11 },
    { custIdx: 5, type: 'payment', amountPkr: 1500, items: 'Partial cash wapsi', daysAgo: 8 },

    // 7. Salma Baji (Settled today, balance 0)
    { custIdx: 6, type: 'credit', amountPkr: 2400, items: 'Household ration, Dal, Salt', daysAgo: 5 },
    { custIdx: 6, type: 'payment', amountPkr: 2400, items: 'Cash paid today', daysAgo: 0 },

    // 8. Kamran Chaiwala (Current: today, balance 5,900)
    { custIdx: 7, type: 'credit', amountPkr: 4500, items: 'Sugar 25kg, Loose patti 3kg', daysAgo: 6 },
    { custIdx: 7, type: 'payment', amountPkr: 2500, items: 'Cash wapsi', daysAgo: 2 },
    { custIdx: 7, type: 'credit', amountPkr: 3900, items: 'Milk cartons, Elaichi, Cup packs', daysAgo: 0 },

    // 9. Zubair Electric (Current: 1 day, balance 2,200)
    { custIdx: 8, type: 'credit', amountPkr: 3200, items: 'Batteries, Tape, Snacks', daysAgo: 21 },
    { custIdx: 8, type: 'payment', amountPkr: 3200, items: 'Cleared bill', daysAgo: 16 },
    { custIdx: 8, type: 'credit', amountPkr: 2200, items: 'Tea, Biscuits, Water', daysAgo: 1 },

    // 10. Nadeem Dairy (Current: today, balance 6,400)
    { custIdx: 9, type: 'credit', amountPkr: 5000, items: 'Khal, Choker, Gur', daysAgo: 5 },
    { custIdx: 9, type: 'payment', amountPkr: 2000, items: 'Cash wapsi', daysAgo: 3 },
    { custIdx: 9, type: 'credit', amountPkr: 3400, items: 'Sugar 15kg, Oil 3L', daysAgo: 0 },
    { custIdx: 9, type: 'credit', amountPkr: 1200, items: 'Ice blocks, Plastic bags', daysAgo: 0 },
    { custIdx: 9, type: 'payment', amountPkr: 1200, items: 'Evening cash wapsi', daysAgo: 0 },
  ];

  const entries: LedgerEntry[] = rawEntries.map((raw, idx) => {
    const cust = cid(raw.custIdx);
    const entryDateMs = nowMs - raw.daysAgo * day - (idx % 4) * 3600_000;
    return {
      id: `demo_${seedTag}_e${idx + 1}`,
      ownerId,
      customerId: cust.id,
      customerName: cust.name,
      type: raw.type,
      amountPkr: raw.amountPkr,
      items: raw.items,
      transcript: `${cust.name} ${raw.type === 'credit' ? 'udhaar' : 'wapsi'} PKR ${raw.amountPkr} - ${raw.items}`,
      source: 'demo',
      confidence: 1,
      reversesEntryId: '',
      reversesType: 'none',
      entryDateMs,
      createdAtMs: nowMs,
    };
  });

  const auditLogs: AuditLog[] = [
    {
      id: `demo_${seedTag}_log`,
      ownerId,
      action: 'demo_seeded',
      targetId: seedTag,
      summary: `Seeded ${customers.length} demo customers and ${entries.length} ledger entries (3 overdue).`,
      createdAtMs: nowMs,
    },
  ];

  return { customers, entries, auditLogs };
}
