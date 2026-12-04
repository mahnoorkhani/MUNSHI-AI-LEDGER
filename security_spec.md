# Munshi Security Specification

## 1. Data Invariants
1. **Strict Owner Isolation**: Every document under `/users/{userId}` and its subcollections (`customers`, `entries`, `auditLogs`, `reminders`) is readable and writable only by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Append-Only Ledger & Audit Log**: Real `entries` and `auditLogs` can only be created, never updated or deleted (`allow update: if false; allow delete` rejects all non-demo records). Mistakes are corrected solely via `reversal` entries. Only explicitly tagged demo seed data (`demo_*` IDs / `source == 'demo'`) may be deleted by the verified owner via the "Clear demo data" action.
3. **Referential Integrity**: A `LedgerEntry` or `Reminder` cannot be created without an existing or atomically created `Customer` document under the same owner's `customers` subcollection.
4. **Reminder Status Integrity**: Approved `Reminder` documents enforce strict keys, positive bounded `amountPkr`, valid `language`/`tone`/`deliveryMethod`/`status` enums, and cannot be deleted unless tied to a `demo_*` customer.
5. **Temporal Integrity**: `createdAt` on all documents and `updatedAt` on mutable documents must equal `request.time`.
6. **Bounded Payloads**: All strings, IDs, amounts, and arrays have strict upper bounds and regex/enum checks to prevent Denial-of-Wallet and shadow-field injection.

## 2. Adversarial "Dirty Dozen" Payloads (All Expected: PERMISSION_DENIED)
1. **Cross-Owner Read**: Authenticated user B reads `/users/userA/customers/cust1`.
2. **Cross-Owner Write**: Authenticated user B writes `/users/userA/entries/entry1` with `ownerId: "userB"`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create a customer.
4. **Shadow Field Injection**: Create `Customer` with an unexpected ghost key `isVerified: true`.
5. **Ledger Entry Update**: Owner attempts to `updateDoc` on `/users/userA/entries/entry1` to alter `amountPkr`.
6. **Real Ledger Entry Delete**: Owner attempts to `deleteDoc` on a non-demo `/users/userA/entries/ent_real_1`.
7. **Real Audit Log Tampering**: Owner attempts to update or delete `/users/userA/auditLogs/log_real_1`.
8. **Negative / Zero Amount**: Create `LedgerEntry` with `amountPkr: -500` or `0`.
9. **Orphaned Entry**: Create `LedgerEntry` referencing non-existent `customerId: "missing_cust"`.
10. **Forged Timestamp**: Create `LedgerEntry` with client-supplied past `createdAt` (`createdAt != request.time`).
11. **Oversized ID Poisoning**: Create `Customer` with 200-character or invalid-character `customerId`.
12. **Unbounded Array**: Create `Customer` with 15 aliases (`aliases.size() > 10`) or non-string first alias.
