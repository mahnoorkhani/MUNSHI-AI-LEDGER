import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  onSnapshot,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  BarChart3,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Info,
  Languages,
  Loader2,
  LogOut,
  Mic,
  Moon,
  RotateCcw,
  Settings,
  Square,
  Sun,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
} from './lib/firebase';
import {
  approveAndSaveReminder,
  clearDemoDataFromFirestore,
  confirmAndSaveEntry,
  createCustomerRecord,
  ensureShopProfile,
  reverseLedgerEntry,
  seedDemoDataToFirestore,
  updateShopSettings,
} from './lib/firestoreStore';
import { getTranslations } from './lib/i18n';
import { formatPkr } from './lib/numberToWords';
import {
  computeLedgerSummary,
  createDemoSeedData,
  normalizeReminderTone,
  runOverdueDailyCheck,
} from './lib/ledger';
import type {
  AppTheme,
  AuditLog,
  Customer,
  DailyCheckSummary,
  EntrySource,
  Language,
  LedgerEntry,
  ReminderLanguage,
  ReminderRecord,
  ReminderTone,
  ScreenTab,
  ShopProfile,
} from './types';
import { SignInScreen } from './components/SignInScreen';
import { HomeScreen } from './components/HomeScreen';
import { CustomersScreen } from './components/CustomersScreen';
import { CustomerDetailScreen } from './components/CustomerDetailScreen';
import { RemindersScreen } from './components/RemindersScreen';
import { DashboardScreen } from './components/DashboardScreen';
import { EvaluationScreen } from './components/EvaluationScreen';
import { AboutScreen } from './components/AboutScreen';
import { SettingsModal } from './components/SettingsModal';
import { SPLASH_INTRO_CONFIG, SplashIntro } from './components/SplashIntro';
import { type AiUsageStats, extractAiUsageFromPayload } from './lib/apiClient';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export default function App() {
  const isAutostartPreview = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [authReady, setAuthReady] = useState(isAutostartPreview);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [lang, setLang] = useState<Language>('en');
  const [activeTab, setActiveTab] = useState<ScreenTab>('home');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [preselectedCustomer, setPreselectedCustomer] = useState<Customer | null>(null);

  const [profile, setProfile] = useState<ShopProfile>({
    uid: 'preview_owner',
    displayName: 'Shopkeeper',
    shopName: 'Al-Madina Kiryana Store',
    language: 'en',
    overdueDaysThreshold: 7,
    reminderTone: 'gentle',
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  });

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [checkNowMs, setCheckNowMs] = useState<number>(() => Date.now());
  const [dailyCheckSummary, setDailyCheckSummary] = useState<DailyCheckSummary | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [childModalOpen, setChildModalOpen] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [clearingDemo, setClearingDemo] = useState(false);
  const [useGeminiAudio, setUseGeminiAudio] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('munshi_use_gemini_audio') === 'true';
    } catch {
      return false;
    }
  });
  const [aiUsage, setAiUsage] = useState<AiUsageStats>({ used: 0, cap: 150 });

  const [floatingMicSignal, setFloatingMicSignal] = useState(0);
  const [voiceState, setVoiceState] = useState<{
    recording: boolean;
    parsing: boolean;
    seconds: number;
  }>({ recording: false, parsing: false, seconds: 0 });

  const [toastState, setToastState] = useState<{
    id: string;
    message: string;
    tone: 'success' | 'error';
    undoEntry?: LedgerEntry;
    undoing?: boolean;
  } | null>(null);
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('skip_intro') !== '1';
  });
  const [splashReplayKey, setSplashReplayKey] = useState(0);

  const [theme, setTheme] = useState<AppTheme>(() => {
    if (typeof window === 'undefined') return 'system';
    try {
      const saved = window.localStorage.getItem('munshi_theme');
      if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
    } catch {
      // Ignore storage read errors
    }
    return 'system';
  });

  const [resolvedDark, setResolvedDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const saved = window.localStorage.getItem('munshi_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    const apply = (isDark: boolean) => {
      setResolvedDark(isDark);
      if (isDark) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    };

    if (theme === 'dark') {
      apply(true);
    } else if (theme === 'light') {
      apply(false);
    } else {
      const media = window.matchMedia('(prefers-color-scheme: dark)');
      apply(media.matches);
      const listener = (e: MediaQueryListEvent) => apply(e.matches);
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    }
  }, [theme]);

  const handleSetTheme = useCallback((nextTheme: AppTheme) => {
    setTheme(nextTheme);
    try {
      window.localStorage.setItem('munshi_theme', nextTheme);
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const handleToggleTheme = useCallback(() => {
    setTheme(() => {
      const isDark = document.documentElement.classList.contains('dark');
      const next: AppTheme = isDark ? 'light' : 'dark';
      try {
        window.localStorage.setItem('munshi_theme', next);
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  const toastTimerRef = useRef<number | null>(null);

  const t = useMemo(() => getTranslations(lang), [lang]);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const usage = extractAiUsageFromPayload(data);
        if (usage) setAiUsage(usage);
      })
      .catch(() => {
        // Ignore initial health check error
      });
  }, []);

  const handleToggleGeminiAudio = useCallback((enabled: boolean) => {
    setUseGeminiAudio(enabled);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('munshi_use_gemini_audio', String(enabled));
      } catch {
        // Ignore storage write errors
      }
    }
  }, []);

  const handleAiUsageUpdate = useCallback((usage: AiUsageStats) => {
    setAiUsage(usage);
  }, []);

  useEffect(() => {
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (isAutostartPreview) return;

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const prof = await ensureShopProfile({
            uid: nextUser.uid,
            displayName: nextUser.displayName || nextUser.email || 'Shopkeeper',
            language: lang,
          });
          setProfile(prof);
          setLang(prof.language);
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Failed to load profile.');
        }
      } else {
        setCustomers([]);
        setEntries([]);
        setAuditLogs([]);
        setReminders([]);
      }
    });

    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAutostartPreview]);

  useEffect(() => {
    if (isAutostartPreview || !authReady || !user) {
      setDataLoading(false);
      return;
    }

    const uid = user.uid;
    let custLoaded = false;
    let entriesLoaded = false;
    setDataLoading(true);
    setFirestoreError(null);

    const markLoaded = () => {
      if (custLoaded && entriesLoaded) {
        setDataLoading(false);
      }
    };

    const onSyncError = (err: unknown) => {
      setDataLoading(false);
      setFirestoreError(err instanceof Error && err.message ? err.message : t.firestoreSyncError);
    };

    const unsubCust = onSnapshot(
      query(collection(db, 'users', uid, 'customers'), where('ownerId', '==', uid)),
      (snap) => {
        const list: Customer[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id ?? d.id),
            ownerId: String(data.ownerId ?? uid),
            name: String(data.name ?? ''),
            urduName: String(data.urduName ?? ''),
            phone: String(data.phone ?? ''),
            aliases: Array.isArray(data.aliases) ? data.aliases.map(String) : [],
            createdAtMs: toMillis(data.createdAt),
            updatedAtMs: toMillis(data.updatedAt),
          };
        });
        setCustomers(list);
        custLoaded = true;
        markLoaded();
      },
      onSyncError
    );

    const unsubEntries = onSnapshot(
      query(collection(db, 'users', uid, 'entries'), where('ownerId', '==', uid)),
      (snap) => {
        const list: LedgerEntry[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id ?? d.id),
              ownerId: String(data.ownerId ?? uid),
              customerId: String(data.customerId ?? ''),
              customerName: String(data.customerName ?? ''),
              type: (data.type === 'payment' || data.type === 'reversal'
                ? data.type
                : 'credit') as LedgerEntry['type'],
              amountPkr: Number(data.amountPkr ?? 0),
              items: String(data.items ?? ''),
              transcript: String(data.transcript ?? ''),
              source: (data.source === 'quick-parser' ||
              data.source === 'voice' ||
              data.source === 'text' ||
              data.source === 'manual' ||
              data.source === 'demo' ||
              data.source === 'reversal'
                ? data.source
                : 'manual') as LedgerEntry['source'],
              confidence: Number(data.confidence ?? 1),
              reversesEntryId: String(data.reversesEntryId ?? ''),
              reversesType: (data.reversesType === 'credit' || data.reversesType === 'payment'
                ? data.reversesType
                : 'none') as LedgerEntry['reversesType'],
              entryDateMs: toMillis(data.entryDate),
              createdAtMs: toMillis(data.createdAt),
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setEntries(list);
        entriesLoaded = true;
        markLoaded();
      },
      onSyncError
    );

    const unsubLogs = onSnapshot(
      query(collection(db, 'users', uid, 'auditLogs'), where('ownerId', '==', uid)),
      (snap) => {
        const list: AuditLog[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id ?? d.id),
              ownerId: String(data.ownerId ?? uid),
              action: data.action ?? 'entry_created',
              targetId: String(data.targetId ?? ''),
              summary: String(data.summary ?? ''),
              createdAtMs: toMillis(data.createdAt),
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAuditLogs(list);
      },
      onSyncError
    );

    const unsubReminders = onSnapshot(
      query(collection(db, 'users', uid, 'reminders'), where('ownerId', '==', uid)),
      (snap) => {
        const list: ReminderRecord[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id ?? d.id),
              ownerId: String(data.ownerId ?? uid),
              customerId: String(data.customerId ?? ''),
              customerName: String(data.customerName ?? ''),
              phone: String(data.phone ?? ''),
              amountPkr: Number(data.amountPkr ?? 0),
              daysOverdue: Number(data.daysOverdue ?? 0),
              language: (data.language === 'ur' || data.language === 'en'
                ? data.language
                : 'roman_ur') as ReminderLanguage,
              tone: normalizeReminderTone(data.tone),
              message: String(data.message ?? ''),
              deliveryMethod: (data.deliveryMethod === 'clipboard'
                ? 'clipboard'
                : 'whatsapp') as ReminderRecord['deliveryMethod'],
              status: (data.status === 'sent' ? 'sent' : 'approved') as ReminderRecord['status'],
              createdAtMs: toMillis(data.createdAt),
              updatedAtMs: toMillis(data.updatedAt),
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setReminders(list);
      },
      onSyncError
    );

    return () => {
      unsubCust();
      unsubEntries();
      unsubLogs();
      unsubReminders();
    };
  }, [isAutostartPreview, authReady, user, t.firestoreSyncError]);

  const metrics = useMemo(
    () => computeLedgerSummary(customers, entries, profile.overdueDaysThreshold, checkNowMs),
    [customers, entries, profile.overdueDaysThreshold, checkNowMs]
  );

  const selectedCustomerSummary = useMemo(
    () =>
      selectedCustomerId
        ? metrics.customerSummaries.find((s) => s.customer.id === selectedCustomerId) ?? null
        : null,
    [metrics.customerSummaries, selectedCustomerId]
  );

  const hasDemoData = useMemo(
    () =>
      customers.some((c) => c.id.startsWith('demo_')) ||
      entries.some(
        (e) => e.id.startsWith('demo_') || e.source === 'demo' || e.customerId.startsWith('demo_')
      ) ||
      auditLogs.some((l) => l.id.startsWith('demo_')) ||
      reminders.some((r) => r.id.startsWith('demo_') || r.customerId.startsWith('demo_')),
    [customers, entries, auditLogs, reminders]
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastState(null);
  }, []);

  const showToast = useCallback(
    (
      msg: string,
      options?: { tone?: 'success' | 'error'; undoEntry?: LedgerEntry; durationMs?: number }
    ) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToastState({
        id,
        message: msg,
        tone: options?.tone ?? 'success',
        undoEntry: options?.undoEntry,
        undoing: false,
      });
      const duration = options?.durationMs ?? (options?.undoEntry ? 8000 : 4000);
      toastTimerRef.current = window.setTimeout(() => {
        setToastState((prev) => (prev?.id === id ? null : prev));
        toastTimerRef.current = null;
      }, duration);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  const handleReplayIntro = useCallback(() => {
    setSplashReplayKey((k) => k + 1);
    setShowSplash(true);
  }, []);

  const handleToggleLang = async () => {
    const next: Language = lang === 'en' ? 'ur' : 'en';
    setLang(next);
    setProfile((prev) => ({ ...prev, language: next }));
    if (user && !isAutostartPreview) {
      await updateShopSettings(user.uid, {
        language: next,
        overdueDaysThreshold: profile.overdueDaysThreshold,
        reminderTone: profile.reminderTone,
      });
    }
  };

  const handleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSelectedCustomerId(null);
    setActiveTab('home');
  };

  const handleConfirmEntry = async (payload: {
    existingCustomer: Customer | null;
    newCustomerName: string;
    newCustomerPhone: string;
    type: 'credit' | 'payment';
    amountPkr: number;
    items: string;
    transcript: string;
    source: EntrySource;
    confidence: number;
  }): Promise<LedgerEntry> => {
    let savedEntry: LedgerEntry;
    if (user && !isAutostartPreview) {
      savedEntry = await confirmAndSaveEntry(user.uid, payload);
    } else {
      // Preview mode in-memory atomic append
      const now = Date.now();
      let targetCustomer = payload.existingCustomer;
      if (!targetCustomer) {
        const custId = `cust_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        targetCustomer = {
          id: custId,
          ownerId: profile.uid,
          name: payload.newCustomerName,
          urduName: '',
          phone: payload.newCustomerPhone,
          aliases: [],
          createdAtMs: now,
          updatedAtMs: now,
        };
        setCustomers((prev) => [...prev, targetCustomer!]);
      }

      const entryId = `ent_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      savedEntry = {
        id: entryId,
        ownerId: profile.uid,
        customerId: targetCustomer.id,
        customerName: targetCustomer.name,
        type: payload.type,
        amountPkr: payload.amountPkr,
        items: payload.items,
        transcript: payload.transcript,
        source: payload.source,
        confidence: payload.confidence,
        reversesEntryId: '',
        reversesType: 'none',
        entryDateMs: now,
        createdAtMs: now,
      };

      const log: AuditLog = {
        id: `log_${now.toString(36)}`,
        ownerId: profile.uid,
        action: 'entry_created',
        targetId: entryId,
        summary: `Confirmed ${payload.type.toUpperCase()} PKR ${payload.amountPkr} for ${targetCustomer.name}`,
        createdAtMs: now,
      };

      setEntries((prev) => [savedEntry, ...prev]);
      setAuditLogs((prev) => [log, ...prev]);
    }

    const msg =
      lang === 'ur'
        ? `${savedEntry.customerName} کے لیے ${formatPkr(savedEntry.amountPkr)} محفوظ ہو گیا۔`
        : `Saved ${formatPkr(savedEntry.amountPkr)} for ${savedEntry.customerName}.`;
    showToast(msg, { tone: 'success', undoEntry: savedEntry, durationMs: 9000 });
    return savedEntry;
  };

  const handleAddCustomer = async (input: {
    name: string;
    urduName: string;
    phone: string;
    aliases: string[];
  }) => {
    if (user && !isAutostartPreview) {
      await createCustomerRecord(user.uid, input);
      return;
    }
    const now = Date.now();
    const cust: Customer = {
      id: `cust_${now.toString(36)}`,
      ownerId: profile.uid,
      name: input.name,
      urduName: input.urduName,
      phone: input.phone,
      aliases: input.aliases,
      createdAtMs: now,
      updatedAtMs: now,
    };
    const log: AuditLog = {
      id: `log_${now.toString(36)}`,
      ownerId: profile.uid,
      action: 'customer_created',
      targetId: cust.id,
      summary: `Added customer: ${cust.name}`,
      createdAtMs: now,
    };
    setCustomers((prev) => [...prev, cust]);
    setAuditLogs((prev) => [log, ...prev]);
  };

  const handleReverseEntry = async (original: LedgerEntry, reason: string) => {
    if (user && !isAutostartPreview) {
      await reverseLedgerEntry(user.uid, original, reason);
      return;
    }
    if (original.type !== 'credit' && original.type !== 'payment') return;
    const now = Date.now();
    const revId = `rev_${now.toString(36)}`;
    const revEntry: LedgerEntry = {
      id: revId,
      ownerId: profile.uid,
      customerId: original.customerId,
      customerName: original.customerName,
      type: 'reversal',
      amountPkr: original.amountPkr,
      items: `Reversal of ${original.type}: ${reason || original.items || 'Correction'}`,
      transcript: reason || 'Manual reversal by shopkeeper',
      source: 'reversal',
      confidence: 1,
      reversesEntryId: original.id,
      reversesType: original.type,
      entryDateMs: now,
      createdAtMs: now,
    };
    const log: AuditLog = {
      id: `log_${now.toString(36)}`,
      ownerId: profile.uid,
      action: 'entry_reversed',
      targetId: original.id,
      summary: `Reversed ${original.type.toUpperCase()} PKR ${original.amountPkr} for ${original.customerName}`,
      createdAtMs: now,
    };
    setEntries((prev) => [revEntry, ...prev]);
    setAuditLogs((prev) => [log, ...prev]);
  };

  const handleLoadDemo = async () => {
    setLoadingDemo(true);
    try {
      if (user && !isAutostartPreview) {
        if (hasDemoData) {
          await clearDemoDataFromFirestore(user.uid);
        }
        await seedDemoDataToFirestore(user.uid);
      } else {
        const seed = createDemoSeedData(profile.uid, Date.now());
        setCustomers((prev) => [...prev.filter((c) => !c.id.startsWith('demo_')), ...seed.customers]);
        setEntries((prev) => [
          ...seed.entries,
          ...prev.filter(
            (e) => !e.id.startsWith('demo_') && e.source !== 'demo' && !e.customerId.startsWith('demo_')
          ),
        ]);
        setReminders((prev) => [...prev.filter((r) => !r.customerId.startsWith('demo_'))]);
        setAuditLogs((prev) => [...seed.auditLogs, ...prev.filter((l) => !l.id.startsWith('demo_'))]);
      }
      setDailyCheckSummary(null);
      showToast(t.demoLoadedToast);
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleClearDemo = async () => {
    setClearingDemo(true);
    try {
      if (user && !isAutostartPreview) {
        await clearDemoDataFromFirestore(user.uid);
      } else {
        setCustomers((prev) => prev.filter((c) => !c.id.startsWith('demo_')));
        setEntries((prev) =>
          prev.filter(
            (e) => !e.id.startsWith('demo_') && e.source !== 'demo' && !e.customerId.startsWith('demo_')
          )
        );
        setReminders((prev) => prev.filter((r) => !r.customerId.startsWith('demo_')));
        setAuditLogs((prev) => prev.filter((l) => !l.id.startsWith('demo_')));
      }
      if (selectedCustomerId && selectedCustomerId.startsWith('demo_')) {
        setSelectedCustomerId(null);
      }
      setDailyCheckSummary(null);
      showToast(t.demoClearedToast);
    } finally {
      setClearingDemo(false);
    }
  };

  const handleUpdateSettings = async (threshold: number, tone: ReminderTone) => {
    setProfile((prev) => ({
      ...prev,
      overdueDaysThreshold: threshold,
      reminderTone: tone,
    }));
    if (user && !isAutostartPreview) {
      await updateShopSettings(user.uid, {
        language: lang,
        overdueDaysThreshold: threshold,
        reminderTone: tone,
      });
    }
  };

  const handleSaveModalSettings = async (updates: {
    shopName: string;
    language: Language;
    overdueDaysThreshold: number;
    reminderTone: ReminderTone;
  }) => {
    setLang(updates.language);
    setProfile((prev) => ({
      ...prev,
      shopName: updates.shopName,
      language: updates.language,
      overdueDaysThreshold: updates.overdueDaysThreshold,
      reminderTone: updates.reminderTone,
    }));
    if (user && !isAutostartPreview) {
      await updateShopSettings(user.uid, updates);
    }
    showToast(
      updates.language === 'ur' ? 'ترتیبات محفوظ ہو گئیں۔' : 'Settings updated.'
    );
  };

  const handleRunDailyCheck = () => {
    const now = Date.now();
    setCheckNowMs(now);
    const summary = runOverdueDailyCheck(customers, entries, profile.overdueDaysThreshold, now);
    setDailyCheckSummary(summary);
  };

  const handleApproveReminder = async (input: {
    customer: Customer;
    amountPkr: number;
    daysOverdue: number;
    language: ReminderLanguage;
    tone: ReminderTone;
    message: string;
    deliveryMethod: 'whatsapp' | 'clipboard';
  }) => {
    if (user && !isAutostartPreview) {
      await approveAndSaveReminder(user.uid, input);
      return;
    }
    const now = Date.now();
    const remId = `rem_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const record: ReminderRecord = {
      id: remId,
      ownerId: profile.uid,
      customerId: input.customer.id,
      customerName: input.customer.name,
      phone: input.customer.phone,
      amountPkr: Math.round(input.amountPkr),
      daysOverdue: Math.round(input.daysOverdue),
      language: input.language,
      tone: input.tone,
      message: input.message,
      deliveryMethod: input.deliveryMethod,
      status: 'approved',
      createdAtMs: now,
      updatedAtMs: now,
    };
    const log: AuditLog = {
      id: `log_${now.toString(36)}`,
      ownerId: profile.uid,
      action: 'reminder_approved',
      targetId: input.customer.id,
      summary: `Approved ${input.deliveryMethod === 'whatsapp' ? 'WhatsApp' : 'clipboard'} reminder (${input.tone}) for ${input.customer.name} (PKR ${Math.round(input.amountPkr)})`,
      createdAtMs: now,
    };
    setReminders((prev) => [record, ...prev]);
    setAuditLogs((prev) => [log, ...prev]);
  };

  const handleUndoToast = async () => {
    if (!toastState?.undoEntry || toastState.undoing) return;
    const entryToUndo = toastState.undoEntry;
    setToastState((prev) => (prev ? { ...prev, undoing: true } : prev));
    try {
      await handleReverseEntry(
        entryToUndo,
        lang === 'ur' ? 'فوری واپسی (Undo)' : 'Instant Undo from toast'
      );
      showToast(t.entryReversedToast, { tone: 'success', durationMs: 4000 });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not reverse entry.',
        { tone: 'error', durationMs: 5000 }
      );
    }
  };

  const handleRecordingChange = useCallback(
    (recording: boolean, parsing: boolean, seconds: number) => {
      setVoiceState({ recording, parsing, seconds });
    },
    []
  );

  const handleFloatingMicClick = () => {
    if (selectedCustomerId || activeTab !== 'home') {
      setSelectedCustomerId(null);
      setActiveTab('home');
      window.setTimeout(() => {
        setFloatingMicSignal((s) => s + 1);
      }, 60);
      return;
    }
    setFloatingMicSignal((s) => s + 1);
  };

  if (!authReady) {
    return (
      <>
        {showSplash && (
          <SplashIntro
            key={splashReplayKey}
            appLoading={true}
            onComplete={handleSplashComplete}
          />
        )}
        <div className="min-h-screen bg-[#FAF8F4] flex items-center justify-center">
          <div className="text-sm font-medium text-[#57534E]">Loading…</div>
        </div>
      </>
    );
  }

  if (!user && !isAutostartPreview) {
    return (
      <>
        {showSplash && (
          <SplashIntro
            key={splashReplayKey}
            appLoading={false}
            onComplete={handleSplashComplete}
          />
        )}
        <SignInScreen
          t={t}
          lang={lang}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onReplayIntro={handleReplayIntro}
          onToggleLang={() => void handleToggleLang()}
          onSignIn={() => void handleSignIn()}
          loading={signingIn}
          error={authError}
        />
      </>
    );
  }

  const navItems: Array<{ id: ScreenTab; label: string; icon: typeof Mic; badge?: number }> = [
    { id: 'home', label: t.navHome, icon: Mic },
    { id: 'customers', label: t.navCustomers, icon: Users },
    {
      id: 'reminders',
      label: t.navReminders,
      icon: BellRing,
      badge: metrics.overdueCount > 0 ? metrics.overdueCount : undefined,
    },
    { id: 'dashboard', label: t.navDashboard, icon: BarChart3 },
    { id: 'evaluation', label: t.navEvaluation, icon: ClipboardCheck },
    { id: 'about', label: t.navAbout, icon: Info },
  ];

  const mobileNavItems = navItems.filter((item) => item.id !== 'about');

  const navigateTab = (tab: ScreenTab) => {
    setSelectedCustomerId(null);
    setActiveTab(tab);
  };

  const showFloatingMic = !settingsOpen && !childModalOpen;

  return (
    <>
      {showSplash && (
        <SplashIntro
          key={splashReplayKey}
          appLoading={dataLoading}
          onComplete={handleSplashComplete}
        />
      )}
      <div
        className="min-h-screen bg-[#FAF8F4] text-[#1C1B18] flex flex-col lg:flex-row"
        dir={lang === 'ur' ? 'rtl' : 'ltr'}
      >
        {/* Desktop Sidebar Navigation */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-e border-[#E6E1D6] justify-between p-5 sticky top-0 h-screen">
          <div className="space-y-6">
            <div className="flex items-center gap-2.5 px-2">
              <button
                type="button"
                onClick={handleReplayIntro}
                title={t.replayIntro}
                aria-label={t.replayIntro}
                data-header-logo="true"
                className="w-9 h-9 rounded-full overflow-hidden border border-[#E6E1D6] bg-white shrink-0 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer shadow-xs"
              >
                <img
                  src={SPLASH_INTRO_CONFIG.logoSrc}
                  alt={`${SPLASH_INTRO_CONFIG.brandName} logo`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </button>
              <div className="min-w-0">
                <span
                  className={`font-display text-lg font-bold text-[#0B4A45] block ${
                    lang === 'ur' ? 'font-urdu-nastaliq px-1' : 'truncate'
                  }`}
                >
                  {t.appTitle}
                </span>
                <span className="text-[11px] text-[#57534E] block truncate">
                  {profile.shopName}
                </span>
              </div>
            </div>

          <nav aria-label="Main navigation" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id && !selectedCustomerId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTab(item.id)}
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-between gap-2 transition-colors ${
                    isActive
                      ? 'bg-[#0B4A45] text-white'
                      : 'text-[#44403C] hover:bg-[#FAF8F4]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`font-tabular text-xs font-bold ${
                        isActive ? 'text-white' : 'text-[#B91C1C]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t border-[#E6E1D6] pt-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={t.toggleTheme}
              title={resolvedDark ? t.themeLight : t.themeDark}
              className="min-h-[42px] px-3 rounded-xl border border-[#E6E1D6] bg-white text-xs font-semibold text-[#1C1B18] flex items-center justify-center gap-2 hover:bg-[#FAF8F4] transition-colors"
            >
              {resolvedDark ? (
                <>
                  <Sun className="w-4 h-4 text-[#F4B73F]" aria-hidden="true" />
                  <span>{t.themeLight.split(' ')[0]}</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-[#57534E]" aria-hidden="true" />
                  <span>{t.themeDark.split(' ')[0]}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="min-h-[42px] px-3 rounded-xl border border-[#E6E1D6] bg-white text-xs font-semibold text-[#1C1B18] flex items-center justify-center gap-2 hover:bg-[#FAF8F4] transition-colors"
            >
              <Settings className="w-4 h-4 text-[#57534E]" aria-hidden="true" />
              <span>{t.settingsTitle}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleToggleLang()}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] text-xs font-semibold text-[#1C1B18] flex items-center justify-between hover:bg-[#F2EFE8] transition-colors"
          >
            <span className="flex items-center gap-2">
              <Languages className="w-4 h-4 text-[#0B4A45]" aria-hidden="true" />
              <span>{lang === 'en' ? 'اردو میں دیکھیں' : 'Switch to English'}</span>
            </span>
          </button>

          {user && !isAutostartPreview && (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-medium text-[#57534E] hover:bg-[#FAF8F4] flex items-center gap-2 transition-colors"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>{t.signOut}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Sticky Header (< lg) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-[#E6E1D6] px-3 sm:px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <button
            type="button"
            onClick={handleReplayIntro}
            title={t.replayIntro}
            aria-label={t.replayIntro}
            data-header-logo="true"
            className="w-9 h-9 rounded-full overflow-hidden border border-[#E6E1D6] bg-white shrink-0 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer shadow-xs"
          >
            <img
              src={SPLASH_INTRO_CONFIG.logoSrc}
              alt={`${SPLASH_INTRO_CONFIG.brandName} logo`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </button>
          <span
            className={`font-display text-lg font-bold text-[#0B4A45] whitespace-nowrap shrink-0 ${
              lang === 'ur' ? 'font-urdu-nastaliq px-1' : ''
            }`}
          >
            {t.appTitle}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={t.toggleTheme}
            title={resolvedDark ? t.themeLight : t.themeDark}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] text-[#57534E] hover:bg-[#F2EFE8] transition-colors"
          >
            {resolvedDark ? (
              <Sun className="w-4 h-4 text-[#F4B73F]" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-[#57534E]" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => navigateTab('about')}
            aria-label={t.navAbout}
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#E6E1D6] ${
              activeTab === 'about' && !selectedCustomerId
                ? 'bg-[#0B4A45] text-white'
                : 'bg-[#FAF8F4] text-[#57534E]'
            }`}
          >
            <Info className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label={t.settingsTitle}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] text-[#57534E]"
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => void handleToggleLang()}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] text-xs font-semibold text-[#1C1B18] whitespace-nowrap"
          >
            {lang === 'en' ? 'اردو' : 'English'}
          </button>
          {user && !isAutostartPreview && (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label={t.signOut}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#E6E1D6] text-[#57534E]"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-7 pb-40 lg:pb-12">
          {firestoreError && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#DC2626]/30 text-xs sm:text-sm text-[#991B1B] flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{firestoreError}</span>
              </div>
              <button
                type="button"
                onClick={() => setFirestoreError(null)}
                aria-label={t.dismissButton}
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-[#FEE2E2] shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {selectedCustomerSummary ? (
            <CustomerDetailScreen
              t={t}
              lang={lang}
              summary={selectedCustomerSummary}
              entries={entries}
              reversedEntryIds={metrics.reversedEntryIds}
              auditLogs={auditLogs}
              onBack={() => setSelectedCustomerId(null)}
              onReverseEntry={handleReverseEntry}
              onNewEntryForCustomer={(cust) => {
                setPreselectedCustomer(cust);
                setSelectedCustomerId(null);
                setActiveTab('home');
              }}
              onGoToReminders={() => {
                setSelectedCustomerId(null);
                setActiveTab('reminders');
              }}
            />
          ) : activeTab === 'home' ? (
            <HomeScreen
              t={t}
              lang={lang}
              userId={user && !isAutostartPreview ? user.uid : profile.uid}
              customers={customers}
              entries={entries}
              metrics={metrics}
              dataLoading={dataLoading}
              floatingMicSignal={floatingMicSignal}
              preselectedCustomer={preselectedCustomer}
              useGeminiAudio={useGeminiAudio}
              aiUsage={aiUsage}
              onAiUsageUpdate={handleAiUsageUpdate}
              onClearPreselectedCustomer={() => setPreselectedCustomer(null)}
              onConfirmEntry={handleConfirmEntry}
              onOpenCustomer={(id) => {
                setSelectedCustomerId(id);
                setActiveTab('customers');
              }}
              onLoadDemo={handleLoadDemo}
              loadingDemo={loadingDemo}
              onRecordingChange={handleRecordingChange}
              onModalVisibilityChange={setChildModalOpen}
            />
          ) : activeTab === 'customers' ? (
            <CustomersScreen
              t={t}
              lang={lang}
              summaries={metrics.customerSummaries}
              dataLoading={dataLoading}
              onSelectCustomer={(id) => setSelectedCustomerId(id)}
              onAddCustomer={handleAddCustomer}
              onLoadDemo={handleLoadDemo}
              onClearDemo={handleClearDemo}
              onGoHome={() => navigateTab('home')}
              onModalVisibilityChange={setChildModalOpen}
              hasDemoData={hasDemoData}
              loadingDemo={loadingDemo}
              clearingDemo={clearingDemo}
            />
          ) : activeTab === 'reminders' ? (
            <RemindersScreen
              t={t}
              lang={lang}
              userId={user && !isAutostartPreview ? user.uid : profile.uid}
              shopName={profile.shopName}
              overdueDaysThreshold={profile.overdueDaysThreshold}
              reminderTone={profile.reminderTone}
              overdueCustomers={metrics.overdueCustomers}
              entries={entries}
              savedReminders={reminders}
              dailyCheckSummary={dailyCheckSummary}
              dataLoading={dataLoading}
              aiUsage={aiUsage}
              onAiUsageUpdate={handleAiUsageUpdate}
              onRunDailyCheck={handleRunDailyCheck}
              onOpenSettings={() => setSettingsOpen(true)}
              onUpdateSettings={handleUpdateSettings}
              onApproveReminder={handleApproveReminder}
            />
          ) : activeTab === 'evaluation' ? (
            <EvaluationScreen t={t} lang={lang} />
          ) : activeTab === 'about' ? (
            <AboutScreen t={t} lang={lang} onReplayIntro={handleReplayIntro} />
          ) : (
            <DashboardScreen
              t={t}
              lang={lang}
              userId={user && !isAutostartPreview ? user.uid : profile.uid}
              metrics={metrics}
              auditLogs={auditLogs}
              dataLoading={dataLoading}
              aiUsage={aiUsage}
              onAiUsageUpdate={handleAiUsageUpdate}
              onSelectCustomer={(id) => {
                setSelectedCustomerId(id);
                setActiveTab('customers');
              }}
              onLoadDemo={handleLoadDemo}
              onClearDemo={handleClearDemo}
              onGoHome={() => navigateTab('home')}
              hasDemoData={hasDemoData}
              loadingDemo={loadingDemo}
              clearingDemo={clearingDemo}
            />
          )}
        </main>

        <footer className="py-4 px-4 text-center text-xs text-[#57534E] border-t border-[#E6E1D6]/70 pb-24 lg:pb-4 space-y-1">
          <p>{t.footerPromise}</p>
          <p className="flex flex-wrap items-center justify-center gap-2">
            <span>{t.privacyVoiceNote}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => navigateTab('about')}
              className="font-semibold text-[#0B4A45] hover:underline"
            >
              {t.navAbout}
            </button>
          </p>
        </footer>
      </div>

      {/* Floating Toast with Undo Action */}
      {toastState && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-16 inset-x-3 sm:inset-x-auto sm:end-6 lg:top-auto lg:bottom-6 lg:end-auto lg:start-1/2 lg:-translate-x-1/2 sm:w-96 z-50 rounded-2xl border shadow-lg px-4 py-3 flex items-center justify-between gap-2.5 ${
            toastState.tone === 'error'
              ? 'bg-[#FEF2F2] border-[#DC2626]/35 text-[#991B1B]'
              : 'bg-[#1C1B18] border-[#292524] text-white'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {toastState.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#4ADE80]" aria-hidden="true" />
            )}
            <span className="text-xs sm:text-sm font-medium leading-snug">
              {toastState.message}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {toastState.undoEntry && (
              <button
                type="button"
                disabled={toastState.undoing}
                onClick={() => void handleUndoToast()}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white text-[#1C1B18] text-xs font-bold hover:bg-[#F2EFE8] inline-flex items-center gap-1 disabled:opacity-60 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{toastState.undoing ? t.undoing : t.undoButton}</span>
              </button>
            )}
            <button
              type="button"
              onClick={dismissToast}
              aria-label={t.dismissButton}
              className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl ${
                toastState.tone === 'error'
                  ? 'text-[#991B1B] hover:bg-[#FEE2E2]'
                  : 'text-white/75 hover:bg-white/10'
              }`}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Large Floating Mic Button */}
      {showFloatingMic && (
        <button
          type="button"
          onClick={handleFloatingMicClick}
          disabled={voiceState.parsing}
          aria-label={voiceState.recording ? t.stopRecordingLabel : t.floatingMicLabel}
          className={`fixed bottom-20 end-4 lg:bottom-8 lg:end-8 z-30 w-16 h-16 rounded-full shadow-lg flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B4A45] disabled:opacity-70 ${
            voiceState.recording
              ? 'bg-[#DC2626] text-white ring-4 ring-[#DC2626]/25'
              : 'bg-[#0B4A45] text-white hover:bg-[#083A36]'
          }`}
        >
          {voiceState.parsing ? (
            <Loader2 className="w-6 h-6 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          ) : voiceState.recording ? (
            <>
              <Square className="w-5 h-5 fill-current" aria-hidden="true" />
              <span className="font-tabular text-[10px] font-bold leading-none">
                {String(voiceState.seconds).padStart(2, '0')}/30s
              </span>
            </>
          ) : (
            <Mic className="w-7 h-7" aria-hidden="true" />
          )}
        </button>
      )}

      {/* Mobile Fixed Bottom Navigation (< lg, <= 64px height) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-[#E6E1D6] grid grid-cols-5 items-center"
      >
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id && !selectedCustomerId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTab(item.id)}
              className={`h-full px-1 flex flex-col items-center justify-center gap-0.5 relative ${
                isActive ? 'text-[#0B4A45] font-bold' : 'text-[#57534E] font-medium'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" aria-hidden="true" />
                {item.badge !== undefined && (
                  <span className="absolute -top-1.5 -end-2.5 text-[10px] font-tabular font-bold text-[#B91C1C]">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="text-[11px] leading-tight whitespace-nowrap truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      <SettingsModal
        open={settingsOpen}
        t={t}
        lang={lang}
        theme={theme}
        shopName={profile.shopName}
        overdueDaysThreshold={profile.overdueDaysThreshold}
        reminderTone={profile.reminderTone}
        useGeminiAudio={useGeminiAudio}
        aiUsage={aiUsage}
        onSetTheme={handleSetTheme}
        onReplayIntro={handleReplayIntro}
        onToggleGeminiAudio={handleToggleGeminiAudio}
        onAiUsageUpdate={handleAiUsageUpdate}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveModalSettings}
      />
      </div>
    </>
  );
}
