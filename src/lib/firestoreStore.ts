import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { createDemoSeedData, normalizeReminderTone } from './ledger';
import type {
  AuditLog,
  Customer,
  EntrySource,
  Language,
  LedgerEntry,
  ReminderLanguage,
  ReminderRecord,
  ReminderTone,
  ShopProfile,
} from '../types';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function clampStr(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function sanitizeAliases(aliases: string[]): string[] {
  return aliases
    .map((a) => clampStr(a, 80))
    .filter(Boolean)
    .slice(0, 10);
}

export async function ensureShopProfile(params: {
  uid: string;
  displayName: string;
  language: Language;
}): Promise<ShopProfile> {
  const path = `users/${params.uid}`;
  const ref = doc(db, 'users', params.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: String(data.uid ?? params.uid),
        displayName: String(data.displayName ?? params.displayName),
        shopName: String(data.shopName ?? `${params.displayName} Store`),
        language: data.language === 'ur' ? 'ur' : 'en',
        overdueDaysThreshold: Number(data.overdueDaysThreshold ?? 7),
        reminderTone: normalizeReminderTone(data.reminderTone),
        createdAtMs:
          data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now(),
        updatedAtMs:
          data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now(),
      };
    }

    const safeDisplay = clampStr(params.displayName || 'Shopkeeper', 120) || 'Shopkeeper';
    const payload = {
      uid: params.uid,
      displayName: safeDisplay,
      shopName: clampStr(`${safeDisplay} Store`, 120),
      language: params.language,
      overdueDaysThreshold: 7,
      reminderTone: 'gentle' as ReminderTone,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    const now = Date.now();
    return {
      uid: payload.uid,
      displayName: payload.displayName,
      shopName: payload.shopName,
      language: payload.language,
      overdueDaysThreshold: 7,
      reminderTone: 'gentle',
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateShopSettings(
  uid: string,
  updates: {
    language: Language;
    overdueDaysThreshold: number;
    reminderTone: ReminderTone;
    shopName?: string;
    displayName?: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    const userRef = doc(db, 'users', uid);
    const safeThreshold = Math.max(1, Math.min(365, Math.round(updates.overdueDaysThreshold || 7)));

    const patch: Record<string, unknown> = {
      language: updates.language,
      overdueDaysThreshold: safeThreshold,
      reminderTone: updates.reminderTone,
      updatedAt: serverTimestamp(),
    };
    if (updates.shopName) patch.shopName = clampStr(updates.shopName, 120);
    if (updates.displayName) patch.displayName = clampStr(updates.displayName, 120);

    batch.update(userRef, patch);

    const logId = makeId('log');
    const logRef = doc(db, 'users', uid, 'auditLogs', logId);
    batch.set(logRef, {
      id: logId,
      ownerId: uid,
      action: 'settings_updated',
      targetId: uid,
      summary: clampStr(
        `Updated settings: threshold=${safeThreshold}d, tone=${updates.reminderTone}, lang=${updates.language}`,
        300
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createCustomerRecord(
  uid: string,
  input: { name: string; urduName?: string; phone?: string; aliases?: string[] }
): Promise<Customer> {
  const customerId = makeId('cust');
  const path = `users/${uid}/customers/${customerId}`;
  try {
    const batch = writeBatch(db);
    const safeName = clampStr(input.name, 100);
    const safeUrdu = clampStr(input.urduName ?? '', 100);
    const safePhone = clampStr(input.phone ?? '', 25);
    const safeAliases = sanitizeAliases(input.aliases ?? []);

    const custRef = doc(db, 'users', uid, 'customers', customerId);
    batch.set(custRef, {
      id: customerId,
      ownerId: uid,
      name: safeName,
      urduName: safeUrdu,
      phone: safePhone,
      aliases: safeAliases,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const logId = makeId('log');
    const logRef = doc(db, 'users', uid, 'auditLogs', logId);
    batch.set(logRef, {
      id: logId,
      ownerId: uid,
      action: 'customer_created',
      targetId: customerId,
      summary: clampStr(`Added customer: ${safeName}`, 300),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    const now = Date.now();
    return {
      id: customerId,
      ownerId: uid,
      name: safeName,
      urduName: safeUrdu,
      phone: safePhone,
      aliases: safeAliases,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function confirmAndSaveEntry(
  uid: string,
  input: {
    existingCustomer: Customer | null;
    newCustomerName: string;
    newCustomerPhone?: string;
    type: 'credit' | 'payment';
    amountPkr: number;
    items: string;
    transcript: string;
    source: EntrySource;
    confidence: number;
  }
): Promise<LedgerEntry> {
  const entryId = makeId('ent');
  const path = `users/${uid}/entries/${entryId}`;
  try {
    const batch = writeBatch(db);
    let customerId = input.existingCustomer?.id ?? '';
    const customerName = input.existingCustomer?.name ?? clampStr(input.newCustomerName, 100);

    if (!input.existingCustomer) {
      customerId = makeId('cust');
      const custRef = doc(db, 'users', uid, 'customers', customerId);
      batch.set(custRef, {
        id: customerId,
        ownerId: uid,
        name: customerName,
        urduName: '',
        phone: clampStr(input.newCustomerPhone ?? '', 25),
        aliases: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const roundedAmount = Math.round(input.amountPkr);
    const safeItems = clampStr(input.items, 300);
    const safeTranscript = clampStr(input.transcript, 500);
    const safeConfidence = Math.max(0, Math.min(1, Number(input.confidence ?? 1)));

    const entryRef = doc(db, 'users', uid, 'entries', entryId);
    batch.set(entryRef, {
      id: entryId,
      ownerId: uid,
      customerId,
      customerName,
      type: input.type,
      amountPkr: roundedAmount,
      items: safeItems,
      transcript: safeTranscript,
      source: input.source,
      confidence: safeConfidence,
      reversesEntryId: '',
      reversesType: 'none',
      entryDate: serverTimestamp(),
      createdAt: serverTimestamp(),
    });

    const logId = makeId('log');
    const logRef = doc(db, 'users', uid, 'auditLogs', logId);
    batch.set(logRef, {
      id: logId,
      ownerId: uid,
      action: 'entry_created',
      targetId: entryId,
      summary: clampStr(
        `Confirmed ${input.type.toUpperCase()} PKR ${roundedAmount} for ${customerName}${input.items ? ` (${input.items})` : ''}`,
        300
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    const now = Date.now();
    return {
      id: entryId,
      ownerId: uid,
      customerId,
      customerName,
      type: input.type,
      amountPkr: roundedAmount,
      items: safeItems,
      transcript: safeTranscript,
      source: input.source,
      confidence: safeConfidence,
      reversesEntryId: '',
      reversesType: 'none',
      entryDateMs: now,
      createdAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reverseLedgerEntry(
  uid: string,
  original: LedgerEntry,
  reason: string
): Promise<void> {
  if (original.type !== 'credit' && original.type !== 'payment') {
    throw new Error('Only credit or payment entries can be reversed.');
  }
  const reversalId = makeId('rev');
  const path = `users/${uid}/entries/${reversalId}`;
  try {
    const batch = writeBatch(db);
    const revRef = doc(db, 'users', uid, 'entries', reversalId);
    batch.set(revRef, {
      id: reversalId,
      ownerId: uid,
      customerId: original.customerId,
      customerName: clampStr(original.customerName, 100),
      type: 'reversal',
      amountPkr: Math.round(original.amountPkr),
      items: clampStr(`Reversal of ${original.type}: ${reason || original.items || 'Correction'}`, 300),
      transcript: clampStr(reason || 'Manual reversal by shopkeeper', 500),
      source: 'reversal',
      confidence: 1,
      reversesEntryId: original.id,
      reversesType: original.type,
      entryDate: serverTimestamp(),
      createdAt: serverTimestamp(),
    });

    const logId = makeId('log');
    const logRef = doc(db, 'users', uid, 'auditLogs', logId);
    batch.set(logRef, {
      id: logId,
      ownerId: uid,
      action: 'entry_reversed',
      targetId: original.id,
      summary: clampStr(
        `Reversed ${original.type.toUpperCase()} PKR ${Math.round(original.amountPkr)} for ${original.customerName}`,
        300
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function approveAndSaveReminder(
  uid: string,
  input: {
    customer: Customer;
    amountPkr: number;
    daysOverdue: number;
    language: ReminderLanguage;
    tone: ReminderTone;
    message: string;
    deliveryMethod: 'whatsapp' | 'clipboard';
  }
): Promise<ReminderRecord> {
  const reminderId = makeId('rem');
  const path = `users/${uid}/reminders/${reminderId}`;
  const safeTone = normalizeReminderTone(input.tone);
  const safeAmount = Math.max(1, Math.round(input.amountPkr));
  const safeDays = Math.max(0, Math.round(input.daysOverdue));
  const safeMessage = clampStr(input.message, 1200);
  const safePhone = clampStr(input.customer.phone, 25);
  const safeName = clampStr(input.customer.name, 100);

  try {
    const batch = writeBatch(db);
    const remRef = doc(db, 'users', uid, 'reminders', reminderId);
    batch.set(remRef, {
      id: reminderId,
      ownerId: uid,
      customerId: input.customer.id,
      customerName: safeName,
      phone: safePhone,
      amountPkr: safeAmount,
      daysOverdue: safeDays,
      language: input.language,
      tone: safeTone,
      message: safeMessage,
      deliveryMethod: input.deliveryMethod,
      status: 'approved',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const logId = makeId('log');
    const logRef = doc(db, 'users', uid, 'auditLogs', logId);
    batch.set(logRef, {
      id: logId,
      ownerId: uid,
      action: 'reminder_approved',
      targetId: input.customer.id,
      summary: clampStr(
        `Approved ${input.deliveryMethod === 'whatsapp' ? 'WhatsApp' : 'clipboard'} reminder (${safeTone}) for ${safeName} (PKR ${safeAmount})`,
        300
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    const now = Date.now();
    return {
      id: reminderId,
      ownerId: uid,
      customerId: input.customer.id,
      customerName: safeName,
      phone: safePhone,
      amountPkr: safeAmount,
      daysOverdue: safeDays,
      language: input.language,
      tone: safeTone,
      message: safeMessage,
      deliveryMethod: input.deliveryMethod,
      status: 'approved',
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function seedDemoDataToFirestore(uid: string): Promise<{ customers: number; entries: number }> {
  const path = `users/${uid}/customers`;
  try {
    const seed = createDemoSeedData(uid, Date.now());
    const batch = writeBatch(db);

    for (const c of seed.customers) {
      const custRef = doc(db, 'users', uid, 'customers', c.id);
      batch.set(custRef, {
        id: c.id,
        ownerId: uid,
        name: clampStr(c.name, 100),
        urduName: clampStr(c.urduName, 100),
        phone: clampStr(c.phone, 25),
        aliases: sanitizeAliases(c.aliases),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const e of seed.entries) {
      const entryRef = doc(db, 'users', uid, 'entries', e.id);
      batch.set(entryRef, {
        id: e.id,
        ownerId: uid,
        customerId: e.customerId,
        customerName: clampStr(e.customerName, 100),
        type: e.type,
        amountPkr: Math.round(e.amountPkr),
        items: clampStr(e.items, 300),
        transcript: clampStr(e.transcript, 500),
        source: e.source,
        confidence: 1,
        reversesEntryId: '',
        reversesType: 'none',
        entryDate: Timestamp.fromMillis(e.entryDateMs),
        createdAt: serverTimestamp(),
      });
    }

    const log: AuditLog = seed.auditLogs[0];
    const logRef = doc(db, 'users', uid, 'auditLogs', log.id);
    batch.set(logRef, {
      id: log.id,
      ownerId: uid,
      action: log.action,
      targetId: log.targetId,
      summary: clampStr(log.summary, 300),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { customers: seed.customers.length, entries: seed.entries.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearDemoDataFromFirestore(uid: string): Promise<{ deletedCount: number }> {
  const path = `users/${uid}/customers`;
  try {
    const [custSnap, entrySnap, remSnap, logSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'customers'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'users', uid, 'entries'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'users', uid, 'reminders'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'users', uid, 'auditLogs'), where('ownerId', '==', uid))),
    ]);

    const refsToDelete: DocumentReference[] = [];

    for (const d of entrySnap.docs) {
      const data = d.data();
      const custId = String(data.customerId ?? '');
      if (d.id.startsWith('demo_') || data.source === 'demo' || custId.startsWith('demo_')) {
        refsToDelete.push(d.ref);
      }
    }

    for (const d of remSnap.docs) {
      const data = d.data();
      const custId = String(data.customerId ?? '');
      if (d.id.startsWith('demo_') || custId.startsWith('demo_')) {
        refsToDelete.push(d.ref);
      }
    }

    for (const d of logSnap.docs) {
      if (d.id.startsWith('demo_')) {
        refsToDelete.push(d.ref);
      }
    }

    for (const d of custSnap.docs) {
      if (d.id.startsWith('demo_')) {
        refsToDelete.push(d.ref);
      }
    }

    for (let i = 0; i < refsToDelete.length; i += 450) {
      const chunk = refsToDelete.slice(i, i + 450);
      const batch = writeBatch(db);
      for (const ref of chunk) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    return { deletedCount: refsToDelete.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
