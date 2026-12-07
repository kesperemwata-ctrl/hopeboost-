import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Ban,
  BarChart3,
  Bot,
  Check,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  ImagePlus,
  LogIn,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  BRAND_INFO,
  CATEGORY_LABELS,
  DEFAULT_SERVICES_CATALOG,
  GENERATED_ASSETS,
  ORDER_STATUS_META,
  PLATFORM_LABELS,
  formatAmount,
} from '../data/hopeBoostData';
import { signInWithGoogle } from '../firebase';
import {
  deletePromotionInFirestore,
  deleteServiceInFirestore,
  savePromotionInFirestore,
  saveServiceInFirestore,
  saveSettingsInFirestore,
  seedAllServicesInFirestore,
  subscribeToAllOrdersAdmin,
  subscribeToAllUsersAdmin,
  updateOrderByAdmin,
  updateUserProfileAdmin,
} from '../services/firestoreStore';
import {
  OrderRecord,
  OrderStatus,
  Promotion,
  ServiceCategoryKey,
  ServicePackage,
  SocialPlatformId,
  StorePricingSettings,
  UserProfile,
} from '../types/hopeBoost';

interface AdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  isAdminUser: boolean;
  services: ServicePackage[];
  promotions: Promotion[];
  settings: StorePricingSettings;
}

const ALL_STATUSES: OrderStatus[] = [
  'en_attente_de_paiement',
  'paye',
  'en_traitement',
  'termine',
  'annule',
];

const PLATFORM_CATEGORY_OPTIONS: Record<SocialPlatformId, ServiceCategoryKey[]> = {
  instagram: ['abonnes', 'likes', 'vues', 'commentaires', 'partages'],
  tiktok: ['abonnes', 'likes', 'vues', 'commentaires', 'partages'],
  facebook: ['followers', 'likes', 'vues', 'partages'],
  youtube: ['abonnes', 'vues', 'likes', 'commentaires'],
  telegram: ['membres', 'vues', 'reactions'],
};

const STUDIO_IMAGE_CHOICES: Array<{ label: string; url: string }> = [
  { label: 'Studio Marketing HOPE BOOST', url: GENERATED_ASSETS.heroStudio },
  { label: 'Studio Instagram', url: GENERATED_ASSETS.instagramStudio },
  { label: 'Plateau TikTok', url: GENERATED_ASSETS.tiktokStudio },
  { label: 'Broadcast YouTube', url: GENERATED_ASSETS.youtubeStudio },
  { label: 'Réseau Communautaire', url: GENERATED_ASSETS.communityReach },
  { label: 'Analytiques Croissance', url: GENERATED_ASSETS.analyticsGrowth },
];

type AdminTab =
  | 'stats'
  | 'verifications'
  | 'orders'
  | 'services'
  | 'clients'
  | 'promotions';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Lecture impossible'));
    };
    reader.onerror = () => reject(new Error('Erreur de lecture'));
    reader.readAsDataURL(file);
  });
}

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

function triggerCsvDownload(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const bom = '\uFEFF';
  const lines = [
    headers.map(escapeCsvCell).join(';'),
    ...rows.map((r) => r.map(escapeCsvCell).join(';')),
  ];
  const blob = new Blob([bom + lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  isOpen,
  onClose,
  user,
  isAdminUser,
  services,
  promotions,
  settings,
}) => {
  const [tab, setTab] = useState<AdminTab>('stats');
  const [adminOrders, setAdminOrders] = useState<OrderRecord[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);

  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [searchOrder, setSearchOrder] = useState('');
  const [refusalReasons, setRefusalReasons] = useState<Record<string, string>>({});

  const [orderEdits, setOrderEdits] = useState<
    Record<
      string,
      {
        status: OrderStatus;
        adminNote: string;
        totalUsd: number;
        totalCdf: number;
        transactionRef: string;
      }
    >
  >({});
  const [savedOrderId, setSavedOrderId] = useState<string | null>(null);

  // Provider API state
  const [providerApiStatus, setProviderApiStatus] = useState<{
    apiConfigured: boolean;
    providerHost: string;
    mode: string;
  } | null>(null);
  const [providerActionFeedback, setProviderActionFeedback] = useState<Record<string, string>>({});
  const [dispatchingOrderId, setDispatchingOrderId] = useState<string | null>(null);

  // Global settings
  const [rateDraft, setRateDraft] = useState<number>(settings.usdToCdfRate);
  const [omDraft, setOmDraft] = useState<string>(settings.orangeMoneyNumber);
  const [holderDraft, setHolderDraft] = useState<string>(settings.accountHolder);
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Services CRUD + Image upload
  const [serviceEdits, setServiceEdits] = useState<Record<string, ServicePackage>>({});
  const [savedServiceId, setSavedServiceId] = useState<string | null>(null);
  const [uploadingImageFor, setUploadingImageFor] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [adminMessage, setAdminMessage] = useState('');

  const [showNewServiceForm, setShowNewServiceForm] = useState(false);
  const [newSvcPlatform, setNewSvcPlatform] = useState<SocialPlatformId>('instagram');
  const [newSvcCategory, setNewSvcCategory] = useState<ServiceCategoryKey>('abonnes');
  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcDesc, setNewSvcDesc] = useState('');
  const [newSvcUnit, setNewSvcUnit] = useState('abonnés');
  const [newSvcDefaultQty, setNewSvcDefaultQty] = useState(1000);
  const [newSvcMinQty, setNewSvcMinQty] = useState(100);
  const [newSvcMaxQty, setNewSvcMaxQty] = useState(100000);
  const [newSvcStepQty, setNewSvcStepQty] = useState(100);
  const [newSvcUsd, setNewSvcUsd] = useState(0);
  const [newSvcCdf, setNewSvcCdf] = useState(0);
  const [newSvcSpeed, setNewSvcSpeed] = useState('Démarrage 15 min');
  const [newSvcProviderId, setNewSvcProviderId] = useState('');
  const [newSvcImage, setNewSvcImage] = useState<string>(GENERATED_ASSETS.instagramStudio);
  const [creatingService, setCreatingService] = useState(false);

  // Clients management edits
  const [clientEdits, setClientEdits] = useState<
    Record<string, { notes: string; blocked: boolean }>
  >({});
  const [savedClientUid, setSavedClientUid] = useState<string | null>(null);

  // Promotions CRUD
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoTitleInput, setPromoTitleInput] = useState('');
  const [promoTypeInput, setPromoTypeInput] = useState<'percent' | 'fixed_usd'>('percent');
  const [promoValInput, setPromoValInput] = useState(10);
  const [promoMinInput, setPromoMinInput] = useState(0);
  const [promoExpInput, setPromoExpInput] = useState('');
  const [savingPromo, setSavingPromo] = useState(false);

  useEffect(() => {
    setRateDraft(settings.usdToCdfRate);
    setOmDraft(settings.orangeMoneyNumber);
    setHolderDraft(settings.accountHolder);
  }, [settings]);

  useEffect(() => {
    const nextMap: Record<string, ServicePackage> = {};
    services.forEach((s) => {
      nextMap[s.id] = { ...s };
    });
    setServiceEdits(nextMap);
  }, [services]);

  useEffect(() => {
    if (!isOpen || !isAdminUser || !user) return;
    const unsubOrders = subscribeToAllOrdersAdmin(setAdminOrders);
    const unsubUsers = subscribeToAllUsersAdmin(setAdminUsers);

    user
      .getIdToken()
      .then((token) =>
        fetch('/api/providers/status', {
          headers: { Authorization: `Bearer ${token}` },
        })
      )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setProviderApiStatus(data);
      })
      .catch(() => {});

    return () => {
      unsubOrders();
      unsubUsers();
    };
  }, [isOpen, isAdminUser, user]);

  // Live Statistics computed directly from real orders
  const analytics = useMemo(() => {
    const confirmedStatuses = new Set<OrderStatus>([
      'paye',
      'en_traitement',
      'termine',
    ]);
    let revenueUsd = 0;
    let revenueCdf = 0;
    let confirmedCount = 0;
    let pendingProofCount = 0;
    let awaitingCount = 0;
    let completedCount = 0;

    const byPlatform: Record<SocialPlatformId, { orders: number; usd: number }> = {
      instagram: { orders: 0, usd: 0 },
      tiktok: { orders: 0, usd: 0 },
      facebook: { orders: 0, usd: 0 },
      youtube: { orders: 0, usd: 0 },
      telegram: { orders: 0, usd: 0 },
    };

    adminOrders.forEach((o) => {
      byPlatform[o.platform].orders += 1;
      if (confirmedStatuses.has(o.status)) {
        revenueUsd += o.totalUsd;
        revenueCdf += o.totalCdf;
        confirmedCount += 1;
        byPlatform[o.platform].usd += o.totalUsd;
      }
      if (o.status === 'en_attente_de_paiement') {
        awaitingCount += 1;
        if (o.paymentSubmittedAt || o.transactionRef || o.proofImageUrl) {
          pendingProofCount += 1;
        }
      }
      if (o.status === 'termine') {
        completedCount += 1;
      }
    });

    const avgBasketUsd = confirmedCount > 0 ? revenueUsd / confirmedCount : 0;

    return {
      totalOrders: adminOrders.length,
      confirmedCount,
      awaitingCount,
      pendingProofCount,
      completedCount,
      revenueUsd,
      revenueCdf,
      avgBasketUsd,
      byPlatform,
    };
  }, [adminOrders]);

  const verificationQueue = useMemo(() => {
    return adminOrders.filter(
      (o) =>
        o.status === 'en_attente_de_paiement' &&
        (Boolean(o.paymentSubmittedAt) ||
          Boolean(o.transactionRef) ||
          Boolean(o.proofImageUrl))
    );
  }, [adminOrders]);

  const filteredOrders = useMemo(() => {
    const q = searchOrder.trim().toLowerCase();
    return adminOrders.filter((ord) => {
      if (statusFilter !== 'all' && ord.status !== statusFilter) return false;
      if (!q) return true;
      return (
        ord.orderNumber.toLowerCase().includes(q) ||
        ord.customerName.toLowerCase().includes(q) ||
        ord.customerPhone.toLowerCase().includes(q) ||
        ord.transactionRef.toLowerCase().includes(q) ||
        ord.serviceName.toLowerCase().includes(q)
      );
    });
  }, [adminOrders, statusFilter, searchOrder]);

  const clientStatsMap = useMemo(() => {
    const map = new Map<string, { count: number; totalUsd: number }>();
    adminOrders.forEach((o) => {
      const curr = map.get(o.ownerUid) ?? { count: 0, totalUsd: 0 };
      curr.count += 1;
      if (o.status === 'paye' || o.status === 'en_traitement' || o.status === 'termine') {
        curr.totalUsd += o.totalUsd;
      }
      map.set(o.ownerUid, curr);
    });
    return map;
  }, [adminOrders]);

  if (!isOpen) return null;

  const getOrderEdit = (ord: OrderRecord) => {
    return (
      orderEdits[ord.id] ?? {
        status: ord.status,
        adminNote: ord.adminNote,
        totalUsd: ord.totalUsd,
        totalCdf: ord.totalCdf,
        transactionRef: ord.transactionRef,
      }
    );
  };

  const handleSaveOrder = async (ord: OrderRecord) => {
    const patch = getOrderEdit(ord);
    await updateOrderByAdmin(ord.id, {
      ...patch,
      paymentVerifiedBy:
        patch.status === 'paye' ||
        patch.status === 'en_traitement' ||
        patch.status === 'termine'
          ? ord.paymentVerifiedBy || (user?.email ?? 'admin')
          : ord.paymentVerifiedBy,
    });
    setSavedOrderId(ord.id);
    window.setTimeout(() => {
      setSavedOrderId((curr) => (curr === ord.id ? null : curr));
    }, 1800);
  };

  const handleVerifyAndConfirmPayment = async (ord: OrderRecord) => {
    const patch = getOrderEdit(ord);
    const verifiedBy = user?.email ?? 'admin';
    await updateOrderByAdmin(ord.id, {
      ...patch,
      status: 'paye',
      paymentVerifiedBy: verifiedBy,
      adminNote:
        patch.adminNote ||
        `Paiement Orange Money vérifié (${patch.transactionRef || 'confirmé'}).`,
    });
    setOrderEdits((prev) => ({
      ...prev,
      [ord.id]: {
        ...patch,
        status: 'paye',
      },
    }));
    setSavedOrderId(ord.id);
    window.setTimeout(() => {
      setSavedOrderId((curr) => (curr === ord.id ? null : curr));
    }, 1800);
  };

  const handleRefusePayment = async (ord: OrderRecord) => {
    const patch = getOrderEdit(ord);
    const reason =
      (refusalReasons[ord.id] || '').trim() ||
      'Paiement refusé après vérification : référence ou capture Orange Money non valide.';
    await updateOrderByAdmin(ord.id, {
      ...patch,
      status: 'annule',
      paymentVerifiedBy: `Refusé par ${user?.email ?? 'admin'}`,
      adminNote: reason,
    });
    setSavedOrderId(ord.id);
    window.setTimeout(() => {
      setSavedOrderId((curr) => (curr === ord.id ? null : curr));
    }, 1800);
  };

  const handleDispatchToProvider = async (ord: OrderRecord) => {
    if (!user) return;
    const svc = services.find((s) => s.id === ord.serviceId);
    const providerServiceId = svc?.providerServiceId || '';

    setDispatchingOrderId(ord.id);
    setProviderActionFeedback((prev) => ({ ...prev, [ord.id]: '' }));

    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/providers/dispatch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orderNumber: ord.orderNumber,
          providerServiceId,
          targetLink: ord.targetLink,
          quantity: ord.quantity,
        }),
      });
      const json = (await res.json()) as {
        dispatched?: boolean;
        providerOrderId?: string;
        message?: string;
        error?: string;
      };

      if (!res.ok || !json.dispatched || !json.providerOrderId) {
        setProviderActionFeedback((prev) => ({
          ...prev,
          [ord.id]:
            json.message ||
            json.error ||
            'Traitement manuel requis pour cette commande.',
        }));
        return;
      }

      const patch = getOrderEdit(ord);
      await updateOrderByAdmin(ord.id, {
        ...patch,
        status: 'en_traitement',
        providerOrderId: json.providerOrderId,
        fulfillmentMode: 'provider_api',
        adminNote:
          patch.adminNote ||
          `Commande transmise automatiquement au fournisseur (#${json.providerOrderId}).`,
      });
      setProviderActionFeedback((prev) => ({
        ...prev,
        [ord.id]: `Transmise avec succès au fournisseur (#${json.providerOrderId}).`,
      }));
    } catch (err) {
      setProviderActionFeedback((prev) => ({
        ...prev,
        [ord.id]:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la transmission API.',
      }));
    } finally {
      setDispatchingOrderId(null);
    }
  };

  const handleCheckProviderStatus = async (ord: OrderRecord) => {
    if (!user || !ord.providerOrderId) return;
    setDispatchingOrderId(ord.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/providers/check-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ providerOrderId: ord.providerOrderId }),
      });
      const json = (await res.json()) as {
        providerStatus?: string;
        remains?: string | number;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setProviderActionFeedback((prev) => ({
          ...prev,
          [ord.id]: json.message || json.error || 'Statut indisponible.',
        }));
      } else {
        setProviderActionFeedback((prev) => ({
          ...prev,
          [ord.id]: `Statut fournisseur : ${json.providerStatus} (Reste : ${json.remains})`,
        }));
      }
    } finally {
      setDispatchingOrderId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSettingsInFirestore({
      usdToCdfRate: rateDraft,
      orangeMoneyNumber: omDraft,
      accountHolder: holderDraft,
    });
    setSettingsSaved(true);
    window.setTimeout(() => setSettingsSaved(false), 1800);
  };

  const handleUploadServiceImage = async (
    file: File,
    targetServiceId: string | 'new'
  ) => {
    if (!user) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setAdminMessage('Format image refusé : utilisez PNG, JPG ou WEBP.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setAdminMessage('Image trop volumineuse (max 4 Mo).');
      return;
    }
    setUploadingImageFor(targetServiceId);
    setAdminMessage('');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const token = await user.getIdToken();
      const res = await fetch('/api/uploads/service-image', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          base64Data: dataUrl,
        }),
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        throw new Error(json.error || 'Échec du téléversement.');
      }

      if (targetServiceId === 'new') {
        setNewSvcImage(json.url);
      } else {
        setServiceEdits((prev) => {
          const curr = prev[targetServiceId];
          if (!curr) return prev;
          return {
            ...prev,
            [targetServiceId]: { ...curr, image: json.url! },
          };
        });
      }
      setAdminMessage('Image téléversée avec succès. Cliquez sur Sauver pour enregistrer.');
    } catch (err) {
      setAdminMessage(
        err instanceof Error ? err.message : 'Erreur lors du téléversement.'
      );
    } finally {
      setUploadingImageFor(null);
    }
  };

  const handleSaveService = async (serviceId: string) => {
    const draft = serviceEdits[serviceId];
    if (!draft) return;
    await saveServiceInFirestore(draft);
    setSavedServiceId(serviceId);
    window.setTimeout(() => {
      setSavedServiceId((curr) => (curr === serviceId ? null : curr));
    }, 1800);
  };

  const handleDeleteService = async (serviceId: string, name: string) => {
    if (!window.confirm(`Supprimer définitivement le service « ${name} » ?`)) {
      return;
    }
    await deleteServiceInFirestore(serviceId);
    setAdminMessage(`Service « ${name} » supprimé de la base.`);
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newSvcName.trim().length < 2 || newSvcDesc.trim().length < 5) {
      setAdminMessage('Nom (min 2 car.) et description (min 5 car.) requis.');
      return;
    }
    setCreatingService(true);
    try {
      const slug = `${newSvcPlatform.slice(0, 2)}-${newSvcCategory}-${Date.now().toString(36)}`;
      await saveServiceInFirestore({
        id: slug,
        platform: newSvcPlatform,
        categoryKey: newSvcCategory,
        name: newSvcName.trim(),
        description: newSvcDesc.trim(),
        image: newSvcImage,
        unitLabel: newSvcUnit.trim() || 'unités',
        defaultQuantity: newSvcDefaultQty,
        minQty: newSvcMinQty,
        maxQty: newSvcMaxQty,
        stepQty: newSvcStepQty,
        pricePer1000Usd: newSvcUsd,
        pricePer1000Cdf: newSvcCdf || Math.round((newSvcUsd * rateDraft) / 50) * 50,
        deliverySpeed: newSvcSpeed.trim() || 'Démarrage 15 min',
        providerServiceId: newSvcProviderId.trim(),
        active: true,
        sortOrder: services.length + 1,
      });
      setNewSvcName('');
      setNewSvcDesc('');
      setNewSvcProviderId('');
      setShowNewServiceForm(false);
      setAdminMessage('Nouveau service ajouté au catalogue.');
    } finally {
      setCreatingService(false);
    }
  };

  const handleSeedCatalog = async () => {
    setSeeding(true);
    setAdminMessage('');
    try {
      await seedAllServicesInFirestore(
        services.length >= DEFAULT_SERVICES_CATALOG.length
          ? services
          : DEFAULT_SERVICES_CATALOG
      );
      setAdminMessage('Catalogue synchronisé dans la base de données Firestore.');
    } finally {
      setSeeding(false);
    }
  };

  const handleExportOrdersCsv = () => {
    const headers = [
      'Numero',
      'Date',
      'Client',
      'Telephone',
      'Email',
      'Reseau',
      'Service',
      'Quantite',
      'Lien',
      'Total USD',
      'Total CDF',
      'Code Promo',
      'Statut',
      'Ref Orange Money',
      'Verifie par',
      'Mode Traitement',
      'ID Fournisseur',
    ];
    const rows = adminOrders.map((o) => [
      o.orderNumber,
      new Date(o.createdAtIso).toLocaleString('fr-FR'),
      o.customerName,
      o.customerPhone,
      o.customerEmail,
      PLATFORM_LABELS[o.platform],
      o.serviceName,
      o.quantity,
      o.targetLink,
      o.totalUsd.toFixed(2),
      o.totalCdf,
      o.promoCode,
      ORDER_STATUS_META[o.status].label,
      o.transactionRef,
      o.paymentVerifiedBy,
      o.fulfillmentMode,
      o.providerOrderId,
    ]);
    triggerCsvDownload(`hope-boost-commandes-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const handleExportPaymentsCsv = () => {
    const headers = [
      'Numero Commande',
      'Date Soumission',
      'Client',
      'Telephone',
      'Canal',
      'Reference Transaction',
      'Montant USD',
      'Montant CDF',
      'Statut',
      'Verifie Par',
      'Capture',
    ];
    const rows = adminOrders
      .filter((o) => o.transactionRef || o.paymentSubmittedAt || o.status !== 'en_attente_de_paiement')
      .map((o) => [
        o.orderNumber,
        o.paymentSubmittedAt ? new Date(o.paymentSubmittedAt).toLocaleString('fr-FR') : '',
        o.customerName,
        o.customerPhone,
        o.paymentChannel,
        o.transactionRef,
        o.totalUsd.toFixed(2),
        o.totalCdf,
        ORDER_STATUS_META[o.status].label,
        o.paymentVerifiedBy,
        o.proofImageUrl,
      ]);
    triggerCsvDownload(`hope-boost-paiements-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const handleSaveClient = async (profile: UserProfile) => {
    const edit = clientEdits[profile.uid] ?? {
      notes: profile.notes,
      blocked: profile.blocked,
    };
    await updateUserProfileAdmin(profile.uid, edit);
    setSavedClientUid(profile.uid);
    window.setTimeout(() => {
      setSavedClientUid((curr) => (curr === profile.uid ? null : curr));
    }, 1800);
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = promoCodeInput.toUpperCase().replace(/[^A-Z0-9_\-]/g, '');
    if (cleanCode.length < 3 || promoTitleInput.trim().length < 2) {
      setAdminMessage('Code promo (min 3 car.) et libellé requis.');
      return;
    }
    setSavingPromo(true);
    try {
      await savePromotionInFirestore({
        id: `promo-${cleanCode.toLowerCase()}`,
        code: cleanCode,
        title: promoTitleInput.trim(),
        discountType: promoTypeInput,
        discountValue: promoValInput,
        minOrderUsd: promoMinInput,
        active: true,
        expiresAt: promoExpInput.trim(),
      });
      setPromoCodeInput('');
      setPromoTitleInput('');
      setPromoValInput(10);
      setPromoMinInput(0);
      setPromoExpInput('');
    } finally {
      setSavingPromo(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Tableau de bord Administrateur HOPE BOOST"
    >
      <div className="flex h-[92vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#070D21] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Tableau de bord Administrateur HOPE BOOST
            </h2>
            <p className="text-xs text-slate-400">
              Revenus, vérifications Orange Money, catalogue, clients, promotions & automatisation API
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer l'administration"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!user ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <h3 className="font-display text-xl font-bold text-white">
              Authentification Administrateur requise
            </h3>
            <p className="mt-2 max-w-md text-sm text-slate-300">
              Connectez-vous avec votre compte Google vérifié autorisé ({BRAND_INFO.adminEmails.join(' ou ')}) pour accéder à l’administration.
            </p>
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-6 py-3 text-sm font-semibold text-white cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Se connecter avec Google</span>
            </button>
          </div>
        ) : !isAdminUser ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <ShieldAlert className="w-10 h-10 text-amber-300 mb-3" />
            <h3 className="font-display text-xl font-bold text-white">
              Accès réservé à l’administration
            </h3>
            <p className="mt-2 max-w-md text-sm text-slate-300">
              Le compte connecté ({user.email}) dispose d’un accès client standard. Veuillez utiliser un compte administrateur vérifié pour accéder à ce tableau de bord.
            </p>
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#050816]/75 px-6 py-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'stats', label: 'Statistiques & Revenus', icon: BarChart3 },
                    {
                      id: 'verifications',
                      label: `Vérifier Paiements (${verificationQueue.length})`,
                      icon: ShieldCheck,
                    },
                    {
                      id: 'orders',
                      label: `Commandes & API (${adminOrders.length})`,
                      icon: Bot,
                    },
                    {
                      id: 'services',
                      label: `Services & Tarifs (${services.length})`,
                      icon: Database,
                    },
                    { id: 'clients', label: `Clients (${adminUsers.length})`, icon: Users },
                    { id: 'promotions', label: `Promotions (${promotions.length})`, icon: Tag },
                  ] as Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }>
                ).map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                          : 'border border-white/10 bg-[#0B122A] text-slate-300 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <span className="text-xs text-slate-400">
                Admin : <span className="text-white font-medium">{user.email}</span>
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* TAB 1: STATISTIQUES, REVENUS & EXPORTS CSV */}
              {tab === 'stats' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-bold text-white">
                        Revenus confirmés & Performance en temps réel
                      </h3>
                      <p className="text-xs text-slate-400">
                        Calculés exclusivement à partir des commandes réelles enregistrées en base Firestore.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleExportOrdersCsv}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Exporter Commandes (CSV)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportPaymentsCsv}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/40 bg-violet-500/10 px-4 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/20 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Exporter Paiements (CSV)</span>
                      </button>
                    </div>
                  </div>

                  {/* Real KPI Cards */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-5 space-y-1">
                      <span className="text-xs text-slate-400">Revenus confirmés (USD)</span>
                      <p className="font-mono text-2xl font-bold text-white tabular-nums">
                        {formatAmount(analytics.revenueUsd, analytics.revenueCdf, 'USD', true)}
                      </p>
                      <p className="font-mono text-xs text-cyan-300 tabular-nums">
                        {formatAmount(analytics.revenueUsd, analytics.revenueCdf, 'CDF', true)}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-5 space-y-1">
                      <span className="text-xs text-slate-400">Commandes validées / Total</span>
                      <p className="font-mono text-2xl font-bold text-emerald-300 tabular-nums">
                        {analytics.confirmedCount} / {analytics.totalOrders}
                      </p>
                      <p className="text-xs text-slate-400">
                        {analytics.completedCount} terminées avec succès
                      </p>
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-5 space-y-1">
                      <span className="text-xs text-slate-400">Preuves à vérifier</span>
                      <p className="font-mono text-2xl font-bold text-amber-300 tabular-nums">
                        {analytics.pendingProofCount}
                      </p>
                      <p className="text-xs text-slate-400">
                        Sur {analytics.awaitingCount} commandes en attente
                      </p>
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-5 space-y-1">
                      <span className="text-xs text-slate-400">Panier moyen confirmé</span>
                      <p className="font-mono text-2xl font-bold text-violet-300 tabular-nums">
                        {analytics.avgBasketUsd.toFixed(2)} USD
                      </p>
                      <p className="text-xs text-slate-400">
                        Passerelle API : {providerApiStatus?.apiConfigured ? 'Connectée' : 'Mode Manuel'}
                      </p>
                    </div>
                  </div>

                  {/* Platform Revenue Breakdown */}
                  <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-6 space-y-4">
                    <h4 className="font-display text-base font-bold text-white">
                      Répartition des commandes et revenus par réseau social
                    </h4>
                    <div className="space-y-3">
                      {(['instagram', 'tiktok', 'facebook', 'youtube', 'telegram'] as SocialPlatformId[]).map(
                        (net) => {
                          const stat = analytics.byPlatform[net];
                          const pct =
                            analytics.totalOrders > 0
                              ? Math.round((stat.orders / analytics.totalOrders) * 100)
                              : 0;
                          return (
                            <div key={net} className="space-y-1.5 text-xs">
                              <div className="flex justify-between">
                                <span className="font-semibold text-white">
                                  {PLATFORM_LABELS[net]}
                                </span>
                                <span className="font-mono text-slate-300 tabular-nums">
                                  {stat.orders} commande(s) · {stat.usd.toFixed(2)} USD ({pct}%)
                                </span>
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-[#060B1C]">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: DEDICATED PAYMENT VERIFICATION QUEUE */}
              {tab === 'verifications' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      File de vérification des paiements Orange Money
                    </h3>
                    <p className="text-xs text-slate-400">
                      Inspectez chaque référence SMS et capture d’écran avant de confirmer ou refuser le paiement.
                    </p>
                  </div>

                  {verificationQueue.length === 0 ? (
                    <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-10 text-center text-sm text-slate-400">
                      Aucune preuve de paiement en attente de vérification pour le moment.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      {verificationQueue.map((ord) => (
                        <div
                          key={ord.id}
                          className="rounded-2xl border border-amber-400/25 bg-[#0B122A] p-5 space-y-4 text-xs"
                        >
                          <div className="flex items-center justify-between border-b border-white/10 pb-3">
                            <div>
                              <span className="font-mono text-sm font-bold text-cyan-300">
                                {ord.orderNumber}
                              </span>
                              <p className="text-slate-300 mt-0.5">
                                {ord.customerName} · {ord.customerPhone}
                              </p>
                            </div>
                            <div className="text-right font-mono">
                              <p className="font-bold text-white">
                                {formatAmount(ord.totalUsd, ord.totalCdf, 'USD', true)}
                              </p>
                              <p className="text-cyan-300">
                                {formatAmount(ord.totalUsd, ord.totalCdf, 'CDF', true)}
                              </p>
                            </div>
                          </div>

                          <div className="rounded-xl bg-[#060B1C] p-3.5 space-y-2">
                            <p>
                              Service :{' '}
                              <span className="font-semibold text-white">
                                {PLATFORM_LABELS[ord.platform]} · {ord.serviceName} ({ord.quantity.toLocaleString('fr-FR')} {ord.unitLabel})
                              </span>
                            </p>
                            <p>
                              Référence Orange Money :{' '}
                              <span className="font-mono font-bold text-amber-200">
                                {ord.transactionRef || 'Non fournie'}
                              </span>
                            </p>
                            {ord.proofImageUrl && (
                              <div className="pt-2 space-y-2">
                                <a
                                  href={ord.proofImageUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 text-cyan-300 hover:underline font-medium"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>Agrandir la capture ({ord.proofFileName})</span>
                                </a>
                                <img
                                  src={ord.proofImageUrl}
                                  alt={`Capture ${ord.orderNumber}`}
                                  className="max-h-56 w-auto rounded-lg border border-white/10 object-contain"
                                />
                              </div>
                            )}
                          </div>

                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              Motif en cas de refus (optionnel)
                            </label>
                            <input
                              type="text"
                              value={refusalReasons[ord.id] || ''}
                              onChange={(e) =>
                                setRefusalReasons((prev) => ({
                                  ...prev,
                                  [ord.id]: e.target.value,
                                }))
                              }
                              placeholder="Ex. Référence introuvable sur notre compte 0892716298..."
                              className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-3 py-2 text-xs text-white"
                            />
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleVerifyAndConfirmPayment(ord)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Confirmer paiement (Payé)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRefusePayment(ord)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 px-4 py-2.5 text-xs font-bold text-rose-200 cursor-pointer"
                            >
                              <XCircle className="w-4 h-4" />
                              <span>Refuser</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: COMMANDES & AUTOMATISATION API FOURNISSEUR */}
              {tab === 'orders' && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-white/10 bg-[#0B122A] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <Bot className="w-4 h-4 text-cyan-300" />
                      <span>
                        Automatisation fournisseur API :{' '}
                        <strong className="text-white">
                          {providerApiStatus?.apiConfigured
                            ? `Connectée (${providerApiStatus.providerHost})`
                            : 'Non connectée (Traitement manuel actif)'}
                        </strong>
                      </span>
                    </div>
                    <span className="text-slate-400">
                      Configurez <code className="text-cyan-300">PROVIDER_API_URL</code> et{' '}
                      <code className="text-cyan-300">PROVIDER_API_KEY</code> côté serveur pour le traitement automatique.
                    </span>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setStatusFilter('all')}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                          statusFilter === 'all'
                            ? 'border-cyan-400 bg-cyan-400/15 text-white'
                            : 'border-white/10 bg-[#0B122A] text-slate-300'
                        }`}
                      >
                        Tous
                      </button>
                      {ALL_STATUSES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStatusFilter(st)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                            statusFilter === st
                              ? 'border-cyan-400 bg-cyan-400/15 text-white'
                              : 'border-white/10 bg-[#0B122A] text-slate-300'
                          }`}
                        >
                          {ORDER_STATUS_META[st].label}
                        </button>
                      ))}
                    </div>

                    <div className="relative w-full sm:w-64">
                      <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="search"
                        value={searchOrder}
                        onChange={(e) => setSearchOrder(e.target.value)}
                        placeholder="ID HB-..., réf, client..."
                        className="w-full rounded-xl border border-white/15 bg-[#0B122A] pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  {filteredOrders.length === 0 ? (
                    <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-10 text-center text-sm text-slate-400">
                      Aucune commande ne correspond à ces critères.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredOrders.map((ord) => {
                        const edit = getOrderEdit(ord);
                        const isSaved = savedOrderId === ord.id;
                        const feedback = providerActionFeedback[ord.id];
                        return (
                          <div
                            key={ord.id}
                            className="rounded-2xl border border-white/10 bg-[#0B122A] p-5 space-y-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                              <div className="flex flex-wrap items-center gap-3">
                                <span className="font-mono text-sm font-bold text-cyan-300">
                                  {ord.orderNumber}
                                </span>
                                <span className="text-xs text-slate-300">
                                  {ord.customerName} · {ord.customerPhone}
                                </span>
                                <span
                                  className={`text-xs font-semibold ${ORDER_STATUS_META[ord.status].toneClass}`}
                                >
                                  {ORDER_STATUS_META[ord.status].label}
                                </span>
                              </div>
                              <span className="text-xs text-slate-400">
                                {new Date(ord.createdAtIso).toLocaleString('fr-FR')}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 text-xs">
                              <div className="lg:col-span-5 space-y-2">
                                <p className="font-semibold text-white">
                                  {PLATFORM_LABELS[ord.platform]} · {ord.serviceName}
                                </p>
                                <p className="text-slate-300">
                                  Quantité :{' '}
                                  <span className="font-mono text-white tabular-nums">
                                    {ord.quantity.toLocaleString('fr-FR')} {ord.unitLabel}
                                  </span>
                                </p>
                                <p className="break-all text-cyan-300">{ord.targetLink}</p>

                                <div className="mt-2 rounded-xl border border-white/10 bg-[#060B1C] p-3 space-y-1.5">
                                  <div className="flex justify-between">
                                    <span className="text-slate-400">Réf. Orange Money :</span>
                                    <span className="font-mono font-semibold text-amber-200">
                                      {ord.transactionRef || 'Non renseignée'}
                                    </span>
                                  </div>
                                  {ord.proofImageUrl && (
                                    <a
                                      href={ord.proofImageUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-cyan-300 hover:underline"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                      <span>Voir capture ({ord.proofFileName})</span>
                                    </a>
                                  )}
                                  {ord.paymentVerifiedBy && (
                                    <p className="text-emerald-300">
                                      Vérification : {ord.paymentVerifiedBy}
                                    </p>
                                  )}
                                  <p className="text-slate-400">
                                    Traitement :{' '}
                                    {ord.fulfillmentMode === 'provider_api'
                                      ? `API Fournisseur (#${ord.providerOrderId})`
                                      : 'Manuel'}
                                  </p>
                                </div>
                              </div>

                              <div className="lg:col-span-7 grid grid-cols-1 gap-3 sm:grid-cols-2 content-start">
                                <div>
                                  <label className="block text-[11px] text-slate-400 mb-1">
                                    Statut de commande
                                  </label>
                                  <select
                                    value={edit.status}
                                    onChange={(e) =>
                                      setOrderEdits((prev) => ({
                                        ...prev,
                                        [ord.id]: {
                                          ...edit,
                                          status: e.target.value as OrderStatus,
                                        },
                                      }))
                                    }
                                    className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-3 py-2 text-xs text-white"
                                  >
                                    {ALL_STATUSES.map((st) => (
                                      <option key={st} value={st}>
                                        {ORDER_STATUS_META[st].label}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="block text-[11px] text-slate-400 mb-1">
                                      Montant USD
                                    </label>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={edit.totalUsd}
                                      onChange={(e) =>
                                        setOrderEdits((prev) => ({
                                          ...prev,
                                          [ord.id]: {
                                            ...edit,
                                            totalUsd: Number(e.target.value),
                                          },
                                        }))
                                      }
                                      className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-2 font-mono text-xs text-white"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-400 mb-1">
                                      Montant CDF
                                    </label>
                                    <input
                                      type="number"
                                      step="50"
                                      min="0"
                                      value={edit.totalCdf}
                                      onChange={(e) =>
                                        setOrderEdits((prev) => ({
                                          ...prev,
                                          [ord.id]: {
                                            ...edit,
                                            totalCdf: Number(e.target.value),
                                          },
                                        }))
                                      }
                                      className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-2 font-mono text-xs text-white"
                                    />
                                  </div>
                                </div>

                                <div className="sm:col-span-2">
                                  <label className="block text-[11px] text-slate-400 mb-1">
                                    Note administrateur (visible client)
                                  </label>
                                  <input
                                    type="text"
                                    value={edit.adminNote}
                                    onChange={(e) =>
                                      setOrderEdits((prev) => ({
                                        ...prev,
                                        [ord.id]: {
                                          ...edit,
                                          adminNote: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="Ex. Paiement vérifié, campagne en cours..."
                                    className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-3 py-2 text-xs text-white"
                                  />
                                </div>

                                {feedback && (
                                  <p className="sm:col-span-2 rounded-lg border border-cyan-400/25 bg-cyan-400/10 px-3 py-2 text-[11px] text-cyan-200">
                                    {feedback}
                                  </p>
                                )}

                                <div className="sm:col-span-2 flex flex-wrap items-center justify-end gap-2 pt-1">
                                  {ord.status === 'en_attente_de_paiement' && (
                                    <button
                                      type="button"
                                      onClick={() => handleVerifyAndConfirmPayment(ord)}
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Confirmer paiement</span>
                                    </button>
                                  )}

                                  {ord.providerOrderId ? (
                                    <button
                                      type="button"
                                      onClick={() => handleCheckProviderStatus(ord)}
                                      disabled={dispatchingOrderId === ord.id}
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 cursor-pointer"
                                    >
                                      <RefreshCw className="w-3.5 h-3.5" />
                                      <span>Statut API (#{ord.providerOrderId})</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleDispatchToProvider(ord)}
                                      disabled={dispatchingOrderId === ord.id}
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/15 px-3 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 cursor-pointer"
                                    >
                                      <Bot className="w-3.5 h-3.5" />
                                      <span>
                                        {dispatchingOrderId === ord.id
                                          ? 'Envoi...'
                                          : 'Envoyer au fournisseur API'}
                                      </span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => handleSaveOrder(ord)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                                  >
                                    {isSaved ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Enregistré</span>
                                      </>
                                    ) : (
                                      <>
                                        <Save className="w-3.5 h-3.5" />
                                        <span>Mettre à jour</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: SERVICES, PRIX, IMAGES & AJOUT/SUPPRESSION */}
              {tab === 'services' && (
                <div className="space-y-6">
                  <form
                    onSubmit={handleSaveSettings}
                    className="rounded-2xl border border-cyan-400/25 bg-[#0B122A] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-display text-base font-bold text-white">
                        Paramètres globaux de devise et paiement
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleSeedCatalog}
                          disabled={seeding}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 cursor-pointer"
                        >
                          <Database className="w-3.5 h-3.5" />
                          <span>
                            {seeding ? 'Synchronisation...' : 'Initialiser les 21 services'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowNewServiceForm((v) => !v)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Ajouter un service</span>
                        </button>
                      </div>
                    </div>

                    {adminMessage && (
                      <p className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-xs text-cyan-200">
                        {adminMessage}
                      </p>
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">
                          Taux de change (1 USD en CDF)
                        </label>
                        <input
                          type="number"
                          min="100"
                          step="10"
                          value={rateDraft}
                          onChange={(e) => setRateDraft(Number(e.target.value))}
                          className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3 py-2 font-mono text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">
                          Numéro Orange Money
                        </label>
                        <input
                          type="text"
                          value={omDraft}
                          onChange={(e) => setOmDraft(e.target.value)}
                          className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3 py-2 font-mono text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">
                          Titulaire du compte
                        </label>
                        <input
                          type="text"
                          value={holderDraft}
                          onChange={(e) => setHolderDraft(e.target.value)}
                          className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3 py-2 text-sm text-white"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      {settingsSaved ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Paramètres enregistrés</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4" />
                          <span>Enregistrer les paramètres</span>
                        </>
                      )}
                    </button>
                  </form>

                  {/* ADD NEW SERVICE FORM */}
                  {showNewServiceForm && (
                    <form
                      onSubmit={handleCreateService}
                      className="rounded-2xl border border-emerald-400/30 bg-[#0B122A] p-5 space-y-4 text-xs"
                    >
                      <h4 className="font-display text-base font-bold text-white">
                        Nouveau service dans la boutique
                      </h4>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="block text-slate-300 mb-1">Réseau *</label>
                          <select
                            value={newSvcPlatform}
                            onChange={(e) => {
                              const nextP = e.target.value as SocialPlatformId;
                              setNewSvcPlatform(nextP);
                              setNewSvcCategory(PLATFORM_CATEGORY_OPTIONS[nextP][0]);
                            }}
                            className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-3 py-2 text-white"
                          >
                            {(['instagram', 'tiktok', 'facebook', 'youtube', 'telegram'] as SocialPlatformId[]).map((p) => (
                              <option key={p} value={p}>{PLATFORM_LABELS[p]}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-slate-300 mb-1">Catégorie *</label>
                          <select
                            value={newSvcCategory}
                            onChange={(e) => setNewSvcCategory(e.target.value as ServiceCategoryKey)}
                            className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-3 py-2 text-white"
                          >
                            {PLATFORM_CATEGORY_OPTIONS[newSvcPlatform].map((cat) => (
                              <option key={cat} value={cat}>{CATEGORY_LABELS[cat]}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-slate-300 mb-1">Nom du service *</label>
                          <input
                            type="text"
                            required
                            value={newSvcName}
                            onChange={(e) => setNewSvcName(e.target.value)}
                            placeholder="Ex. Abonnés Instagram Premium"
                            className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-3 py-2 text-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-slate-300 mb-1">Description *</label>
                        <input
                          type="text"
                          required
                          value={newSvcDesc}
                          onChange={(e) => setNewSvcDesc(e.target.value)}
                          placeholder="Décrivez le service et ses avantages..."
                          className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-3 py-2 text-white"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
                        <div>
                          <label className="block text-slate-400 mb-1">Unité</label>
                          <input
                            type="text"
                            value={newSvcUnit}
                            onChange={(e) => setNewSvcUnit(e.target.value)}
                            className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-2 text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">Qté défaut</label>
                          <input
                            type="number"
                            min="1"
                            value={newSvcDefaultQty}
                            onChange={(e) => setNewSvcDefaultQty(Number(e.target.value))}
                            className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-2 font-mono text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">Min</label>
                          <input
                            type="number"
                            min="1"
                            value={newSvcMinQty}
                            onChange={(e) => setNewSvcMinQty(Number(e.target.value))}
                            className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-2 font-mono text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">Max</label>
                          <input
                            type="number"
                            min="10"
                            value={newSvcMaxQty}
                            onChange={(e) => setNewSvcMaxQty(Number(e.target.value))}
                            className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-2 font-mono text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">USD / 1000</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={newSvcUsd}
                            onChange={(e) => {
                              const u = Math.max(0, Number(e.target.value));
                              setNewSvcUsd(u);
                              setNewSvcCdf(Math.round((u * rateDraft) / 50) * 50);
                            }}
                            className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-2 font-mono text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">CDF / 1000</label>
                          <input
                            type="number"
                            min="0"
                            step="50"
                            value={newSvcCdf}
                            onChange={(e) => setNewSvcCdf(Number(e.target.value))}
                            className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-2 font-mono text-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="block text-slate-400 mb-1">Vitesse de livraison</label>
                          <input
                            type="text"
                            value={newSvcSpeed}
                            onChange={(e) => setNewSvcSpeed(e.target.value)}
                            className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-3 py-2 text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">ID Service API Fournisseur (optionnel)</label>
                          <input
                            type="text"
                            value={newSvcProviderId}
                            onChange={(e) => setNewSvcProviderId(e.target.value)}
                            placeholder="Ex. 1420"
                            className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-3 py-2 font-mono text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">Image du service</label>
                          <div className="flex gap-2">
                            <select
                              value={newSvcImage}
                              onChange={(e) => setNewSvcImage(e.target.value)}
                              className="flex-1 rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-2 text-white"
                            >
                              {STUDIO_IMAGE_CHOICES.map((img) => (
                                <option key={img.url} value={img.url}>{img.label}</option>
                              ))}
                              {!STUDIO_IMAGE_CHOICES.some((c) => c.url === newSvcImage) && (
                                <option value={newSvcImage}>Image téléversée</option>
                              )}
                            </select>
                            <label className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 text-cyan-200 cursor-pointer">
                              <ImagePlus className="w-4 h-4" />
                              <span>{uploadingImageFor === 'new' ? '...' : 'Importer'}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="sr-only"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) handleUploadServiceImage(f, 'new');
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowNewServiceForm(false)}
                          className="rounded-lg border border-white/15 px-4 py-2 text-slate-300 cursor-pointer"
                        >
                          Annuler
                        </button>
                        <button
                          type="submit"
                          disabled={creatingService}
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-5 py-2 font-bold text-white cursor-pointer"
                        >
                          {creatingService ? 'Ajout...' : 'Créer le service'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* SERVICES LIST */}
                  <div className="space-y-3">
                    <h3 className="font-display text-base font-bold text-white">
                      Catalogue & Tarifs configurables (Prix pour 1 000 unités)
                    </h3>

                    {services.map((svc) => {
                      const edit = serviceEdits[svc.id] ?? svc;
                      const isSaved = savedServiceId === svc.id;
                      const previewConfigured =
                        edit.pricePer1000Usd > 0 || edit.pricePer1000Cdf > 0;
                      return (
                        <div
                          key={svc.id}
                          className="rounded-2xl border border-white/10 bg-[#0B122A] p-4 space-y-3"
                        >
                          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-end">
                            <div className="lg:col-span-3 space-y-1">
                              <div className="text-xs text-cyan-300 font-semibold">
                                {PLATFORM_LABELS[svc.platform]} ·{' '}
                                {CATEGORY_LABELS[svc.categoryKey]}
                              </div>
                              <input
                                type="text"
                                value={edit.name}
                                onChange={(e) =>
                                  setServiceEdits((prev) => ({
                                    ...prev,
                                    [svc.id]: { ...edit, name: e.target.value },
                                  }))
                                }
                                className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-1.5 font-display text-sm font-bold text-white"
                              />
                              <p className="text-[11px] text-slate-400">
                                Pack ({edit.defaultQuantity.toLocaleString('fr-FR')}) :{' '}
                                <span className="font-mono text-slate-200">
                                  {formatAmount(
                                    (edit.pricePer1000Usd * edit.defaultQuantity) / 1000,
                                    (edit.pricePer1000Cdf * edit.defaultQuantity) / 1000,
                                    'USD',
                                    previewConfigured
                                  )}
                                </span>
                              </p>
                            </div>

                            <div className="lg:col-span-2">
                              <label className="block text-[11px] text-slate-400 mb-1">
                                USD / 1 000
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={edit.pricePer1000Usd}
                                onChange={(e) => {
                                  const usd = Math.max(0, Number(e.target.value));
                                  setServiceEdits((prev) => ({
                                    ...prev,
                                    [svc.id]: {
                                      ...edit,
                                      pricePer1000Usd: usd,
                                      pricePer1000Cdf: Math.round((usd * rateDraft) / 50) * 50,
                                    },
                                  }));
                                }}
                                className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-2 font-mono text-xs text-white"
                              />
                            </div>

                            <div className="lg:col-span-2">
                              <label className="block text-[11px] text-slate-400 mb-1">
                                CDF / 1 000
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="50"
                                value={edit.pricePer1000Cdf}
                                onChange={(e) =>
                                  setServiceEdits((prev) => ({
                                    ...prev,
                                    [svc.id]: {
                                      ...edit,
                                      pricePer1000Cdf: Math.max(0, Number(e.target.value)),
                                    },
                                  }))
                                }
                                className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-2 font-mono text-xs text-white"
                              />
                            </div>

                            <div className="lg:col-span-2">
                              <label className="block text-[11px] text-slate-400 mb-1">
                                ID API Fournisseur
                              </label>
                              <input
                                type="text"
                                value={edit.providerServiceId || ''}
                                onChange={(e) =>
                                  setServiceEdits((prev) => ({
                                    ...prev,
                                    [svc.id]: {
                                      ...edit,
                                      providerServiceId: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="Optionnel"
                                className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-2 font-mono text-xs text-white"
                              />
                            </div>

                            <div className="lg:col-span-3 flex flex-wrap items-center justify-between gap-2">
                              <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={edit.active}
                                  onChange={(e) =>
                                    setServiceEdits((prev) => ({
                                      ...prev,
                                      [svc.id]: { ...edit, active: e.target.checked },
                                    }))
                                  }
                                  className="accent-cyan-400"
                                />
                                <span>Actif</span>
                              </label>

                              <label className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-1.5 text-[11px] text-cyan-200 cursor-pointer">
                                <ImagePlus className="w-3.5 h-3.5" />
                                <span>{uploadingImageFor === svc.id ? '...' : 'Image'}</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  className="sr-only"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) handleUploadServiceImage(f, svc.id);
                                  }}
                                />
                              </label>

                              <button
                                type="button"
                                onClick={() => handleSaveService(svc.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-500 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                              >
                                {isSaved ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" />
                                    <span>OK</span>
                                  </>
                                ) : (
                                  <>
                                    <Save className="w-3.5 h-3.5" />
                                    <span>Sauver</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeleteService(svc.id, edit.name)}
                                title="Supprimer ce service"
                                className="inline-flex items-center justify-center rounded-lg border border-rose-400/30 bg-rose-500/10 p-2 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 5: CLIENTS MANAGEMENT */}
              {tab === 'clients' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Gestion des comptes clients ({adminUsers.length})
                    </h3>
                    <p className="text-xs text-slate-400">
                      Consultez les profils inscrits, l’historique d’achat et gérez les notes internes.
                    </p>
                  </div>

                  {adminUsers.length === 0 ? (
                    <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-10 text-center text-sm text-slate-400">
                      Aucun profil client enregistré dans la collection <code className="text-cyan-300">/users</code> pour le moment.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {adminUsers.map((client) => {
                        const stats = clientStatsMap.get(client.uid) ?? {
                          count: 0,
                          totalUsd: 0,
                        };
                        const edit = clientEdits[client.uid] ?? {
                          notes: client.notes,
                          blocked: client.blocked,
                        };
                        const saved = savedClientUid === client.uid;
                        return (
                          <div
                            key={client.uid}
                            className="rounded-2xl border border-white/10 bg-[#0B122A] p-4 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center text-xs"
                          >
                            <div className="lg:col-span-4 space-y-1">
                              <p className="font-display text-sm font-bold text-white">
                                {client.fullName}
                              </p>
                              <p className="text-cyan-300">{client.email}</p>
                              <p className="text-slate-400">
                                {client.phone || 'Téléphone non renseigné'} · {client.city || 'Ville n/c'}
                              </p>
                            </div>

                            <div className="lg:col-span-3 space-y-1">
                              <p className="text-slate-300">
                                Commandes :{' '}
                                <span className="font-mono font-bold text-white">{stats.count}</span>
                              </p>
                              <p className="text-slate-300">
                                Total confirmé :{' '}
                                <span className="font-mono font-bold text-emerald-300">
                                  {stats.totalUsd.toFixed(2)} USD
                                </span>
                              </p>
                            </div>

                            <div className="lg:col-span-5 flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={edit.notes}
                                onChange={(e) =>
                                  setClientEdits((prev) => ({
                                    ...prev,
                                    [client.uid]: { ...edit, notes: e.target.value },
                                  }))
                                }
                                placeholder="Note interne client..."
                                className="flex-1 min-w-[160px] rounded-lg border border-white/15 bg-[#060B1C] px-3 py-2 text-xs text-white"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setClientEdits((prev) => ({
                                    ...prev,
                                    [client.uid]: { ...edit, blocked: !edit.blocked },
                                  }))
                                }
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 font-semibold cursor-pointer ${
                                  edit.blocked
                                    ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                                    : 'border-white/15 bg-[#060B1C] text-slate-300'
                                }`}
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>{edit.blocked ? 'Bloqué' : 'Actif'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveClient(client)}
                                className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-500 px-3 py-2 font-semibold text-white cursor-pointer"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>{saved ? 'OK' : 'Sauver'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 6: PROMOTIONS */}
              {tab === 'promotions' && (
                <div className="space-y-6">
                  <form
                    onSubmit={handleCreatePromo}
                    className="rounded-2xl border border-cyan-400/25 bg-[#0B122A] p-5 space-y-4 text-xs"
                  >
                    <h3 className="font-display text-base font-bold text-white">
                      Créer un code promotionnel
                    </h3>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                      <div>
                        <label className="block text-slate-300 mb-1">Code *</label>
                        <input
                          type="text"
                          required
                          value={promoCodeInput}
                          onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                          placeholder="HOPE20"
                          className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-3 py-2 font-mono uppercase text-white"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-slate-300 mb-1">Description *</label>
                        <input
                          type="text"
                          required
                          value={promoTitleInput}
                          onChange={(e) => setPromoTitleInput(e.target.value)}
                          placeholder="Offre lancement -20%"
                          className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-3 py-2 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300 mb-1">Type</label>
                        <select
                          value={promoTypeInput}
                          onChange={(e) =>
                            setPromoTypeInput(e.target.value as 'percent' | 'fixed_usd')
                          }
                          className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-2.5 py-2 text-white"
                        >
                          <option value="percent">Pourcentage (%)</option>
                          <option value="fixed_usd">Montant fixe (USD)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-300 mb-1">Valeur</label>
                        <input
                          type="number"
                          min="0.1"
                          step="0.1"
                          value={promoValInput}
                          onChange={(e) => setPromoValInput(Number(e.target.value))}
                          className="w-full rounded-lg border border-white/15 bg-[#060B1C] px-3 py-2 font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300 mb-1">Min USD / Expiration</label>
                        <div className="flex gap-1.5">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={promoMinInput}
                            onChange={(e) => setPromoMinInput(Number(e.target.value))}
                            title="Commande minimum USD"
                            className="w-16 rounded-lg border border-white/15 bg-[#060B1C] px-2 py-2 font-mono text-white"
                          />
                          <input
                            type="date"
                            value={promoExpInput}
                            onChange={(e) => setPromoExpInput(e.target.value)}
                            className="flex-1 rounded-lg border border-white/15 bg-[#060B1C] px-2 py-2 text-white"
                          />
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingPromo}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{savingPromo ? 'Création...' : 'Activer la promotion'}</span>
                    </button>
                  </form>

                  <div className="space-y-3">
                    {promotions.length === 0 ? (
                      <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-8 text-center text-sm text-slate-400">
                        Aucune promotion configurée.
                      </div>
                    ) : (
                      promotions.map((promo) => (
                        <div
                          key={promo.id}
                          className="rounded-2xl border border-white/10 bg-[#0B122A] p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-3">
                              <span className="font-mono text-sm font-bold text-cyan-300">
                                {promo.code}
                              </span>
                              <span className="font-semibold text-white">{promo.title}</span>
                              <span
                                className={
                                  promo.active ? 'text-emerald-300' : 'text-slate-400'
                                }
                              >
                                {promo.active ? 'Active' : 'Désactivée'}
                              </span>
                            </div>
                            <p className="text-slate-400">
                              Réduction :{' '}
                              {promo.discountType === 'percent'
                                ? `${promo.discountValue}%`
                                : `${promo.discountValue} USD`}
                              {promo.minOrderUsd > 0
                                ? ` · Commande min : ${promo.minOrderUsd} USD`
                                : ''}
                              {promo.expiresAt ? ` · Expire le ${promo.expiresAt}` : ''}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                savePromotionInFirestore({
                                  ...promo,
                                  active: !promo.active,
                                })
                              }
                              className="rounded-lg border border-white/15 bg-[#060B1C] px-3 py-1.5 text-slate-200 hover:border-cyan-400 cursor-pointer"
                            >
                              {promo.active ? 'Désactiver' : 'Réactiver'}
                            </button>
                            <button
                              type="button"
                              onClick={() => deletePromotionInFirestore(promo.id)}
                              className="rounded-lg border border-rose-400/30 bg-rose-500/10 p-2 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                              title="Supprimer la promotion"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
