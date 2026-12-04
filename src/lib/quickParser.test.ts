import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEntryLocally, normalizeQuickParserText } from './quickParser';
import {
  EVALUATION_SAMPLE_CUSTOMERS,
  EVALUATION_TEST_CASES,
  runEvaluationSuite,
} from './evaluationData';

test('normalizeQuickParserText converts Urdu and Arabic-Indic digits to Western ASCII', () => {
  assert.equal(normalizeQuickParserText('بلال نے ۱۵۰۰ روپے دیے!'), 'بلال نے 1500 روپے دیے');
  assert.equal(normalizeQuickParserText('Ali نے ٢٥٠٠، ادھار'), 'ali نے 2500 ادھار');
  assert.equal(normalizeQuickParserText('Rizwan 2,000/- cash'), 'rizwan 2000 cash');
});

test('all 20 evaluation phrases pass deterministically in the local quick parser', () => {
  const report = runEvaluationSuite(EVALUATION_SAMPLE_CUSTOMERS);
  const failures = report.rows
    .filter((r) => !r.passed)
    .map((r) => `#${r.testCase.id} "${r.testCase.phrase}": ${r.failureReasons.join('; ')}`);

  assert.equal(EVALUATION_TEST_CASES.length, 20);
  assert.deepEqual(failures, []);
  assert.equal(report.passedCount, 20);
  assert.equal(report.passRatePercent, 100);
});

test('mandatory Roman Urdu amount phrases parse cleanly with source quick-parser', () => {
  const cases = [
    ['Ahmed ne paanch sau ka saman udhaar liya', 'credit', 500, 'Ahmed'],
    ['Bilal ne dedh hazar rupay diye', 'payment', 1500, 'Bilal'],
    ['Usman ne dhai hazar wapis kiye', 'payment', 2500, 'Usman'],
    ['Fatima ne paune do sau diye', 'payment', 175, 'Fatima'],
    ['Imran bhai ne sawa sau ka udhaar', 'credit', 125, 'Imran'],
  ] as const;

  for (const [phrase, intent, amount, customer] of cases) {
    const res = parseEntryLocally(phrase, []);
    assert.equal(res.parsed.source, 'quick-parser');
    assert.equal(res.parsed.intent, intent);
    assert.equal(res.parsed.amount_pkr, amount);
    assert.equal(res.parsed.customer_name, customer);
    assert.ok(res.parsed.confidence >= 0.75);
  }
});

test('conflicting or missing intent produces unknown intent and confidence < 0.7', () => {
  const both = parseEntryLocally('Ali ne 500 udhaar wapis diye', []);
  assert.equal(both.parsed.intent, 'unknown');
  assert.ok(both.parsed.confidence < 0.7);
  assert.equal(both.uncertainFields.intent, true);

  const neither = parseEntryLocally('Kamran 800 cheeni', []);
  assert.equal(neither.parsed.intent, 'unknown');
  assert.equal(neither.parsed.amount_pkr, 800);
  assert.ok(neither.parsed.confidence < 0.7);
  assert.equal(neither.uncertainFields.intent, true);
});

test('quantity units like 5 kg do not override rupee amount', () => {
  const res = parseEntryLocally('Tariq bhai 5 kg cheeni 950 udhaar', EVALUATION_SAMPLE_CUSTOMERS);
  assert.equal(res.parsed.amount_pkr, 950);
  assert.equal(res.parsed.intent, 'credit');
});
