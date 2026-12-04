const EN_ONES = [
  'Zero',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const EN_TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitsEn(n: number): string {
  if (n < 20) return EN_ONES[n];
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return one === 0 ? EN_TENS[ten] : `${EN_TENS[ten]} ${EN_ONES[one]}`;
}

function threeDigitsEn(n: number): string {
  const hundred = Math.floor(n / 100);
  const rem = n % 100;
  if (hundred === 0) return twoDigitsEn(rem);
  if (rem === 0) return `${EN_ONES[hundred]} Hundred`;
  return `${EN_ONES[hundred]} Hundred ${twoDigitsEn(rem)}`;
}

/**
 * Converts a positive PKR integer into Pakistani English words (Thousand, Lakh, Crore).
 */
export function amountToEnglishWords(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return 'Invalid amount';
  const whole = Math.round(amount);
  if (whole === 0) return 'Zero Rupees';

  const parts: string[] = [];
  const crore = Math.floor(whole / 10_000_000);
  let rem = whole % 10_000_000;
  const lakh = Math.floor(rem / 100_000);
  rem = rem % 100_000;
  const thousand = Math.floor(rem / 1_000);
  const rest = rem % 1_000;

  if (crore > 0) parts.push(`${threeDigitsEn(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsEn(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsEn(thousand)} Thousand`);
  if (rest > 0) parts.push(threeDigitsEn(rest));

  return `${parts.join(' ')} Rupees`;
}

const UR_UNDER_100: Record<number, string> = {
  0: 'صفر',
  1: 'ایک',
  2: 'دو',
  3: 'تین',
  4: 'چار',
  5: 'پانچ',
  6: 'چھ',
  7: 'سات',
  8: 'آٹھ',
  9: 'نو',
  10: 'دس',
  11: 'گیارہ',
  12: 'بارہ',
  13: 'تیرہ',
  14: 'چودہ',
  15: 'پندرہ',
  16: 'سولہ',
  17: 'سترہ',
  18: 'اٹھارہ',
  19: 'انیس',
  20: 'بیس',
  21: 'اکیس',
  22: 'بائیس',
  23: 'تئیس',
  24: 'چوبیس',
  25: 'پچیس',
  26: 'چھبیس',
  27: 'ستائیس',
  28: 'اٹھائیس',
  29: 'انتیس',
  30: 'تیس',
  31: 'اکتیس',
  32: 'بتیس',
  33: 'تینتیس',
  34: 'چونتیس',
  35: 'پینتیس',
  36: 'چھتیس',
  37: 'سینتیس',
  38: 'اڑتیس',
  39: 'انتالیس',
  40: 'چالیس',
  41: 'اکتالیس',
  42: 'بیالیس',
  43: 'تینتالیس',
  44: 'چوالیس',
  45: 'پینتالیس',
  46: 'چھیالیس',
  47: 'سینتالیس',
  48: 'اڑتالیس',
  49: 'انچاس',
  50: 'پچاس',
  51: 'اکاون',
  52: 'باون',
  53: 'ترپن',
  54: 'چون',
  55: 'پچپن',
  56: 'چھپن',
  57: 'ستاون',
  58: 'اٹھاون',
  59: 'انسٹھ',
  60: 'ساٹھ',
  61: 'اکسٹھ',
  62: 'باسٹھ',
  63: 'ترسٹھ',
  64: 'چونسٹھ',
  65: 'پینسٹھ',
  66: 'چھیاسٹھ',
  67: 'سڑسٹھ',
  68: 'اڑسٹھ',
  69: 'انہتر',
  70: 'ستر',
  71: 'اکہتر',
  72: 'بہتر',
  73: 'تہتر',
  74: 'چوہتر',
  75: 'پچہتر',
  76: 'چھہتر',
  77: 'ستتر',
  78: 'اٹھہتر',
  79: 'اناسی',
  80: 'اسی',
  81: 'اکیاسی',
  82: 'بیاسی',
  83: 'تراسی',
  84: 'چوراسی',
  85: 'پچاسی',
  86: 'چھیاسی',
  87: 'ستاسی',
  88: 'اٹھاسی',
  89: 'نواسی',
  90: 'نوے',
  91: 'اکیانوے',
  92: 'بانوے',
  93: 'ترانوے',
  94: 'چورانوے',
  95: 'پچانوے',
  96: 'چھیانوے',
  97: 'ستانوے',
  98: 'اٹھانوے',
  99: 'ننانوے',
};

function threeDigitsUr(n: number): string {
  const hundred = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (hundred > 0) parts.push(`${UR_UNDER_100[hundred]} سو`);
  if (rem > 0) parts.push(UR_UNDER_100[rem] ?? String(rem));
  return parts.join(' ');
}

/**
 * Converts a positive PKR integer into Urdu words (ہزار، لاکھ، کروڑ).
 */
export function amountToUrduWords(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return 'غلط رقم';
  const whole = Math.round(amount);
  if (whole === 0) return 'صفر روپے';

  const parts: string[] = [];
  const crore = Math.floor(whole / 10_000_000);
  let rem = whole % 10_000_000;
  const lakh = Math.floor(rem / 100_000);
  rem = rem % 100_000;
  const thousand = Math.floor(rem / 1_000);
  const rest = rem % 1_000;

  if (crore > 0) parts.push(`${threeDigitsUr(crore)} کروڑ`);
  if (lakh > 0) parts.push(`${UR_UNDER_100[lakh] ?? threeDigitsUr(lakh)} لاکھ`);
  if (thousand > 0) parts.push(`${UR_UNDER_100[thousand] ?? threeDigitsUr(thousand)} ہزار`);
  if (rest > 0) parts.push(threeDigitsUr(rest));

  return `${parts.join(' ')} روپے`;
}

export function formatPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `PKR ${safe.toLocaleString('en-PK')}`;
}
