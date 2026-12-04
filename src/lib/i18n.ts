import type { Language } from '../types';

export interface Translations {
  appTitle: string;
  tagline: string;
  footerPromise: string;
  signInTitle: string;
  signInSubtitle: string;
  signInButton: string;
  signingIn: string;
  signOut: string;
  previewBadge: string;
  navHome: string;
  navCustomers: string;
  navReminders: string;
  navDashboard: string;
  voicePromptTitle: string;
  voicePromptHint: string;
  tapToSpeak: string;
  recordingNow: string;
  tapToStop: string;
  analyzingVoice: string;
  orTypeEntry: string;
  typePlaceholder: string;
  parseButton: string;
  parsing: string;
  manualFallbackButton: string;
  manualEntryTitle: string;
  sampleCommandsLabel: string;
  todaySummary: string;
  todayCredit: string;
  todayPayment: string;
  todayEntries: string;
  noEntriesToday: string;
  confirmEntryTitle: string;
  clarifyTitle: string;
  clarifySubtitle: string;
  customerLabel: string;
  newCustomerTag: string;
  phoneOptional: string;
  entryTypeLabel: string;
  creditLabel: string;
  paymentLabel: string;
  reversalLabel: string;
  amountDigitsLabel: string;
  amountWordsLabel: string;
  itemsLabel: string;
  transcriptLabel: string;
  confirmSaveButton: string;
  saving: string;
  cancelButton: string;
  editOrManual: string;
  geminiErrorTitle: string;
  useManualFallback: string;
  micPermissionError: string;
  customersTitle: string;
  searchCustomersPlaceholder: string;
  filterAll: string;
  filterOverdue: string;
  filterSettled: string;
  addCustomer: string;
  loadDemoData: string;
  loadingDemo: string;
  demoLoadedToast: string;
  clearDemoData: string;
  clearingDemo: string;
  demoClearedToast: string;
  noCustomersTitle: string;
  noCustomersHint: string;
  overdueLabel: string;
  daysUnpaidSuffix: string;
  settledLabel: string;
  balanceLabel: string;
  backToCustomers: string;
  timelineTitle: string;
  auditTrailTitle: string;
  reverseEntry: string;
  reversedBadge: string;
  confirmReversalTitle: string;
  confirmReversalHint: string;
  confirmReversalAction: string;
  logEntryForCustomer: string;
  draftReminderShortcut: string;
  remindersTitle: string;
  remindersSubtitle: string;
  settingsTitle: string;
  shopNameLabel: string;
  appLanguageLabel: string;
  themeTitle: string;
  themeLight: string;
  themeDark: string;
  themeSystem: string;
  toggleTheme: string;
  saveSettings: string;
  askMunshiTab: string;
  recordEntryTab: string;
  askMunshiHint: string;
  overdueThresholdLabel: string;
  daysLabel: string;
  reminderLangLabel: string;
  reminderToneLabel: string;
  toneGentle: string;
  toneFirm: string;
  langUrdu: string;
  langRomanUrdu: string;
  langEnglish: string;
  draftReminderButton: string;
  draftingReminder: string;
  approveButton: string;
  openWhatsAppLink: string;
  copyToClipboardButton: string;
  copiedBadge: string;
  noPhoneNote: string;
  approvedBadge: string;
  runDailyCheck: string;
  dailyCheckSummaryTitle: string;
  pastOnTimePaymentsLabel: string;
  noOverdueTitle: string;
  noOverdueHint: string;
  dashboardTitle: string;
  totalOutstanding: string;
  overdueCountLabel: string;
  collectedThisWeek: string;
  activeDebtors: string;
  topDebtorsTitle: string;
  aiSummaryTitle: string;
  refreshSummary: string;
  generatingSummary: string;
  recentAuditLogs: string;
  saveCustomer: string;
  customerNameInput: string;
  customerUrduInput: string;
  customerPhoneInput: string;
  customerAliasesInput: string;
  undoButton: string;
  undoing: string;
  entryReversedToast: string;
  floatingMicLabel: string;
  stopRecordingLabel: string;
  clearFiltersButton: string;
  goToHomeButton: string;
  openSettingsButton: string;
  retryButton: string;
  dismissButton: string;
  redraftButton: string;
  parseTimeoutError: string;
  parseFailedError: string;
  voiceProcessError: string;
  summaryTimeoutError: string;
  summaryFailedError: string;
  draftTimeoutNote: string;
  draftFallbackNote: string;
  clipboardErrorNote: string;
  validationInvalidAmount: string;
  validationMissingCustomer: string;
  validationDuplicateEntry: string;
  sourceVoice: string;
  sourceText: string;
  sourceManual: string;
  sourceDemo: string;
  sourceReversal: string;
  paidUpLabel: string;
  firestoreSyncError: string;
  stageUploading: string;
  stageTranscribing: string;
  stageUnderstanding: string;
  recordingLimitNote: string;
  errorCodeLabel: string;
  retryAfterPrefix: string;
  voiceKeptHint: string;
  generateSummaryButton: string;
  summaryPromptHint: string;
  diagnosticsTitle: string;
  runDiagnosticsButton: string;
  runningDiagnostics: string;
  diagnosticsOkLabel: string;
  diagnosticsFailedLabel: string;
  diagnosticsTimeLabel: string;
  diagnosticsModelLabel: string;
  diagnosticsModelsTriedLabel: string;
  diagnosticsFallbackUsedLabel: string;
  diagnosticsErrorLabel: string;
  navEvaluation: string;
  sourceQuickParser: string;
  freeQuickParserBadge: string;
  speechLangLabel: string;
  speechUnsupported: string;
  speechNoSpeech: string;
  speechNetworkError: string;
  speechPreviewIframeNote: string;
  openDeployedLinkLabel: string;
  liveTranscriptLabel: string;
  editableTranscriptHint: string;
  whichOneLabel: string;
  addNewCustomerPrefix: string;
  uncertainFieldHint: string;
  improveWithAiButton: string;
  improvingWithAi: string;
  improveAiFailedNote: string;
  summaryFallbackNote: string;
  draftBusyNote: string;
  aiLimitReachedNote: string;
  useGeminiAudioLabel: string;
  useGeminiAudioHint: string;
  aiCallsTodayLabel: string;
  privacyVoiceNote: string;
  evaluationTitle: string;
  evaluationSubtitle: string;
  rerunEvaluation: string;
  evalPassedLabel: string;
  evalPassRateLabel: string;
  evalPhraseLabel: string;
  evalExpectedLabel: string;
  evalActualLabel: string;
  evalStatusLabel: string;
  evalPassBadge: string;
  evalFailBadge: string;
  navAbout: string;
  aboutTitle: string;
  aboutSubtitle: string;
  replayIntro: string;
}

const en: Translations = {
  appTitle: 'Munshi',
  tagline: 'Voice-first udhaar ledger for shopkeepers',
  footerPromise: 'Every entry is confirmed by you.',
  signInTitle: 'Keep your shop khata accurate by voice',
  signInSubtitle:
    'Record credit and payments in Urdu, Roman Urdu, or English. Munshi checks every match and waits for your confirmation before saving.',
  signInButton: 'Sign in with Google',
  signingIn: 'Signing in…',
  signOut: 'Sign out',
  previewBadge: 'Preview',
  navHome: 'Home',
  navCustomers: 'Customers',
  navReminders: 'Reminders',
  navDashboard: 'Dashboard',
  voicePromptTitle: 'Record or type an udhaar entry',
  voicePromptHint: 'Speak in Urdu, Roman Urdu, or English (e.g. "Tariq bhai 1500 cheeni udhaar")',
  askMunshiTab: 'Ask a question',
  recordEntryTab: 'Record entry',
  askMunshiHint: 'Ask about balances, top debtors, overdue accounts, or totals (e.g. "Ahmed ka kitna baqaya hai?")',
  tapToSpeak: 'Tap to Speak',
  recordingNow: 'Listening… Tap to finish',
  tapToStop: 'Tap to stop',
  analyzingVoice: 'Transcribing and checking customer…',
  orTypeEntry: 'Or type an entry',
  typePlaceholder: 'e.g. Bilal ne 2000 cash wapsi diye',
  parseButton: 'Check Entry',
  parsing: 'Checking…',
  manualFallbackButton: 'Enter Manually',
  manualEntryTitle: 'Manual Ledger Entry',
  sampleCommandsLabel: 'Quick examples',
  todaySummary: "Today's Summary",
  todayCredit: 'Credit Given',
  todayPayment: 'Payments Collected',
  todayEntries: 'Entries Confirmed',
  noEntriesToday: 'No entries confirmed today yet. Speak or type an entry above.',
  confirmEntryTitle: 'Confirm Entry Before Saving',
  clarifyTitle: 'Please clarify before saving',
  clarifySubtitle: 'Munshi never guesses when a name or amount is uncertain.',
  customerLabel: 'Customer',
  newCustomerTag: 'New Customer',
  phoneOptional: 'WhatsApp phone (optional, e.g. 03001234567)',
  entryTypeLabel: 'Entry Type',
  creditLabel: 'Udhaar (Credit)',
  paymentLabel: 'Wapsi (Payment)',
  reversalLabel: 'Reversal',
  amountDigitsLabel: 'Amount (Digits)',
  amountWordsLabel: 'Amount (In Words)',
  itemsLabel: 'Items / Note',
  transcriptLabel: 'Heard / Typed',
  confirmSaveButton: 'Confirm & Save Entry',
  saving: 'Saving…',
  cancelButton: 'Cancel',
  editOrManual: 'Edit Manually',
  geminiErrorTitle: 'Could not reach AI parser',
  useManualFallback: 'Use Manual Entry Instead',
  micPermissionError: 'Microphone access was blocked or unavailable. You can type or enter manually below.',
  customersTitle: 'Customers',
  searchCustomersPlaceholder: 'Search name, Urdu name, or alias…',
  filterAll: 'All',
  filterOverdue: 'Overdue',
  filterSettled: 'Settled',
  addCustomer: 'Add Customer',
  loadDemoData: 'Load demo data',
  loadingDemo: 'Loading demo…',
  demoLoadedToast: 'Loaded 10 demo customers and 30 entries (3 overdue).',
  clearDemoData: 'Clear demo data',
  clearingDemo: 'Clearing demo…',
  demoClearedToast: 'Cleared all demo customers and entries.',
  noCustomersTitle: 'Your ledger is empty',
  noCustomersHint: 'Record your first entry on Home, add a customer, or load demo data to explore.',
  overdueLabel: 'Overdue',
  daysUnpaidSuffix: 'd unpaid',
  settledLabel: 'Settled',
  balanceLabel: 'Balance',
  backToCustomers: 'All Customers',
  timelineTitle: 'Immutable Entry Timeline',
  auditTrailTitle: 'Audit Log',
  reverseEntry: 'Reverse Entry',
  reversedBadge: 'Reversed',
  confirmReversalTitle: 'Create Reversal Entry?',
  confirmReversalHint:
    'Ledger entries are never edited or deleted. This appends an offsetting reversal entry and audit log record.',
  confirmReversalAction: 'Confirm Reversal',
  logEntryForCustomer: 'New Entry',
  draftReminderShortcut: 'Draft Reminder',
  remindersTitle: 'Collections Agent',
  remindersSubtitle: 'Overdue customers sorted by amount owed. Review, edit, and approve reminders.',
  settingsTitle: 'Settings',
  shopNameLabel: 'Shop Name',
  appLanguageLabel: 'App Language',
  themeTitle: 'Display Theme',
  themeLight: 'Light (Day)',
  themeDark: 'Dark (Night)',
  themeSystem: 'System Auto',
  toggleTheme: 'Toggle Theme',
  saveSettings: 'Save Settings',
  overdueThresholdLabel: 'Overdue after',
  daysLabel: 'days',
  reminderLangLabel: 'Message language',
  reminderToneLabel: 'Tone',
  toneGentle: 'Gentle',
  toneFirm: 'Firm',
  langUrdu: 'Urdu',
  langRomanUrdu: 'Roman Urdu',
  langEnglish: 'English',
  draftReminderButton: 'Draft reminder',
  draftingReminder: 'Drafting…',
  approveButton: 'Approve',
  openWhatsAppLink: 'Open WhatsApp',
  copyToClipboardButton: 'Copy to clipboard',
  copiedBadge: 'Copied!',
  noPhoneNote: 'No phone number on file',
  approvedBadge: 'Approved & saved',
  runDailyCheck: 'Run daily check',
  dailyCheckSummaryTitle: 'Daily Collections Check',
  pastOnTimePaymentsLabel: 'past on-time payments',
  noOverdueTitle: 'No overdue customers',
  noOverdueHint: 'Everyone is within your threshold. Adjust days in Settings if needed.',
  dashboardTitle: 'Shop Dashboard',
  totalOutstanding: 'Total Outstanding',
  overdueCountLabel: 'Overdue Count',
  collectedThisWeek: 'Collected This Week',
  activeDebtors: 'Active Accounts',
  topDebtorsTitle: 'Top 5 Debtors',
  aiSummaryTitle: 'Munshi 3-Sentence Summary',
  refreshSummary: 'Refresh Summary',
  generatingSummary: 'Summarizing ledger…',
  recentAuditLogs: 'Recent Audit Log',
  saveCustomer: 'Save Customer',
  customerNameInput: 'Customer Name',
  customerUrduInput: 'Urdu Name (optional)',
  customerPhoneInput: 'WhatsApp Phone (e.g. 03001234567)',
  customerAliasesInput: 'Aliases (comma-separated, e.g. Tariq bhai, Chacha)',
  undoButton: 'Undo',
  undoing: 'Undoing…',
  entryReversedToast: 'Entry reversed with an immutable reversal record.',
  floatingMicLabel: 'Speak entry',
  stopRecordingLabel: 'Stop recording',
  clearFiltersButton: 'Clear search & filters',
  goToHomeButton: 'Record on Home',
  openSettingsButton: 'Open Settings',
  retryButton: 'Retry',
  dismissButton: 'Dismiss',
  redraftButton: 'Redraft',
  parseTimeoutError: 'AI parser timed out after 60s. You can use Manual Entry below.',
  parseFailedError: 'Could not parse entry automatically.',
  voiceProcessError: 'Failed to process voice note.',
  summaryTimeoutError: 'Summary request timed out. Tap Retry or Refresh Summary.',
  summaryFailedError: 'Could not generate AI summary.',
  draftTimeoutNote: 'AI draft timed out — editable template loaded below.',
  draftFallbackNote: 'AI draft unavailable — you can edit the message below.',
  clipboardErrorNote: 'Could not access clipboard automatically. Please select and copy the text above.',
  validationInvalidAmount: 'Amount must be greater than 0 PKR.',
  validationMissingCustomer: 'Customer name is required.',
  validationDuplicateEntry:
    'Possible duplicate: an identical amount was already saved for this customer within the last 2 minutes.',
  sourceVoice: 'Voice',
  sourceText: 'Text',
  sourceManual: 'Manual',
  sourceDemo: 'Demo',
  sourceReversal: 'Reversal',
  paidUpLabel: 'Paid / Settled',
  firestoreSyncError: 'Could not sync with ledger database. Check your connection and try again.',
  stageUploading: 'Uploading',
  stageTranscribing: 'Transcribing',
  stageUnderstanding: 'Understanding',
  recordingLimitNote: 'Max 30s per voice note',
  errorCodeLabel: 'Error code',
  retryAfterPrefix: 'Retry available in',
  voiceKeptHint: 'Your recording is kept safe — tap Retry, type above, or use Manual Entry.',
  generateSummaryButton: 'Generate Summary',
  summaryPromptHint: 'Tap Generate Summary to create a 3-sentence AI overview of your current khata.',
  diagnosticsTitle: 'AI Connection Diagnostics',
  runDiagnosticsButton: 'Run diagnostics',
  runningDiagnostics: 'Running check…',
  diagnosticsOkLabel: 'OK',
  diagnosticsFailedLabel: 'Failed',
  diagnosticsTimeLabel: 'Response time',
  diagnosticsModelLabel: 'Model used',
  diagnosticsModelsTriedLabel: 'Models tried',
  diagnosticsFallbackUsedLabel: 'Fallback used',
  diagnosticsErrorLabel: 'Details',
  navEvaluation: 'Evaluation',
  sourceQuickParser: 'Free quick parser',
  freeQuickParserBadge: 'Free quick parser',
  speechLangLabel: 'Voice language',
  speechUnsupported: 'Voice works best in Chrome or Edge. You can type instead.',
  speechNoSpeech: 'No speech was detected. Please speak closer to the mic or type below.',
  speechNetworkError: 'Browser speech service hit a network error. You can type or enter manually below.',
  speechPreviewIframeNote: 'Preview iframe may block microphone access — open the deployed link:',
  openDeployedLinkLabel: 'Open deployed link',
  liveTranscriptLabel: 'Listening live',
  editableTranscriptHint: 'Fix any words above if needed, then tap Check Entry.',
  whichOneLabel: 'Which one?',
  addNewCustomerPrefix: 'Add new customer:',
  uncertainFieldHint: 'Low confidence — please check',
  improveWithAiButton: 'Improve with AI',
  improvingWithAi: 'Improving…',
  improveAiFailedNote: 'AI unavailable, using quick parser.',
  summaryFallbackNote: 'AI is busy — showing quick grounded summary.',
  draftBusyNote: 'AI is busy — using free editable template below.',
  aiLimitReachedNote: 'AI limit reached, using free mode',
  useGeminiAudioLabel: 'Use Gemini audio (uses quota)',
  useGeminiAudioHint: 'OFF by default. When off, Munshi uses browser speech recognition and the free quick parser.',
  aiCallsTodayLabel: 'AI calls today',
  privacyVoiceNote: "Voice recognition uses your browser's speech service. Audio is not stored by Munshi.",
  evaluationTitle: 'Quick Parser Evaluation',
  evaluationSubtitle: '20 free local test phrases evaluated deterministically for intent, amount, and customer matching.',
  rerunEvaluation: 'Re-run Evaluation',
  evalPassedLabel: 'Passed',
  evalPassRateLabel: 'Pass Rate',
  evalPhraseLabel: 'Test Phrase',
  evalExpectedLabel: 'Expected',
  evalActualLabel: 'Parsed',
  evalStatusLabel: 'Status',
  evalPassBadge: 'PASS',
  evalFailBadge: 'FAIL',
  navAbout: 'About',
  aboutTitle: 'About Awaaz',
  aboutSubtitle: 'Your voice, turned into action — voice-first khata built for speed, accuracy, and trust.',
  replayIntro: 'Replay intro',
};

const ur: Translations = {
  appTitle: 'منشی',
  tagline: 'دکانداروں کے لیے آواز سے چلنے والا ادھار کھاتہ',
  footerPromise: 'ہر اندراج کی تصدیق آپ خود کرتے ہیں۔',
  signInTitle: 'اپنی دکان کا کھاتہ آواز سے درست رکھیں',
  signInSubtitle:
    'اردو، رومن اردو یا انگریزی میں ادھار اور واپسی درج کریں۔ منشی ہر نام کی جانچ کر کے آپ کی تصدیق کے بعد ہی محفوظ کرتا ہے۔',
  signInButton: 'گوگل سے سائن ان کریں',
  signingIn: 'سائن ان ہو رہا ہے…',
  signOut: 'سائن آؤٹ',
  previewBadge: 'پریویو',
  navHome: 'ہوم',
  navCustomers: 'گاہک',
  navReminders: 'یاددہانی',
  navDashboard: 'ڈیش بورڈ',
  voicePromptTitle: 'ادھار یا واپسی درج کریں',
  voicePromptHint: 'اردو، رومن اردو یا انگریزی میں بولیں (مثلاً: طارق بھائی 1500 چینی ادھار)',
  askMunshiTab: 'سوال پوچھیں',
  recordEntryTab: 'اندراج درج کریں',
  askMunshiHint: 'بقایا جات، سرفہرست ادھاریوں یا کل رقم کے بارے میں پوچھیں (مثلاً: "طارق بھائی کا کتنا بقایا ہے؟")',
  tapToSpeak: 'بولنے کے لیے دبائیں',
  recordingNow: 'سن رہا ہے… ختم کرنے کے لیے دبائیں',
  tapToStop: 'روکنے کے لیے دبائیں',
  analyzingVoice: 'آواز سمجھی جا رہی ہے اور گاہک چیک ہو رہا ہے…',
  orTypeEntry: 'یا لکھ کر درج کریں',
  typePlaceholder: 'مثلاً: بلال نے 2000 کیش واپسی دیے',
  parseButton: 'اندراج چیک کریں',
  parsing: 'جانچ ہو رہی ہے…',
  manualFallbackButton: 'خود درج کریں',
  manualEntryTitle: 'دستی کھاتہ اندراج',
  sampleCommandsLabel: 'مثالیں',
  todaySummary: 'آج کا خلاصہ',
  todayCredit: 'آج کا ادھار',
  todayPayment: 'آج کی وصولی',
  todayEntries: 'تصدیق شدہ اندراجات',
  noEntriesToday: 'آج ابھی تک کوئی اندراج محفوظ نہیں ہوا۔ اوپر بول کر یا لکھ کر شروع کریں۔',
  confirmEntryTitle: 'محفوظ کرنے سے پہلے تصدیق کریں',
  clarifyTitle: 'محفوظ کرنے سے پہلے وضاحت کریں',
  clarifySubtitle: 'جب نام یا رقم واضح نہ ہو تو منشی اندازہ نہیں لگاتا۔',
  customerLabel: 'گاہک',
  newCustomerTag: 'نیا گاہک',
  phoneOptional: 'واٹس ایپ نمبر (اختیاری، مثلاً 03001234567)',
  entryTypeLabel: 'اندراج کی قسم',
  creditLabel: 'ادھار دیا',
  paymentLabel: 'وصولی / واپسی',
  reversalLabel: 'واپسی اندراج',
  amountDigitsLabel: 'رقم (ہندسوں میں)',
  amountWordsLabel: 'رقم (الفاظ میں)',
  itemsLabel: 'اشیاء / تفصیل',
  transcriptLabel: 'سنا / لکھا گیا متن',
  confirmSaveButton: 'تصدیق اور محفوظ کریں',
  saving: 'محفوظ ہو رہا ہے…',
  cancelButton: 'منسوخ کریں',
  editOrManual: 'خود تبدیل کریں',
  geminiErrorTitle: 'اے آئی سروس سے رابطہ نہیں ہو سکا',
  useManualFallback: 'دستی اندراج استعمال کریں',
  micPermissionError: 'مائیکروفون کی اجازت دستیاب نہیں۔ آپ نیچے لکھ کر یا دستی طور پر درج کر سکتے ہیں۔',
  customersTitle: 'گاہک',
  searchCustomersPlaceholder: 'نام یا عرفیت تلاش کریں…',
  filterAll: 'تمام',
  filterOverdue: 'زائد المیعاد',
  filterSettled: 'صاف حساب',
  addCustomer: 'نیا گاہک',
  loadDemoData: 'ڈیمو ڈیٹا لوڈ کریں',
  loadingDemo: 'ڈیمو لوڈ ہو رہا ہے…',
  demoLoadedToast: '10 گاہک اور 30 اندراجات لوڈ ہو گئے (3 زائد المیعاد)۔',
  clearDemoData: 'ڈیمو ڈیٹا صاف کریں',
  clearingDemo: 'صفائی ہو رہی ہے…',
  demoClearedToast: 'تمام ڈیمو گاہک اور اندراجات ہٹا دیے گئے۔',
  noCustomersTitle: 'آپ کا کھاتہ خالی ہے',
  noCustomersHint: 'ہوم اسکرین سے پہلا اندراج کریں یا ڈیمو ڈیٹا لوڈ کریں۔',
  overdueLabel: 'زائد المیعاد',
  daysUnpaidSuffix: 'دن بقایا',
  settledLabel: 'حساب برابر',
  balanceLabel: 'بقایا رقم',
  backToCustomers: 'تمام گاہک',
  timelineTitle: 'مستقل اندراجات کی تاریخ',
  auditTrailTitle: 'آڈٹ لاگ',
  reverseEntry: 'اندراج الٹ کریں',
  reversedBadge: 'الٹ شدہ',
  confirmReversalTitle: 'الٹ اندراج بنائیں؟',
  confirmReversalHint:
    'کھاتے کے اندراجات کبھی حذف یا تبدیل نہیں ہوتے۔ اس سے غلطی درست کرنے کے لیے نیا الٹ اندراج شامل ہوگا۔',
  confirmReversalAction: 'الٹ اندراج کی تصدیق کریں',
  logEntryForCustomer: 'نیا اندراج',
  draftReminderShortcut: 'یاددہانی لکھیں',
  remindersTitle: 'وصولی ایجنٹ',
  remindersSubtitle: 'زائد المیعاد گاہک بقایا رقم کے مطابق۔ پیغام دیکھیں، ترمیم کریں اور منظور کریں۔',
  settingsTitle: 'ترتیبات',
  shopNameLabel: 'دکان کا نام',
  appLanguageLabel: 'ایپ کی زبان',
  themeTitle: 'ڈسپلے تھیم',
  themeLight: 'روشن (دن)',
  themeDark: 'تاریک (رات)',
  themeSystem: 'خودکار (سسٹم)',
  toggleTheme: 'تھیم تبدیل کریں',
  saveSettings: 'ترتیبات محفوظ کریں',
  overdueThresholdLabel: 'زائد المیعاد حد',
  daysLabel: 'دن',
  reminderLangLabel: 'پیغام کی زبان',
  reminderToneLabel: 'لہجہ',
  toneGentle: 'نرم',
  toneFirm: 'سنجیدہ',
  langUrdu: 'اردو',
  langRomanUrdu: 'رومن اردو',
  langEnglish: 'انگریزی',
  draftReminderButton: 'یاددہانی لکھیں',
  draftingReminder: 'تیار ہو رہا ہے…',
  approveButton: 'منظور کریں',
  openWhatsAppLink: 'واٹس ایپ کھولیں',
  copyToClipboardButton: 'کلپ بورڈ پر کاپی کریں',
  copiedBadge: 'کاپی ہو گیا!',
  noPhoneNote: 'فون نمبر درج نہیں ہے',
  approvedBadge: 'منظور اور محفوظ شدہ',
  runDailyCheck: 'روزانہ چیک چلائیں',
  dailyCheckSummaryTitle: 'روزانہ وصولی چیک کا خلاصہ',
  pastOnTimePaymentsLabel: 'وقت پر ادائیگیاں',
  noOverdueTitle: 'کوئی زائد المیعاد گاہک نہیں',
  noOverdueHint: 'تمام گاہک مقررہ دنوں کے اندر ہیں۔',
  dashboardTitle: 'دکان ڈیش بورڈ',
  totalOutstanding: 'کل بقایا رقم',
  overdueCountLabel: 'زائد المیعاد گاہک',
  collectedThisWeek: 'اس ہفتے کی وصولی',
  activeDebtors: 'فعال کھاتے',
  topDebtorsTitle: 'سب سے زیادہ بقایا (ٹاپ 5)',
  aiSummaryTitle: 'منشی کا 3 جملوں کا خلاصہ',
  refreshSummary: 'خلاصہ تازہ کریں',
  generatingSummary: 'خلاصہ تیار ہو رہا ہے…',
  recentAuditLogs: 'حالیہ آڈٹ لاگ',
  saveCustomer: 'گاہک محفوظ کریں',
  customerNameInput: 'گاہک کا نام',
  customerUrduInput: 'اردو نام (اختیاری)',
  customerPhoneInput: 'واٹس ایپ نمبر (مثلاً 03001234567)',
  customerAliasesInput: 'عرفیت (کاما سے الگ کریں)',
  undoButton: 'واپس لیں',
  undoing: 'واپس لیا جا رہا ہے…',
  entryReversedToast: 'غلطی درست کرنے کے لیے مستقل الٹ اندراج محفوظ کر دیا گیا۔',
  floatingMicLabel: 'آواز سے اندراج',
  stopRecordingLabel: 'ریکارڈنگ روکیں',
  clearFiltersButton: 'تلاش اور فلٹر صاف کریں',
  goToHomeButton: 'ہوم پر اندراج کریں',
  openSettingsButton: 'ترتیبات کھولیں',
  retryButton: 'دوبارہ کوشش کریں',
  dismissButton: 'بند کریں',
  redraftButton: 'دوبارہ لکھیں',
  parseTimeoutError: 'اے آئی سروس نے 60 سیکنڈ میں جواب نہیں دیا۔ آپ نیچے دستی اندراج استعمال کر سکتے ہیں۔',
  parseFailedError: 'اندراج خودکار طور پر نہیں سمجھا جا سکا۔',
  voiceProcessError: 'وائس نوٹ پروسیس نہیں ہو سکا۔',
  summaryTimeoutError: 'خلاصہ تیار کرنے میں وقت زیادہ لگا۔ دوبارہ کوشش کریں۔',
  summaryFailedError: 'اے آئی خلاصہ تیار نہیں ہو سکا۔',
  draftTimeoutNote: 'اے آئی مسودہ تاخیر کا شکار ہوا — نیچے قابلِ ترمیم پیغام موجود ہے۔',
  draftFallbackNote: 'اے آئی دستیاب نہیں — آپ نیچے پیغام خود ترمیم کر سکتے ہیں۔',
  clipboardErrorNote: 'کلپ بورڈ تک خودکار رسائی نہ ہو سکی۔ براہ کرم اوپر سے پیغام کاپی کریں۔',
  validationInvalidAmount: 'رقم صفر روپے سے زیادہ ہونی چاہیے۔',
  validationMissingCustomer: 'گاہک کا نام ضروری ہے۔',
  validationDuplicateEntry:
    'ممکنہ دوہرا اندراج: پچھلے 2 منٹ میں اس گاہک کے لیے یہی رقم پہلے ہی محفوظ ہو چکی ہے۔',
  sourceVoice: 'آواز',
  sourceText: 'تحریر',
  sourceManual: 'دستی',
  sourceDemo: 'ڈیمو',
  sourceReversal: 'الٹ',
  paidUpLabel: 'حساب برابر / ادا شدہ',
  firestoreSyncError: 'کھاتہ ڈیٹا بیس سے رابطہ نہیں ہو سکا۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔',
  stageUploading: 'اپ لوڈ',
  stageTranscribing: 'آواز کی تحریر',
  stageUnderstanding: 'اندراج کی سمجھ',
  recordingLimitNote: 'زیادہ سے زیادہ 30 سیکنڈ',
  errorCodeLabel: 'خرابی کا کوڈ',
  retryAfterPrefix: 'دوبارہ کوشش دستیاب ہے',
  voiceKeptHint: 'آپ کی ریکارڈنگ محفوظ ہے — دوبارہ کوشش کریں، اوپر لکھیں یا دستی اندراج استعمال کریں۔',
  generateSummaryButton: 'خلاصہ بنائیں',
  summaryPromptHint: 'اپنے کھاتے کا 3 جملوں کا اے آئی خلاصہ دیکھنے کے لیے خلاصہ بنائیں دبائیں۔',
  diagnosticsTitle: 'اے آئی کنکشن تشخیص',
  runDiagnosticsButton: 'تشخیص چلائیں',
  runningDiagnostics: 'جانچ ہو رہی ہے…',
  diagnosticsOkLabel: 'درست',
  diagnosticsFailedLabel: 'ناکام',
  diagnosticsTimeLabel: 'جوابی وقت',
  diagnosticsModelLabel: 'استعمال شدہ ماڈل',
  diagnosticsModelsTriedLabel: 'آزمائے گئے ماڈلز',
  diagnosticsFallbackUsedLabel: 'بیک اپ ماڈل',
  diagnosticsErrorLabel: 'تفصیل',
  navEvaluation: 'جانچ',
  sourceQuickParser: 'مفت فوری پارسر',
  freeQuickParserBadge: 'مفت فوری پارسر',
  speechLangLabel: 'آواز کی زبان',
  speechUnsupported: 'آواز کروم یا ایج براؤزر میں بہترین کام کرتی ہے۔ آپ نیچے لکھ کر بھی درج کر سکتے ہیں۔',
  speechNoSpeech: 'آواز سنائی نہیں دی۔ مائیک کے قریب بولیں یا نیچے لکھیں۔',
  speechNetworkError: 'براؤزر کی اسپیچ سروس میں نیٹ ورک خرابی آئی۔ آپ نیچے لکھ کر یا دستی اندراج کر سکتے ہیں۔',
  speechPreviewIframeNote: 'اگر پریویو میں مائیکروفون بلاک ہو تو آواز کے لیے اصل لنک کھولیں:',
  openDeployedLinkLabel: 'اصل لنک کھولیں',
  liveTranscriptLabel: 'لائیو تحریر',
  editableTranscriptHint: 'اگر ضرورت ہو تو متن درست کریں اور اندراج چیک کریں دبائیں۔',
  whichOneLabel: 'ان میں سے کون؟',
  addNewCustomerPrefix: 'نیا گاہک شامل کریں:',
  uncertainFieldHint: 'کم یقین — براہ کرم تصدیق کریں',
  improveWithAiButton: 'اے آئی سے بہتر بنائیں',
  improvingWithAi: 'بہتر بنایا جا رہا ہے…',
  improveAiFailedNote: 'اے آئی دستیاب نہیں — مفت فوری پارسر استعمال کیا جا رہا ہے۔',
  summaryFallbackNote: 'اے آئی مصروف ہے — فوری کھاتہ خلاصہ دکھایا جا رہا ہے۔',
  draftBusyNote: 'اے آئی مصروف ہے — نیچے مفت قابلِ ترمیم پیغام موجود ہے۔',
  aiLimitReachedNote: 'اے آئی کی حد پوری ہو گئی، مفت موڈ جاری ہے',
  useGeminiAudioLabel: 'جیمنائی آڈیو استعمال کریں (کوٹہ استعمال ہوگا)',
  useGeminiAudioHint: 'بنیادی طور پر بند ہے۔ بند ہونے پر براؤزر اسپیچ اور مفت فوری پارسر چلتا ہے۔',
  aiCallsTodayLabel: 'آج کے اے آئی کالز',
  privacyVoiceNote: 'آواز کی شناخت آپ کے براؤزر کی اسپیچ سروس استعمال کرتی ہے۔ منشی آڈیو محفوظ نہیں کرتا۔',
  evaluationTitle: 'فوری پارسر جانچ',
  evaluationSubtitle: '20 مفت مقامی جملوں کی جانچ: نیت، رقم اور گاہک کے نام کی درستی۔',
  rerunEvaluation: 'دوبارہ جانچ چلائیں',
  evalPassedLabel: 'کامیاب',
  evalPassRateLabel: 'کامیابی کی شرح',
  evalPhraseLabel: 'جملہ',
  evalExpectedLabel: 'متوقع',
  evalActualLabel: 'نتیجہ',
  evalStatusLabel: 'حالت',
  evalPassBadge: 'درست',
  evalFailBadge: 'غلط',
  navAbout: 'تعارف',
  aboutTitle: 'آواز کا تعارف',
  aboutSubtitle: 'آپ کی آواز، فوری عمل — رفتار، درستی اور اعتماد کے لیے آواز سے چلنے والا کھاتہ۔',
  replayIntro: 'تعارفی اینیمیشن دوبارہ دیکھیں',
};

export function getTranslations(lang: Language): Translations {
  return lang === 'ur' ? ur : en;
}
