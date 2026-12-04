import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLocalDashboardSummary,
  buildWhatsAppLink,
  computeLedgerSummary,
  createDemoSeedData,
  findUnprovidedNumbers,
  injectReminderAmount,
  normalizeReminderTone,
  resolveCustomerMatch,
  runOverdueDailyCheck,
  shouldAskClarification,
  validateLedgerEntryInput,
} from './ledger';
import { amountToEnglishWords, amountToUrduWords, formatPkr } from './numberToWords';
import type { Customer, LedgerEntry } from '../types';

const NOW = new Date('2026-12-01T14:00:00Z').getTime();
const DAY = 24 * 60 * 60 * 1000;

function makeCustomer(id: string, name: string, aliases: string[] = []): Customer {
  return {
    id,
    ownerId: 'owner_1',
    name,
    urduName: '',
    phone: '+923001234567',
    aliases,
    createdAtMs: NOW - 30 * DAY,
    updatedAtMs: NOW - 30 * DAY,
  };
}

function makeEntry(overrides: Partial<LedgerEntry> & { id: string; customerId: string; amountPkr: number }): LedgerEntry {
  return {
    ownerId: 'owner_1',
    customerName: 'Customer',
    type: 'credit',
    items: 'Atta',
    transcript: 'Atta udhaar',
    source: 'voice',
    confidence: 0.95,
    reversesEntryId: '',
    reversesType: 'none',
    entryDateMs: NOW,
    createdAtMs: NOW,
    ...overrides,
  };
}

test('resolveCustomerMatch resolves exact, alias, phonetic fuzzy, and flags ambiguous candidates', () => {
  const customers = [
    makeCustomer('c1', 'Tariq General Store', ['Tariq bhai', 'Chacha Tariq']),
    makeCustomer('c2', 'Bilal Ahmed', ['Billo']),
    makeCustomer('c3', 'Aslam Tailor', ['Aslam']),
    makeCustomer('c4', 'Aslam Mechanic', ['Ustad Aslam']),
  ];

  // Exact / honorific match
  const exact = resolveCustomerMatch('Tariq Bhai', customers);
  assert.equal(exact.status, 'matched');
  assert.equal(exact.bestMatch?.id, 'c1');

  // Alias match
  const alias = resolveCustomerMatch('Billo', customers);
  assert.equal(alias.status, 'matched');
  assert.equal(alias.bestMatch?.id, 'c2');

  // Ambiguous between two Aslams
  const ambiguous = resolveCustomerMatch('Aslam', customers);
  assert.equal(ambiguous.status, 'ambiguous');
  assert.equal(ambiguous.bestMatch, null);
  assert.ok(ambiguous.candidates.length >= 2);

  // Unknown customer
  const unknown = resolveCustomerMatch('Suleman Bakery', customers);
  assert.equal(unknown.status, 'new_customer');
});

test('shouldAskClarification triggers when confidence < 0.8 or intent unknown or match ambiguous', () => {
  const customers = [makeCustomer('c1', 'Bilal Ahmed')];
  const matched = resolveCustomerMatch('Bilal Ahmed', customers);

  assert.equal(
    shouldAskClarification(
      { intent: 'credit', confidence: 0.79, amount_pkr: 500, customer_name: 'Bilal Ahmed' },
      matched
    ),
    true
  );

  assert.equal(
    shouldAskClarification(
      { intent: 'unknown', confidence: 0.95, amount_pkr: 500, customer_name: 'Bilal Ahmed' },
      matched
    ),
    true
  );

  assert.equal(
    shouldAskClarification(
      { intent: 'credit', confidence: 0.92, amount_pkr: 500, customer_name: 'Bilal Ahmed' },
      matched
    ),
    false
  );
});

test('validateLedgerEntryInput rejects non-positive amounts and duplicates within 2 minutes', () => {
  const recent = makeEntry({
    id: 'e1',
    customerId: 'c1',
    customerName: 'Tariq General Store',
    type: 'credit',
    amountPkr: 1500,
    createdAtMs: NOW - 60_000, // 1 min ago
  });

  const neg = validateLedgerEntryInput(
    { intent: 'credit', customerId: 'c1', customerName: 'Tariq General Store', amountPkr: 0 },
    [recent],
    NOW
  );
  assert.equal(neg.valid, false);
  assert.equal(neg.errorCode, 'INVALID_AMOUNT');

  const dup = validateLedgerEntryInput(
    { intent: 'credit', customerId: 'c1', customerName: 'Tariq General Store', amountPkr: 1500 },
    [recent],
    NOW
  );
  assert.equal(dup.valid, false);
  assert.equal(dup.errorCode, 'DUPLICATE_WITHIN_2_MIN');

  // After 2 minutes, same amount is allowed
  const afterWindow = validateLedgerEntryInput(
    { intent: 'credit', customerId: 'c1', customerName: 'Tariq General Store', amountPkr: 1500 },
    [recent],
    NOW + 125_000
  );
  assert.equal(afterWindow.valid, true);
});

test('computeLedgerSummary calculates balances, FIFO overdue status, reversals, and top 5 debtors', () => {
  const customers = [
    makeCustomer('c1', 'Tariq'),
    makeCustomer('c2', 'Bilal'),
    makeCustomer('c3', 'Haji Bashir'),
  ];

  const entries: LedgerEntry[] = [
    // Tariq: 1000 credit 12 days ago, 400 paid 2 days ago -> 600 unpaid from 12 days ago (OVERDUE > 7)
    makeEntry({ id: 'e1', customerId: 'c1', customerName: 'Tariq', type: 'credit', amountPkr: 1000, entryDateMs: NOW - 12 * DAY }),
    makeEntry({ id: 'e2', customerId: 'c1', customerName: 'Tariq', type: 'payment', amountPkr: 400, entryDateMs: NOW - 2 * DAY }),
    // Bilal: 2000 credit 10 days ago, reversed! Then 1500 credit today -> 1500 unpaid 0 days (NOT overdue)
    makeEntry({ id: 'e3', customerId: 'c2', customerName: 'Bilal', type: 'credit', amountPkr: 2000, entryDateMs: NOW - 10 * DAY }),
    makeEntry({
      id: 'e4',
      customerId: 'c2',
      customerName: 'Bilal',
      type: 'reversal',
      amountPkr: 2000,
      reversesEntryId: 'e3',
      reversesType: 'credit',
      entryDateMs: NOW - 9 * DAY,
    }),
    makeEntry({ id: 'e5', customerId: 'c2', customerName: 'Bilal', type: 'credit', amountPkr: 1500, entryDateMs: NOW }),
    // Haji Bashir: 5000 credit 8 days ago -> OVERDUE
    makeEntry({ id: 'e6', customerId: 'c3', customerName: 'Haji Bashir', type: 'credit', amountPkr: 5000, entryDateMs: NOW - 8 * DAY }),
  ];

  const summary = computeLedgerSummary(customers, entries, 7, NOW);
  assert.equal(summary.totalOutstandingPkr, 600 + 1500 + 5000);
  assert.equal(summary.overdueCount, 2);
  assert.equal(summary.topDebtors[0].customer.id, 'c3');
  assert.equal(summary.topDebtors[1].customer.id, 'c2');
  assert.equal(summary.todaySummary.creditPkr, 1500);
  assert.ok(summary.reversedEntryIds.has('e3'));
});

test('createDemoSeedData seeds 10 customers, 30 entries, and exactly 3 overdue customers at 7-day threshold', () => {
  const { customers, entries } = createDemoSeedData('owner_demo', NOW);
  assert.equal(customers.length, 10);
  assert.equal(entries.length, 30);

  const summary = computeLedgerSummary(customers, entries, 7, NOW);
  assert.equal(summary.overdueCount, 3);
  assert.equal(summary.topDebtors.length, 5);
  assert.ok(summary.totalOutstandingPkr > 0);
});

test('numberToWords and buildWhatsAppLink format Pakistani values accurately', () => {
  assert.equal(amountToEnglishWords(125400), 'One Lakh Twenty Five Thousand Four Hundred Rupees');
  assert.equal(amountToUrduWords(4500), 'چار ہزار پانچ سو روپے');
  assert.equal(formatPkr(4500), 'PKR 4,500');

  const url = buildWhatsAppLink('0300-4128901', 'Assalam o Alaikum');
  assert.equal(url, 'https://wa.me/923004128901?text=Assalam%20o%20Alaikum');
});

test('overdueCustomers are sorted by amount owed descending and track onTimePaymentsCount', () => {
  const customers = [
    makeCustomer('c_small_older', 'Small Older'),
    makeCustomer('c_big_newer', 'Big Newer'),
  ];

  const entries: LedgerEntry[] = [
    // Small Older: 1000 credit 20 days ago, paid 500 15 days ago (on-time within 7d) -> owes 500, 20d unpaid
    makeEntry({ id: 'e1', customerId: 'c_small_older', customerName: 'Small Older', type: 'credit', amountPkr: 1000, entryDateMs: NOW - 20 * DAY }),
    makeEntry({ id: 'e2', customerId: 'c_small_older', customerName: 'Small Older', type: 'payment', amountPkr: 500, entryDateMs: NOW - 15 * DAY }),
    // Big Newer: 5000 credit 9 days ago -> owes 5000, 9d unpaid, 0 on-time payments
    makeEntry({ id: 'e3', customerId: 'c_big_newer', customerName: 'Big Newer', type: 'credit', amountPkr: 5000, entryDateMs: NOW - 9 * DAY }),
  ];

  const summary = computeLedgerSummary(customers, entries, 7, NOW);
  assert.equal(summary.overdueCustomers.length, 2);
  // Sorted by amount owed descending (5000 before 500), even though c_small_older is 20 days unpaid
  assert.equal(summary.overdueCustomers[0].customer.id, 'c_big_newer');
  assert.equal(summary.overdueCustomers[0].onTimePaymentsCount, 0);
  assert.equal(summary.overdueCustomers[1].customer.id, 'c_small_older');
  assert.equal(summary.overdueCustomers[1].onTimePaymentsCount, 1);

  // Daily check rescans cleanly
  const check = runOverdueDailyCheck(customers, entries, 7, NOW);
  assert.equal(check.overdueCount, 2);
  assert.equal(check.totalOverduePkr, 5500);
  assert.equal(check.topOverdueCustomerName, 'Big Newer');
});

test('injectReminderAmount inserts real PKR amount into {amount} placeholder and normalizes tone', () => {
  const msg = injectReminderAmount('Assalam o Alaikum, your balance of {amount} is due.', 14200);
  assert.equal(msg, 'Assalam o Alaikum, your balance of PKR 14,200 is due.');

  const fallbackMsg = injectReminderAmount('Assalam o Alaikum, kindly clear your balance.', 9800);
  assert.equal(fallbackMsg, 'Assalam o Alaikum, kindly clear your balance. (PKR 9,800)');

  assert.equal(normalizeReminderTone('firm'), 'firm');
  assert.equal(normalizeReminderTone('gentle'), 'gentle');
  assert.equal(normalizeReminderTone('polite'), 'gentle');
  assert.equal(normalizeReminderTone('friendly'), 'gentle');
});

test('computeLedgerSummary calculates collectedThisWeekPkr accurately and excludes older payments or reverses payment reversals', () => {
  const customers = [makeCustomer('c1', 'Kamran'), makeCustomer('c2', 'Nadeem')];
  const entries: LedgerEntry[] = [
    // Credit 12 days ago
    makeEntry({ id: 'e1', customerId: 'c1', customerName: 'Kamran', type: 'credit', amountPkr: 10000, entryDateMs: NOW - 12 * DAY }),
    // Payment 10 days ago (outside 7-day window -> excluded)
    makeEntry({ id: 'e2', customerId: 'c1', customerName: 'Kamran', type: 'payment', amountPkr: 3000, entryDateMs: NOW - 10 * DAY }),
    // Payment 2 days ago (inside 7-day window -> +2500)
    makeEntry({ id: 'e3', customerId: 'c1', customerName: 'Kamran', type: 'payment', amountPkr: 2500, entryDateMs: NOW - 2 * DAY }),
    // Payment today (inside 7-day window -> +1200)
    makeEntry({ id: 'e4', customerId: 'c2', customerName: 'Nadeem', type: 'payment', amountPkr: 1200, entryDateMs: NOW }),
    // Reversal of e4 today (-1200)
    makeEntry({
      id: 'e5',
      customerId: 'c2',
      customerName: 'Nadeem',
      type: 'reversal',
      amountPkr: 1200,
      reversesEntryId: 'e4',
      reversesType: 'payment',
      entryDateMs: NOW,
    }),
  ];

  const summary = computeLedgerSummary(customers, entries, 7, NOW);
  assert.equal(summary.collectedThisWeekPkr, 2500);
});

test('createDemoSeedData entries span the last 30 days with expected collectedThisWeekPkr', () => {
  const { customers, entries } = createDemoSeedData('owner_demo', NOW);
  assert.equal(customers.length, 10);
  assert.equal(entries.length, 30);

  const minMs = Math.min(...entries.map((e) => e.entryDateMs));
  const maxMs = Math.max(...entries.map((e) => e.entryDateMs));
  const spanDays = (NOW - minMs) / DAY;
  assert.ok(spanDays >= 25 && spanDays <= 30, `Expected 25..30d span, got ${spanDays}`);
  assert.ok(maxMs <= NOW);

  const summary = computeLedgerSummary(customers, entries, 7, NOW);
  assert.equal(summary.overdueCount, 3);
  assert.equal(summary.collectedThisWeekPkr, 8100);
});

test('findUnprovidedNumbers detects unprovided ASCII and Urdu digits while accepting exact provided numbers', () => {
  const allowed = [45850, 3, 8100, 14200, 9800];
  const cleanEn = 'Your total outstanding balance is PKR 45,850 across 3 overdue accounts. You collected PKR 8,100 this week. Top balances include Tariq General Store at PKR 14,200 and Haji Bashir at PKR 9,800.';
  assert.deepEqual(findUnprovidedNumbers(cleanEn, allowed), []);

  const fabricated = 'You have 3 overdue accounts and 5 top debtors, with 25% of PKR 45,850 overdue (PKR 10,000 extra).';
  assert.deepEqual(findUnprovidedNumbers(fabricated, allowed), ['5', '25', '10,000']);

  const urduClean = 'کل بقایا رقم ۴۵٬۸۵۰ روپے ہے اور ۳ گاہک زائد المیعاد ہیں۔ اس ہفتے ۸٬۱۰۰ روپے وصول ہوئے۔';
  assert.deepEqual(findUnprovidedNumbers(urduClean, allowed), []);

  const urduFabricated = 'اس ہفتے ۷ دن میں ۹٬۹۹۹ روپے ملے۔';
  assert.deepEqual(findUnprovidedNumbers(urduFabricated, allowed), ['7', '9,999']);
});

test('buildLocalDashboardSummary produces strictly grounded 3-sentence English and Urdu summaries', () => {
  const { customers, entries } = createDemoSeedData('owner_demo', NOW);
  const summary = computeLedgerSummary(customers, entries, 7, NOW);
  const allowed = [
    summary.totalOutstandingPkr,
    summary.overdueCount,
    summary.collectedThisWeekPkr,
    ...(summary.topDebtors[0] ? [summary.topDebtors[0].balancePkr] : []),
  ];

  const enText = buildLocalDashboardSummary(summary, 'en');
  assert.deepEqual(findUnprovidedNumbers(enText, allowed), []);
  assert.ok(enText.includes(summary.topDebtors[0].customer.name));

  const urText = buildLocalDashboardSummary(summary, 'ur');
  assert.deepEqual(findUnprovidedNumbers(urText, allowed), []);
});

