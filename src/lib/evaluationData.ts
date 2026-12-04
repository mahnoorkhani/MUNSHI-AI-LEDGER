import type { Customer, CustomerMatchResult, ParsedIntent } from '../types';
import { parseEntryLocally } from './quickParser';

export interface EvaluationTestCase {
  id: number;
  category: string;
  phrase: string;
  expected: {
    intent: ParsedIntent;
    amount_pkr: number;
    customer_name: string;
    matchStatus?: CustomerMatchResult['status'];
    maxConfidence?: number;
  };
}

export interface EvaluationRowResult {
  testCase: EvaluationTestCase;
  actual: {
    intent: ParsedIntent;
    amount_pkr: number;
    customer_name: string;
    matchStatus: CustomerMatchResult['status'];
    confidence: number;
    items: string;
  };
  passed: boolean;
  failureReasons: string[];
}

export interface EvaluationSuiteReport {
  rows: EvaluationRowResult[];
  passedCount: number;
  totalCount: number;
  passRatePercent: number;
}

const EVAL_BASE_TIME = 1_700_000_000_000;

export const EVALUATION_SAMPLE_CUSTOMERS: Customer[] = [
  {
    id: 'eval_c_tariq_store',
    ownerId: 'eval',
    name: 'Tariq General Store',
    urduName: 'طارق جنرل اسٹور',
    phone: '+923001111111',
    aliases: ['Tariq'],
    createdAtMs: EVAL_BASE_TIME,
    updatedAtMs: EVAL_BASE_TIME,
  },
  {
    id: 'eval_c_tariq_bakery',
    ownerId: 'eval',
    name: 'Tariq Bakery',
    urduName: 'طارق بیکری',
    phone: '+923002222222',
    aliases: ['Tariq'],
    createdAtMs: EVAL_BASE_TIME,
    updatedAtMs: EVAL_BASE_TIME,
  },
  {
    id: 'eval_c_haji_bashir',
    ownerId: 'eval',
    name: 'Haji Bashir',
    urduName: 'حاجی بشیر',
    phone: '+923339120451',
    aliases: ['Bashir', 'Haji sahab'],
    createdAtMs: EVAL_BASE_TIME,
    updatedAtMs: EVAL_BASE_TIME,
  },
  {
    id: 'eval_c_salma',
    ownerId: 'eval',
    name: 'Salma Baji',
    urduName: 'سلمیٰ باجی',
    phone: '+923026654120',
    aliases: ['Salma'],
    createdAtMs: EVAL_BASE_TIME,
    updatedAtMs: EVAL_BASE_TIME,
  },
];

export const EVALUATION_TEST_CASES: readonly EvaluationTestCase[] = [
  {
    id: 1,
    category: 'Number words (Roman Urdu)',
    phrase: 'Ahmed ne paanch sau ka saman udhaar liya',
    expected: { intent: 'credit', amount_pkr: 500, customer_name: 'Ahmed' },
  },
  {
    id: 2,
    category: 'Fraction dedh (Roman Urdu)',
    phrase: 'Bilal ne dedh hazar rupay diye',
    expected: { intent: 'payment', amount_pkr: 1500, customer_name: 'Bilal' },
  },
  {
    id: 3,
    category: 'Fraction dhai (Roman Urdu)',
    phrase: 'Usman ne dhai hazar wapis kiye',
    expected: { intent: 'payment', amount_pkr: 2500, customer_name: 'Usman' },
  },
  {
    id: 4,
    category: 'Fraction paune (Roman Urdu)',
    phrase: 'Fatima ne paune do sau diye',
    expected: { intent: 'payment', amount_pkr: 175, customer_name: 'Fatima' },
  },
  {
    id: 5,
    category: 'Honorific + fraction sawa',
    phrase: 'Imran bhai ne sawa sau ka udhaar',
    expected: { intent: 'credit', amount_pkr: 125, customer_name: 'Imran' },
  },
  {
    id: 6,
    category: 'Fraction dhai sau',
    phrase: 'Aslam ne dhai sau ka doodh udhaar liya',
    expected: { intent: 'credit', amount_pkr: 250, customer_name: 'Aslam' },
  },
  {
    id: 7,
    category: 'Comma formatted digits',
    phrase: 'Rizwan ne 2,000 cash wapsi diya',
    expected: { intent: 'payment', amount_pkr: 2000, customer_name: 'Rizwan' },
  },
  {
    id: 8,
    category: 'Multi-word Urdu numbers',
    phrase: 'Nadeem ne do hazar paanch sau ka atta credit liya',
    expected: { intent: 'credit', amount_pkr: 2500, customer_name: 'Nadeem' },
  },
  {
    id: 9,
    category: 'English payment pattern',
    phrase: 'Zain paid 1800 cash',
    expected: { intent: 'payment', amount_pkr: 1800, customer_name: 'Zain' },
  },
  {
    id: 10,
    category: 'Honorific match',
    phrase: 'Haji Bashir sahab 900 atta credit',
    expected: {
      intent: 'credit',
      amount_pkr: 900,
      customer_name: 'Haji Bashir',
      matchStatus: 'matched',
    },
  },
  {
    id: 11,
    category: 'Honorific + jama payment',
    phrase: 'Salma baji ne 1200 jama kiye',
    expected: {
      intent: 'payment',
      amount_pkr: 1200,
      customer_name: 'Salma Baji',
      matchStatus: 'matched',
    },
  },
  {
    id: 12,
    category: 'Multi-word de diya',
    phrase: 'Kamran ne teen hazar cash de diya',
    expected: { intent: 'payment', amount_pkr: 3000, customer_name: 'Kamran' },
  },
  {
    id: 13,
    category: 'Lakh multiplier',
    phrase: 'Farhan ne ek lakh wapsi diye',
    expected: { intent: 'payment', amount_pkr: 100000, customer_name: 'Farhan' },
  },
  {
    id: 14,
    category: 'Urdu script (number words)',
    phrase: 'احمد نے پانچ سو کا سامان ادھار لیا',
    expected: { intent: 'credit', amount_pkr: 500, customer_name: 'احمد' },
  },
  {
    id: 15,
    category: 'Urdu script (dedh hazar)',
    phrase: 'بلال نے ڈیڑھ ہزار روپے دیے',
    expected: { intent: 'payment', amount_pkr: 1500, customer_name: 'بلال' },
  },
  {
    id: 16,
    category: 'Urdu script (Urdu digits)',
    phrase: 'عثمان نے ۱۵۰۰ واپسی دیے',
    expected: { intent: 'payment', amount_pkr: 1500, customer_name: 'عثمان' },
  },
  {
    id: 17,
    category: 'Urdu script (paune do sau)',
    phrase: 'فاطمہ نے پونے دو سو دیے',
    expected: { intent: 'payment', amount_pkr: 175, customer_name: 'فاطمہ' },
  },
  {
    id: 18,
    category: 'Urdu script (sawa sau)',
    phrase: 'عمران بھائی نے سوا سو کا ادھار لیا',
    expected: { intent: 'credit', amount_pkr: 125, customer_name: 'عمران' },
  },
  {
    id: 19,
    category: 'Ambiguous customer match',
    phrase: 'Tariq ne 600 cheeni udhaar liya',
    expected: {
      intent: 'credit',
      amount_pkr: 600,
      customer_name: 'Tariq',
      matchStatus: 'ambiguous',
      maxConfidence: 0.69,
    },
  },
  {
    id: 20,
    category: 'Missing amount (low confidence)',
    phrase: 'Zubair ne aata udhaar liya',
    expected: {
      intent: 'credit',
      amount_pkr: 0,
      customer_name: 'Zubair',
      maxConfidence: 0.69,
    },
  },
] as const;

export function runEvaluationSuite(
  customers: Customer[] = EVALUATION_SAMPLE_CUSTOMERS
): EvaluationSuiteReport {
  const rows: EvaluationRowResult[] = EVALUATION_TEST_CASES.map((testCase) => {
    const res = parseEntryLocally(testCase.phrase, customers);
    const { parsed, matchResult } = res;
    const failureReasons: string[] = [];

    if (parsed.intent !== testCase.expected.intent) {
      failureReasons.push(
        `intent: expected "${testCase.expected.intent}", got "${parsed.intent}"`
      );
    }
    if (Math.round(parsed.amount_pkr) !== Math.round(testCase.expected.amount_pkr)) {
      failureReasons.push(
        `amount: expected ${testCase.expected.amount_pkr}, got ${parsed.amount_pkr}`
      );
    }
    if (
      parsed.customer_name.trim().toLowerCase() !==
      testCase.expected.customer_name.trim().toLowerCase()
    ) {
      failureReasons.push(
        `customer: expected "${testCase.expected.customer_name}", got "${parsed.customer_name}"`
      );
    }
    if (
      testCase.expected.matchStatus &&
      matchResult.status !== testCase.expected.matchStatus
    ) {
      failureReasons.push(
        `matchStatus: expected "${testCase.expected.matchStatus}", got "${matchResult.status}"`
      );
    }
    if (
      typeof testCase.expected.maxConfidence === 'number' &&
      parsed.confidence > testCase.expected.maxConfidence
    ) {
      failureReasons.push(
        `confidence: expected <= ${testCase.expected.maxConfidence}, got ${parsed.confidence}`
      );
    }

    return {
      testCase,
      actual: {
        intent: parsed.intent,
        amount_pkr: parsed.amount_pkr,
        customer_name: parsed.customer_name,
        matchStatus: matchResult.status,
        confidence: parsed.confidence,
        items: parsed.items,
      },
      passed: failureReasons.length === 0,
      failureReasons,
    };
  });

  const passedCount = rows.filter((r) => r.passed).length;
  const totalCount = rows.length;
  const passRatePercent = totalCount > 0 ? Math.round((passedCount / totalCount) * 100) : 0;

  return {
    rows,
    passedCount,
    totalCount,
    passRatePercent,
  };
}
