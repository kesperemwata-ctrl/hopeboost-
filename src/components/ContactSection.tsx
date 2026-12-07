import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Mail,
  MessageCircle,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { BRAND_INFO, FAQS } from '../data/hopeBoostData';

export const ContactSection: React.FC = () => {
  const [openFaqId, setOpenFaqId] = useState<string>(FAQS[0].id);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [network, setNetwork] = useState('Instagram');
  const [message, setMessage] = useState('');
  const [formFeedback, setFormFeedback] = useState<'idle' | 'error' | 'sent'>('idle');

  const handleCopy = (val: string, key: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedField(key);
    window.setTimeout(() => {
      setCopiedField((curr) => (curr === key ? null : curr));
    }, 1800);
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !contactInfo.trim() || !message.trim()) {
      setFormFeedback('error');
      return;
    }
    setFormFeedback('sent');
  };

  const whatsappDirectHref = `https://wa.me/${BRAND_INFO.whatsappDigits}?text=${encodeURIComponent(
    `Bonjour HOPE BOOST,\nNom : ${name || 'Client'}\nContact : ${contactInfo || 'Non précisé'}\nRéseau : ${network}\nMessage : ${message || 'Je souhaite des renseignements sur vos services de visibilité.'}`
  )}`;

  return (
    <section id="contact" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left: Official Coordinates & FAQ */}
        <div className="lg:col-span-6 space-y-8">
          <div>
            <p className="text-sm font-medium text-cyan-300">Assistance & Paiements Officiels</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl [text-wrap:balance]">
              Parlons de votre croissance digitale
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Notre équipe vous répond directement par WhatsApp, appel téléphonique ou email pour vous conseiller sur le meilleur pack en USD ou en CDF.
            </p>
          </div>

          {/* Direct Channels Card */}
          <div className="rounded-2xl border border-white/10 bg-[#0B122A]/95 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                <MessageCircle className="w-4 h-4 text-cyan-300" />
                WhatsApp & Appels directs
              </span>
              <a
                href={`https://wa.me/${BRAND_INFO.whatsappDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-sm font-semibold text-cyan-300 hover:text-cyan-200"
              >
                {BRAND_INFO.whatsappDisplay}
              </a>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                <Mail className="w-4 h-4 text-violet-300" />
                Email professionnel
              </span>
              <a
                href={`mailto:${BRAND_INFO.email}`}
                className="font-mono text-sm text-slate-200 hover:text-white"
              >
                {BRAND_INFO.email}
              </a>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                <Phone className="w-4 h-4 text-cyan-300" />
                Orange Money
              </span>
              <button
                type="button"
                onClick={() => handleCopy(BRAND_INFO.orangeMoneyNumber, 'om-contact')}
                className="inline-flex items-center gap-2 font-mono text-sm font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer"
              >
                <span>{BRAND_INFO.orangeMoneyNumber}</span>
                {copiedField === 'om-contact' ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="space-y-1.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-semibold text-white">
                  <ShieldCheck className="w-4 h-4 text-violet-300" />
                  FlexPaie
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(BRAND_INFO.flexPaieNumber, 'fp-contact')}
                  className="inline-flex items-center gap-2 font-mono text-sm font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer"
                >
                  <span>{BRAND_INFO.flexPaieNumber}</span>
                  {copiedField === 'fp-contact' ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
              <p className="text-right text-xs text-slate-300">
                au nom de{' '}
                <span className="font-semibold text-white">
                  {BRAND_INFO.flexPaieHolder}
                </span>
              </p>
            </div>
          </div>

          {/* FAQ Accordion */}
          <div className="space-y-3">
            <h3 className="font-display text-lg font-semibold text-white">
              Questions fréquentes
            </h3>
            {FAQS.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div
                  key={faq.id}
                  className="rounded-xl border border-white/10 bg-[#0B122A]/80 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? '' : faq.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-white hover:bg-white/[0.03] cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-cyan-300 shrink-0 transition-transform duration-150 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-white/10 px-5 py-4 text-sm leading-relaxed text-slate-300">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Validated Contact & Strategy Request Form */}
        <div className="lg:col-span-6">
          <form
            onSubmit={handleContactSubmit}
            className="rounded-2xl border border-white/10 bg-[#0B122A]/95 p-6 sm:p-8 space-y-5"
          >
            <div>
              <h3 className="font-display text-2xl font-bold text-white">
                Demander un accompagnement sur mesure
              </h3>
              <p className="mt-1.5 text-sm text-slate-300">
                Décrivez votre objectif : campagne de lancement, monétisation YouTube ou stratégie multi-réseaux.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="contact-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Nom complet *
                </label>
                <input
                  id="contact-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formFeedback === 'error') setFormFeedback('idle');
                  }}
                  placeholder="Votre nom"
                  className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="contact-phone" className="block text-xs font-medium text-slate-300 mb-1.5">
                  WhatsApp ou Email *
                </label>
                <input
                  id="contact-phone"
                  type="text"
                  value={contactInfo}
                  onChange={(e) => {
                    setContactInfo(e.target.value);
                    if (formFeedback === 'error') setFormFeedback('idle');
                  }}
                  placeholder="+243... ou email"
                  className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none min-h-[44px]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="contact-network" className="block text-xs font-medium text-slate-300 mb-1.5">
                Réseau principal ciblé
              </label>
              <select
                id="contact-network"
                value={network}
                onChange={(e) => setNetwork(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none min-h-[44px]"
              >
                <option value="Instagram">Instagram</option>
                <option value="TikTok">TikTok</option>
                <option value="Facebook">Facebook</option>
                <option value="YouTube">YouTube</option>
                <option value="Telegram">Telegram</option>
                <option value="Pack Multi-Réseaux">Pack Multi-Réseaux</option>
              </select>
            </div>

            <div>
              <label htmlFor="contact-message" className="block text-xs font-medium text-slate-300 mb-1.5">
                Votre besoin ou lien du compte *
              </label>
              <textarea
                id="contact-message"
                rows={4}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (formFeedback === 'error') setFormFeedback('idle');
                }}
                placeholder="Ex. Je souhaite augmenter la visibilité de ma page Instagram commerciale avec un budget de 25 USD..."
                className="w-full rounded-xl border border-white/15 bg-[#060B1C] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            {formFeedback === 'error' && (
              <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
                Merci de remplir votre nom, votre contact et votre message avant d’envoyer.
              </p>
            )}

            {formFeedback === 'sent' && (
              <div className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 p-4 space-y-3">
                <p className="text-xs font-medium text-white">
                  Votre message est prêt. Transférez-le en un clic vers notre canal prioritaire :
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <a
                    href={whatsappDirectHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Ouvrir sur WhatsApp</span>
                  </a>
                  <a
                    href={`mailto:${BRAND_INFO.email}?subject=${encodeURIComponent(
                      `Demande HOPE BOOST — ${network}`
                    )}&body=${encodeURIComponent(
                      `Nom : ${name}\nContact : ${contactInfo}\nRéseau : ${network}\n\n${message}`
                    )}`}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Envoyer par Email</span>
                  </a>
                </div>
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-5 py-3.5 text-sm font-semibold text-white hover:brightness-110 transition-all cursor-pointer min-h-[46px]"
            >
              Préparer ma demande directe
            </button>
          </form>
        </div>
      </div>
    </section>
  );
};
