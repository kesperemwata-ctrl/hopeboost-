import { useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { ArrowRight, MessageCircle, Phone } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { ClientPortalModal } from './components/ClientPortalModal';
import { ContactSection } from './components/ContactSection';
import { FloatingWhatsAppButton } from './components/FloatingWhatsAppButton';
import { HeaderNav } from './components/HeaderNav';
import { HopeBoostLogo, SocialNetworkIcon } from './components/HopeBoostLogo';
import { OrderDraft, OrderDrawer } from './components/OrderDrawer';
import { PaymentPage } from './components/PaymentPage';
import { PerformanceShowcase } from './components/PerformanceShowcase';
import { PlatformsShowcase } from './components/PlatformsShowcase';
import { ResilientImage } from './components/ResilientImage';
import { ServiceCatalog } from './components/ServiceCatalog';
import {
  BRAND_INFO,
  DEFAULT_SERVICES_CATALOG,
  DEFAULT_STORE_SETTINGS,
  GENERATED_ASSETS,
  formatPaymentNumber,
} from './data/hopeBoostData';
import { auth, db, testConnection } from './firebase';
import {
  subscribeToPromotions,
  subscribeToServices,
  subscribeToSettings,
  subscribeToUserOrders,
  subscribeToUserProfile,
} from './services/firestoreStore';
import {
  CurrencyCode,
  OrderRecord,
  Promotion,
  ServicePackage,
  SocialPlatformId,
  StorePricingSettings,
  UserProfile,
} from './types/hopeBoost';

const STORAGE_CURRENCY_KEY = 'hope_boost_currency_v1';

const HERO_PLATFORMS: Array<{ id: SocialPlatformId; label: string }> = [
  { id: 'instagram', label: 'Instagram' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'telegram', label: 'Telegram' },
];

export default function App() {
  const [currency, setCurrency] = useState<CurrencyCode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CURRENCY_KEY);
      return saved === 'CDF' ? 'CDF' : 'USD';
    } catch {
      return 'USD';
    }
  });

  const [activePlatform, setActivePlatform] = useState<SocialPlatformId | 'all'>('all');
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [hasAdminDoc, setHasAdminDoc] = useState(false);

  const [services, setServices] = useState<ServicePackage[]>(DEFAULT_SERVICES_CATALOG);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [settings, setSettings] = useState<StorePricingSettings>(DEFAULT_STORE_SETTINGS);
  const [userOrders, setUserOrders] = useState<OrderRecord[]>([]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'order' | 'history'>('order');
  const [orderDraft, setOrderDraft] = useState<OrderDraft | null>(null);
  const [clientPortalOpen, setClientPortalOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  const [paymentOrderFallback, setPaymentOrderFallback] = useState<OrderRecord | null>(null);
  const [activePaymentOrderId, setActivePaymentOrderId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CURRENCY_KEY, currency);
    } catch {
      // ignore storage errors
    }
  }, [currency]);

  // Startup Firestore connection check & auth listener
  useEffect(() => {
    testConnection();
    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser && nextUser.emailVerified) {
        try {
          const snap = await getDoc(doc(db, 'admins', nextUser.uid));
          setHasAdminDoc(snap.exists());
        } catch {
          setHasAdminDoc(false);
        }
      } else {
        setHasAdminDoc(false);
      }
    });
    return unsubAuth;
  }, []);

  // Live Firestore catalog, promotions & settings subscriptions
  useEffect(() => {
    const unsubServices = subscribeToServices(setServices);
    const unsubPromos = subscribeToPromotions(setPromotions);
    const unsubSettings = subscribeToSettings(setSettings);
    return () => {
      unsubServices();
      unsubPromos();
      unsubSettings();
    };
  }, []);

  // Live Firestore user profile & orders subscriptions
  useEffect(() => {
    if (!user) {
      setUserOrders([]);
      setUserProfile(null);
      return;
    }
    const unsubProfile = subscribeToUserProfile(user.uid, setUserProfile);
    const unsubOrders = subscribeToUserOrders(user.uid, setUserOrders);
    return () => {
      unsubProfile();
      unsubOrders();
    };
  }, [user]);

  const isAdminUser = useMemo(() => {
    if (!user || !user.emailVerified) return false;
    const email = (user.email ?? '').toLowerCase();
    return (
      hasAdminDoc ||
      BRAND_INFO.adminEmails.some((adminEmail) => adminEmail.toLowerCase() === email)
    );
  }, [user, hasAdminDoc]);

  const activePaymentOrder = useMemo(() => {
    if (!activePaymentOrderId) return null;
    return (
      userOrders.find((o) => o.id === activePaymentOrderId) ??
      (paymentOrderFallback?.id === activePaymentOrderId ? paymentOrderFallback : null)
    );
  }, [activePaymentOrderId, userOrders, paymentOrderFallback]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSelectPlatformFromShowcase = (platform: SocialPlatformId) => {
    setActivePlatform(platform);
    scrollToSection('services');
  };

  const handleOrderService = (
    service: ServicePackage,
    quantity: number,
    targetLink = ''
  ) => {
    setOrderDraft({
      platform: service.platform,
      serviceId: service.id,
      quantity,
      targetLink,
    });
    setDrawerTab('order');
    setDrawerOpen(true);
  };

  const handleOpenMyOrders = () => {
    setDrawerTab('history');
    setDrawerOpen(true);
  };

  const handleProceedToPayment = (order: OrderRecord) => {
    setPaymentOrderFallback(order);
    setActivePaymentOrderId(order.id);
    setDrawerOpen(false);
  };

  return (
    <div className="relative min-h-screen hb-atmosphere text-slate-100">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 hb-grid-overlay" />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 left-[-8%] h-96 w-96 rounded-full bg-violet-600/15 blur-3xl hb-orb-drift"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-1/4 right-[-10%] h-[28rem] w-[28rem] rounded-full bg-cyan-500/12 blur-3xl"
      />

      <div className="relative z-10 flex min-h-screen flex-col">
        <HeaderNav
          cartCount={userOrders.length}
          onOpenCart={() => {
            setDrawerTab('order');
            setDrawerOpen(true);
          }}
        />

        <main className="flex-1">
          {/* HERO SECTION */}
          <section
            id="presentation"
            className="mx-auto max-w-7xl px-4 pt-12 pb-16 sm:px-6 lg:px-8 lg:pt-16"
          >
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between py-2">
                <div>
                  <p className="text-sm font-medium text-cyan-300">
                    Agence de Visibilité & Boutique Digitale · USD & CDF
                  </p>

                  <h1 className="mt-4 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08] [text-wrap:balance]">
                    Propulsez votre autorité sur chaque réseau social
                  </h1>

                  <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                    HOPE BOOST accompagne créateurs, entrepreneurs et marques ambitieuses sur{' '}
                    <span className="text-white font-medium">
                      Instagram, TikTok, Facebook, YouTube et Telegram
                    </span>{' '}
                    avec des services complets, un paiement Orange Money encadré et un suivi en temps réel.
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerTab('order');
                        setDrawerOpen(true);
                      }}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-6 py-3.5 text-sm font-bold tracking-wide text-white shadow-lg shadow-violet-950/40 transition-all duration-150 hover:brightness-110 active:scale-[0.99] cursor-pointer whitespace-nowrap min-h-[48px]"
                    >
                      <span>COMMANDER MAINTENANT</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => scrollToSection('services')}
                      className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/[0.04] px-6 py-3.5 text-sm font-bold tracking-wide text-white transition-colors duration-150 hover:border-cyan-400/50 hover:bg-white/10 cursor-pointer whitespace-nowrap min-h-[48px]"
                    >
                      DÉCOUVRIR NOS SERVICES
                    </button>
                  </div>
                </div>

                {/* Quick-Jump Networks */}
                <div className="mt-10 border-t border-white/10 pt-6">
                  <p className="text-xs font-medium text-slate-400 mb-3">
                    Accès direct par plateforme :
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {HERO_PLATFORMS.map((net) => (
                      <button
                        key={net.id}
                        type="button"
                        onClick={() => handleSelectPlatformFromShowcase(net.id)}
                        className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#0B122A] px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-cyan-400/40 hover:text-white cursor-pointer"
                      >
                        <SocialNetworkIcon platform={net.id} className="w-4 h-4 text-cyan-300" />
                        <span>{net.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Hero Right: Main 16:9 Architectural Studio Visual */}
              <div className="lg:col-span-6 flex">
                <div className="relative w-full overflow-hidden rounded-2xl border border-white/15 bg-[#0B122A]">
                  <ResilientImage
                    src={GENERATED_ASSETS.heroStudio}
                    alt="Centre de pilotage marketing digital HOPE BOOST avec écrans analytiques bleu nuit et cyan"
                    fallbackTitle="HOPE BOOST Studio"
                    priority
                    className="h-full min-h-[300px] w-full object-cover lg:h-full"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#050816]/85 via-[#050816]/20 to-transparent" />
                  <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="font-display text-lg font-bold text-white">
                        Pilotage de campagnes en temps réel
                      </p>
                      <p className="text-xs text-slate-300">
                        Suivi par identifiant unique · Orange Money & FlexPaie{' '}
                        {formatPaymentNumber(settings.orangeMoneyNumber)}
                      </p>
                    </div>
                    <a
                      href={`https://wa.me/${BRAND_INFO.whatsappDigits}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-[#050816]/80 px-3.5 py-2 text-xs font-semibold text-cyan-300 backdrop-blur-md hover:border-cyan-400/60"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{BRAND_INFO.whatsappDisplay}</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* 4-column Key Metrics Strip */}
            <div className="mt-10 grid grid-cols-1 gap-4 rounded-2xl border border-white/10 bg-[#0B122A]/85 p-6 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <p className="font-mono text-2xl font-bold text-white tabular-nums">
                  {services.filter((s) => s.active).length} Services
                </p>
                <p className="text-xs text-slate-400">
                  Instagram · TikTok · Facebook · YouTube · Telegram
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-mono text-2xl font-bold text-cyan-300 tabular-nums">USD & CDF</p>
                <p className="text-xs text-slate-400">
                  Tarifs configurables · Taux 1 USD = {settings.usdToCdfRate.toLocaleString('fr-FR')} FC
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-mono text-2xl font-bold text-white tabular-nums">Zéro mot de passe</p>
                <p className="text-xs text-slate-400">
                  Uniquement le lien public du profil ou contenu
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-mono text-2xl font-bold text-violet-300 tabular-nums">
                  {formatPaymentNumber(settings.orangeMoneyNumber)}
                </p>
                <p className="text-xs text-slate-400">
                  Orange Money & FlexPaie · {BRAND_INFO.flexPaieHolder}
                </p>
              </div>
            </div>
          </section>

          {/* NETWORKS SHOWCASE */}
          <PlatformsShowcase
            currency={currency}
            services={services}
            settings={settings}
            onSelectPlatform={handleSelectPlatformFromShowcase}
          />

          {/* COMPLETE DIGITAL STOREFRONT (SERVICES + ORDER BUILDER + CLIENT PORTAL) */}
          <ServiceCatalog
            services={services}
            promotions={promotions}
            settings={settings}
            currency={currency}
            onCurrencyChange={setCurrency}
            activePlatform={activePlatform}
            onPlatformChange={setActivePlatform}
            onOrderService={handleOrderService}
            onOpenMyOrders={handleOpenMyOrders}
            onOpenClientPortal={() => setClientPortalOpen(true)}
            onOpenAdmin={() => setAdminOpen(true)}
            userOrdersCount={userOrders.length}
            isAdminUser={isAdminUser}
            isAuthenticated={Boolean(user)}
          />

          {/* PERFORMANCE & ANALYTICS */}
          <PerformanceShowcase />

          {/* CONTACT & FAQ */}
          <ContactSection />
        </main>

        {/* QUIET COMMERCIAL FOOTER */}
        <footer className="border-t border-white/10 bg-[#040713]/95">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
              <div className="space-y-3">
                <HopeBoostLogo />
                <p className="max-w-xs text-xs leading-relaxed text-slate-400">
                  Boutique numérique de visibilité et croissance sur Instagram, TikTok, Facebook, YouTube et Telegram. Tarifs en USD et CDF.
                </p>
              </div>

              <div className="space-y-2 text-xs text-slate-300">
                <p className="font-display text-sm font-semibold text-white">
                  Coordonnées officielles
                </p>
                <p>
                  Email :{' '}
                  <a
                    href={`mailto:${BRAND_INFO.email}`}
                    className="text-cyan-300 hover:underline"
                  >
                    {BRAND_INFO.email}
                  </a>
                </p>
                <p>
                  WhatsApp & Appels :{' '}
                  <a
                    href={`tel:+${BRAND_INFO.whatsappDigits}`}
                    className="inline-flex items-center gap-1 text-cyan-300 hover:underline"
                  >
                    <Phone className="w-3 h-3" />
                    <span>{BRAND_INFO.whatsappDisplay}</span>
                  </a>
                </p>
              </div>

              <div className="space-y-2 text-xs text-slate-300">
                <p className="font-display text-sm font-semibold text-white">
                  Paiement
                </p>
                <p>
                  Orange Money :{' '}
                  <span className="font-mono font-semibold text-cyan-300">
                    {formatPaymentNumber(settings.orangeMoneyNumber)}
                  </span>
                </p>
                <p>
                  FlexPaie :{' '}
                  <span className="font-mono font-semibold text-cyan-300">
                    {BRAND_INFO.flexPaieNumber}
                  </span>{' '}
                  au nom de{' '}
                  <span className="font-semibold text-white">
                    {BRAND_INFO.flexPaieHolder}
                  </span>
                </p>
                <p className="text-slate-400">Devises acceptées : USD ($) et CDF (FC)</p>
              </div>
            </div>

            <div className="mt-10 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
              <p>© {new Date().getFullYear()} HOPE BOOST. Tous droits réservés.</p>
              <div className="flex flex-wrap items-center gap-5">
                <a href="#presentation" className="hover:text-slate-300">
                  Présentation
                </a>
                <a href="#reseaux" className="hover:text-slate-300">
                  Réseaux
                </a>
                <a href="#services" className="hover:text-slate-300">
                  Services
                </a>
                <a href="#contact" className="hover:text-slate-300">
                  Contact
                </a>
                <button
                  type="button"
                  onClick={() => setClientPortalOpen(true)}
                  className="hover:text-cyan-300 cursor-pointer"
                >
                  Espace Client
                </button>
                <button
                  type="button"
                  onClick={() => setAdminOpen(true)}
                  className="hover:text-cyan-300 cursor-pointer"
                >
                  Administration
                </button>
              </div>
            </div>
          </div>
        </footer>
      </div>

      {/* FLOATING WHATSAPP ACTION BUTTON */}
      {!activePaymentOrder && !drawerOpen && !adminOpen && !clientPortalOpen && (
        <FloatingWhatsAppButton activeOrderNumber={userOrders[0]?.orderNumber} />
      )}

      {/* PERSISTENT FIRESTORE ORDER & TRACKING DRAWER */}
      <OrderDrawer
        isOpen={drawerOpen}
        initialTab={drawerTab}
        onClose={() => setDrawerOpen(false)}
        user={user}
        userProfile={userProfile}
        currency={currency}
        onCurrencyChange={setCurrency}
        services={services}
        promotions={promotions}
        settings={settings}
        draft={orderDraft}
        userOrders={userOrders}
        onProceedToPayment={handleProceedToPayment}
        onOpenClientPortal={() => {
          setDrawerOpen(false);
          setClientPortalOpen(true);
        }}
      />

      {/* CLIENT PORTAL (REGISTRATION, LOGIN, RESET, PROFILE, TRACKING, PAYMENTS) */}
      <ClientPortalModal
        isOpen={clientPortalOpen}
        onClose={() => setClientPortalOpen(false)}
        user={user}
        userProfile={userProfile}
        userOrders={userOrders}
        currency={currency}
        onCurrencyChange={setCurrency}
        onOpenPayment={(order) => handleProceedToPayment(order)}
        onOpenNewOrder={() => {
          setDrawerTab('order');
          setDrawerOpen(true);
        }}
      />

      {/* DEDICATED PAYMENT PAGE */}
      {activePaymentOrder && (
        <PaymentPage
          order={activePaymentOrder}
          user={user}
          settings={settings}
          onBack={() => {
            setActivePaymentOrderId(null);
            setDrawerTab('history');
            setDrawerOpen(true);
          }}
        />
      )}

      {/* FULL ADMIN CONSOLE */}
      <AdminPanel
        isOpen={adminOpen}
        onClose={() => setAdminOpen(false)}
        user={user}
        isAdminUser={isAdminUser}
        services={services}
        promotions={promotions}
        settings={settings}
      />
    </div>
  );
}
