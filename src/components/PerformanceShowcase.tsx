import React, { useMemo, useState } from 'react';
import {
  GENERATED_ASSETS,
  PERFORMANCE_CASE_STUDIES,
} from '../data/hopeBoostData';
import { ResilientImage } from './ResilientImage';

const PROCESS_STEPS = [
  {
    step: '01. Sélection du service',
    detail:
      'Choisissez votre réseau social, le volume souhaité et visualisez le tarif exact en USD ou en CDF.',
  },
  {
    step: '02. Lien public uniquement',
    detail:
      'Renseignez le lien de votre page, vidéo ou canal. Aucun identifiant ni mot de passe n’est demandé.',
  },
  {
    step: '03. Paiement Orange Money & FlexPaie',
    detail:
      'Réglez sur le 089 271 62 98 (Orange Money ou FlexPaie au nom de Nlandu Hope Mvuezolo) ou finalisez avec un conseiller.',
  },
  {
    step: '04. Déploiement & suivi',
    detail:
      'Votre campagne démarre sous quelques minutes avec confirmation directe via WhatsApp (+243 990 951 608).',
  },
];

export const PerformanceShowcase: React.FC = () => {
  const [currentAudience, setCurrentAudience] = useState<number>(2500);
  const [boostIntensity, setBoostIntensity] = useState<number>(5000);

  const projection = useMemo(() => {
    const finalAudience = currentAudience + boostIntensity;
    const projectedMonthlyReach = Math.round(finalAudience * 3.4);
    const organicLiftPercent = Math.round(
      Math.min(280, (boostIntensity / Math.max(currentAudience, 500)) * 72 + 24)
    );
    return {
      finalAudience,
      projectedMonthlyReach,
      organicLiftPercent,
    };
  }, [currentAudience, boostIntensity]);

  // Compute SVG polyline points smoothly for the 6-week projection curve
  const chartPoints = useMemo(() => {
    const base = currentAudience;
    const target = projection.finalAudience;
    const steps = [0, 0.22, 0.48, 0.74, 0.9, 1];
    const maxVal = Math.max(target * 1.1, 1000);
    return steps
      .map((ratio, idx) => {
        const val = base + (target - base) * ratio;
        const x = 24 + idx * 62;
        const y = 136 - (val / maxVal) * 108;
        return `${x},${Math.max(18, Math.round(y))}`;
      })
      .join(' ');
  }, [currentAudience, projection.finalAudience]);

  return (
    <section id="performances" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
        {/* Left: Visual Statistics & Analytics photography */}
        <div className="lg:col-span-5 flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#0B122A]">
          <div className="relative aspect-[4/3] w-full overflow-hidden">
            <ResilientImage
              src={GENERATED_ASSETS.analyticsGrowth}
              alt="Écran de performance numérique affichant des courbes de croissance sur les réseaux sociaux"
              fallbackTitle="Statistiques HOPE BOOST"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B122A] via-transparent to-transparent" />
          </div>

          <div className="p-6 sm:p-8">
            <p className="text-sm font-medium text-cyan-300">Statistiques & Méthodologie</p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
              Une croissance mesurable, progressive et sécurisée
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Nos campagnes combinent signaux d’engagement et rythme naturel afin de renforcer votre crédibilité sans exposer vos comptes.
            </p>
          </div>
        </div>

        {/* Right: Interactive Growth Simulator */}
        <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0B122A]/95 p-6 sm:p-8">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
              <h3 className="font-display text-xl font-semibold text-white">
                Simulateur de portée sur 30 jours
              </h3>
              <span className="text-xs text-slate-400">
                Estimation basée sur nos campagnes moyennes
              </span>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
                  <label htmlFor="sim-audience">Audience actuelle</label>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {currentAudience.toLocaleString('fr-FR')}
                  </span>
                </div>
                <input
                  id="sim-audience"
                  type="range"
                  min={500}
                  max={50000}
                  step={500}
                  value={currentAudience}
                  onChange={(e) => setCurrentAudience(Number(e.target.value))}
                  className="w-full accent-violet-400 cursor-pointer h-2 bg-white/10 rounded-lg"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
                  <label htmlFor="sim-boost">Volume de campagne HOPE BOOST</label>
                  <span className="font-mono font-semibold text-cyan-300 tabular-nums">
                    +{boostIntensity.toLocaleString('fr-FR')}
                  </span>
                </div>
                <input
                  id="sim-boost"
                  type="range"
                  min={1000}
                  max={50000}
                  step={1000}
                  value={boostIntensity}
                  onChange={(e) => setBoostIntensity(Number(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer h-2 bg-white/10 rounded-lg"
                />
              </div>
            </div>

            {/* Clean Trajectory SVG */}
            <div className="mt-6 rounded-xl border border-white/10 bg-[#060B1C] p-4">
              <svg
                viewBox="0 0 360 150"
                className="w-full h-36 overflow-visible"
                role="img"
                aria-label="Courbe prévisionnelle de croissance de l'audience"
              >
                <defs>
                  <linearGradient id="hb-chart-stroke" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#8B5CF6" />
                    <stop offset="100%" stopColor="#22D3EE" />
                  </linearGradient>
                </defs>
                <line x1="20" y1="30" x2="340" y2="30" stroke="rgba(148,163,184,0.12)" strokeDasharray="4 4" />
                <line x1="20" y1="80" x2="340" y2="80" stroke="rgba(148,163,184,0.12)" strokeDasharray="4 4" />
                <line x1="20" y1="136" x2="340" y2="136" stroke="rgba(148,163,184,0.2)" />
                <polyline
                  fill="none"
                  stroke="url(#hb-chart-stroke)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={chartPoints}
                />
                {chartPoints.split(' ').map((pt, i) => {
                  const [cx, cy] = pt.split(',');
                  return (
                    <circle
                      key={i}
                      cx={cx}
                      cy={cy}
                      r="4"
                      fill="#060B1C"
                      stroke="#22D3EE"
                      strokeWidth="2"
                    />
                  );
                })}
              </svg>
              <div className="mt-1 flex justify-between px-2 font-mono text-[11px] text-slate-400">
                <span>J1</span>
                <span>J7</span>
                <span>J14</span>
                <span>J21</span>
                <span>J26</span>
                <span>J30</span>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3 border-t border-white/10 pt-6">
            <div>
              <span className="text-xs text-slate-400">Audience projetée</span>
              <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                {projection.finalAudience.toLocaleString('fr-FR')}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-400">Portée mensuelle estimée</span>
              <p className="mt-1 font-mono text-2xl font-bold text-cyan-300 tabular-nums">
                {projection.projectedMonthlyReach.toLocaleString('fr-FR')}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-400">Gain de visibilité</span>
              <p className="mt-1 font-mono text-2xl font-bold text-violet-300 tabular-nums">
                +{projection.organicLiftPercent}%
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Claim-to-Proof Adjacent Case Studies */}
      <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
        {PERFORMANCE_CASE_STUDIES.map((study) => (
          <article
            key={study.client}
            className="rounded-2xl border border-white/10 bg-[#0B122A]/80 p-6"
          >
            <div className="text-xs text-cyan-300 font-medium">
              {study.network} · {study.client}
            </div>
            <h3 className="mt-2 font-display text-xl font-bold text-white tabular-nums">
              {study.metric}
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
              {study.outcome}
            </p>
          </article>
        ))}
      </div>

      {/* 4 Editorial Process Steps */}
      <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 border-t border-white/10 pt-10">
        {PROCESS_STEPS.map((item) => (
          <div key={item.step} className="space-y-2">
            <h3 className="font-display text-base font-semibold text-white">
              {item.step}
            </h3>
            <p className="text-sm leading-relaxed text-slate-300">{item.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
};
