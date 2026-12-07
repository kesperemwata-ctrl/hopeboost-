import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  ImagePlus,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  BRAND_INFO,
  ORDER_STATUS_META,
  PLATFORM_LABELS,
  formatAmount,
  formatPaymentNumber,
} from '../data/hopeBoostData';
import {
  attachOrangeMoneyApiToken,
  submitManualPaymentProof,
} from '../services/firestoreStore';
import { OrderRecord, StorePricingSettings } from '../types/hopeBoost';
import { HopeBoostLogo, SocialNetworkIcon } from './HopeBoostLogo';

interface PaymentPageProps {
  order: OrderRecord;
  user: User | null;
  settings: StorePricingSettings;
  onBack: () => void;
  onOrderUpdated?: () => void;
}

interface OrangeMoneyApiStatus {
  apiConfigured: boolean;
  operator: string;
  merchantNumber: string;
  accountHolder: string;
  mode: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Impossible de lire le fichier image.'));
      }
    };
    reader.onerror = () => reject(new Error('Erreur de lecture du fichier.'));
    reader.readAsDataURL(file);
  });
}

export const PaymentPage: React.FC<PaymentPageProps> = ({
  order,
  user,
  settings,
  onBack,
}) => {
  const [apiStatus, setApiStatus] = useState<OrangeMoneyApiStatus | null>(null);
  const [loadingApiStatus, setLoadingApiStatus] = useState(true);

  const [transactionRef, setTransactionRef] = useState(order.transactionRef || '');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [submittingProof, setSubmittingProof] = useState(false);
  const [proofSuccessMsg, setProofSuccessMsg] = useState('');
  const [proofErrorMsg, setProofErrorMsg] = useState('');

  const [apiActionBusy, setApiActionBusy] = useState(false);
  const [apiFeedback, setApiFeedback] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setTransactionRef(order.transactionRef || '');
  }, [order.transactionRef]);

  useEffect(() => {
    let active = true;
    setLoadingApiStatus(true);
    fetch('/api/payments/orange-money/status')
      .then((res) => res.json())
      .then((data: OrangeMoneyApiStatus) => {
        if (active) setApiStatus(data);
      })
      .catch(() => {
        if (active) {
          setApiStatus({
            apiConfigured: false,
            operator: 'ORANGE MONEY',
            merchantNumber: settings.orangeMoneyNumber,
            accountHolder: settings.accountHolder,
            mode: 'manual_verified',
          });
        }
      })
      .finally(() => {
        if (active) setLoadingApiStatus(false);
      });

    return () => {
      active = false;
    };
  }, [settings.orangeMoneyNumber, settings.accountHolder]);

  const handleCopy = (val: string, key: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1800);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setProofErrorMsg('');
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setProofErrorMsg('Format invalide. Veuillez choisir une image PNG, JPG ou WEBP.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setProofErrorMsg('La capture d’écran ne doit pas dépasser 4 Mo.');
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setSelectedFile(file);
      setPreviewDataUrl(dataUrl);
    } catch (err) {
      setProofErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors du chargement de la capture.'
      );
    }
  };

  const handleSubmitManualProof = async (e: React.FormEvent) => {
    e.preventDefault();
    setProofErrorMsg('');
    setProofSuccessMsg('');

    if (!user) {
      setProofErrorMsg('Veuillez rester connecté pour soumettre votre preuve de paiement.');
      return;
    }

    const cleanedRef = transactionRef.trim();
    if (cleanedRef.length < 4) {
      setProofErrorMsg('Veuillez saisir la référence exacte de votre transaction Orange Money.');
      return;
    }

    if (!selectedFile && !order.proofImageUrl) {
      setProofErrorMsg('Veuillez joindre la capture d’écran du transfert Orange Money.');
      return;
    }

    setSubmittingProof(true);
    try {
      let proofImageUrl = order.proofImageUrl || '';
      let proofFileName = order.proofFileName || '';

      if (selectedFile && previewDataUrl) {
        const idToken = await user.getIdToken();
        const uploadRes = await fetch('/api/uploads/payment-proof', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            fileName: selectedFile.name,
            mimeType: selectedFile.type,
            base64Data: previewDataUrl,
          }),
        });

        const uploadJson = (await uploadRes.json()) as {
          proofImageUrl?: string;
          fileName?: string;
          error?: string;
        };

        if (!uploadRes.ok || !uploadJson.proofImageUrl) {
          throw new Error(
            uploadJson.error || 'Échec du téléversement de la capture d’écran.'
          );
        }

        proofImageUrl = uploadJson.proofImageUrl;
        proofFileName = uploadJson.fileName || selectedFile.name;
      }

      await submitManualPaymentProof(order.id, {
        transactionRef: cleanedRef,
        proofImageUrl,
        proofFileName,
      });

      setSelectedFile(null);
      setPreviewDataUrl('');
      setProofSuccessMsg(
        'Preuve de paiement soumise avec succès. Votre commande reste en attente jusqu’à vérification de la transaction par l’administrateur.'
      );
    } catch (err) {
      setProofErrorMsg(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la soumission du paiement.'
      );
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleInitiateOrangeApi = async () => {
    if (!user) return;
    setApiActionBusy(true);
    setApiFeedback('');
    try {
      const idToken = await user.getIdToken();
      const amount = order.currency === 'CDF' ? order.totalCdf : order.totalUsd;
      const res = await fetch('/api/payments/orange-money/initiate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          orderNumber: order.orderNumber,
          amount,
          currency: order.currency,
        }),
      });
      const data = (await res.json()) as {
        payToken?: string;
        paymentUrl?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.paymentUrl || !data.payToken) {
        setApiFeedback(
          data.message || data.error || 'API Orange Money RDC non accessible.'
        );
        return;
      }
      await attachOrangeMoneyApiToken(order.id, data.payToken);
      window.open(data.paymentUrl, '_blank', 'noopener,noreferrer');
      setApiFeedback(
        'Passerelle Orange Money RDC ouverte. Une fois le paiement validé, cliquez sur « Vérifier la transaction ».'
      );
    } catch (err) {
      setApiFeedback(
        err instanceof Error ? err.message : 'Erreur de connexion à la passerelle.'
      );
    } finally {
      setApiActionBusy(false);
    }
  };

  const handleVerifyOrangeApi = async () => {
    if (!user) return;
    setApiActionBusy(true);
    setApiFeedback('');
    try {
      const idToken = await user.getIdToken();
      const amount = order.currency === 'CDF' ? order.totalCdf : order.totalUsd;
      const res = await fetch('/api/payments/orange-money/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          orderNumber: order.orderNumber,
          amount,
          payToken: order.payToken,
        }),
      });
      const data = (await res.json()) as {
        verified?: boolean;
        providerStatus?: string;
        txnid?: string;
        message?: string;
        error?: string;
      };
      if (data.verified) {
        setApiFeedback(
          `Transaction confirmée par Orange Money RDC (ID : ${data.txnid || 'vérifié'}). Votre commande va être actualisée.`
        );
      } else {
        setApiFeedback(
          data.message ||
            data.error ||
            `Statut actuel Orange Money : ${data.providerStatus || 'En attente'}.`
        );
      }
    } catch (err) {
      setApiFeedback(
        err instanceof Error ? err.message : 'Erreur lors de la vérification.'
      );
    } finally {
      setApiActionBusy(false);
    }
  };

  const hasConfiguredPrice = order.totalUsd > 0 || order.totalCdf > 0;
  const formattedUsd = formatAmount(order.totalUsd, order.totalCdf, 'USD', hasConfiguredPrice);
  const formattedCdf = formatAmount(order.totalUsd, order.totalCdf, 'CDF', hasConfiguredPrice);

  const whatsappMessage = [
    `Bonjour HOPE BOOST, voici ma commande pour validation :`,
    `Numéro de commande : ${order.orderNumber}`,
    `Service : ${PLATFORM_LABELS[order.platform]} — ${order.serviceName}`,
    `Quantité : ${order.quantity.toLocaleString('fr-FR')} ${order.unitLabel}`,
    `Lien cible : ${order.targetLink}`,
    `Montant : ${formattedUsd} / ${formattedCdf}`,
    `Référence de paiement Orange Money : ${
      transactionRef.trim() || order.transactionRef || 'À préciser'
    }`,
    order.proofFileName
      ? `(Capture d'écran jointe sur la plateforme : ${order.proofFileName} — je vous la transmets également ci-dessous)`
      : `(Je joins ma capture d'écran de transfert directement dans cette discussion)`,
  ].join('\n');

  const statusMeta = ORDER_STATUS_META[order.status];

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#040713]/95 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`Page de paiement commande ${order.orderNumber}`}
    >
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retour</span>
            </button>
            <HopeBoostLogo />
          </div>

          <div className="text-right">
            <span className="block text-[11px] text-slate-400">Référence de commande</span>
            <span className="font-mono text-base font-bold text-cyan-300">
              {order.orderNumber}
            </span>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Column: Exact Amount, Beneficiary & Order Summary */}
          <div className="lg:col-span-5 space-y-6">
            {/* Exact Amount Card */}
            <div className="rounded-2xl border border-cyan-400/30 bg-[#0B122A] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">
                  Montant exact à payer
                </span>
                <span className={`text-xs font-semibold ${statusMeta.toneClass}`}>
                  {statusMeta.label}
                </span>
              </div>

              <div className="space-y-1">
                <p className="font-mono text-3xl font-bold text-white tabular-nums">
                  {order.currency === 'CDF' ? formattedCdf : formattedUsd}
                </p>
                <p className="font-mono text-sm text-cyan-300 tabular-nums">
                  Équivalent : {order.currency === 'CDF' ? formattedUsd : formattedCdf}
                </p>
              </div>

              {/* Official Orange Money & FlexPaie Beneficiary Box */}
              <div className="rounded-xl border border-violet-400/30 bg-[#060B1C] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Orange Money</span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(formatPaymentNumber(settings.orangeMoneyNumber), 'om-num')
                    }
                    className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-cyan-300 hover:text-cyan-200 cursor-pointer"
                  >
                    <span>{formatPaymentNumber(settings.orangeMoneyNumber)}</span>
                    {copiedKey === 'om-num' ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <div className="border-t border-white/10 pt-2.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">FlexPaie</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(BRAND_INFO.flexPaieNumber, 'fp-num')}
                      className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-cyan-300 hover:text-cyan-200 cursor-pointer"
                    >
                      <span>{BRAND_INFO.flexPaieNumber}</span>
                      {copiedKey === 'fp-num' ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <p className="text-right text-slate-300">
                    au nom de{' '}
                    <span className="font-semibold text-white">
                      {BRAND_INFO.flexPaieHolder}
                    </span>
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                  <span className="text-slate-400">Référence commande</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(order.orderNumber, 'ord-ref')}
                    className="inline-flex items-center gap-1.5 font-mono font-semibold text-white cursor-pointer"
                  >
                    <span>{order.orderNumber}</span>
                    {copiedKey === 'ord-ref' ? (
                      <Check className="w-3.5 h-3.5 text-cyan-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Order Details Summary */}
            <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-6 space-y-3 text-xs">
              <h2 className="font-display text-base font-bold text-white">
                Récapitulatif de la commande
              </h2>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Réseau & Service</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <SocialNetworkIcon platform={order.platform} className="w-4 h-4 text-cyan-300" />
                  <span>
                    {PLATFORM_LABELS[order.platform]} · {order.serviceName}
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Quantité</span>
                <span className="font-mono text-white tabular-nums">
                  {order.quantity.toLocaleString('fr-FR')} {order.unitLabel}
                </span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-slate-400 shrink-0">Lien cible</span>
                <span className="break-all text-right text-cyan-300">{order.targetLink}</span>
              </div>
              <div className="flex items-center justify-between border-t border-white/10 pt-3">
                <span className="text-slate-400">Client</span>
                <span className="text-white">
                  {order.customerName} ({order.customerPhone})
                </span>
              </div>
            </div>

            {/* WhatsApp Direct Dispatch Box */}
            <div className="rounded-2xl border border-emerald-400/30 bg-[#0B122A] p-6 space-y-3">
              <h3 className="font-display text-sm font-bold text-white">
                Confirmation sur WhatsApp ({BRAND_INFO.whatsappDisplay})
              </h3>
              <p className="text-xs leading-relaxed text-slate-200">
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
                  whatsappMessage
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-3.5 text-xs font-bold tracking-wide text-white transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>J&apos;AI PAYÉ, J&apos;ENVOIE MA PREUVE SUR WHATSAPP</span>
              </a>
            </div>
          </div>

          {/* Right Column: Official API Block + Manual Payment Verification Form */}
          <div className="lg:col-span-7 space-y-6">
            {/* 1. Official Orange Money RDC API Gateway Block */}
            <div className="rounded-2xl border border-white/10 bg-[#0B122A] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-white">
                  1. Paiement en ligne — API Officielle Orange Money RDC
                </h2>
                <span className="text-xs font-medium text-slate-400">
                  {loadingApiStatus
                    ? 'Vérification...'
                    : apiStatus?.apiConfigured
                      ? 'Passerelle API active'
                      : 'Paiement manuel actif'}
                </span>
              </div>

              {apiStatus?.apiConfigured ? (
                <div className="space-y-4">
                  <p className="text-sm text-slate-300">
                    La passerelle officielle Orange Money RDC est connectée. Initiez le paiement sécurisé puis vérifiez la confirmation réelle de votre transaction.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={handleInitiateOrangeApi}
                      disabled={apiActionBusy || order.status !== 'en_attente_de_paiement'}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-5 py-3 text-xs font-bold text-white hover:brightness-110 cursor-pointer disabled:opacity-50"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Payer via Orange Money RDC</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleVerifyOrangeApi}
                      disabled={apiActionBusy}
                      className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                    >
                      <RefreshCw className={`w-4 h-4 ${apiActionBusy ? 'animate-spin' : ''}`} />
                      <span>Vérifier la transaction</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-4 flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed text-amber-100">
                    <p className="font-semibold text-amber-200">
                      Paiement manuel Orange Money & FlexPaie actif
                    </p>
                    <p className="mt-1">
                      L’API marchande directe n’est pas encore activée sur ce serveur. Effectuez le transfert vers Orange Money :{' '}
                      <span className="font-mono font-bold">
                        {formatPaymentNumber(settings.orangeMoneyNumber)}
                      </span>{' '}
                      ou FlexPaie :{' '}
                      <span className="font-mono font-bold">{BRAND_INFO.flexPaieNumber}</span> au nom de{' '}
                      <span className="font-semibold">{BRAND_INFO.flexPaieHolder}</span>, puis soumettez votre référence et capture d’écran ci-dessous.
                    </p>
                  </div>
                </div>
              )}

              {apiFeedback && (
                <p className="rounded-xl border border-cyan-400/25 bg-cyan-400/10 px-4 py-3 text-xs text-cyan-100">
                  {apiFeedback}
                </p>
              )}
            </div>

            {/* 2. Manual Payment Submission (Reference + Screenshot Upload) */}
            <form
              onSubmit={handleSubmitManualProof}
              className="rounded-2xl border border-white/10 bg-[#0B122A] p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    2. Paiement manuel Orange Money & Preuve de transfert
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Le paiement est confirmé uniquement après vérification de votre transaction par l’administrateur.
                  </p>
                </div>
                <ShieldCheck className="w-5 h-5 text-cyan-300" />
              </div>

              {order.status === 'paye' ||
              order.status === 'en_traitement' ||
              order.status === 'termine' ? (
                <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-5 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed text-emerald-100">
                    <p className="font-bold text-white">
                      Paiement vérifié ({ORDER_STATUS_META[order.status].label})
                    </p>
                    <p className="mt-1">
                      Référence : <span className="font-mono">{order.transactionRef || 'Validée'}</span>
                      {order.paymentVerifiedBy ? ` · Vérifié par ${order.paymentVerifiedBy}` : ''}
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {order.paymentSubmittedAt && (
                    <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/10 p-4 flex items-start gap-3">
                      <Clock className="w-5 h-5 text-cyan-300 shrink-0 mt-0.5" />
                      <div className="text-xs text-cyan-100 space-y-1">
                        <p className="font-semibold text-white">
                          Preuve transmise — En attente de vérification administrateur
                        </p>
                        <p>
                          Référence enregistrée :{' '}
                          <span className="font-mono font-semibold">{order.transactionRef}</span>
                        </p>
                        {order.proofImageUrl && (
                          <a
                            href={order.proofImageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-cyan-300 underline"
                          >
                            <span>Voir la capture enregistrée ({order.proofFileName})</span>
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="payment-tx-ref"
                      className="block text-xs font-medium text-slate-300 mb-2"
                    >
                      Référence de transaction Orange Money (SMS reçu) *
                    </label>
                    <input
                      id="payment-tx-ref"
                      type="text"
                      required
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      placeholder="Ex. MP261206.1422.A98123"
                      className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-4 py-3 font-mono text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="payment-proof-file"
                      className="block text-xs font-medium text-slate-300 mb-2"
                    >
                      Capture d’écran du transfert (PNG, JPG ou WEBP · max 4 Mo) *
                    </label>
                    <label
                      htmlFor="payment-proof-file"
                      className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/25 bg-[#060B1C] p-6 text-center transition-colors hover:border-cyan-400/60"
                    >
                      <ImagePlus className="w-7 h-7 text-cyan-300 mb-2" />
                      <span className="text-xs font-semibold text-white">
                        {selectedFile
                          ? selectedFile.name
                          : 'Cliquez pour sélectionner votre capture d’écran'}
                      </span>
                      <span className="mt-1 text-[11px] text-slate-400">
                        L’image est envoyée de façon sécurisée pour vérification par l’administrateur
                      </span>
                      <input
                        id="payment-proof-file"
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>

                    {(previewDataUrl || order.proofImageUrl) && (
                      <div className="mt-4 overflow-hidden rounded-xl border border-white/10 bg-[#060B1C] p-3">
                        <p className="text-[11px] text-slate-400 mb-2">
                          Aperçu de la capture jointe :
                        </p>
                        <img
                          src={previewDataUrl || order.proofImageUrl}
                          alt="Aperçu de la capture de paiement Orange Money"
                          className="max-h-56 w-auto rounded-lg object-contain mx-auto"
                        />
                      </div>
                    )}
                  </div>

                  {proofErrorMsg && (
                    <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                      {proofErrorMsg}
                    </p>
                  )}

                  {proofSuccessMsg && (
                    <p className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-4 py-3 text-xs text-cyan-100">
                      {proofSuccessMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submittingProof}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-5 py-3.5 text-sm font-bold text-white hover:brightness-110 transition-all cursor-pointer min-h-[48px] disabled:opacity-60"
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {submittingProof
                        ? 'Envoi sécurisé en cours...'
                        : 'SOUMETTRE MON PAIEMENT POUR VÉRIFICATION'}
                    </span>
                  </button>
                </>
              )}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
