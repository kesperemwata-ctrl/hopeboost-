import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { PLATFORMS, formatAmount } from '../data/hopeBoostData';
import {
  CurrencyCode,
  ServicePackage,
  SocialPlatformId,
  StorePricingSettings,
} from '../types/hopeBoost';
import { SocialNetworkIcon } from './HopeBoostLogo';
import { ResilientImage } from './ResilientImage';

interface PlatformsShowcaseProps {
  currency: CurrencyCode;
  services: ServicePackage[];
  settings: StorePricingSettings;
  onSelectPlatform: (platform: SocialPlatformId) => void;
}

export const PlatformsShowcase: React.FC<PlatformsShowcaseProps> = ({
  currency,
  services,
  settings,
  onSelectPlatform,
}) => {
  const getStartingPriceLabel = (platformId: SocialPlatformId): string => {
    const platformServices = services.filter(
      (s) => s.active && s.platform === platformId && (s.pricePer1000Usd > 0 || s.pricePer1000Cdf > 0)
    );
    if (platformServices.length === 0) {
      return 'Tarif configurable';
    }
    const minUsd = Math.min(
      ...platformServices.map((s) =>
        s.pricePer1000Usd > 0
          ? s.pricePer1000Usd
          : s.pricePer1000Cdf / Math.max(settings.usdToCdfRate, 1)
      )
    );
    const minCdf = Math.min(
      ...platformServices.map((s) =>
        s.pricePer1000Cdf > 0
          ? s.pricePer1000Cdf
          : s.pricePer1000Usd * settings.usdToCdfRate
      )
    );
    return `Dès ${formatAmount(minUsd, minCdf, currency, true)} / 1K`;
  };

  return (
    <section id="reseaux" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-white/10 pb-8">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-cyan-300">Écosystème Multi-Réseaux</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl [text-wrap:balance]">
            Cinq plateformes stratégiques pour dominer votre marché
          </h2>
        </div>
        <p className="max-w-md text-sm leading-relaxed text-slate-300">
          Chaque réseau obéit à des signaux algorithmiques précis. Sélectionnez une plateforme pour filtrer nos services dédiés.
        </p>
      </div>

      {/* Asymmetric bento: top 2 wide featured platforms + bottom 3 platforms */}
      <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-6">
        {PLATFORMS.map((platform, index) => {
          const isFeaturedRow = index < 2;
          return (
            <article
              key={platform.id}
              className={`group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0B122A]/90 transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-400/35 ${
                isFeaturedRow ? 'lg:col-span-3' : 'lg:col-span-2'
              }`}
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#080E22]">
                <ResilientImage
                  src={platform.image}
                  alt={platform.imageAlt}
                  fallbackTitle={platform.name}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B122A] via-[#0B122A]/35 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-white">
                    <span
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#050816]/80 backdrop-blur-md"
                      style={{ color: platform.accentHex }}
                    >
                      <SocialNetworkIcon platform={platform.id} className="w-5 h-5" />
                    </span>
                    <h3 className="font-display text-xl font-bold tracking-tight">
                      {platform.name}
                    </h3>
                  </div>
                  <span className="font-mono text-xs font-medium text-cyan-200 tabular-nums">
                    {getStartingPriceLabel(platform.id)}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between p-6">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>{platform.tagline}</span>
                    <span aria-hidden="true">·</span>
                    <span>Démarrage {platform.typicalStart}</span>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-slate-300">
                    {platform.summary}
                  </p>

                  <ul className="mt-4 space-y-1.5 border-t border-white/10 pt-4 text-xs text-slate-300">
                    {platform.deliverables.map((item) => (
                      <li key={item} className="flex items-center justify-between">
                        <span>{item}</span>
                        <span className="text-cyan-300/80">Disponible</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 pt-2">
                  <button
                    type="button"
                    onClick={() => onSelectPlatform(platform.id)}
                    className="inline-flex w-full items-center justify-between rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:border-cyan-400/50 hover:bg-cyan-400/10 cursor-pointer min-h-[42px]"
                  >
                    <span>Voir les services {platform.name}</span>
                    <ArrowUpRight className="w-4 h-4 text-cyan-300" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
