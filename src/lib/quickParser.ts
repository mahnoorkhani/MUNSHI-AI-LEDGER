import type { Customer, CustomerMatchResult, ParsedEntryResponse, ParsedIntent } from '../types';
import { resolveCustomerMatch } from './ledger';

const URDU_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

const HONORIFICS = new Set([
  'bhai',
  'baji',
  'sahab',
  'sahib',
  'haji',
  'ji',
  'uncle',
  'aunty',
  'chacha',
  'api',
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

const POSTPOSITIONS = new Set([
  'ne',
  'ko',
  'ka',
  'ki',
  'ke',
  'نے',
  'کو',
  'کا',
  'کی',
  'کے',
]);

const CREDIT_SINGLE_KEYWORDS = new Set([
  'udhaar',
  'udhar',
  'credit',
  'liya',
  'liye',
  'baqaya',
  'baaqi',
  'baqi',
  'ادھار',
  'لیا',
  'باقی',
  'بقایا',
]);

const PAYMENT_SINGLE_KEYWORDS = new Set([
  'wapsi',
  'waapsi',
  'wapas',
  'wapis',
  'waapas',
  'diye',
  'diya',
  'payment',
  'paid',
  'jama',
  'واپسی',
  'واپس',
  'دیے',
  'دیا',
  'جمع',
]);

const CURRENCY_AND_FILLER_WORDS = new Set([
  'rupay',
  'rupaye',
  'rupia',
  'rupiya',
  'rupee',
  'rupees',
  'rs',
  'pkr',
  'ka',
  'ki',
  'ke',
  'ne',
  'ko',
  'se',
  'mein',
  'me',
  'aur',
  'and',
  'saman',
  'saaman',
  'cash',
  'paisay',
  'paise',
  'kiye',
  'kiya',
  'kr',
  'kar',
  'karo',
  'hai',
  'hain',
  'tha',
  'the',
  'de',
  'do',
  'lo',
  'for',
  'of',
  'to',
  'on',
  'روپے',
  'روپیہ',
  'کا',
  'کی',
  'کے',
  'نے',
  'کو',
  'سے',
  'میں',
  'اور',
  'سامان',
  'کیش',
  'پیسے',
  'کیے',
  'کیا',
  'دے',
  'ہے',
  'ہیں',
]);

const QUANTITY_UNITS = new Set([
  'kg',
  'kilo',
  'g',
  'gm',
  'gram',
  'grams',
  'liter',
  'litre',
  'liters',
  'litres',
  'l',
  'ml',
  'pack',
  'packs',
  'packet',
  'packets',
  'tray',
  'trays',
  'sack',
  'sacks',
  'bag',
  'bags',
  'carton',
  'cartons',
  'bottle',
  'bottles',
  'piece',
  'pieces',
  'pcs',
  'dozen',
  'darjan',
  'کلو',
  'گرام',
  'لیٹر',
  'پیکٹ',
  'درجن',
  'بوری',
]);

const UNIT_WORDS: Record<string, number> = {
  // Roman Urdu & Urdu 0-99
  ek: 1,
  aik: 1,
  ik: 1,
  one: 1,
  ایک: 1,
  do: 2,
  two: 2,
  دو: 2,
  teen: 3,
  tin: 3,
  three: 3,
  تین: 3,
  chaar: 4,
  char: 4,
  four: 4,
  چار: 4,
  paanch: 5,
  panch: 5,
  five: 5,
  پانچ: 5,
  chay: 6,
  che: 6,
  chhe: 6,
  six: 6,
  چھ: 6,
  چھے: 6,
  saat: 7,
  sat: 7,
  seven: 7,
  سات: 7,
  aath: 8,
  ath: 8,
  eight: 8,
  آٹھ: 8,
  nau: 9,
  nine: 9,
  نو: 9,
  das: 10,
  ten: 10,
  دس: 10,
  gyarah: 11,
  giyarah: 11,
  eleven: 11,
  گیارہ: 11,
  barah: 12,
  baara: 12,
  bara: 12,
  twelve: 12,
  بارہ: 12,
  terah: 13,
  thirteen: 13,
  تیرہ: 13,
  chaudah: 14,
  fourteen: 14,
  چودہ: 14,
  pandrah: 15,
  fifteen: 15,
  پندرہ: 15,
  solah: 16,
  sixteen: 16,
  سولہ: 16,
  satrah: 17,
  seventeen: 17,
  سترہ: 17,
  atharah: 18,
  eighteen: 18,
  اٹھارہ: 18,
  unnis: 19,
  nineteen: 19,
  انیس: 19,
  bees: 20,
  bis: 20,
  twenty: 20,
  بیس: 20,
  pachees: 25,
  pachis: 25,
  پچیس: 25,
  tees: 30,
  tis: 30,
  thirty: 30,
  تیس: 30,
  chalis: 40,
  chaalis: 40,
  forty: 40,
  چالیس: 40,
  pachas: 50,
  pachaas: 50,
  fifty: 50,
  پچاس: 50,
  saath: 60,
  sath: 60,
  sixty: 60,
  ساٹھ: 60,
  sattar: 70,
  seventy: 70,
  ستر: 70,
  pachhattar: 75,
  pachattar: 75,
  پچتھر: 75,
  assi: 80,
  eighty: 80,
  اسی: 80,
  nawwe: 90,
  navve: 90,
  ninety: 90,
  نوے: 90,
};

const MULTIPLIER_WORDS: Record<string, number> = {
  sau: 100,
  so: 100,
  sao: 100,
  hundred: 100,
  سو: 100,
  hazar: 1000,
  hazaar: 1000,
  thousand: 1000,
  ہزار: 1000,
  lakh: 100000,
  lac: 100000,
  lakhs: 100000,
  لاکھ: 100000,
};

const STANDALONE_FRACTIONS: Record<string, number> = {
  dedh: 1.5,
  derh: 1.5,
  daidh: 1.5,
  ڈیڑھ: 1.5,
  dhai: 2.5,
  dhaai: 2.5,
  ڈھائی: 2.5,
  aadha: 0.5,
  adha: 0.5,
  half: 0.5,
  آدھا: 0.5,
};

const MODIFIER_FRACTIONS: Record<string, number> = {
  sawa: 0.25,
  سوا: 0.25,
  paune: -0.25,
  paunay: -0.25,
  pona: -0.25,
  poney: -0.25,
  پونے: -0.25,
};

export interface QuickParseMetadata {
  parsed: ParsedEntryResponse;
  matchResult: CustomerMatchResult;
  uncertainFields: {
    customer: boolean;
    amount: boolean;
    intent: boolean;
  };
}

export function normalizeQuickParserText(raw: string): string {
  const digitsConverted = raw
    .replace(/[۰-۹]/g, (d) => String(URDU_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));

  // Normalize Arabic variants to Urdu + strip Urdu diacritics
  const scriptNormalized = digitsConverted
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک');

  // Keep numeric commas inside numbers (e.g. 2,000), strip punctuation elsewhere
  const withoutNumericCommas = scriptNormalized.replace(/(?<=\d)[,٬](?=\d)/g, '');

  return withoutNumericCommas
    .toLowerCase()
    .replace(/[^\p{L}\p{N}.\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPlainNumberToken(token: string): boolean {
  return /^\d+(?:\.\d+)?$/.test(token);
}

function isAmountWordToken(token: string): boolean {
  return (
    token in UNIT_WORDS ||
    token in MULTIPLIER_WORDS ||
    token in STANDALONE_FRACTIONS ||
    token in MODIFIER_FRACTIONS ||
    isPlainNumberToken(token)
  );
}

interface ExtractedAmount {
  amountPkr: number;
  consumedIndices: Set<number>;
  firstTokenIndex: number;
}

function parseWordNumberGroup(tokens: string[], startIdx: number): { value: number; endIdx: number } | null {
  let idx = startIdx;
  let total = 0;
  let current = 0;
  let consumedAny = false;

  while (idx < tokens.length) {
    const tok = tokens[idx];

    // Check fractional modifier prefixes: sawa (+0.25) / paune (-0.25)
    if (tok in MODIFIER_FRACTIONS) {
      const delta = MODIFIER_FRACTIONS[tok];
      const next = tokens[idx + 1];
      const nextNext = tokens[idx + 2];

      if (next && next in UNIT_WORDS && nextNext && nextNext in MULTIPLIER_WORDS) {
        const base = UNIT_WORDS[next];
        const mult = MULTIPLIER_WORDS[nextNext];
        total += (base + delta) * mult;
        idx += 3;
        consumedAny = true;
        continue;
      }

      if (next && next in MULTIPLIER_WORDS) {
        const mult = MULTIPLIER_WORDS[next];
        total += (1 + delta) * mult;
        idx += 2;
        consumedAny = true;
        continue;
      }

      if (next && isPlainNumberToken(next) && nextNext && nextNext in MULTIPLIER_WORDS) {
        const base = Number(next);
        const mult = MULTIPLIER_WORDS[nextNext];
        total += (base + delta) * mult;
        idx += 3;
        consumedAny = true;
        continue;
      }

      if (next && next in UNIT_WORDS) {
        total += UNIT_WORDS[next] + delta;
        idx += 2;
        consumedAny = true;
        continue;
      }

      break;
    }

    // Check standalone fractions: dedh (1.5) / dhai (2.5) / aadha (0.5)
    if (tok in STANDALONE_FRACTIONS) {
      const factor = STANDALONE_FRACTIONS[tok];
      const next = tokens[idx + 1];
      if (next && next in MULTIPLIER_WORDS) {
        total += factor * MULTIPLIER_WORDS[next];
        idx += 2;
        consumedAny = true;
        continue;
      }
      current += factor;
      idx += 1;
      consumedAny = true;
      continue;
    }

    // Check plain digit token optionally followed by a multiplier (e.g. "15 sau", "2 hazar")
    if (isPlainNumberToken(tok)) {
      const next = tokens[idx + 1] ?? '';
      if (QUANTITY_UNITS.has(next)) {
        // E.g. "5 kg" is a product quantity, not an amount span
        break;
      }
      const numVal = Number(tok);
      if (next in MULTIPLIER_WORDS) {
        total += numVal * MULTIPLIER_WORDS[next];
        idx += 2;
        consumedAny = true;
        continue;
      }
      current += numVal;
      idx += 1;
      consumedAny = true;
      // Plain standalone digits do not merge with an unrelated subsequent digit
      if (tokens[idx] && isPlainNumberToken(tokens[idx])) {
        break;
      }
      continue;
    }

    if (tok in UNIT_WORDS) {
      const next = tokens[idx + 1] ?? '';
      if (QUANTITY_UNITS.has(next)) {
        break;
      }
      current += UNIT_WORDS[tok];
      idx += 1;
      consumedAny = true;
      continue;
    }

    if (tok in MULTIPLIER_WORDS) {
      const mult = MULTIPLIER_WORDS[tok];
      const base = current > 0 ? current : 1;
      total += base * mult;
      current = 0;
      idx += 1;
      consumedAny = true;
      continue;
    }

    break;
  }

  const finalVal = Math.round(total + current);
  if (!consumedAny || !Number.isFinite(finalVal) || finalVal <= 0) {
    return null;
  }
  return { value: finalVal, endIdx: idx - 1 };
}

function extractAmountFromTokens(tokens: string[]): ExtractedAmount {
  const candidates: Array<{
    value: number;
    startIdx: number;
    endIdx: number;
    hasMultiplierOrWord: boolean;
  }> = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!isAmountWordToken(tok)) continue;

    // Inline attached quantity units like "5kg" were kept separate only if spaced,
    // check attached tokens via regex not needed here since normalize keeps letters+numbers.
    // Still handle attached "5kg" if a token starts with digits and ends with unit letters.
    const parsed = parseWordNumberGroup(tokens, i);
    if (parsed) {
      const spanTokens = tokens.slice(i, parsed.endIdx + 1);
      const hasMultiplierOrWord = spanTokens.some(
        (t) =>
          t in MULTIPLIER_WORDS ||
          t in STANDALONE_FRACTIONS ||
          t in MODIFIER_FRACTIONS ||
          t in UNIT_WORDS
      );
      candidates.push({
        value: parsed.value,
        startIdx: i,
        endIdx: parsed.endIdx,
        hasMultiplierOrWord,
      });
      i = parsed.endIdx;
    }
  }

  if (candidates.length === 0) {
    return { amountPkr: 0, consumedIndices: new Set(), firstTokenIndex: -1 };
  }

  // Prefer the most currency-like candidate:
  // 1) word/multiplier expression or value >= 10 over tiny standalone numbers like "2"
  // 2) larger rupee value when multiple numbers appear (e.g. "Cheeni 5 1500" -> 1500)
  const sorted = candidates.slice().sort((a, b) => {
    const aPlausible = a.hasMultiplierOrWord || a.value >= 10 ? 1 : 0;
    const bPlausible = b.hasMultiplierOrWord || b.value >= 10 ? 1 : 0;
    if (aPlausible !== bPlausible) return bPlausible - aPlausible;
    return b.value - a.value;
  });

  const best = sorted[0];
  const consumed = new Set<number>();
  for (let idx = best.startIdx; idx <= best.endIdx; idx++) {
    consumed.add(idx);
  }

  return {
    amountPkr: best.value,
    consumedIndices: consumed,
    firstTokenIndex: best.startIdx,
  };
}

function detectIntent(tokens: string[]): { intent: ParsedIntent; intentIndices: Set<number> } {
  const intentIndices = new Set<number>();
  let hasCredit = false;
  let hasPayment = false;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = tokens[i + 1] ?? '';

    // Handle multi-word "de diya" / "de diye" / "دے دیا" / "دے دیے"
    if ((tok === 'de' && (next === 'diya' || next === 'diye')) || (tok === 'دے' && (next === 'دیا' || next === 'دیے'))) {
      hasPayment = true;
      intentIndices.add(i);
      intentIndices.add(i + 1);
      i += 1;
      continue;
    }

    // Handle "wapis kiye" / "wapas kiya" / "واپس کیے"
    if (CREDIT_SINGLE_KEYWORDS.has(tok)) {
      hasCredit = true;
      intentIndices.add(i);
    }
    if (PAYMENT_SINGLE_KEYWORDS.has(tok)) {
      hasPayment = true;
      intentIndices.add(i);
    }
  }

  // If both or neither appear, return 'unknown' so user picks Credit or Payment
  if (hasCredit === hasPayment) {
    return { intent: 'unknown', intentIndices };
  }
  return { intent: hasCredit ? 'credit' : 'payment', intentIndices };
}

function toDisplayName(tokens: string[]): string {
  return tokens
    .map((t) => {
      // Title-case ASCII words, leave Urdu script as-is
      if (/^[a-z]/.test(t)) {
        return t.charAt(0).toUpperCase() + t.slice(1);
      }
      return t;
    })
    .join(' ')
    .trim();
}

function stripHonorificsAndPostpositions(tokens: string[]): string[] {
  return tokens.filter((t) => !HONORIFICS.has(t) && !POSTPOSITIONS.has(t));
}

function isTokenAmountOrAttachedQty(tok: string): boolean {
  if (isAmountWordToken(tok)) return true;
  const qtyMatch = tok.match(/^(\d+(?:\.\d+)?)([a-z\u0600-\u06FF]+)$/i);
  if (qtyMatch && QUANTITY_UNITS.has(qtyMatch[2].toLowerCase())) {
    return true;
  }
  return false;
}

function extractCustomer(
  tokens: string[],
  amountInfo: ExtractedAmount,
  intentIndices: Set<number>,
  customers: Customer[]
): {
  customerName: string;
  matchResult: CustomerMatchResult;
  customerIndices: Set<number>;
} {
  const consumed = new Set<number>();

  // 1. Check postposition marker `ne` / `نے` near start (very strong Urdu/Roman Urdu subject marker)
  const neIdx = tokens.findIndex((t, idx) => idx > 0 && idx <= 5 && (t === 'ne' || t === 'نے'));
  if (neIdx > 0) {
    const candidateIndices: number[] = [];
    for (let i = 0; i < neIdx; i++) {
      if (amountInfo.consumedIndices.has(i) || intentIndices.has(i)) break;
      candidateIndices.push(i);
    }
    if (candidateIndices.length > 0) {
      const rawCandidateTokens = candidateIndices.map((i) => tokens[i]);
      const cleanedTokens = stripHonorificsAndPostpositions(rawCandidateTokens);
      const effectiveTokens = cleanedTokens.length > 0 ? cleanedTokens : rawCandidateTokens;
      const strippedName = toDisplayName(effectiveTokens);
      const rawName = toDisplayName(rawCandidateTokens);

      // Fuzzy match using cleaned name first, fallback to raw if cleaned differed
      let matchResult = resolveCustomerMatch(strippedName, customers);
      if (matchResult.status === 'new_customer' && rawName !== strippedName) {
        const rawMatch = resolveCustomerMatch(rawName, customers);
        if (rawMatch.status !== 'new_customer') {
          matchResult = rawMatch;
        }
      }

      for (const i of candidateIndices) consumed.add(i);
      consumed.add(neIdx);

      return {
        customerName: matchResult.bestMatch ? matchResult.bestMatch.name : strippedName,
        matchResult,
        customerIndices: consumed,
      };
    }
  }

  // 2. Prefix words before the first amount, intent, or filler/postposition keyword
  const prefixIndices: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (
      amountInfo.consumedIndices.has(i) ||
      intentIndices.has(i) ||
      isTokenAmountOrAttachedQty(tok) ||
      POSTPOSITIONS.has(tok) ||
      CURRENCY_AND_FILLER_WORDS.has(tok)
    ) {
      break;
    }
    prefixIndices.push(i);
    if (prefixIndices.length >= 4) break;
  }

  if (prefixIndices.length > 0) {
    const rawCandidateTokens = prefixIndices.map((i) => tokens[i]);
    const cleanedTokens = stripHonorificsAndPostpositions(rawCandidateTokens);
    const effectiveTokens = cleanedTokens.length > 0 ? cleanedTokens : rawCandidateTokens;
    const strippedName = toDisplayName(effectiveTokens);
    const rawName = toDisplayName(rawCandidateTokens);

    let matchResult = resolveCustomerMatch(strippedName, customers);
    if (matchResult.status === 'new_customer' && rawName !== strippedName) {
      const rawMatch = resolveCustomerMatch(rawName, customers);
      if (rawMatch.status !== 'new_customer') {
        matchResult = rawMatch;
      }
    }

    for (const i of prefixIndices) consumed.add(i);
    if (tokens[prefixIndices[prefixIndices.length - 1] + 1] && POSTPOSITIONS.has(tokens[prefixIndices[prefixIndices.length - 1] + 1])) {
      consumed.add(prefixIndices[prefixIndices.length - 1] + 1);
    }

    return {
      customerName: matchResult.bestMatch ? matchResult.bestMatch.name : strippedName,
      matchResult,
      customerIndices: consumed,
    };
  }

  // 3. Fallback: try to find a known customer anywhere in leftover non-amount/non-intent tokens
  if (customers.length > 0) {
    const leftoverTokens: Array<{ tok: string; idx: number }> = [];
    for (let i = 0; i < tokens.length; i++) {
      if (amountInfo.consumedIndices.has(i) || intentIndices.has(i)) continue;
      if (CURRENCY_AND_FILLER_WORDS.has(tokens[i]) || POSTPOSITIONS.has(tokens[i])) continue;
      leftoverTokens.push({ tok: tokens[i], idx: i });
    }
    if (leftoverTokens.length > 0) {
      for (const item of leftoverTokens) {
        const cleaned = HONORIFICS.has(item.tok) ? '' : item.tok;
        if (!cleaned) continue;
        const attempt = resolveCustomerMatch(cleaned, customers);
        if (attempt.status === 'matched' && attempt.bestMatch) {
          consumed.add(item.idx);
          return {
            customerName: attempt.bestMatch.name,
            matchResult: attempt,
            customerIndices: consumed,
          };
        }
      }
    }
  }

  return {
    customerName: '',
    matchResult: { status: 'new_customer', bestMatch: null, candidates: [] },
    customerIndices: consumed,
  };
}

export function parseEntryLocally(
  rawText: string,
  customers: Customer[] = []
): QuickParseMetadata {
  const trimmedOriginal = rawText.trim();
  const normalized = normalizeQuickParserText(trimmedOriginal);
  const tokens = normalized ? normalized.split(' ').filter(Boolean) : [];

  const amountInfo = extractAmountFromTokens(tokens);
  const { intent, intentIndices } = detectIntent(tokens);
  const { customerName, matchResult, customerIndices } = extractCustomer(
    tokens,
    amountInfo,
    intentIndices,
    customers
  );

  // Extract items from leftover meaningful words
  const itemTokens: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (customerIndices.has(i)) continue;
    if (amountInfo.consumedIndices.has(i)) continue;
    if (intentIndices.has(i)) continue;
    const tok = tokens[i];
    if (HONORIFICS.has(tok) || POSTPOSITIONS.has(tok) || CURRENCY_AND_FILLER_WORDS.has(tok)) {
      continue;
    }
    itemTokens.push(tok);
  }

  const items = itemTokens.length > 0 ? toDisplayName(itemTokens) : '';

  const missingCustomer = !customerName.trim();
  const missingAmount = !Number.isFinite(amountInfo.amountPkr) || amountInfo.amountPkr <= 0;
  const missingIntent = intent === 'unknown';
  const ambiguousCustomer = matchResult.status === 'ambiguous';

  // Deterministic confidence calculation (< 0.7 whenever any key field is missing or ambiguous)
  let confidence = 0.2;
  if (!missingIntent) confidence += 0.25;
  if (!missingAmount) confidence += 0.25;
  if (!missingCustomer) {
    if (ambiguousCustomer) {
      confidence += 0.08;
    } else if (matchResult.status === 'matched') {
      const topScore = matchResult.candidates[0]?.score ?? 0.9;
      confidence += topScore >= 0.95 ? 0.25 : 0.18;
    } else {
      // Clear new customer name
      confidence += 0.15;
    }
  }

  // Cap confidence strictly below 0.7 if any essential piece is uncertain/missing
  if (missingCustomer || missingAmount || missingIntent || ambiguousCustomer) {
    confidence = Math.min(confidence, 0.62);
  }

  confidence = Number(Math.max(0.1, Math.min(0.95, confidence)).toFixed(2));

  const parsed: ParsedEntryResponse = {
    intent,
    customer_name: customerName,
    amount_pkr: amountInfo.amountPkr,
    items,
    confidence,
    transcript: trimmedOriginal,
    source: 'quick-parser',
  };

  return {
    parsed,
    matchResult,
    uncertainFields: {
      customer: missingCustomer || ambiguousCustomer,
      amount: missingAmount,
      intent: missingIntent,
    },
  };
}
