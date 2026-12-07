/**
 * Security Rules Specification Verification Matrix (Dirty Dozen)
 * Validates invariants documented in security_spec.md against DRAFT_firestore.rules / firestore.rules
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collection: 'orders' | 'services' | 'settings' | 'admins';
  operation: 'create' | 'update' | 'get' | 'list';
  expected: 'PERMISSION_DENIED';
  payloadSample: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Anonymous order creation blocked',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSample: { ownerUid: 'anon', status: 'en_attente_de_paiement' },
  },
  {
    id: 2,
    name: 'Spoofed ownerUid blocked',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSample: { ownerUid: 'victim_uid', status: 'en_attente_de_paiement' },
  },
  {
    id: 3,
    name: 'Initial paid status shortcut blocked',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSample: { status: 'paye' },
  },
  {
    id: 4,
    name: 'Shadow field injection blocked by hasOnly',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSample: { isPaidVerified: true },
  },
  {
    id: 5,
    name: 'Client-forged createdAt timestamp blocked',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSample: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 6,
    name: 'Unauthorized socialPassword field blocked',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSample: { socialPassword: 'secret' },
  },
  {
    id: 7,
    name: 'Non-admin price tampering blocked',
    collection: 'services',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSample: { pricePer1000Usd: 0.01 },
  },
  {
    id: 8,
    name: 'Self-admin privilege escalation blocked',
    collection: 'admins',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSample: { role: 'admin' },
  },
  {
    id: 9,
    name: 'Cross-user PII order read blocked',
    collection: 'orders',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payloadSample: { ownerUid: 'other_user' },
  },
  {
    id: 10,
    name: 'Client skipping to termine state blocked',
    collection: 'orders',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSample: { status: 'termine' },
  },
  {
    id: 11,
    name: 'Mutating terminal termine order blocked for client',
    collection: 'orders',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSample: { transactionRef: 'TAMPERED' },
  },
  {
    id: 12,
    name: 'Oversized 1.5KB ID poisoning blocked by isValidId',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSample: { id: 'A'.repeat(1500) },
  },
];
