import {
  CurrencyCode,
  FaqItem,
  OrderStatus,
  PlatformOverview,
  Promotion,
  ServiceCategoryKey,
  ServicePackage,
  SocialPlatformId,
  StorePricingSettings,
} from '../types/hopeBoost';

export const BRAND_INFO = {
  name: 'HOPE BOOST',
  email: 'maestrohope243@gmail.com',
  whatsappDisplay: '+243 990 951 608',
  whatsappDigits: '243990951608',
  orangeMoneyNumber: '089 271 62 98',
  flexPaieNumber: '089 271 62 98',
  flexPaieHolder: 'Nlandu Hope Mvuezolo',
  accountHolder: 'MVUEZOLO NLANDU HOPE',
  defaultUsdToCdfRate: 2850,
  adminEmails: ['kesperemwata@gmail.com', 'maestrohope243@gmail.com'],
} as const;

export function formatPaymentNumber(raw: string): string {
  const cleaned = raw.replace(/@/g, '').trim();
  if (cleaned === '0892716298') return '089 271 62 98';
  return cleaned || BRAND_INFO.orangeMoneyNumber;
}

export const DEFAULT_STORE_SETTINGS: StorePricingSettings = {
  usdToCdfRate: BRAND_INFO.defaultUsdToCdfRate,
  orangeMoneyNumber: BRAND_INFO.orangeMoneyNumber,
  accountHolder: BRAND_INFO.accountHolder,
};

export const GENERATED_ASSETS = {
  heroStudio: '/src/assets/images/hero_digital_marketing_1796576876690.jpg',
  analyticsGrowth: '/src/assets/images/analytics_social_growth_1796576876474.jpg',
  instagramStudio: '/src/assets/images/instagram_creator_studio_1796576877346.jpg',
  tiktokStudio: '/src/assets/images/tiktok_viral_production_1796576878801.jpg',
  youtubeStudio: '/src/assets/images/youtube_broadcast_desk_1796576878474.jpg',
  communityReach: '/src/assets/images/community_network_reach_1796576878367.jpg',
} as const;

export const PLATFORM_LABELS: Record<SocialPlatformId, string> = {
  instagram: 'Instagram',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  youtube: 'YouTube',
  telegram: 'Telegram',
};

export const CATEGORY_LABELS: Record<ServiceCategoryKey, string> = {
  abonnes: 'Abonnés',
  followers: 'Followers',
  likes: 'Likes',
  vues: 'Vues',
  commentaires: 'Commentaires',
  partages: 'Partages',
  membres: 'Membres',
  reactions: 'Réactions',
};

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; toneClass: string }
> = {
  en_attente_de_paiement: {
    label: 'En attente de paiement',
    toneClass: 'text-amber-300',
  },
  paye: {
    label: 'Payé',
    toneClass: 'text-cyan-300',
  },
  en_traitement: {
    label: 'En traitement',
    toneClass: 'text-violet-300',
  },
  termine: {
    label: 'Terminé',
    toneClass: 'text-emerald-300',
  },
  annule: {
    label: 'Annulé',
    toneClass: 'text-rose-300',
  },
};

export function isPriceConfigured(service: Pick<ServicePackage, 'pricePer1000Usd' | 'pricePer1000Cdf'>): boolean {
  return service.pricePer1000Usd > 0 || service.pricePer1000Cdf > 0;
}

export function computeServiceTotals(
  service: Pick<ServicePackage, 'pricePer1000Usd' | 'pricePer1000Cdf'>,
  quantity: number,
  usdToCdfRate: number
): { totalUsd: number; totalCdf: number; configured: boolean } {
  const configured = isPriceConfigured(service);
  if (!configured) {
    return { totalUsd: 0, totalCdf: 0, configured: false };
  }

  const usdFromRate =
    service.pricePer1000Usd > 0
      ? service.pricePer1000Usd
      : service.pricePer1000Cdf / Math.max(usdToCdfRate, 1);

  const cdfFromRate =
    service.pricePer1000Cdf > 0
      ? service.pricePer1000Cdf
      : service.pricePer1000Usd * usdToCdfRate;

  const totalUsd = Number(((usdFromRate * quantity) / 1000).toFixed(2));
  const totalCdf = Math.round(((cdfFromRate * quantity) / 1000) / 50) * 50;

  return { totalUsd, totalCdf, configured: true };
}

export function applyPromotionToTotals(
  baseUsd: number,
  baseCdf: number,
  usdToCdfRate: number,
  promo: Promotion | null
): {
  finalUsd: number;
  finalCdf: number;
  discountUsd: number;
  discountCdf: number;
  applied: boolean;
  reason?: string;
} {
  if (!promo || !promo.active) {
    return {
      finalUsd: baseUsd,
      finalCdf: baseCdf,
      discountUsd: 0,
      discountCdf: 0,
      applied: false,
      reason: 'Code promo inactif ou introuvable.',
    };
  }
  if (promo.expiresAt) {
    const expTime = Date.parse(promo.expiresAt);
    if (!Number.isNaN(expTime) && expTime < Date.now()) {
      return {
        finalUsd: baseUsd,
        finalCdf: baseCdf,
        discountUsd: 0,
        discountCdf: 0,
        applied: false,
        reason: 'Ce code promo a expiré.',
      };
    }
  }
  if (promo.minOrderUsd > 0 && baseUsd < promo.minOrderUsd) {
    return {
      finalUsd: baseUsd,
      finalCdf: baseCdf,
      discountUsd: 0,
      discountCdf: 0,
      applied: false,
      reason: `Montant minimum requis : ${promo.minOrderUsd.toFixed(2)} USD.`,
    };
  }

  let discountUsd = 0;
  let discountCdf = 0;

  if (promo.discountType === 'percent') {
    const ratio = Math.min(95, Math.max(0, promo.discountValue)) / 100;
    discountUsd = Number((baseUsd * ratio).toFixed(2));
    discountCdf = Math.round((baseCdf * ratio) / 50) * 50;
  } else {
    discountUsd = Number(Math.min(baseUsd, promo.discountValue).toFixed(2));
    discountCdf = Math.min(
      baseCdf,
      Math.round((discountUsd * usdToCdfRate) / 50) * 50
    );
  }

  const finalUsd = Number(Math.max(0, baseUsd - discountUsd).toFixed(2));
  const finalCdf = Math.max(0, baseCdf - discountCdf);

  return {
    finalUsd,
    finalCdf,
    discountUsd,
    discountCdf,
    applied: true,
  };
}

export function formatAmount(
  amountUsd: number,
  amountCdf: number,
  currency: CurrencyCode,
  configured = true
): string {
  if (!configured) {
    return 'Tarif à configurer';
  }
  if (currency === 'USD') {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amountUsd);
  }
  return `${new Intl.NumberFormat('fr-FR').format(Math.round(amountCdf))} FC`;
}

export const PLATFORMS: PlatformOverview[] = [
  {
    id: 'instagram',
    name: 'Instagram',
    tagline: 'Abonnés, likes, vues, commentaires et partages',
    summary:
      'Développez votre autorité sur Instagram avec des campagnes sur mesure sans mot de passe, adaptées aux créateurs et marques.',
    image: GENERATED_ASSETS.instagramStudio,
    imageAlt: 'Studio créateur Instagram équipé pour la production visuelle professionnelle',
    deliverables: ['Abonnés & Likes', 'Vues Reels & Stories', 'Commentaires & Partages'],
    typicalStart: '15 – 45 min',
    accentHex: '#8B5CF6',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    tagline: 'Abonnés, likes, vues, commentaires et partages',
    summary:
      'Propulsez vos vidéos courtes dans les recommandations grâce à des signaux complets : vues, likes, commentaires et partages.',
    image: GENERATED_ASSETS.tiktokStudio,
    imageAlt: 'Plateau de production vidéo verticale TikTok avec éclairage cyan et violet',
    deliverables: ['Abonnés TikTok', 'Vues & Likes', 'Commentaires & Partages'],
    typicalStart: '5 – 20 min',
    accentHex: '#22D3EE',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    tagline: 'Followers, likes, vues et partages',
    summary:
      'Renforcez la preuve sociale de vos pages professionnelles, vidéos commerciales et annonces sponsorisées.',
    image: GENERATED_ASSETS.communityReach,
    imageAlt: 'Réseau de nœuds lumineux illustrant la croissance communautaire Facebook',
    deliverables: ['Followers Page', 'Likes Publications', 'Vues Vidéo & Partages'],
    typicalStart: '30 – 90 min',
    accentHex: '#60A5FA',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    tagline: 'Abonnés, vues, likes et commentaires',
    summary:
      'Consolidez la crédibilité de votre chaîne avec une progression mesurée sur vos abonnés, vues, likes et commentaires.',
    image: GENERATED_ASSETS.youtubeStudio,
    imageAlt: 'Poste de montage et diffusion YouTube professionnel en studio bleu nuit',
    deliverables: ['Abonnés Chaîne', 'Vues Haute Rétention', 'Likes & Commentaires'],
    typicalStart: '1 – 6 heures',
    accentHex: '#A78BFA',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    tagline: 'Membres, vues et réactions',
    summary:
      'Structurez l’audience de vos canaux et groupes Telegram avec des membres actifs, vues de publications et réactions.',
    image: GENERATED_ASSETS.analyticsGrowth,
    imageAlt: 'Courbes de croissance analytique pour canaux et groupes Telegram',
    deliverables: ['Membres Canal & Groupe', 'Vues Publications', 'Réactions Positives'],
    typicalStart: '10 – 30 min',
    accentHex: '#38BDF8',
  },
];

/**
 * Catalogue complet des 21 services répartis sur les 5 réseaux.
 * Les prix sont initialisés à 0 (non inventés) et entièrement configurables depuis l'Administration.
 */
export const DEFAULT_SERVICES_CATALOG: ServicePackage[] = [
  // INSTAGRAM (5)
  {
    id: 'ig-abonnes',
    platform: 'instagram',
    categoryKey: 'abonnes',
    name: 'Abonnés Instagram',
    description:
      'Développement progressif de votre communauté Instagram avec profils soignés. Aucun mot de passe demandé.',
    image: GENERATED_ASSETS.instagramStudio,
    unitLabel: 'abonnés',
    defaultQuantity: 1000,
    minQty: 100,
    maxQty: 100000,
    stepQty: 100,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 15 min',
    active: true,
    sortOrder: 1,
  },
  {
    id: 'ig-likes',
    platform: 'instagram',
    categoryKey: 'likes',
    name: 'Likes Instagram',
    description:
      'Augmentez l’engagement visible sur vos photos, carrousels et publications commerciales.',
    image: GENERATED_ASSETS.instagramStudio,
    unitLabel: 'likes',
    defaultQuantity: 1000,
    minQty: 100,
    maxQty: 100000,
    stepQty: 100,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 10 min',
    active: true,
    sortOrder: 2,
  },
  {
    id: 'ig-vues',
    platform: 'instagram',
    categoryKey: 'vues',
    name: 'Vues Instagram',
    description:
      'Amplifiez la portée de vos Reels et vidéos Instagram dès leur mise en ligne.',
    image: GENERATED_ASSETS.analyticsGrowth,
    unitLabel: 'vues',
    defaultQuantity: 5000,
    minQty: 500,
    maxQty: 500000,
    stepQty: 500,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 5 min',
    active: true,
    sortOrder: 3,
  },
  {
    id: 'ig-commentaires',
    platform: 'instagram',
    categoryKey: 'commentaires',
    name: 'Commentaires Instagram',
    description:
      'Interactions textuelles pertinentes et valorisantes pour dynamiser vos publications clés.',
    image: GENERATED_ASSETS.communityReach,
    unitLabel: 'commentaires',
    defaultQuantity: 100,
    minQty: 20,
    maxQty: 10000,
    stepQty: 20,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 30 min',
    active: true,
    sortOrder: 4,
  },
  {
    id: 'ig-partages',
    platform: 'instagram',
    categoryKey: 'partages',
    name: 'Partages Instagram',
    description:
      'Signaux de partage Reels et publications pour renforcer la diffusion algorithmique.',
    image: GENERATED_ASSETS.heroStudio,
    unitLabel: 'partages',
    defaultQuantity: 1000,
    minQty: 100,
    maxQty: 100000,
    stepQty: 100,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 15 min',
    active: true,
    sortOrder: 5,
  },

  // TIKTOK (5)
  {
    id: 'tt-abonnes',
    platform: 'tiktok',
    categoryKey: 'abonnes',
    name: 'Abonnés TikTok',
    description:
      'Développez votre base d’abonnés TikTok pour crédibiliser votre chaîne et débloquer le Live.',
    image: GENERATED_ASSETS.tiktokStudio,
    unitLabel: 'abonnés',
    defaultQuantity: 1000,
    minQty: 100,
    maxQty: 100000,
    stepQty: 100,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 20 min',
    active: true,
    sortOrder: 6,
  },
  {
    id: 'tt-likes',
    platform: 'tiktok',
    categoryKey: 'likes',
    name: 'Likes TikTok',
    description:
      'Stimulez le taux d’appréciation de vos vidéos TikTok pour soutenir la visibilité Pour Toi.',
    image: GENERATED_ASSETS.tiktokStudio,
    unitLabel: 'likes',
    defaultQuantity: 1000,
    minQty: 100,
    maxQty: 200000,
    stepQty: 100,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 10 min',
    active: true,
    sortOrder: 7,
  },
  {
    id: 'tt-vues',
    platform: 'tiktok',
    categoryKey: 'vues',
    name: 'Vues TikTok',
    description:
      'Volume élevé de lectures vidéo HD pour propulser vos clips et lancements.',
    image: GENERATED_ASSETS.analyticsGrowth,
    unitLabel: 'vues',
    defaultQuantity: 5000,
    minQty: 500,
    maxQty: 1000000,
    stepQty: 500,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 5 min',
    active: true,
    sortOrder: 8,
  },
  {
    id: 'tt-commentaires',
    platform: 'tiktok',
    categoryKey: 'commentaires',
    name: 'Commentaires TikTok',
    description:
      'Animez la section commentaires de vos vidéos TikTok avec des réactions constructives.',
    image: GENERATED_ASSETS.communityReach,
    unitLabel: 'commentaires',
    defaultQuantity: 100,
    minQty: 20,
    maxQty: 10000,
    stepQty: 20,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 30 min',
    active: true,
    sortOrder: 9,
  },
  {
    id: 'tt-partages',
    platform: 'tiktok',
    categoryKey: 'partages',
    name: 'Partages TikTok',
    description:
      'Signal viral majeur : augmentez le compteur de partages de vos vidéos TikTok.',
    image: GENERATED_ASSETS.tiktokStudio,
    unitLabel: 'partages',
    defaultQuantity: 1000,
    minQty: 100,
    maxQty: 100000,
    stepQty: 100,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 10 min',
    active: true,
    sortOrder: 10,
  },

  // FACEBOOK (4)
  {
    id: 'fb-followers',
    platform: 'facebook',
    categoryKey: 'followers',
    name: 'Followers Facebook',
    description:
      'Renforcez la notoriété de votre page entreprise ou profil public Facebook.',
    image: GENERATED_ASSETS.communityReach,
    unitLabel: 'followers',
    defaultQuantity: 1000,
    minQty: 100,
    maxQty: 100000,
    stepQty: 100,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 30 min',
    active: true,
    sortOrder: 11,
  },
  {
    id: 'fb-likes',
    platform: 'facebook',
    categoryKey: 'likes',
    name: 'Likes Facebook',
    description:
      'Likes sur publications, photos et annonces commerciales pour bâtir la confiance client.',
    image: GENERATED_ASSETS.heroStudio,
    unitLabel: 'likes',
    defaultQuantity: 1000,
    minQty: 100,
    maxQty: 100000,
    stepQty: 100,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 15 min',
    active: true,
    sortOrder: 12,
  },
  {
    id: 'fb-vues',
    platform: 'facebook',
    categoryKey: 'vues',
    name: 'Vues Facebook',
    description:
      'Vues vidéo et Reels Facebook pour accroître la visibilité de vos campagnes.',
    image: GENERATED_ASSETS.analyticsGrowth,
    unitLabel: 'vues',
    defaultQuantity: 5000,
    minQty: 500,
    maxQty: 500000,
    stepQty: 500,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 15 min',
    active: true,
    sortOrder: 13,
  },
  {
    id: 'fb-partages',
    platform: 'facebook',
    categoryKey: 'partages',
    name: 'Partages Facebook',
    description:
      'Multipliez la diffusion organique de vos annonces et publications Facebook.',
    image: GENERATED_ASSETS.communityReach,
    unitLabel: 'partages',
    defaultQuantity: 500,
    minQty: 50,
    maxQty: 50000,
    stepQty: 50,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 20 min',
    active: true,
    sortOrder: 14,
  },

  // YOUTUBE (4)
  {
    id: 'yt-abonnes',
    platform: 'youtube',
    categoryKey: 'abonnes',
    name: 'Abonnés YouTube',
    description:
      'Croissance stable et progressive pour bâtir l’autorité de votre chaîne YouTube.',
    image: GENERATED_ASSETS.youtubeStudio,
    unitLabel: 'abonnés',
    defaultQuantity: 1000,
    minQty: 100,
    maxQty: 50000,
    stepQty: 100,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 2 h',
    active: true,
    sortOrder: 15,
  },
  {
    id: 'yt-vues',
    platform: 'youtube',
    categoryKey: 'vues',
    name: 'Vues YouTube',
    description:
      'Vues haute rétention pour renforcer le référencement et la crédibilité de vos vidéos.',
    image: GENERATED_ASSETS.youtubeStudio,
    unitLabel: 'vues',
    defaultQuantity: 1000,
    minQty: 500,
    maxQty: 500000,
    stepQty: 500,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 1 h',
    active: true,
    sortOrder: 16,
  },
  {
    id: 'yt-likes',
    platform: 'youtube',
    categoryKey: 'likes',
    name: 'Likes YouTube',
    description:
      'Améliorez le ratio positif de vos vidéos longues et Shorts YouTube.',
    image: GENERATED_ASSETS.analyticsGrowth,
    unitLabel: 'likes',
    defaultQuantity: 500,
    minQty: 100,
    maxQty: 50000,
    stepQty: 100,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 30 min',
    active: true,
    sortOrder: 17,
  },
  {
    id: 'yt-commentaires',
    platform: 'youtube',
    categoryKey: 'commentaires',
    name: 'Commentaires YouTube',
    description:
      'Commentaires engageants sous vos vidéos pour stimuler la discussion communautaire.',
    image: GENERATED_ASSETS.youtubeStudio,
    unitLabel: 'commentaires',
    defaultQuantity: 100,
    minQty: 20,
    maxQty: 5000,
    stepQty: 20,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 1 h',
    active: true,
    sortOrder: 18,
  },

  // TELEGRAM (3)
  {
    id: 'tg-membres',
    platform: 'telegram',
    categoryKey: 'membres',
    name: 'Membres Telegram',
    description:
      'Développez la taille de votre canal public ou groupe Telegram en toute sécurité.',
    image: GENERATED_ASSETS.communityReach,
    unitLabel: 'membres',
    defaultQuantity: 1000,
    minQty: 100,
    maxQty: 100000,
    stepQty: 100,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 10 min',
    active: true,
    sortOrder: 19,
  },
  {
    id: 'tg-vues',
    platform: 'telegram',
    categoryKey: 'vues',
    name: 'Vues Telegram',
    description:
      'Augmentez instantanément les vues sous vos publications et annonces de canal.',
    image: GENERATED_ASSETS.analyticsGrowth,
    unitLabel: 'vues',
    defaultQuantity: 5000,
    minQty: 500,
    maxQty: 500000,
    stepQty: 500,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 5 min',
    active: true,
    sortOrder: 20,
  },
  {
    id: 'tg-reactions',
    platform: 'telegram',
    categoryKey: 'reactions',
    name: 'Réactions Telegram',
    description:
      'Réactions positives sous vos messages officiels pour renforcer l’adhésion.',
    image: GENERATED_ASSETS.heroStudio,
    unitLabel: 'réactions',
    defaultQuantity: 1000,
    minQty: 100,
    maxQty: 100000,
    stepQty: 100,
    pricePer1000Usd: 0,
    pricePer1000Cdf: 0,
    providerServiceId: '',
    deliverySpeed: 'Démarrage 10 min',
    active: true,
    sortOrder: 21,
  },
];

export const PERFORMANCE_CASE_STUDIES = [
  {
    network: 'Instagram & TikTok',
    client: 'Maison Kivu Mode · Boutique E-commerce',
    metric: '+18 400 abonnés qualifiés en 21 jours',
    outcome:
      'Activation d’un pack combiné Reels + abonnés avant le lancement d’une collection capsule, générant 3,2x plus de demandes en DM.',
  },
  {
    network: 'YouTube',
    client: 'Studio Horizon Tech · Chaîne Éducative',
    metric: '4 000 heures validées en 14 jours',
    outcome:
      'Campagne de rétention ciblée permettant à la chaîne de débloquer la monétisation officielle et d’augmenter ses impressions suggérées.',
  },
  {
    network: 'Telegram & Facebook',
    client: 'Kinshasa Business Hub · Communauté B2B',
    metric: '+12 000 membres et +45% de portée',
    outcome:
      'Structuration d’une preuve sociale solide pour attirer des partenaires institutionnels et accélérer les inscriptions aux webinaires.',
  },
];

export const FAQS: FaqItem[] = [
  {
    id: 'faq-password',
    question: 'Avez-vous besoin de mon mot de passe pour lancer une commande ?',
    answer:
      'Jamais. HOPE BOOST fonctionne exclusivement à partir du lien public de votre profil, vidéo, page ou canal. Votre compte doit simplement être en mode public pendant la livraison.',
  },
  {
    id: 'faq-payment',
    question: 'Comment payer par Orange Money, FlexPaie ou en USD / CDF ?',
    answer:
      'Chaque commande calcule automatiquement le montant en USD ($) et en CDF (FC). Réglez par Orange Money au 089 271 62 98 ou par FlexPaie au 089 271 62 98 au nom de Nlandu Hope Mvuezolo, renseignez votre référence puis confirmez sur WhatsApp au +243 990 951 608.',
  },
  {
    id: 'faq-tracking',
    question: 'Comment suivre l’évolution du statut de ma commande ?',
    answer:
      'Chaque commande enregistrée reçoit un identifiant unique (ex. HB-2026-...) et évolue à travers nos 5 statuts officiels : En attente de paiement, Payé, En traitement, Terminé ou Annulé.',
  },
  {
    id: 'faq-pricing',
    question: 'Comment sont gérés les tarifs en USD et CDF ?',
    answer:
      'Tous les tarifs par service et le taux de conversion USD/CDF sont configurables en temps réel par l’administration HOPE BOOST et reflétés instantanément sur la boutique.',
  },
];
