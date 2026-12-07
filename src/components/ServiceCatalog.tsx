import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Lock,
  Search,
  Settings,
  ShoppingBag,
  Tag,
  User as UserIcon,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  PLATFORM_LABELS,
  computeServiceTotals,
  formatAmount,
} from '../data/hopeBoostData';
import {
  CurrencyCode,
  Promotion,
  ServicePackage,
  SocialPlatformId,
  StorePricingSettings,
} from '../types/hopeBoost';
import { SocialNetworkIcon } from './HopeBoostLogo';
import { ResilientImage } from './ResilientImage';

interface ServiceCatalogProps {
  services: ServicePackage[];
  promotions: Promotion[];
  settings: StorePricingSettings;
  currency: CurrencyCode;
  onCurrencyChange: (currency: CurrencyCode) => void;
  activePlatform: SocialPlatformId | 'all';
  onPlatformChange: (platform: SocialPlatformId | 'all') => void;
  onOrderService: (
    service: ServicePackage,
    quantity: number,
    targetLink?: string
  ) => void;
  onOpenMyOrders: () => void;
  onOpenClientPortal: () => void;
  onOpenAdmin: () => void;
  userOrdersCount: number;
  isAdminUser: boolean;
  isAuthenticated: boolean;
}

const FILTER_TABS: Array<{ id: SocialPlatformId | 'all'; label: string }> = [
  { id: 'all', label: 'Tous les réseaux' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'telegram', label: 'Telegram' },
];

export const ServiceCatalog: React.FC<ServiceCatalogProps> = ({
  services,
  promotions,
  settings,
  currency,
  onCurrencyChange,
  activePlatform,
  onPlatformChange,
  onOrderService,
  onOpenMyOrders,
  onOpenClientPortal,
  onOpenAdmin,
  userOrdersCount,
  isAdminUser,
  isAuthenticated,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [cardQuantities, setCardQuantities] = useState<Record<string, number>>({});

  // Integrated Interactive Order Form State (Step 3 requirements)
  const [selectedPlatform, setSelectedPlatform] =
    useState<SocialPlatformId>('instagram');

  const platformServices = useMemo(() => {
    return services.filter(
      (s) => s.active && s.platform === selectedPlatform
    );
  }, [services, selectedPlatform]);

  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const activeFormService = useMemo(() => {
    return (
      platformServices.find((s) => s.id === selectedServiceId) ??
      platformServices[0] ??
      services[0]
    );
  }, [platformServices, selectedServiceId, services]);

  const [formQuantity, setFormQuantity] = useState<number>(1000);
  const [formLink, setFormLink] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  const handlePlatformSelectInBuilder = (platform: SocialPlatformId) => {
    setSelectedPlatform(platform);
    const first = services.find((s) => s.active && s.platform === platform);
    if (first) {
      setSelectedServiceId(first.id);
      setFormQuantity(first.defaultQuantity);
    }
    setFormError('');
  };

  const handleServiceSelectInBuilder = (serviceId: string) => {
    setSelectedServiceId(serviceId);
    const found = services.find((s) => s.id === serviceId);
    if (found) {
      setFormQuantity(found.defaultQuantity);
    }
    setFormError('');
  };

  const builderTotals = useMemo(() => {
    if (!activeFormService) {
      return { totalUsd: 0, totalCdf: 0, configured: false };
    }
    return computeServiceTotals(
      activeFormService,
      formQuantity,
      settings.usdToCdfRate
    );
  }, [activeFormService, formQuantity, settings.usdToCdfRate]);

  const handleBuilderProceed = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFormService) return;
    if (!formLink.trim() || formLink.trim().length < 3) {
      setFormError(
        'Veuillez saisir le lien du profil ou de la publication cible.'
      );
      return;
    }
    if (formQuantity < activeFormService.minQty || formQuantity > activeFormService.maxQty) {
      setFormError(
        `La quantité doit être comprise entre ${activeFormService.minQty.toLocaleString('fr-FR')} et ${activeFormService.maxQty.toLocaleString('fr-FR')}.`
      );
      return;
    }
    setFormError('');
    onOrderService(activeFormService, formQuantity, formLink.trim());
  };

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return services.filter((service) => {
      if (!service.active) return false;
      const matchesPlatform =
        activePlatform === 'all' || service.platform === activePlatform;
      if (!matchesPlatform) return false;
      if (!q) return true;
      return (
        service.name.toLowerCase().includes(q) ||
        service.description.toLowerCase().includes(q) ||
        CATEGORY_LABELS[service.categoryKey].toLowerCase().includes(q) ||
        PLATFORM_LABELS[service.platform].toLowerCase().includes(q)
      );
    });
  }, [services, activePlatform, searchQuery]);

  const activePromos = useMemo(() => {
    const now = Date.now();
    return promotions.filter((p) => {
      if (!p.active) return false;
      if (!p.expiresAt) return true;
      const exp = Date.parse(p.expiresAt);
      return Number.isNaN(exp) || exp >= now;
    });
  }, [promotions]);

  const getQtyForCard = (service: ServicePackage) => {
    return cardQuantities[service.id] ?? service.defaultQuantity;
  };

  const getPresetsForCard = (service: ServicePackage): number[] => {
    const base = service.defaultQuantity;
    const raw = [
      Math.max(service.minQty, Math.round(base / 2)),
      base,
      Math.min(service.maxQty, base * 2),
      Math.min(service.maxQty, base * 5),
    ];
    return Array.from(new Set(raw)).sort((a, b) => a - b);
  };

  return (
    <section id="services" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      {/* Header + Toolbar (Currency Switcher, Mon Compte, My Orders, Admin) */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between border-b border-white/10 pb-8">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-cyan-300">
            Boutique Numérique · {services.filter((s) => s.active).length} Services Officiels
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl [text-wrap:balance]">
            Catalogue des services et commande directe
          </h2>
          <p className="mt-3 text-sm text-slate-300">
            Tous les tarifs en <span className="font-semibold text-white">USD ($)</span> et{' '}
            <span className="font-semibold text-white">CDF (FC)</span> sont pilotés en temps réel depuis l’administration HOPE BOOST (Taux actif :{' '}
            <span className="font-mono text-cyan-300 tabular-nums">
              1 USD = {settings.usdToCdfRate.toLocaleString('fr-FR')} CDF
            </span>
            ).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start lg:self-end">
          {/* Currency Switch */}
          <div
            role="group"
            aria-label="Choisir la devise"
            className="inline-flex rounded-xl border border-white/15 bg-[#0B122A] p-1"
          >
            <button
              type="button"
              onClick={() => onCurrencyChange('USD')}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currency === 'USD'
                  ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              USD ($)
            </button>
            <button
              type="button"
              onClick={() => onCurrencyChange('CDF')}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currency === 'CDF'
                  ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              CDF (FC)
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenClientPortal}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-4 py-2.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20 transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
          >
            <UserIcon className="w-4 h-4 text-cyan-300" />
            <span>{isAuthenticated ? 'Espace Client' : 'Connexion / Inscription'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenMyOrders}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#0B122A] px-4 py-2.5 text-xs font-semibold text-white hover:border-cyan-400/50 transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
          >
            <ShoppingBag className="w-4 h-4 text-cyan-300" />
            <span>Mes commandes ({userOrdersCount})</span>
          </button>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-2 rounded-xl border border-violet-400/30 bg-violet-500/10 px-4 py-2.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/20 transition-colors cursor-pointer whitespace-nowrap min-h-[42px]"
          >
            <Settings className="w-4 h-4 text-violet-300" />
            <span>{isAdminUser ? 'Administration (Actif)' : 'Administration'}</span>
          </button>
        </div>
      </div>

      {activePromos.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-100">
          <Tag className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="font-semibold text-white">Offres promotionnelles actives :</span>
          {activePromos.map((p) => (
            <span key={p.id} className="font-mono text-emerald-200">
              {p.code} ({p.discountType === 'percent' ? `-${p.discountValue}%` : `-${p.discountValue} USD`}) · {p.title}
            </span>
          ))}
        </div>
      )}

      {/* INTEGRATED COMPLETE ORDER BUILDER */}
      {activeFormService && (
        <form
          onSubmit={handleBuilderProceed}
          className="mt-10 rounded-2xl border border-cyan-400/25 bg-[#0B122A]/95 p-6 sm:p-8"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-white/10 pb-5">
            <div>
              <h3 className="font-display text-xl font-bold text-white">
                Commander un service en ligne
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Sélectionnez le réseau, le service, la quantité et collez votre lien public pour calculer le prix et valider.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300">
              <Lock className="w-3.5 h-3.5" />
              <span>Aucun mot de passe demandé</span>
            </span>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Step 1: Social Network */}
            <div className="lg:col-span-3">
              <label
                htmlFor="builder-platform"
                className="block text-xs font-medium text-slate-300 mb-2"
              >
                1. Réseau social
              </label>
              <select
                id="builder-platform"
                value={selectedPlatform}
                onChange={(e) =>
                  handlePlatformSelectInBuilder(e.target.value as SocialPlatformId)
                }
                className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none min-h-[44px]"
              >
                {(['instagram', 'tiktok', 'facebook', 'youtube', 'telegram'] as SocialPlatformId[]).map(
                  (p) => (
                    <option key={p} value={p}>
                      {PLATFORM_LABELS[p]}
                    </option>
                  )
                )}
              </select>
            </div>

            {/* Step 2: Service */}
            <div className="lg:col-span-3">
              <label
                htmlFor="builder-service"
                className="block text-xs font-medium text-slate-300 mb-2"
              >
                2. Service
              </label>
              <select
                id="builder-service"
                value={activeFormService.id}
                onChange={(e) => handleServiceSelectInBuilder(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none min-h-[44px]"
              >
                {platformServices.map((svc) => (
                  <option key={svc.id} value={svc.id}>
                    {svc.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Step 3: Quantity */}
            <div className="lg:col-span-2">
              <label
                htmlFor="builder-qty"
                className="block text-xs font-medium text-slate-300 mb-2"
              >
                3. Quantité ({activeFormService.unitLabel})
              </label>
              <input
                id="builder-qty"
                type="number"
                min={activeFormService.minQty}
                max={activeFormService.maxQty}
                step={activeFormService.stepQty}
                value={formQuantity}
                onChange={(e) => setFormQuantity(Math.max(1, Number(e.target.value)))}
                className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3.5 py-2.5 font-mono text-sm text-white focus:border-cyan-400 focus:outline-none min-h-[44px] tabular-nums"
              />
            </div>

            {/* Step 4: Target Link */}
            <div className="lg:col-span-4">
              <label
                htmlFor="builder-link"
                className="block text-xs font-medium text-slate-300 mb-2"
              >
                4. Lien du profil ou de la publication *
              </label>
              <input
                id="builder-link"
                type="text"
                value={formLink}
                onChange={(e) => {
                  setFormLink(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="https://... ou @identifiant_public"
                className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none min-h-[44px]"
              />
            </div>
          </div>

          {formError && (
            <p className="mt-3 text-xs text-rose-300">{formError}</p>
          )}

          {/* Step 5 & 6: Automatic calculation & Summary Bar */}
          <div className="mt-6 flex flex-col gap-4 border-t border-white/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <div>
                <span className="block text-[11px] text-slate-400">
                  Total calculé (USD)
                </span>
                <span className="font-mono text-xl font-bold text-white tabular-nums">
                  {formatAmount(
                    builderTotals.totalUsd,
                    builderTotals.totalCdf,
                    'USD',
                    builderTotals.configured
                  )}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-slate-400">
                  Total calculé (CDF)
                </span>
                <span className="font-mono text-xl font-bold text-cyan-300 tabular-nums">
                  {formatAmount(
                    builderTotals.totalUsd,
                    builderTotals.totalCdf,
                    'CDF',
                    builderTotals.configured
                  )}
                </span>
              </div>
              <div className="text-xs text-slate-400">
                <span>
                  {PLATFORM_LABELS[activeFormService.platform]} · {activeFormService.name} ·{' '}
                  {formQuantity.toLocaleString('fr-FR')} {activeFormService.unitLabel}
                </span>
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-6 py-3 text-sm font-bold text-white hover:brightness-110 transition-all cursor-pointer whitespace-nowrap min-h-[46px]"
            >
              <span>CONTINUER VERS LE RÉCAPITULATIF</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs + Search */}
      <div className="mt-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Filtrer par réseau social"
          className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-white/10 bg-[#0B122A] p-1.5"
        >
          {FILTER_TABS.map((tab) => {
            const isActive = activePlatform === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onPlatformChange(tab.id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher (abonnés, likes, vues...)"
            aria-label="Rechercher un service"
            className="w-full rounded-xl border border-white/15 bg-[#0B122A] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none min-h-[42px]"
          />
        </div>
      </div>

      {/* 21 Services Grid */}
      {filteredServices.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-white/10 bg-[#0B122A]/80 p-10 text-center">
          <p className="font-display text-lg font-semibold text-white">
            Aucun service trouvé pour ce filtre
          </p>
          <button
            type="button"
            onClick={() => {
              onPlatformChange('all');
              setSearchQuery('');
            }}
            className="mt-4 rounded-xl bg-white/10 px-4 py-2 text-sm font-medium text-white hover:bg-white/15 cursor-pointer"
          >
            Afficher tout le catalogue
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredServices.map((service) => {
            const qty = getQtyForCard(service);
            const presets = getPresetsForCard(service);
            const totals = computeServiceTotals(
              service,
              qty,
              settings.usdToCdfRate
            );

            return (
              <article
                key={service.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0B122A]/90 transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-400/40"
              >
                {/* Professional Image */}
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#080E22]">
                  <ResilientImage
                    src={service.image}
                    alt={`${service.name} — service professionnel HOPE BOOST`}
                    fallbackTitle={service.name}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B122A] via-[#0B122A]/35 to-transparent" />
                  <div className="absolute bottom-3 left-5 right-5 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-cyan-300">
                      <SocialNetworkIcon platform={service.platform} className="w-4 h-4" />
                      <span>{PLATFORM_LABELS[service.platform]}</span>
                    </span>
                    <span className="text-slate-300">
                      {CATEGORY_LABELS[service.categoryKey]} · {service.deliverySpeed}
                    </span>
                  </div>
                </div>

                {/* Card Content */}
                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <h3 className="font-display text-lg font-bold tracking-tight text-white">
                      {service.name}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      {service.description}
                    </p>

                    {/* Quantity Selection */}
                    <div className="mt-5">
                      <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                        <span>Quantité ({service.unitLabel})</span>
                        <span className="font-mono text-white tabular-nums">
                          {qty.toLocaleString('fr-FR')}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {presets.map((preset) => {
                          const selected = qty === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() =>
                                setCardQuantities((prev) => ({
                                  ...prev,
                                  [service.id]: preset,
                                }))
                              }
                              className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                                selected
                                  ? 'border-cyan-400 bg-cyan-400/15 text-white'
                                  : 'border-white/10 bg-[#060B1C] text-slate-300 hover:border-white/25'
                              }`}
                            >
                              {preset.toLocaleString('fr-FR')}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Prices in USD & CDF + COMMANDER CTA */}
                  <div className="mt-6 border-t border-white/10 pt-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <span className="block text-[11px] text-slate-400">
                          Prix USD ({qty.toLocaleString('fr-FR')} {service.unitLabel})
                        </span>
                        <span className="font-mono text-lg font-bold text-white tabular-nums">
                          {formatAmount(
                            totals.totalUsd,
                            totals.totalCdf,
                            'USD',
                            totals.configured
                          )}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[11px] text-slate-400">
                          Prix CDF
                        </span>
                        <span className="font-mono text-base font-bold text-cyan-300 tabular-nums">
                          {formatAmount(
                            totals.totalUsd,
                            totals.totalCdf,
                            'CDF',
                            totals.configured
                          )}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOrderService(service, qty)}
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-3 text-xs font-bold tracking-wide text-white hover:brightness-110 transition-all cursor-pointer whitespace-nowrap min-h-[44px]"
                    >
                      <span>COMMANDER</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
