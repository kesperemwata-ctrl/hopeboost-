import React from 'react';
import { MessageCircle } from 'lucide-react';
import { BRAND_INFO } from '../data/hopeBoostData';

interface FloatingWhatsAppButtonProps {
  activeOrderNumber?: string;
}

export const FloatingWhatsAppButton: React.FC<FloatingWhatsAppButtonProps> = ({
  activeOrderNumber,
}) => {
  const defaultMsg = activeOrderNumber
    ? `Bonjour HOPE BOOST, je souhaite un accompagnement concernant ma commande ${activeOrderNumber}.`
    : 'Bonjour HOPE BOOST, je souhaite obtenir des informations ou passer une commande de visibilité.';

  return (
    <a
      href={`https://wa.me/${BRAND_INFO.whatsappDigits}?text=${encodeURIComponent(
        defaultMsg
      )}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Contacter HOPE BOOST sur WhatsApp (${BRAND_INFO.whatsappDisplay})`}
      className="fixed bottom-4 right-4 z-30 inline-flex items-center gap-2.5 rounded-full border border-emerald-400/40 bg-[#08152B]/95 px-4 py-3 text-xs font-bold text-white shadow-lg shadow-black/50 backdrop-blur-md transition-transform duration-150 hover:scale-[1.03] hover:border-emerald-300 whitespace-nowrap min-h-[44px]"
    >
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white">
        <MessageCircle className="w-3.5 h-3.5" />
      </span>
      <span className="hidden sm:inline">WhatsApp · {BRAND_INFO.whatsappDisplay}</span>
      <span className="sm:hidden">WhatsApp</span>
    </a>
  );
};
