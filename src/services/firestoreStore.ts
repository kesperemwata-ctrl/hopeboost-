import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  DEFAULT_SERVICES_CATALOG,
  DEFAULT_STORE_SETTINGS,
} from '../data/hopeBoostData';
import {
  CurrencyCode,
  FulfillmentMode,
  OrderRecord,
  OrderStatus,
  PaymentChannel,
  PaymentMethod,
  Promotion,
  ServicePackage,
  SocialPlatformId,
  StorePricingSettings,
  UserProfile,
} from '../types/hopeBoost';

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function subscribeToServices(
  onData: (services: ServicePackage[]) => void
): () => void {
  const path = 'services';
  const q = query(collection(db, path), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const firestoreMap = new Map<string, ServicePackage>();
      snapshot.docs.forEach((docSnap) => {
        const d = docSnap.data();
        firestoreMap.set(docSnap.id, {
          id: String(d.id ?? docSnap.id),
          platform: d.platform as SocialPlatformId,
          categoryKey: d.categoryKey,
          name: String(d.name ?? ''),
          description: String(d.description ?? ''),
          image: String(d.image ?? ''),
          unitLabel: String(d.unitLabel ?? ''),
          defaultQuantity: Number(d.defaultQuantity ?? 1000),
          minQty: Number(d.minQty ?? 100),
          maxQty: Number(d.maxQty ?? 100000),
          stepQty: Number(d.stepQty ?? 100),
          pricePer1000Usd: Number(d.pricePer1000Usd ?? 0),
          pricePer1000Cdf: Number(d.pricePer1000Cdf ?? 0),
          deliverySpeed: String(d.deliverySpeed ?? ''),
          providerServiceId: String(d.providerServiceId ?? ''),
          active: Boolean(d.active ?? true),
          sortOrder: Number(d.sortOrder ?? 99),
        });
      });

      if (firestoreMap.size === 0) {
        onData([...DEFAULT_SERVICES_CATALOG]);
        return;
      }

      const liveList = Array.from(firestoreMap.values());
      liveList.sort((a, b) => a.sortOrder - b.sortOrder);
      onData(liveList);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToSettings(
  onData: (settings: StorePricingSettings) => void
): () => void {
  const docRef = doc(db, 'settings', 'pricing');
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_STORE_SETTINGS);
        return;
      }
      const d = snap.data();
      onData({
        usdToCdfRate: Number(d.usdToCdfRate ?? DEFAULT_STORE_SETTINGS.usdToCdfRate),
        orangeMoneyNumber: String(
          d.orangeMoneyNumber ?? DEFAULT_STORE_SETTINGS.orangeMoneyNumber
        ),
        accountHolder: String(
          d.accountHolder ?? DEFAULT_STORE_SETTINGS.accountHolder
        ),
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'settings/pricing');
    }
  );
}

function mapUserProfileDoc(id: string, d: Record<string, unknown>): UserProfile {
  return {
    uid: String(d.uid ?? id),
    fullName: String(d.fullName ?? ''),
    email: String(d.email ?? ''),
    phone: String(d.phone ?? ''),
    city: String(d.city ?? ''),
    preferredCurrency: (d.preferredCurrency === 'CDF' ? 'CDF' : 'USD') as CurrencyCode,
    notes: String(d.notes ?? ''),
    blocked: Boolean(d.blocked ?? false),
    createdAtIso: timestampToIso(d.createdAt),
    updatedAtIso: timestampToIso(d.updatedAt),
  };
}

export function subscribeToUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void
): () => void {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapUserProfileDoc(snap.id, snap.data()));
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function upsertUserProfile(input: {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  preferredCurrency: CurrencyCode;
  isNew?: boolean;
}): Promise<void> {
  const path = `users/${input.uid}`;
  try {
    if (input.isNew) {
      await setDoc(doc(db, 'users', input.uid), {
        uid: input.uid,
        fullName: (input.fullName.trim() || 'Client HOPE BOOST').slice(0, 120),
        email: input.email.trim().slice(0, 160),
        phone: input.phone.trim().slice(0, 40),
        city: input.city.trim().slice(0, 80),
        preferredCurrency: input.preferredCurrency,
        notes: '',
        blocked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', input.uid), {
        fullName: (input.fullName.trim() || 'Client HOPE BOOST').slice(0, 120),
        phone: input.phone.trim().slice(0, 40),
        city: input.city.trim().slice(0, 80),
        preferredCurrency: input.preferredCurrency,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToAllUsersAdmin(
  onData: (users: UserProfile[]) => void
): () => void {
  const path = 'users';
  const q = query(collection(db, path), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapUserProfileDoc(d.id, d.data()));
      list.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function updateUserProfileAdmin(
  uid: string,
  patch: { notes: string; blocked: boolean }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      notes: patch.notes.trim().slice(0, 400),
      blocked: Boolean(patch.blocked),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToPromotions(
  onData: (promos: Promotion[]) => void
): () => void {
  const path = 'promotions';
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: Promotion[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id ?? docSnap.id),
          code: String(d.code ?? '').toUpperCase(),
          title: String(d.title ?? ''),
          discountType: d.discountType === 'fixed_usd' ? 'fixed_usd' : 'percent',
          discountValue: Number(d.discountValue ?? 0),
          minOrderUsd: Number(d.minOrderUsd ?? 0),
          active: Boolean(d.active ?? true),
          expiresAt: String(d.expiresAt ?? ''),
          updatedAtIso: timestampToIso(d.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function savePromotionInFirestore(promo: {
  id: string;
  code: string;
  title: string;
  discountType: 'percent' | 'fixed_usd';
  discountValue: number;
  minOrderUsd: number;
  active: boolean;
  expiresAt: string;
}): Promise<void> {
  const cleanId = promo.id.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
  const cleanCode = promo.code.toUpperCase().replace(/[^A-Z0-9_\-]/g, '').slice(0, 24);
  const path = `promotions/${cleanId}`;
  try {
    await setDoc(doc(db, 'promotions', cleanId), {
      id: cleanId,
      code: cleanCode,
      title: promo.title.trim().slice(0, 120),
      discountType: promo.discountType,
      discountValue:
        promo.discountType === 'percent'
          ? Math.min(95, Math.max(1, Number(promo.discountValue)))
          : Math.max(0.1, Number(promo.discountValue)),
      minOrderUsd: Math.max(0, Number(promo.minOrderUsd)),
      active: Boolean(promo.active),
      expiresAt: promo.expiresAt.trim().slice(0, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePromotionInFirestore(promoId: string): Promise<void> {
  const path = `promotions/${promoId}`;
  try {
    await deleteDoc(doc(db, 'promotions', promoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function mapOrderDoc(id: string, d: Record<string, unknown>): OrderRecord {
  const paymentChannelRaw = d.paymentChannel;
  const paymentChannel: PaymentChannel =
    paymentChannelRaw === 'orange_money_api' ||
    paymentChannelRaw === 'whatsapp_assisted'
      ? paymentChannelRaw
      : 'orange_money_manual';

  const fulfillmentMode: FulfillmentMode =
    d.fulfillmentMode === 'provider_api' ? 'provider_api' : 'manual';

  return {
    id,
    orderNumber: String(d.orderNumber ?? ''),
    ownerUid: String(d.ownerUid ?? ''),
    customerName: String(d.customerName ?? ''),
    customerPhone: String(d.customerPhone ?? ''),
    customerEmail: String(d.customerEmail ?? ''),
    platform: d.platform as SocialPlatformId,
    serviceId: String(d.serviceId ?? ''),
    serviceName: String(d.serviceName ?? ''),
    unitLabel: String(d.unitLabel ?? ''),
    quantity: Number(d.quantity ?? 0),
    targetLink: String(d.targetLink ?? ''),
    currency: (d.currency === 'CDF' ? 'CDF' : 'USD') as CurrencyCode,
    exchangeRate: Number(d.exchangeRate ?? DEFAULT_STORE_SETTINGS.usdToCdfRate),
    totalUsd: Number(d.totalUsd ?? 0),
    totalCdf: Number(d.totalCdf ?? 0),
    promoCode: String(d.promoCode ?? ''),
    discountUsd: Number(d.discountUsd ?? 0),
    discountCdf: Number(d.discountCdf ?? 0),
    paymentMethod: (d.paymentMethod === 'whatsapp_assisted'
      ? 'whatsapp_assisted'
      : 'orange_money') as PaymentMethod,
    paymentChannel,
    transactionRef: String(d.transactionRef ?? ''),
    proofImageUrl: String(d.proofImageUrl ?? ''),
    proofFileName: String(d.proofFileName ?? ''),
    paymentSubmittedAt: String(d.paymentSubmittedAt ?? ''),
    paymentVerifiedBy: String(d.paymentVerifiedBy ?? ''),
    payToken: String(d.payToken ?? ''),
    providerOrderId: String(d.providerOrderId ?? ''),
    fulfillmentMode,
    status: (d.status as OrderStatus) ?? 'en_attente_de_paiement',
    adminNote: String(d.adminNote ?? ''),
    createdAtIso: timestampToIso(d.createdAt),
    updatedAtIso: timestampToIso(d.updatedAt),
  };
}

export function subscribeToUserOrders(
  uid: string,
  onData: (orders: OrderRecord[]) => void
): () => void {
  const path = 'orders';
  const q = query(collection(db, path), where('ownerUid', '==', uid), limit(50));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((docSnap) =>
        mapOrderDoc(docSnap.id, docSnap.data())
      );
      list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToAllOrdersAdmin(
  onData: (orders: OrderRecord[]) => void
): () => void {
  const path = 'orders';
  const q = query(collection(db, path), limit(200));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((docSnap) =>
        mapOrderDoc(docSnap.id, docSnap.data())
      );
      list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export interface CreateOrderInput {
  ownerUid: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  platform: SocialPlatformId;
  serviceId: string;
  serviceName: string;
  unitLabel: string;
  quantity: number;
  targetLink: string;
  currency: CurrencyCode;
  exchangeRate: number;
  totalUsd: number;
  totalCdf: number;
  promoCode?: string;
  discountUsd?: number;
  discountCdf?: number;
  paymentMethod: PaymentMethod;
  transactionRef: string;
}

export function generateUniqueOrderNumber(): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 900000);
  const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `HB-${year}-${rand}${suffix}`;
}

export async function createOrderInFirestore(
  input: CreateOrderInput
): Promise<OrderRecord> {
  const orderNumber = generateUniqueOrderNumber();
  const orderId = orderNumber;
  const path = `orders/${orderId}`;

  const paymentChannel: PaymentChannel =
    input.paymentMethod === 'whatsapp_assisted'
      ? 'whatsapp_assisted'
      : 'orange_money_manual';

  const payload = {
    orderNumber,
    ownerUid: input.ownerUid,
    customerName: input.customerName.trim().slice(0, 120),
    customerPhone: input.customerPhone.trim().slice(0, 40),
    customerEmail: input.customerEmail.trim().slice(0, 160),
    platform: input.platform,
    serviceId: input.serviceId,
    serviceName: input.serviceName.slice(0, 140),
    unitLabel: input.unitLabel.slice(0, 40),
    quantity: Math.max(1, Math.round(input.quantity)),
    targetLink: input.targetLink.trim().slice(0, 300),
    currency: input.currency,
    exchangeRate: input.exchangeRate,
    totalUsd: Number(Math.max(0, input.totalUsd).toFixed(2)),
    totalCdf: Math.max(0, Math.round(input.totalCdf)),
    promoCode: (input.promoCode || '').trim().toUpperCase().slice(0, 32),
    discountUsd: Number(Math.max(0, input.discountUsd ?? 0).toFixed(2)),
    discountCdf: Math.max(0, Math.round(input.discountCdf ?? 0)),
    paymentMethod: input.paymentMethod,
    paymentChannel,
    transactionRef: input.transactionRef.trim().slice(0, 120),
    proofImageUrl: '',
    proofFileName: '',
    paymentSubmittedAt: '',
    paymentVerifiedBy: '',
    payToken: '',
    providerOrderId: '',
    fulfillmentMode: 'manual' as FulfillmentMode,
    status: 'en_attente_de_paiement' as OrderStatus,
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'orders', orderId), payload);
    const nowIso = new Date().toISOString();
    return {
      id: orderId,
      ...payload,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitManualPaymentProof(
  orderId: string,
  payload: {
    transactionRef: string;
    proofImageUrl: string;
    proofFileName: string;
  }
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      paymentChannel: 'orange_money_manual' as PaymentChannel,
      transactionRef: payload.transactionRef.trim().slice(0, 120),
      proofImageUrl: payload.proofImageUrl.trim().slice(0, 240),
      proofFileName: payload.proofFileName.trim().slice(0, 140),
      paymentSubmittedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function attachOrangeMoneyApiToken(
  orderId: string,
  payToken: string
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      paymentChannel: 'orange_money_api' as PaymentChannel,
      payToken: payToken.trim().slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrderByOwner(
  orderId: string,
  patch: { status?: 'annule'; transactionRef?: string }
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrderByAdmin(
  orderId: string,
  patch: {
    status: OrderStatus;
    adminNote: string;
    totalUsd: number;
    totalCdf: number;
    transactionRef: string;
    paymentVerifiedBy?: string;
    providerOrderId?: string;
    fulfillmentMode?: FulfillmentMode;
  }
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    const updatePayload: Record<string, unknown> = {
      status: patch.status,
      adminNote: patch.adminNote.trim().slice(0, 400),
      totalUsd: Number(patch.totalUsd.toFixed(2)),
      totalCdf: Math.round(patch.totalCdf),
      transactionRef: patch.transactionRef.trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    };
    if (typeof patch.paymentVerifiedBy === 'string') {
      updatePayload.paymentVerifiedBy = patch.paymentVerifiedBy.trim().slice(0, 160);
    }
    if (typeof patch.providerOrderId === 'string') {
      updatePayload.providerOrderId = patch.providerOrderId.trim().slice(0, 80);
    }
    if (patch.fulfillmentMode) {
      updatePayload.fulfillmentMode = patch.fulfillmentMode;
    }
    await updateDoc(doc(db, 'orders', orderId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveServiceInFirestore(
  service: ServicePackage
): Promise<void> {
  const path = `services/${service.id}`;
  try {
    await setDoc(doc(db, 'services', service.id), {
      id: service.id,
      platform: service.platform,
      categoryKey: service.categoryKey,
      name: service.name.trim().slice(0, 140),
      description: service.description.trim().slice(0, 500),
      image: service.image.trim().slice(0, 300),
      unitLabel: service.unitLabel.trim().slice(0, 40),
      defaultQuantity: Math.max(1, Math.round(service.defaultQuantity)),
      minQty: Math.max(1, Math.round(service.minQty)),
      maxQty: Math.max(service.minQty, Math.round(service.maxQty)),
      stepQty: Math.max(1, Math.round(service.stepQty)),
      pricePer1000Usd: Math.max(0, Number(service.pricePer1000Usd)),
      pricePer1000Cdf: Math.max(0, Math.round(service.pricePer1000Cdf)),
      deliverySpeed: service.deliverySpeed.trim().slice(0, 120),
      providerServiceId: (service.providerServiceId || '').trim().slice(0, 64),
      active: Boolean(service.active),
      sortOrder: Math.round(service.sortOrder),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteServiceInFirestore(serviceId: string): Promise<void> {
  const path = `services/${serviceId}`;
  try {
    await deleteDoc(doc(db, 'services', serviceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedAllServicesInFirestore(
  services: ServicePackage[]
): Promise<void> {
  const path = 'services';
  try {
    const batch = writeBatch(db);
    services.forEach((service) => {
      batch.set(doc(db, 'services', service.id), {
        id: service.id,
        platform: service.platform,
        categoryKey: service.categoryKey,
        name: service.name,
        description: service.description,
        image: service.image,
        unitLabel: service.unitLabel,
        defaultQuantity: service.defaultQuantity,
        minQty: service.minQty,
        maxQty: service.maxQty,
        stepQty: service.stepQty,
        pricePer1000Usd: service.pricePer1000Usd,
        pricePer1000Cdf: service.pricePer1000Cdf,
        deliverySpeed: service.deliverySpeed,
        providerServiceId: service.providerServiceId || '',
        active: service.active,
        sortOrder: service.sortOrder,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveSettingsInFirestore(
  settings: StorePricingSettings
): Promise<void> {
  const path = 'settings/pricing';
  try {
    await setDoc(doc(db, 'settings', 'pricing'), {
      usdToCdfRate: Math.max(100, Number(settings.usdToCdfRate)),
      orangeMoneyNumber: settings.orangeMoneyNumber.trim().slice(0, 32),
      accountHolder: settings.accountHolder.trim().slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
