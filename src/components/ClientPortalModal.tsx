import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  History,
  KeyRound,
  LogIn,
  LogOut,
  MailCheck,
  MessageCircle,
  PackageCheck,
  RefreshCw,
  Save,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import {
  BRAND_INFO,
  ORDER_STATUS_META,
  PLATFORM_LABELS,
  formatAmount,
} from '../data/hopeBoostData';
import {
  mapAuthErrorMessage,
  registerClientWithEmail,
  reloadCurrentUser,
  resendVerificationEmail,
  resetClientPassword,
  signInClientWithEmail,
  signInWithGoogle,
  signOutUser,
} from '../firebase';
import { upsertUserProfile } from '../services/firestoreStore';
import {
  CurrencyCode,
  OrderRecord,
  OrderStatus,
  UserProfile,
} from '../types/hopeBoost';
import { SocialNetworkIcon } from './HopeBoostLogo';

interface ClientPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  userProfile: UserProfile | null;
  userOrders: OrderRecord[];
  currency: CurrencyCode;
  onCurrencyChange: (currency: CurrencyCode) => void;
  onOpenPayment: (order: OrderRecord) => void;
  onOpenNewOrder: () => void;
}

const PROGRESS_STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: 'en_attente_de_paiement', label: 'Attente paiement' },
  { key: 'paye', label: 'Payé' },
  { key: 'en_traitement', label: 'Traitement' },
  { key: 'termine', label: 'Terminé' },
];

export const ClientPortalModal: React.FC<ClientPortalModalProps> = ({
  isOpen,
  onClose,
  user,
  userProfile,
  userOrders,
  currency,
  onCurrencyChange,
  onOpenPayment,
  onOpenNewOrder,
}) => {
  const [authView, setAuthView] = useState<'login' | 'register' | 'reset'>('login');
  const [portalTab, setPortalTab] = useState<'orders' | 'payments' | 'profile'>('orders');

  // Auth inputs
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [regFullName, setRegFullName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regCity, setRegCity] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');

  // Profile inputs
  const [profName, setProfName] = useState('');
  const [profPhone, setProfPhone] = useState('');
  const [profCity, setProfCity] = useState('');
  const [profCurrency, setProfCurrency] = useState<CurrencyCode>(currency);
  const [profSaving, setProfSaving] = useState(false);
  const [profFeedback, setProfFeedback] = useState('');

  // Orders filter
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');

  useEffect(() => {
    if (isOpen) {
      setAuthError('');
      setAuthSuccess('');
      setProfFeedback('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (userProfile) {
      setProfName(userProfile.fullName);
      setProfPhone(userProfile.phone);
      setProfCity(userProfile.city);
      setProfCurrency(userProfile.preferredCurrency);
    } else if (user) {
      setProfName(user.displayName || '');
      setProfPhone('');
      setProfCity('');
      setProfCurrency(currency);
    }
  }, [userProfile, user, currency]);

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'all') return userOrders;
    return userOrders.filter((o) => o.status === statusFilter);
  }, [userOrders, statusFilter]);

  const paymentRecords = useMemo(() => {
    return userOrders.filter(
      (o) =>
        Boolean(o.transactionRef) ||
        Boolean(o.proofImageUrl) ||
        Boolean(o.paymentSubmittedAt) ||
        o.status !== 'en_attente_de_paiement'
    );
  }, [userOrders]);

  if (!isOpen) return null;

  const handleGoogleLogin = async () => {
    setAuthBusy(true);
    setAuthError('');
    setAuthSuccess('');
    try {
      const cred = await signInWithGoogle();
      if (cred.user && !userProfile) {
        await upsertUserProfile({
          uid: cred.user.uid,
          fullName: cred.user.displayName || 'Client HOPE BOOST',
          email: cred.user.email || '',
          phone: '',
          city: '',
          preferredCurrency: currency,
          isNew: true,
        }).catch(() => {});
      }
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    setAuthSuccess('');
    try {
      await signInClientWithEmail(emailInput, passwordInput);
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (regFullName.trim().length < 2) {
      setAuthError('Veuillez indiquer votre nom complet.');
      return;
    }
    if (passwordInput.length < 6) {
      setAuthError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    setAuthBusy(true);
    setAuthError('');
    setAuthSuccess('');
    try {
      const cred = await registerClientWithEmail(
        regFullName,
        emailInput,
        passwordInput
      );
      await upsertUserProfile({
        uid: cred.user.uid,
        fullName: regFullName,
        email: cred.user.email || emailInput,
        phone: regPhone,
        city: regCity,
        preferredCurrency: currency,
        isNew: true,
      });
      setAuthSuccess(
        'Compte créé avec succès ! Un email de vérification vient d’être envoyé à votre adresse.'
      );
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim()) {
      setAuthError('Veuillez saisir votre adresse email.');
      return;
    }
    setAuthBusy(true);
    setAuthError('');
    setAuthSuccess('');
    try {
      await resetClientPassword(emailInput);
      setAuthSuccess(
        'Email de réinitialisation envoyé ! Vérifiez votre boîte de réception et vos courriers indésirables.'
      );
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setProfSaving(true);
    setProfFeedback('');
    try {
      await upsertUserProfile({
        uid: user.uid,
        fullName: profName,
        email: user.email || '',
        phone: profPhone,
        city: profCity,
        preferredCurrency: profCurrency,
        isNew: !userProfile,
      });
      onCurrencyChange(profCurrency);
      setProfFeedback('Profil enregistré avec succès.');
    } catch (err) {
      setProfFeedback(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la sauvegarde du profil.'
      );
    } finally {
      setProfSaving(false);
    }
  };

  const getStepIndex = (status: OrderStatus): number => {
    return PROGRESS_STEPS.findIndex((s) => s.key === status);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Espace Client HOPE BOOST"
    >
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#070D21] text-slate-100 shadow-2xl">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Espace Client HOPE BOOST
            </h2>
            <p className="text-xs text-slate-400">
              Compte personnel, suivi en direct des commandes et historique des paiements
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer l'Espace Client"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!user ? (
          /* AUTHENTICATION PORTAL */
          <div className="flex-1 overflow-y-auto p-6 sm:p-10">
            <div className="mx-auto max-w-md space-y-6">
              <div className="grid grid-cols-3 rounded-xl border border-white/10 bg-[#0B122A] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthView('login');
                    setAuthError('');
                    setAuthSuccess('');
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                    authView === 'login'
                      ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Connexion
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthView('register');
                    setAuthError('');
                    setAuthSuccess('');
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                    authView === 'register'
                      ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Inscription
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthView('reset');
                    setAuthError('');
                    setAuthSuccess('');
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                    authView === 'reset'
                      ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Mot de passe
                </button>
              </div>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={authBusy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-400/20 cursor-pointer min-h-[46px]"
              >
                <LogIn className="w-4 h-4 text-cyan-300" />
                <span>Continuer avec Google (Accès immédiat)</span>
              </button>

              <div className="relative flex items-center justify-center">
                <div className="w-full border-t border-white/10" />
                <span className="bg-[#070D21] px-3 text-[11px] text-slate-400 whitespace-nowrap">
                  ou par adresse email
                </span>
                <div className="w-full border-t border-white/10" />
              </div>

              {authView === 'login' && (
                <form onSubmit={handleEmailLogin} className="space-y-4">
                  <div>
                    <label htmlFor="client-login-email" className="block text-xs text-slate-300 mb-1">
                      Email
                    </label>
                    <input
                      id="client-login-email"
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="vous@exemple.com"
                      className="w-full rounded-xl border border-white/15 bg-[#0B122A] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="client-login-pass" className="block text-xs text-slate-300 mb-1">
                      Mot de passe
                    </label>
                    <input
                      id="client-login-pass"
                      type="password"
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-white/15 bg-[#0B122A] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-3 text-sm font-bold text-white cursor-pointer min-h-[46px]"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{authBusy ? 'Connexion...' : 'Se connecter'}</span>
                  </button>
                </form>
              )}

              {authView === 'register' && (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <div>
                    <label htmlFor="client-reg-name" className="block text-xs text-slate-300 mb-1">
                      Nom complet *
                    </label>
                    <input
                      id="client-reg-name"
                      type="text"
                      required
                      value={regFullName}
                      onChange={(e) => setRegFullName(e.target.value)}
                      placeholder="Ex. Sarah Mbemba"
                      className="w-full rounded-xl border border-white/15 bg-[#0B122A] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="client-reg-phone" className="block text-xs text-slate-300 mb-1">
                        WhatsApp / Tél
                      </label>
                      <input
                        id="client-reg-phone"
                        type="tel"
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="+243..."
                        className="w-full rounded-xl border border-white/15 bg-[#0B122A] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="client-reg-city" className="block text-xs text-slate-300 mb-1">
                        Ville
                      </label>
                      <input
                        id="client-reg-city"
                        type="text"
                        value={regCity}
                        onChange={(e) => setRegCity(e.target.value)}
                        placeholder="Kinshasa, Lubumbashi..."
                        className="w-full rounded-xl border border-white/15 bg-[#0B122A] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="client-reg-email" className="block text-xs text-slate-300 mb-1">
                      Email *
                    </label>
                    <input
                      id="client-reg-email"
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="vous@exemple.com"
                      className="w-full rounded-xl border border-white/15 bg-[#0B122A] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="client-reg-pass" className="block text-xs text-slate-300 mb-1">
                      Mot de passe (min. 6 caractères) *
                    </label>
                    <input
                      id="client-reg-pass"
                      type="password"
                      required
                      minLength={6}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-white/15 bg-[#0B122A] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-3 text-sm font-bold text-white cursor-pointer min-h-[46px]"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{authBusy ? 'Création...' : 'Créer mon compte client'}</span>
                  </button>
                </form>
              )}

              {authView === 'reset' && (
                <form onSubmit={handlePasswordReset} className="space-y-4">
                  <p className="text-xs text-slate-300">
                    Saisissez l’adresse email associée à votre compte HOPE BOOST pour recevoir un lien sécurisé de réinitialisation de mot de passe.
                  </p>
                  <div>
                    <label htmlFor="client-reset-email" className="block text-xs text-slate-300 mb-1">
                      Adresse email
                    </label>
                    <input
                      id="client-reset-email"
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="vous@exemple.com"
                      className="w-full rounded-xl border border-white/15 bg-[#0B122A] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-3 text-sm font-bold text-white cursor-pointer min-h-[46px]"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{authBusy ? 'Envoi...' : 'Réinitialiser le mot de passe'}</span>
                  </button>
                </form>
              )}

              {authError && (
                <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                  {authError}
                </p>
              )}
              {authSuccess && (
                <p className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
                  {authSuccess}
                </p>
              )}
            </div>
          </div>
        ) : (
          /* AUTHENTICATED CLIENT PORTAL */
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#050816]/70 px-6 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPortalTab('orders')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                    portalTab === 'orders'
                      ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                      : 'border border-white/10 bg-[#0B122A] text-slate-300 hover:text-white'
                  }`}
                >
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>Commandes & Suivi ({userOrders.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPortalTab('payments')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                    portalTab === 'payments'
                      ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                      : 'border border-white/10 bg-[#0B122A] text-slate-300 hover:text-white'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Paiements ({paymentRecords.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPortalTab('profile')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                    portalTab === 'profile'
                      ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                      : 'border border-white/10 bg-[#0B122A] text-slate-300 hover:text-white'
                  }`}
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  <span>Mon Profil</span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-300">
                  {userProfile?.fullName || user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={() => signOutUser()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Déconnexion</span>
                </button>
              </div>
            </div>

            {!user.emailVerified && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/20 bg-amber-500/10 px-6 py-2.5 text-xs text-amber-100">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    Votre adresse email ({user.email}) n’est pas encore vérifiée. Consultez votre boîte mail pour valider votre compte.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => resendVerificationEmail()}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300/40 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-400/15 cursor-pointer"
                  >
                    <MailCheck className="w-3.5 h-3.5" />
                    <span>Renvoyer le lien</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => reloadCurrentUser()}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-400/30 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Actualiser</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-6">
              {portalTab === 'orders' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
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
                        Toutes ({userOrders.length})
                      </button>
                      {(
                        [
                          'en_attente_de_paiement',
                          'paye',
                          'en_traitement',
                          'termine',
                          'annule',
                        ] as OrderStatus[]
                      ).map((st) => (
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

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenNewOrder();
                      }}
                      className="rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      + Nouvelle commande
                    </button>
                  </div>

                  {filteredOrders.length === 0 ? (
                    <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-10 text-center text-sm text-slate-400">
                      Aucune commande trouvée dans cette catégorie.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredOrders.map((ord) => {
                        const stepIdx = getStepIndex(ord.status);
                        const hasPrice = ord.totalUsd > 0 || ord.totalCdf > 0;
                        return (
                          <article
                            key={ord.id}
                            className="rounded-2xl border border-white/10 bg-[#0B122A] p-5 space-y-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                              <div className="flex items-center gap-3">
                                <span className="font-mono text-sm font-bold text-cyan-300">
                                  {ord.orderNumber}
                                </span>
                                <span className="text-xs text-slate-400">
                                  {new Date(ord.createdAtIso).toLocaleString('fr-FR')}
                                </span>
                              </div>
                              <span
                                className={`text-xs font-semibold ${ORDER_STATUS_META[ord.status].toneClass}`}
                              >
                                {ORDER_STATUS_META[ord.status].label}
                              </span>
                            </div>

                            {/* Visual Progress Stepper */}
                            {ord.status !== 'annule' && (
                              <div className="grid grid-cols-4 gap-2 pt-1">
                                {PROGRESS_STEPS.map((st, idx) => {
                                  const active = idx <= stepIdx;
                                  return (
                                    <div key={st.key} className="space-y-1.5">
                                      <div
                                        className={`h-1.5 rounded-full ${
                                          active
                                            ? 'bg-gradient-to-r from-violet-500 to-cyan-400'
                                            : 'bg-white/10'
                                        }`}
                                      />
                                      <p
                                        className={`text-[11px] ${
                                          active ? 'text-white font-semibold' : 'text-slate-500'
                                        }`}
                                      >
                                        {st.label}
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                              <div className="space-y-1">
                                <p className="inline-flex items-center gap-1.5 font-semibold text-white">
                                  <SocialNetworkIcon
                                    platform={ord.platform}
                                    className="w-4 h-4 text-cyan-300"
                                  />
                                  <span>
                                    {PLATFORM_LABELS[ord.platform]} · {ord.serviceName}
                                  </span>
                                </p>
                                <p className="text-slate-300">
                                  Quantité :{' '}
                                  <span className="font-mono text-white">
                                    {ord.quantity.toLocaleString('fr-FR')} {ord.unitLabel}
                                  </span>
                                </p>
                                <p className="truncate text-slate-400">
                                  Lien : {ord.targetLink}
                                </p>
                              </div>

                              <div className="space-y-1 sm:text-right">
                                <p className="font-mono text-sm font-bold text-white tabular-nums">
                                  {formatAmount(ord.totalUsd, ord.totalCdf, 'USD', hasPrice)} ·{' '}
                                  {formatAmount(ord.totalUsd, ord.totalCdf, 'CDF', hasPrice)}
                                </p>
                                {ord.promoCode && (
                                  <p className="text-emerald-300">
                                    Code promo {ord.promoCode} (-{ord.discountUsd.toFixed(2)} USD)
                                  </p>
                                )}
                                <p className="text-slate-400">
                                  Traitement :{' '}
                                  {ord.fulfillmentMode === 'provider_api'
                                    ? `Automatisé API (#${ord.providerOrderId})`
                                    : 'Supervisé équipe HOPE BOOST'}
                                </p>
                              </div>
                            </div>

                            {ord.adminNote && (
                              <p className="rounded-xl bg-[#060B1C] px-3.5 py-2 text-xs text-slate-200">
                                Note équipe : {ord.adminNote}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/10 pt-3">
                              {ord.status === 'en_attente_de_paiement' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenPayment(ord);
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-500 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  <span>Payer / Joindre capture</span>
                                </button>
                              )}
                              <a
                                href={`https://wa.me/${BRAND_INFO.whatsappDigits}?text=${encodeURIComponent(
                                  `Suivi commande ${ord.orderNumber} (${ord.serviceName}) — Statut actuel : ${ORDER_STATUS_META[ord.status].label}`
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>Support WhatsApp</span>
                              </a>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {portalTab === 'payments' && (
                <div className="space-y-4">
                  <h3 className="font-display text-base font-bold text-white">
                    Historique de vos transactions Orange Money
                  </h3>

                  {paymentRecords.length === 0 ? (
                    <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-10 text-center text-sm text-slate-400">
                      Aucun paiement ou justificatif soumis pour le moment.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {paymentRecords.map((ord) => (
                        <div
                          key={ord.id}
                          className="rounded-2xl border border-white/10 bg-[#0B122A] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-cyan-300">
                                {ord.orderNumber}
                              </span>
                              <span className="text-white font-semibold">
                                {ord.serviceName}
                              </span>
                            </div>
                            <p className="text-slate-300">
                              Référence transaction :{' '}
                              <span className="font-mono text-amber-200">
                                {ord.transactionRef || 'En attente'}
                              </span>
                              {ord.paymentSubmittedAt && (
                                <span className="text-slate-400">
                                  {' '}
                                  · Soumis le{' '}
                                  {new Date(ord.paymentSubmittedAt).toLocaleString('fr-FR')}
                                </span>
                              )}
                            </p>
                            {ord.paymentVerifiedBy && (
                              <p className="inline-flex items-center gap-1 text-emerald-300">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Vérifié par {ord.paymentVerifiedBy}</span>
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-4">
                            <div className="sm:text-right">
                              <p className="font-mono font-bold text-white tabular-nums">
                                {formatAmount(ord.totalUsd, ord.totalCdf, 'USD', true)}
                              </p>
                              <p className="font-mono text-cyan-300 tabular-nums">
                                {formatAmount(ord.totalUsd, ord.totalCdf, 'CDF', true)}
                              </p>
                            </div>

                            {ord.proofImageUrl && (
                              <a
                                href={ord.proofImageUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#060B1C] px-3 py-1.5 text-cyan-300 hover:border-cyan-400"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Capture</span>
                              </a>
                            )}

                            <span
                              className={`font-semibold ${ORDER_STATUS_META[ord.status].toneClass}`}
                            >
                              {ORDER_STATUS_META[ord.status].label}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {portalTab === 'profile' && (
                <form
                  onSubmit={handleSaveProfile}
                  className="mx-auto max-w-xl rounded-2xl border border-white/10 bg-[#0B122A] p-6 space-y-4"
                >
                  <h3 className="font-display text-lg font-bold text-white">
                    Informations de votre profil client
                  </h3>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Adresse email du compte (non modifiable)
                    </label>
                    <input
                      type="text"
                      disabled
                      value={user.email || ''}
                      className="w-full rounded-xl border border-white/10 bg-[#060B1C]/60 px-3.5 py-2.5 text-sm text-slate-400"
                    />
                  </div>

                  <div>
                    <label htmlFor="prof-name" className="block text-xs text-slate-300 mb-1">
                      Nom complet *
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      required
                      value={profName}
                      onChange={(e) => setProfName(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="prof-phone" className="block text-xs text-slate-300 mb-1">
                        Téléphone / WhatsApp
                      </label>
                      <input
                        id="prof-phone"
                        type="tel"
                        value={profPhone}
                        onChange={(e) => setProfPhone(e.target.value)}
                        placeholder="+243..."
                        className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="prof-city" className="block text-xs text-slate-300 mb-1">
                        Ville
                      </label>
                      <input
                        id="prof-city"
                        type="text"
                        value={profCity}
                        onChange={(e) => setProfCity(e.target.value)}
                        placeholder="Kinshasa..."
                        className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="prof-currency" className="block text-xs text-slate-300 mb-1">
                      Devise préférée
                    </label>
                    <select
                      id="prof-currency"
                      value={profCurrency}
                      onChange={(e) =>
                        setProfCurrency(e.target.value as CurrencyCode)
                      }
                      className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    >
                      <option value="USD">Dollar Américain (USD $)</option>
                      <option value="CDF">Franc Congolais (CDF FC)</option>
                    </select>
                  </div>

                  {profFeedback && (
                    <p className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-4 py-2.5 text-xs text-cyan-200">
                      {profFeedback}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={profSaving}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-5 py-3 text-sm font-bold text-white cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{profSaving ? 'Enregistrement...' : 'Enregistrer mon profil'}</span>
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
