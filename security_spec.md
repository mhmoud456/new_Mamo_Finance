# Security Specification & Payload-First TDD — Mamo Finance

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`private`, `categories`, `paymentMethods`, `transactions`, `budgets`, `goals`, `recurring`) belongs strictly to `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
2. PII (`email`) is isolated inside `/users/{userId}/private/info` and never exposed to any other user or public list query.
3. Document IDs (`userId`, `categoryId`, `methodId`, `transactionId`, `budgetId`, `goalId`, `recurringId`) must match `^[a-zA-Z0-9_\-]+$` with length <= 128.
4. All creates enforce exact allowed + required keys (`hasAll` + `hasOnly`) to block shadow/ghost fields (e.g., `role`, `isAdmin`, `isVerified`).
5. All updates run through entity validation helpers, require action-based `affectedKeys().hasOnly(...)`, preserve immutable `userId` and `createdAt`, and enforce `updatedAt == request.time`.
6. Amounts (`amount`, `targetAmount`, exchange rates) must be strictly positive numbers within safe upper bounds; `currentAmount >= 0`.
7. Strings enforce explicit `.size()` limits (notes <= 500 chars, names <= 120 chars, tags <= 200 chars).
8. Currencies are restricted to `['SYP', 'USD', 'EUR', 'GBP', 'TRY']`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Read/Write**: Authenticated User B reads or writes `/users/userA/transactions/tx1`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Access**: Authenticated caller with `email_verified: false` writes `/users/userA/transactions/tx1`. Expected: `PERMISSION_DENIED`.
3. **UID Spoofing on Create**: User A creates `/users/userA/transactions/tx1` with `userId: "userB"`. Expected: `PERMISSION_DENIED`.
4. **Shadow Field Injection**: User A creates transaction including `{ ..., isAdmin: true }`. Expected: `PERMISSION_DENIED`.
5. **Shadow Update / Ghost Field**: User A updates budget including `affectedKeys` with unexpected field `extraCredit: 999`. Expected: `PERMISSION_DENIED`.
6. **ID Poisoning**: User A writes to `/users/userA/transactions/bad$id..with..chars` or 500-char ID. Expected: `PERMISSION_DENIED`.
7. **Immortal Field Tampering**: User A updates `/users/userA/goals/g1` changing `createdAt` or `userId`. Expected: `PERMISSION_DENIED`.
8. **Client Timestamp Forgery**: User A creates transaction with backdated `createdAt` instead of `request.time`. Expected: `PERMISSION_DENIED`.
9. **Negative/Zero Amount Injection**: User A writes transaction with `amount: -50` or `amount: 0`. Expected: `PERMISSION_DENIED`.
10. **Invalid Currency Injection**: User A writes transaction with `currency: "BTC"`. Expected: `PERMISSION_DENIED`.
11. **Oversized Note / DoW Exhaustion**: User A writes `note` of 20,000 characters (> 500 limit). Expected: `PERMISSION_DENIED`.
12. **Blanket List Scraping**: Any user queries `collectionGroup('transactions')` or lists `/users` root collection. Expected: `PERMISSION_DENIED`.
