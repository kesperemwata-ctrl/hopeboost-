import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Lock,
  LogIn,
  LogOut,
  MessageCircle,
  X,
} from 'lucide-react';
import {
  BRAND_INFO,
  ORDER_STATUS_META,
  PLATFORM_LABELS,
  applyPromotionToTotals,
  computeServiceTotals,
  formatAmount,
  formatPaymentNumber,
} from '../data/hopeBoostData';
import { signInWithGoogle, signOutUser } from '../firebase';
import {
  createOrderInFirestore,
  updateOrderByOwner,
} from '../services/firestoreStore';
import {
  CurrencyCode,
  OrderRecord,
  PaymentMethod,
  Promotion,
  ServicePackage,
  SocialPlatformId,
  StorePricingSettings,
  UserProfile,
} from '../types/hopeBoost';
import { SocialNetworkIcon } from './HopeBoostLogo';

export interface OrderDraft {
  platform: SocialPlatformId;
  serviceId: string;
  quantity: number;
  targetLink: string;
}

interface OrderDrawerProps {
  isOpen: boolean;
  initialTab?: 'order' | 'history';
  onClose: () => void;
  user: User | null;
  userProfile: UserProfile | null;
  currency: CurrencyCode;
  onCurrencyChange: (currency: CurrencyCode) => void;
  services: ServicePackage[];
  promotions: Promotion[];
  settings: StorePricingSettings;
  draft: OrderDraft | null;
  userOrders: OrderRecord[];
  onProceedToPayment: (order: OrderRecord) => void;
  onOpenClientPortal: () => void;
}

export const OrderDrawer: React.FC<OrderDrawerProps> = ({
  isOpen,
  initialTab = 'order',
  onClose,
  user,
  userProfile,
  currency,
  onCurrencyChange,
  services,
  promotions,
  settings,
  draft,
  userOrders,
  onProceedToPayment,
  onOpenClientPortal,
}) => {
  const [activeTab, setActiveTab] = useState<'order' | 'history'>(initialTab);

  const [platform, setPlatform] = useState<SocialPlatformId>('instagram');
  const [serviceId, setServiceId] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1000);
  const [targetLink, setTargetLink] = useState<string>('');

  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('orange_money');

  const [promoInput, setPromoInput] = useState<string>('');
  const [appliedPromo, setAppliedPromo] = useState<Promotion | null>(null);
  const [promoFeedback, setPromoFeedback] = useState<string>('');

  const [submitting, setSubmitting] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setFormError('');
      setPromoFeedback('');
      if (draft) {
        setPlatform(draft.platform);
        setServiceId(draft.serviceId);
        setQuantity(draft.quantity);
        if (draft.targetLink) {
          setTargetLink(draft.targetLink);
        }
      }
    }
  }, [isOpen, initialTab, draft]);

  useEffect(() => {
    if (userProfile) {
      if (!customerName && userProfile.fullName) setCustomerName(userProfile.fullName);
      if (!customerPhone && userProfile.phone) setCustomerPhone(userProfile.phone);
      if (!customerEmail && userProfile.email) setCustomerEmail(userProfile.email);
    } else if (user) {
      if (!customerName && user.displayName) setCustomerName(user.displayName);
      if (!customerEmail && user.email) setCustomerEmail(user.email);
    }
  }, [user, userProfile, customerName, customerPhone, customerEmail]);

  const availableServicesForPlatform = useMemo(() => {
    return services.filter((s) => s.active && s.platform === platform);
  }, [services, platform]);

  const currentService = useMemo(() => {
    return (
      availableServicesForPlatform.find((s) => s.id === serviceId) ??
      availableServicesForPlatform[0] ??
      services[0]
    );
  }, [availableServicesForPlatform, serviceId, services]);

  const baseTotals = useMemo(() => {
    if (!currentService) {
      return { totalUsd: 0, totalCdf: 0, configured: false };
    }
    return computeServiceTotals(currentService, quantity, settings.usdToCdfRate);
  }, [currentService, quantity, settings.usdToCdfRate]);

  const discountedTotals = useMemo(() => {
    if (!baseTotals.configured || !appliedPromo) {
      return {
        finalUsd: baseTotals.totalUsd,
        finalCdf: baseTotals.totalCdf,
        discountUsd: 0,
        discountCdf: 0,
        applied: false,
      };
    }
    return applyPromotionToTotals(
      baseTotals.totalUsd,
      baseTotals.totalCdf,
      settings.usdToCdfRate,
      appliedPromo
    );
  }, [baseTotals, appliedPromo, settings.usdToCdfRate]);

  if (!isOpen) return null;

  const handlePlatformChange = (nextPlatform: SocialPlatformId) => {
    setPlatform(nextPlatform);
    const first = services.find((s) => s.active && s.platform === nextPlatform);
    if (first) {
      setServiceId(first.id);
      setQuantity(first.defaultQuantity);
    }
  };

  const handleServiceChange = (nextServiceId: string) => {
    setServiceId(nextServiceId);
    const found = services.find((s) => s.id === nextServiceId);
    if (found) {
      setQuantity(found.defaultQuantity);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setFormError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'La connexion Google a été interrompue.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const buildOrderMessage = (order: OrderRecord): string => {
    return [
      `COMMANDE HOPE BOOST — ${order.orderNumber}`,
      `Statut : ${ORDER_STATUS_META[order.status].label}`,
      `Service : ${PLATFORM_LABELS[order.platform]} — ${order.serviceName}`,
      `Quantité : ${order.quantity.toLocaleString('fr-FR')} ${order.unitLabel}`,
      `Montant : ${formatAmount(order.totalUsd, order.totalCdf, 'USD', order.totalUsd > 0 || order.totalCdf > 0)} / ${formatAmount(order.totalUsd, order.totalCdf, 'CDF', order.totalUsd > 0 || order.totalCdf > 0)}`,
      `Référence paiement : ${order.transactionRef || 'À compléter'}`,
      `Lien cible : ${order.targetLink}`,
    ].join('\n');
  };

  const handleApplyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) {
      setAppliedPromo(null);
      setPromoFeedback('');
      return;
    }
    const found = promotions.find((p) => p.code.toUpperCase() === code) ?? null;
    if (!found) {
      setAppliedPromo(null);
      setPromoFeedback('Code promo introuvable.');
      return;
    }
    const check = applyPromotionToTotals(
      baseTotals.totalUsd,
      baseTotals.totalCdf,
      settings.usdToCdfRate,
      found
    );
    if (!check.applied) {
      setAppliedPromo(null);
      setPromoFeedback(check.reason || 'Code promo non applicable.');
      return;
    }
    setAppliedPromo(found);
    setPromoFeedback(
      `Code ${found.code} appliqué (-${check.discountUsd.toFixed(2)} USD / -${check.discountCdf.toLocaleString('fr-FR')} FC).`
    );
  };

  const handleValidateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentService) return;

    if (!targetLink.trim() || targetLink.trim().length < 3) {
      setFormError(
        'Veuillez saisir le lien du profil ou de la publication cible.'
      );
      return;
    }
    if (quantity < currentService.minQty || quantity > currentService.maxQty) {
      setFormError(
        `La quantité doit être entre ${currentService.minQty.toLocaleString('fr-FR')} et ${currentService.maxQty.toLocaleString('fr-FR')}.`
      );
      return;
    }
    if (customerName.trim().length < 2) {
      setFormError('Veuillez entrer votre nom complet.');
      return;
    }
    if (customerPhone.trim().length < 6) {
      setFormError('Veuillez indiquer votre numéro WhatsApp ou téléphone.');
      return;
    }
    if (
      customerEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())
    ) {
      setFormError('Adresse email invalide.');
      return;
    }

    setFormError('');
    setSubmitting(true);

    try {
      let activeUser = user;
      if (!activeUser) {
        const res = await signInWithGoogle();
        activeUser = res.user;
      }
      if (!activeUser) {
        setFormError(
          'Connexion requise pour enregistrer votre commande de façon sécurisée.'
        );
        setSubmitting(false);
        return;
      }

      const finalUsd = baseTotals.configured ? discountedTotals.finalUsd : 0;
      const finalCdf = baseTotals.configured ? discountedTotals.finalCdf : 0;

      const created = await createOrderInFirestore({
        ownerUid: activeUser.uid,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim(),
        platform: currentService.platform,
        serviceId: currentService.id,
        serviceName: currentService.name,
        unitLabel: currentService.unitLabel,
        quantity,
        targetLink: targetLink.trim(),
        currency,
        exchangeRate: settings.usdToCdfRate,
        totalUsd: finalUsd,
        totalCdf: finalCdf,
        promoCode: discountedTotals.applied && appliedPromo ? appliedPromo.code : '',
        discountUsd: discountedTotals.applied ? discountedTotals.discountUsd : 0,
        discountCdf: discountedTotals.applied ? discountedTotals.discountCdf : 0,
        paymentMethod,
        transactionRef: '',
      });

      setTargetLink('');
      setPromoInput('');
      setAppliedPromo(null);
      setPromoFeedback('');
      onProceedToPayment(created);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer la commande. Vérifiez votre connexion.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Système de commande et suivi HOPE BOOST"
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-white/15 bg-[#070D21] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Commande & Suivi HOPE BOOST
            </h2>
            <p className="text-xs text-slate-400">
              Enregistrement sécurisé en base · Sans mot de passe social
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs & Account Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#050816]/60 px-6 py-3">
          <div className="inline-flex rounded-lg border border-white/10 bg-[#0B122A] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('order')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'order'
                  ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Commander
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Suivi ({userOrders.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-white/10 bg-[#0B122A] p-1">
              <button
                type="button"
                onClick={() => onCurrencyChange('USD')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  currency === 'USD' ? 'bg-white/15 text-white' : 'text-slate-400'
                }`}
              >
                USD
              </button>
              <button
                type="button"
                onClick={() => onCurrencyChange('CDF')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  currency === 'CDF' ? 'bg-white/15 text-white' : 'text-slate-400'
                }`}
              >
                CDF
              </button>
            </div>

            {user ? (
              <button
                type="button"
                onClick={() => signOutUser()}
                title={`Connecté : ${user.email ?? ''}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Déconnexion</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authBusy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{authBusy ? 'Connexion...' : 'Connexion'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {activeTab === 'history' ? (
            <div className="space-y-4">
              {!user ? (
                <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-8 text-center space-y-4">
                  <p className="font-display text-base font-semibold text-white">
                    Connectez-vous pour consulter vos commandes enregistrées
                  </p>
                  <p className="text-xs text-slate-400">
                    L’accès aux commandes est protégé par votre compte Google afin de préserver la confidentialité de vos liens et paiements.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={authBusy}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>Connexion Google</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenClientPortal();
                      }}
                      className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-4 py-2.5 text-xs font-semibold text-cyan-200 cursor-pointer"
                    >
                      <span>Espace Client (Email)</span>
                    </button>
                  </div>
                </div>
              ) : userOrders.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-8 text-center">
                  <p className="font-display text-base font-semibold text-white">
                    Aucune commande enregistrée pour ce compte
                  </p>
                  <p className="mt-2 text-xs text-slate-400">
                    Passez votre première commande depuis l’onglet Commander pour accéder au paiement Orange Money.
                  </p>
                </div>
              ) : (
                userOrders.map((order) => {
                  const statusMeta = ORDER_STATUS_META[order.status];
                  const hasPrice = order.totalUsd > 0 || order.totalCdf > 0;
                  return (
                    <article
                      key={order.id}
                      className="rounded-2xl border border-white/10 bg-[#0B122A] p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                        <div>
                          <span className="font-mono text-sm font-bold text-cyan-300">
                            {order.orderNumber}
                          </span>
                          <span className="ml-2 text-xs text-slate-400">
                            {new Date(order.createdAtIso).toLocaleDateString('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                        <span className={`text-xs font-semibold ${statusMeta.toneClass}`}>
                          {statusMeta.label}
                        </span>
                      </div>

                      <div className="space-y-1 text-xs">
                        <div className="flex items-center gap-1.5 text-white font-semibold">
                          <SocialNetworkIcon platform={order.platform} className="w-4 h-4 text-cyan-300" />
                          <span>
                            {PLATFORM_LABELS[order.platform]} · {order.serviceName}
                          </span>
                        </div>
                        <p className="text-slate-300">
                          Quantité :{' '}
                          <span className="font-mono text-white tabular-nums">
                            {order.quantity.toLocaleString('fr-FR')} {order.unitLabel}
                          </span>
                        </p>
                        <p className="truncate text-slate-400">Lien : {order.targetLink}</p>

                        {order.paymentSubmittedAt && order.status === 'en_attente_de_paiement' && (
                          <p className="inline-flex items-center gap-1.5 text-amber-200">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              Preuve soumise ({order.transactionRef}) — En cours de vérification
                            </span>
                          </p>
                        )}

                        {order.adminNote && (
                          <p className="rounded-lg bg-[#060B1C] px-3 py-2 text-slate-200">
                            Note équipe : {order.adminNote}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                        <span className="font-mono text-xs font-semibold text-white tabular-nums">
                          {formatAmount(order.totalUsd, order.totalCdf, 'USD', hasPrice)} ·{' '}
                          {formatAmount(order.totalUsd, order.totalCdf, 'CDF', hasPrice)}
                        </span>

                        <div className="flex items-center gap-3">
                          {order.status === 'en_attente_de_paiement' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onProceedToPayment(order)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                <span>Payer</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateOrderByOwner(order.id, { status: 'annule' })
                                }
                                className="text-xs font-medium text-rose-300 hover:underline cursor-pointer"
                              >
                                Annuler
                              </button>
                            </>
                          )}
                          <a
                            href={`https://wa.me/${BRAND_INFO.whatsappDigits}?text=${encodeURIComponent(
                              buildOrderMessage(order)
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:text-emerald-200"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          ) : (
            /* Complete Order Form -> redirects straight to PaymentPage */
            <form onSubmit={handleValidateOrder} className="space-y-5">
              {/* Guided Launch Card shown immediately on COMMANDER */}
              {(() => {
                const offerName = currentService
                  ? `${currentService.name} (${quantity.toLocaleString('fr-FR')} ${currentService.unitLabel})`
                  : 'Boost visibilité';
                const cleanTarget = targetLink.trim();
                const tiktokHandle = cleanTarget
                  ? cleanTarget.includes('http')
                    ? `${cleanTarget} (@...)`
                    : cleanTarget.startsWith('@')
                      ? cleanTarget
                      : `@${cleanTarget}`
                  : '@...';
                const whatsappPrefill = `Bonjour HOPEBOOST, je veux commander l'offre ${offerName} pour mon TikTok ${tiktokHandle}`;
                const whatsappHref = `https://wa.me/${BRAND_INFO.whatsappDigits}?text=${encodeURIComponent(
                  whatsappPrefill
                )}`;

                return (
                  <div className="rounded-2xl border border-cyan-400/35 bg-gradient-to-br from-[#0E1738] to-[#081024] p-5 space-y-4">
                    <div className="space-y-2.5 text-xs leading-relaxed text-slate-200">
                      <p className="font-display text-sm font-bold text-white">
                        Super choix ! 🔥 On va lancer ton boost maintenant.
                      </p>
                      <ol className="list-decimal list-inside space-y-1.5 text-slate-200">
                        <li>
                          C&apos;est quoi ton <span className="font-semibold text-cyan-300">@ TikTok</span> ? (ex : @tonnom)
                        </li>
                        <li>
                          Tu as choisi quelle offre ?{' '}
                          {currentService && (
                            <span className="font-semibold text-white">
                              ({offerName})
                            </span>
                          )}
                        </li>
                        <li>
                          Envoie le paiement sur{' '}
                          <span className="font-semibold text-white">Orange Money / FlexPaie</span> au{' '}
                          <span className="font-mono font-bold text-cyan-300">
                            {formatPaymentNumber(settings.orangeMoneyNumber)}
                          </span>{' '}
                          au nom de{' '}
                          <span className="font-semibold text-white">
                            {BRAND_INFO.flexPaieHolder}
                          </span>
                        </li>
                        <li>
                          Après ton paiement, clique sur{' '}
                          <span className="font-semibold text-emerald-300">J&apos;AI PAYÉ</span> pour m&apos;envoyer ta preuve sur WhatsApp.
                        </li>
                      </ol>
                      <p className="font-medium text-cyan-200">
                        Je vérifie ton paiement et je lance ton boost le jour même.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-3 text-center text-xs font-bold tracking-wide text-white transition-colors"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>J&apos;AI PAYÉ, J&apos;ENVOIE MA PREUVE</span>
                      </a>
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/10 hover:bg-cyan-400/20 px-3.5 py-3 text-center text-xs font-bold tracking-wide text-cyan-100 transition-colors"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0 text-cyan-300" />
                        <span>J&apos;AI UNE QUESTION SUR WHATSAPP</span>
                      </a>
                    </div>
                  </div>
                );
              })()}

              <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-5 space-y-4">
                <h3 className="font-display text-sm font-semibold text-white">
                  Configuration du service
                </h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="drawer-platform" className="block text-xs text-slate-300 mb-1">
                      Réseau social
                    </label>
                    <select
                      id="drawer-platform"
                      value={platform}
                      onChange={(e) =>
                        handlePlatformChange(e.target.value as SocialPlatformId)
                      }
                      className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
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

                  <div>
                    <label htmlFor="drawer-service" className="block text-xs text-slate-300 mb-1">
                      Service
                    </label>
                    <select
                      id="drawer-service"
                      value={currentService?.id ?? ''}
                      onChange={(e) => handleServiceChange(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    >
                      {availableServicesForPlatform.map((svc) => (
                        <option key={svc.id} value={svc.id}>
                          {svc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {currentService && (
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
                      <label htmlFor="drawer-qty">
                        Quantité ({currentService.unitLabel})
                      </label>
                      <span className="font-mono text-slate-400">
                        Min {currentService.minQty.toLocaleString('fr-FR')} · Max{' '}
                        {currentService.maxQty.toLocaleString('fr-FR')}
                      </span>
                    </div>
                    <input
                      id="drawer-qty"
                      type="number"
                      min={currentService.minQty}
                      max={currentService.maxQty}
                      step={currentService.stepQty}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                      className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3.5 py-2.5 font-mono text-sm text-white focus:border-cyan-400 focus:outline-none tabular-nums"
                    />
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label htmlFor="drawer-link" className="text-slate-300">
                      Lien du profil ou de la publication *
                    </label>
                    <span className="inline-flex items-center gap-1 text-[11px] text-cyan-300">
                      <Lock className="w-3 h-3" />
                      <span>Aucun mot de passe requis</span>
                    </span>
                  </div>
                  <input
                    id="drawer-link"
                    type="text"
                    required
                    value={targetLink}
                    onChange={(e) => setTargetLink(e.target.value)}
                    placeholder="https://... ou @identifiant"
                    className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-cyan-400/25 bg-[#0B122A] p-5 space-y-3">
                <h3 className="font-display text-sm font-semibold text-white">
                  Récapitulatif & Calcul automatique
                </h3>
                <div className="flex justify-between text-xs text-slate-300">
                  <span>Service sélectionné</span>
                  <span className="text-white font-medium">
                    {currentService ? `${PLATFORM_LABELS[currentService.platform]} · ${currentService.name}` : '—'}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-300">
                  <span>Volume</span>
                  <span className="font-mono text-white tabular-nums">
                    {quantity.toLocaleString('fr-FR')} {currentService?.unitLabel}
                  </span>
                </div>

                {/* Promo Code Input */}
                <div className="pt-1">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder="Code promo (optionnel)"
                      className="flex-1 rounded-lg border border-white/15 bg-[#060B1C] px-3 py-1.5 font-mono text-xs uppercase text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      className="rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20 cursor-pointer"
                    >
                      Appliquer
                    </button>
                  </div>
                  {promoFeedback && (
                    <p
                      className={`mt-1.5 text-[11px] ${
                        discountedTotals.applied ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {promoFeedback}
                    </p>
                  )}
                </div>

                {discountedTotals.applied && (
                  <div className="flex justify-between text-xs text-emerald-300">
                    <span>Remise ({appliedPromo?.code})</span>
                    <span className="font-mono tabular-nums">
                      -{discountedTotals.discountUsd.toFixed(2)} USD (-{discountedTotals.discountCdf.toLocaleString('fr-FR')} FC)
                    </span>
                  </div>
                )}

                <div className="border-t border-white/10 pt-2.5 flex items-baseline justify-between">
                  <span className="text-xs text-slate-300">Total USD / CDF</span>
                  <div className="text-right">
                    <div className="font-mono text-lg font-bold text-white tabular-nums">
                      {formatAmount(
                        discountedTotals.finalUsd,
                        discountedTotals.finalCdf,
                        'USD',
                        baseTotals.configured
                      )}
                    </div>
                    <div className="font-mono text-xs font-semibold text-cyan-300 tabular-nums">
                      {formatAmount(
                        discountedTotals.finalUsd,
                        discountedTotals.finalCdf,
                        'CDF',
                        baseTotals.configured
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-5 space-y-3.5">
                <h3 className="font-display text-sm font-semibold text-white">
                  Coordonnées client & Mode de paiement
                </h3>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('orange_money')}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold cursor-pointer ${
                      paymentMethod === 'orange_money'
                        ? 'border-cyan-400 bg-cyan-400/10 text-white'
                        : 'border-white/10 bg-[#060B1C] text-slate-300'
                    }`}
                  >
                    Orange Money / FlexPaie ({formatPaymentNumber(settings.orangeMoneyNumber)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('whatsapp_assisted')}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold cursor-pointer ${
                      paymentMethod === 'whatsapp_assisted'
                        ? 'border-cyan-400 bg-cyan-400/10 text-white'
                        : 'border-white/10 bg-[#060B1C] text-slate-300'
                    }`}
                  >
                    Assistance WhatsApp
                  </button>
                </div>

                {paymentMethod === 'orange_money' && (
                  <div className="rounded-xl border border-cyan-400/30 bg-[#060B1C] p-4 space-y-3 text-xs">
                    <p className="leading-relaxed text-slate-200">
                      Envoie le montant sur Orange Money ou FlexPaie au{' '}
                      <span className="font-mono font-bold text-cyan-300">
                        {formatPaymentNumber(settings.orangeMoneyNumber)}
                      </span>{' '}
                      au nom de{' '}
                      <span className="font-semibold text-white">
                        {BRAND_INFO.flexPaieHolder}
                      </span>
                      . L&apos;argent arrive directement sur mon compte. Après, clique sur J&apos;AI PAYÉ pour envoyer ta preuve sur WhatsApp au{' '}
                      <span className="font-mono font-semibold text-emerald-300">
                        {BRAND_INFO.whatsappDisplay}
                      </span>
                      .
                    </p>
                    <a
                      href={`https://wa.me/${BRAND_INFO.whatsappDigits}?text=${encodeURIComponent(
                        [
                          "Bonjour HOPE BOOST, j'ai payé via Orange Money / FlexPaie au 089 271 62 98 (Nlandu Hope Mvuezolo). Voici ma preuve de paiement :",
                          currentService
                            ? `Service : ${PLATFORM_LABELS[currentService.platform]} — ${currentService.name}`
                            : '',
                          `Quantité : ${quantity.toLocaleString('fr-FR')} ${currentService?.unitLabel || ''}`,
                          `Montant : ${formatAmount(discountedTotals.finalUsd, discountedTotals.finalCdf, 'USD', baseTotals.configured)} / ${formatAmount(discountedTotals.finalUsd, discountedTotals.finalCdf, 'CDF', baseTotals.configured)}`,
                          targetLink.trim() ? `Lien cible : ${targetLink.trim()}` : '',
                          customerName.trim() ? `Nom : ${customerName.trim()}` : '',
                        ]
                          .filter(Boolean)
                          .join('\n')
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-3 text-xs font-bold tracking-wide text-white transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>J&apos;AI PAYÉ, J&apos;ENVOIE MA PREUVE SUR WHATSAPP</span>
                    </a>
                  </div>
                )}

                <div>
                  <label htmlFor="drawer-name" className="block text-xs text-slate-300 mb-1">
                    Nom complet *
                  </label>
                  <input
                    id="drawer-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Votre nom complet"
                    className="w-full rounded-xl border border-white/10 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="drawer-phone" className="block text-xs text-slate-300 mb-1">
                      WhatsApp / Téléphone *
                    </label>
                    <input
                      id="drawer-phone"
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+243..."
                      className="w-full rounded-xl border border-white/10 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="drawer-email" className="block text-xs text-slate-300 mb-1">
                      Email (optionnel)
                    </label>
                    <input
                      id="drawer-email"
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="vous@exemple.com"
                      className="w-full rounded-xl border border-white/10 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {formError && (
                <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-5 py-3.5 text-sm font-bold text-white hover:brightness-110 transition-all cursor-pointer min-h-[48px] disabled:opacity-60"
              >
                <span>
                  {submitting
                    ? 'Création de la commande...'
                    : user
                      ? 'VALIDER ET PASSER AU PAIEMENT'
                      : 'SE CONNECTER & PASSER AU PAIEMENT'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
