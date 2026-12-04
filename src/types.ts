export type Language = 'en' | 'ur';
export type AppTheme = 'light' | 'dark' | 'system';
export type ReminderLanguage = 'ur' | 'roman_ur' | 'en';
export type ReminderTone = 'gentle' | 'firm';
export type ReminderStatus = 'approved' | 'sent';
export type EntryType = 'credit' | 'payment' | 'reversal';
export type EntrySource = 'quick-parser' | 'voice' | 'text' | 'manual' | 'demo' | 'reversal';
export type ParsedIntent = 'credit' | 'payment' | 'unknown';
export type ScreenTab = 'home' | 'customers' | 'reminders' | 'dashboard' | 'evaluation' | 'about';
export type SpeechRecognitionLanguage = 'ur-PK' | 'en-PK' | 'en-US';

export interface ShopProfile {
  uid: string;
  displayName: string;
  shopName: string;
  language: Language;
  overdueDaysThreshold: number;
  reminderTone: ReminderTone;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface Customer {
  id: string;
  ownerId: string;
  name: string;
  urduName: string;
  phone: string;
  aliases: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface LedgerEntry {
  id: string;
  ownerId: string;
  customerId: string;
  customerName: string;
  type: EntryType;
  amountPkr: number;
  items: string;
  transcript: string;
  source: EntrySource;
  confidence: number;
  reversesEntryId: string;
  reversesType: 'credit' | 'payment' | 'none';
  entryDateMs: number;
  createdAtMs: number;
}

export interface ReminderRecord {
  id: string;
  ownerId: string;
  customerId: string;
  customerName: string;
  phone: string;
  amountPkr: number;
  daysOverdue: number;
  language: ReminderLanguage;
  tone: ReminderTone;
  message: string;
  deliveryMethod: 'whatsapp' | 'clipboard';
  status: ReminderStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DailyCheckSummary {
  checkedAtMs: number;
  thresholdDays: number;
  overdueCount: number;
  totalOverduePkr: number;
  topOverdueCustomerName: string | null;
  topOverdueAmountPkr: number;
}

export interface AuditLog {
  id: string;
  ownerId: string;
  action:
    | 'entry_created'
    | 'entry_reversed'
    | 'customer_created'
    | 'demo_seeded'
    | 'reminder_approved'
    | 'settings_updated';
  targetId: string;
  summary: string;
  createdAtMs: number;
}

export interface ParsedEntryResponse {
  intent: ParsedIntent;
  customer_name: string;
  amount_pkr: number;
  items: string;
  confidence: number;
  transcript: string;
  source?: EntrySource;
  used_model?: string;
  fallback_used?: boolean;
  cached?: boolean;
}

export interface CustomerMatchCandidate {
  customer: Customer;
  score: number;
  matchedOn: 'exact' | 'alias' | 'prefix' | 'fuzzy';
}

export interface CustomerMatchResult {
  status: 'matched' | 'ambiguous' | 'new_customer';
  bestMatch: Customer | null;
  candidates: CustomerMatchCandidate[];
}

export interface CustomerSummary {
  customer: Customer;
  balancePkr: number;
  totalCreditPkr: number;
  totalPaymentPkr: number;
  entryCount: number;
  onTimePaymentsCount: number;
  lastEntryMs: number | null;
  oldestUnpaidMs: number | null;
  daysUnpaid: number;
  isOverdue: boolean;
}

export interface TodaySummary {
  creditPkr: number;
  paymentPkr: number;
  entryCount: number;
  entries: LedgerEntry[];
}

export interface DashboardMetrics {
  totalOutstandingPkr: number;
  overdueCount: number;
  collectedThisWeekPkr: number;
  activeDebtorsCount: number;
  topDebtors: CustomerSummary[];
  overdueCustomers: CustomerSummary[];
  customerSummaries: CustomerSummary[];
  todaySummary: TodaySummary;
  reversedEntryIds: Set<string>;
}
