import React from 'react';
import { getThemeDefinition, type ThemeKey } from '../../lib/themes';

interface ThemeAmbientCanvasProps {
  themeKey: ThemeKey;
}

const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${(i * 6.1 + 4) % 94}%`,
  top: `${(i * 11.3 + 6) % 88}%`,
  delay: `${(i * 0.7) % 7}s`,
  duration: `${6.5 + (i % 5) * 2}s`,
  size: 10 + (i % 4) * 5,
}));

export const ThemeAmbientCanvas: React.FC<ThemeAmbientCanvasProps> = ({ themeKey }) => {
  const theme = getThemeDefinition(themeKey);
  if (theme.effect === 'none' || theme.effectTier === 'normal') return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-0 select-none"
    >
      {/* 1. VOID: Spinning Black Hole Singularity + Orbiting Dark Matter */}
      {theme.key === 'void' && (
        <>
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
            <div
              style={{ animation: 'cbSlowSpin 22s linear infinite' }}
              className="h-[340px] w-[340px] sm:h-[460px] sm:w-[460px] rounded-full bg-[conic-gradient(from_0deg,rgba(129,140,248,0.04),rgba(192,132,252,0.55),rgba(255,255,255,0.65),rgba(99,102,241,0.45),rgba(129,140,248,0.04))] blur-md opacity-80"
            />
            <div
              style={{ animation: 'cbSlowSpin 14s linear infinite reverse' }}
              className="absolute h-[230px] w-[230px] sm:h-[310px] sm:w-[310px] rounded-full border-2 border-indigo-400/40 shadow-[0_0_60px_rgba(129,140,248,0.45)]"
            />
            <div className="absolute h-[140px] w-[140px] sm:h-[190px] sm:w-[190px] rounded-full bg-black shadow-[0_0_45px_rgba(192,132,252,0.65),inset_0_0_24px_rgba(0,0,0,1)] ring-2 ring-violet-300/50" />
          </div>
          {PARTICLES.map((p) => (
            <span
              key={p.id}
              style={{
                left: p.left,
                top: p.top,
                width: 2 + (p.id % 3),
                height: 2 + (p.id % 3),
                animation: `starTwinkle ${2.8 + (p.id % 4)}s ease-in-out ${p.delay} infinite`,
              }}
              className="absolute rounded-full bg-indigo-200 shadow-[0_0_8px_rgba(165,180,252,0.9)]"
            />
          ))}
        </>
      )}

      {/* 2. MINECRAFT: Pixel Clouds + Cave & Mobs (Creeper & Enderman) + Glowing XP Orbs */}
      {theme.key === 'minecraft' && (
        <>
          {/* Drifting Pixel Clouds */}
          <div style={{ animation: 'auroraDrift 24s ease-in-out infinite' }} className="absolute top-12 left-[8%] w-28 h-8 bg-white/70 shadow-[12px_8px_0_rgba(255,255,255,0.55)]" />
          <div style={{ animation: 'auroraDrift 28s ease-in-out 4s infinite reverse' }} className="absolute top-24 right-[10%] w-36 h-9 bg-white/65 shadow-[-14px_8px_0_rgba(255,255,255,0.5)]" />

          {/* Glowing Floating Minecraft XP Orbs */}
          {PARTICLES.slice(0, 14).map((p) => (
            <span
              key={p.id}
              style={{
                left: p.left,
                top: p.top,
                width: 8 + (p.id % 3) * 4,
                height: 8 + (p.id % 3) * 4,
                animation: `fireflyFloat ${p.duration} ease-in-out ${p.delay} infinite`,
              }}
              className="absolute bg-lime-400 border border-yellow-200 shadow-[0_0_14px_rgba(163,230,53,0.9)]"
            />
          ))}

          {/* Pixel Cave & Voxel Mobs Horizon SVG */}
          <svg
            viewBox="0 0 1200 260"
            preserveAspectRatio="xMidYMax slice"
            className="absolute bottom-0 inset-x-0 w-full h-44 sm:h-56 opacity-40"
          >
            {/* Stone Cave Arch & Terrain Blocks */}
            <path d="M0,180 H120 V150 H240 V190 H380 V160 H520 V200 H680 V155 H840 V185 H1020 V140 H1200 V260 H0 Z" fill="#1e293b" />
            <path d="M0,210 H160 V195 H320 V220 H560 V190 H780 V215 H980 V185 H1200 V260 H0 Z" fill="#0f172a" />
            {/* Grass Block Top Edge */}
            <rect x="0" y="176" width="120" height="12" fill="#22c55e" />
            <rect x="120" y="146" width="120" height="12" fill="#22c55e" />
            <rect x="380" y="156" width="140" height="12" fill="#22c55e" />
            <rect x="680" y="151" width="160" height="12" fill="#22c55e" />
            <rect x="1020" y="136" width="180" height="12" fill="#22c55e" />
            {/* Glowing Diamond & Emerald Ores in Cave */}
            <rect x="90" y="218" width="14" height="14" fill="#38bdf8" />
            <rect x="112" y="226" width="10" height="10" fill="#38bdf8" />
            <rect x="740" y="222" width="14" height="14" fill="#34d399" />
            <rect x="910" y="210" width="12" height="12" fill="#38bdf8" />
            {/* Pixel Creeper Mob (Left) */}
            <g transform="translate(150, 92)">
              <rect x="0" y="0" width="44" height="44" fill="#22c55e" />
              <rect x="8" y="10" width="9" height="9" fill="#052e16" />
              <rect x="27" y="10" width="9" height="9" fill="#052e16" />
              <rect x="17" y="19" width="10" height="12" fill="#052e16" />
              <rect x="12" y="25" width="6" height="11" fill="#052e16" />
              <rect x="26" y="25" width="6" height="11" fill="#052e16" />
              <rect x="6" y="44" width="32" height="48" fill="#16a34a" />
            </g>
            {/* Pixel Enderman Mob (Right) */}
            <g transform="translate(1055, 62)">
              <rect x="4" y="0" width="36" height="36" fill="#0f172a" />
              <rect x="8" y="14" width="10" height="5" fill="#e879f9" />
              <rect x="26" y="14" width="10" height="5" fill="#e879f9" />
              <rect x="10" y="36" width="24" height="52" fill="#1e1b4b" />
              <rect x="2" y="38" width="7" height="62" fill="#0f172a" />
              <rect x="35" y="38" width="7" height="62" fill="#0f172a" />
            </g>
          </svg>
        </>
      )}

      {/* 3. CHERRY BLOSSOM: Sakura Branch Silhouette + 18 Tumbling Pink Petals */}
      {theme.key === 'cherry-blossom' && (
        <>
          <svg viewBox="0 0 400 220" className="absolute -top-2 -right-4 w-72 sm:w-96 opacity-45">
            <path d="M400,20 Q300,55 210,85 Q140,108 60,120" stroke="#9d174d" strokeWidth="5" fill="none" strokeLinecap="round" />
            <path d="M270,64 Q230,30 185,22" stroke="#9d174d" strokeWidth="3" fill="none" strokeLinecap="round" />
            {[[210, 85], [140, 102], [270, 64], [320, 44], [185, 22], [95, 114], [240, 96]].map(([cx, cy], idx) => (
              <g key={idx} transform={`translate(${cx},${cy})`}>
                <circle r="14" fill="#f9a8d4" opacity="0.85" />
                <circle cx="8" cy="-6" r="10" fill="#fbcfe8" />
                <circle cx="-7" cy="6" r="9" fill="#f472b6" opacity="0.7" />
              </g>
            ))}
          </svg>
          {PARTICLES.map((p) => (
            <span
              key={p.id}
              style={{
                left: p.left,
                width: p.size + 2,
                height: (p.size + 2) * 0.72,
                animation: `petalFall ${p.duration} linear ${p.delay} infinite`,
              }}
              className="absolute -top-8 rounded-tl-full rounded-br-full bg-gradient-to-br from-pink-200 via-rose-300 to-pink-400 shadow-sm opacity-0 will-change-transform"
            />
          ))}
        </>
      )}

      {/* 4. IRON MAN: Rotating Stark Arc Reactor HUD + Pulsing Cyan Core */}
      {theme.key === 'iron-man' && (
        <div className="absolute inset-0 flex items-center justify-center opacity-45">
          <svg viewBox="0 0 320 320" className="w-[320px] h-[320px] sm:w-[440px] sm:h-[440px]">
            <g style={{ transformOrigin: '160px 160px', animation: 'cbSlowSpin 20s linear infinite' }}>
              <circle cx="160" cy="160" r="136" fill="none" stroke="#f59e0b" strokeWidth="2" strokeDasharray="18 10" />
              <circle cx="160" cy="160" r="110" fill="none" stroke="#38bdf8" strokeWidth="4" strokeDasharray="24 14" />
            </g>
            <g style={{ transformOrigin: '160px 160px', animation: 'cbSlowSpin 12s linear infinite reverse' }}>
              <circle cx="160" cy="160" r="82" fill="none" stroke="#7dd3fc" strokeWidth="6" strokeDasharray="12 12" />
            </g>
            <polygon points="160,118 198,186 122,186" fill="rgba(56,189,248,0.35)" stroke="#bae6fd" strokeWidth="3" />
            <circle cx="160" cy="160" r="24" fill="#38bdf8" opacity="0.6" />
          </svg>
        </div>
      )}

      {/* 5. DR DOOM: Spinning Arcane Emerald Runic Circle + Rising Mystic Sparks */}
      {theme.key === 'dr-doom' && (
        <>
          <div className="absolute inset-0 flex items-center justify-center opacity-35">
            <svg viewBox="0 0 340 340" className="w-[340px] h-[340px] sm:w-[460px] sm:h-[460px]">
              <g style={{ transformOrigin: '170px 170px', animation: 'cbSlowSpin 26s linear infinite' }}>
                <circle cx="170" cy="170" r="145" fill="none" stroke="#10b981" strokeWidth="2.5" strokeDasharray="10 8" />
                <polygon points="170,35 288,238 52,238" fill="none" stroke="#34d399" strokeWidth="2" />
                <polygon points="170,305 288,102 52,102" fill="none" stroke="#34d399" strokeWidth="2" />
              </g>
              <circle cx="170" cy="170" r="70" fill="rgba(16,185,129,0.12)" stroke="#6ee7b7" strokeWidth="2" />
            </svg>
          </div>
          {PARTICLES.map((p) => (
            <span
              key={p.id}
              style={{
                left: p.left,
                top: p.top,
                width: 6 + (p.id % 3) * 3,
                height: 6 + (p.id % 3) * 3,
                animation: `fireflyFloat ${p.duration} ease-in-out ${p.delay} infinite`,
              }}
              className="absolute rounded-full bg-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.95)]"
            />
          ))}
        </>
      )}

      {/* 6. GALAXY: Swirling Nebula + Twinkling Starfield + Shooting Stars */}
      {theme.key === 'galaxy' && (
        <>
          <div style={{ animation: 'auroraDrift 16s ease-in-out infinite' }} className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-purple-600/30 blur-3xl" />
          <div style={{ animation: 'auroraDrift 20s ease-in-out 2s infinite reverse' }} className="absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-sky-500/25 blur-3xl" />
          {PARTICLES.map((p) => (
            <span
              key={p.id}
              style={{
                left: p.left,
                top: p.top,
                width: 3 + (p.id % 3),
                height: 3 + (p.id % 3),
                animation: `starTwinkle ${2.5 + (p.id % 4)}s ease-in-out ${p.delay} infinite`,
              }}
              className="absolute rounded-full bg-white shadow-[0_0_10px_rgba(196,181,253,0.95)]"
            />
          ))}
          <span style={{ animation: 'cbShootStar 5.5s linear 1s infinite' }} className="absolute top-12 left-10 h-[2px] w-24 bg-gradient-to-r from-transparent via-sky-200 to-white opacity-0 rotate-[24deg]" />
          <span style={{ animation: 'cbShootStar 7s linear 3.5s infinite' }} className="absolute top-32 left-1/3 h-[2px] w-20 bg-gradient-to-r from-transparent via-fuchsia-300 to-white opacity-0 rotate-[24deg]" />
        </>
      )}

      {/* 7. JUNGLE: Swaying Tropical Leaves + Glowing Golden Fireflies */}
      {theme.key === 'jungle' && (
        <>
          <svg viewBox="0 0 260 220" style={{ animation: 'cbSway 7s ease-in-out infinite' }} className="absolute -top-4 -left-4 w-56 sm:w-72 opacity-40">
            <path d="M0,0 Q120,25 220,130 Q100,120 0,0 Z" fill="#15803d" />
            <path d="M0,40 Q95,90 165,205 Q60,165 0,40 Z" fill="#166534" />
          </svg>
          <svg viewBox="0 0 260 220" style={{ animation: 'cbSway 8s ease-in-out 1.5s infinite reverse' }} className="absolute -bottom-4 -right-4 w-56 sm:w-72 opacity-40 rotate-180">
            <path d="M0,0 Q120,25 220,130 Q100,120 0,0 Z" fill="#15803d" />
            <path d="M0,40 Q95,90 165,205 Q60,165 0,40 Z" fill="#166534" />
          </svg>
          {PARTICLES.map((p) => (
            <span
              key={p.id}
              style={{
                left: p.left,
                top: p.top,
                width: 6 + (p.id % 3) * 2,
                height: 6 + (p.id % 3) * 2,
                animation: `fireflyFloat ${p.duration} ease-in-out ${p.delay} infinite`,
              }}
              className="absolute rounded-full bg-yellow-300 shadow-[0_0_14px_rgba(253,224,71,0.95)]"
            />
          ))}
        </>
      )}

      {/* 8. NEON: Cyberpunk Synthwave Perspective Grid + Glowing Horizon Sun */}
      {theme.key === 'neon' && (
        <>
          <div className="absolute bottom-28 left-1/2 -translate-x-1/2 h-48 w-48 rounded-full bg-gradient-to-b from-fuchsia-500/45 via-pink-500/35 to-cyan-400/20 blur-md" />
          <div
            style={{
              backgroundImage:
                'linear-gradient(rgba(34,211,238,0.32) 1px, transparent 1px), linear-gradient(90deg, rgba(236,72,153,0.32) 1px, transparent 1px)',
              backgroundSize: '36px 36px',
              transform: 'perspective(360px) rotateX(62deg)',
              transformOrigin: 'bottom center',
            }}
            className="absolute bottom-0 inset-x-0 h-56 opacity-60"
          />
          <div style={{ animation: 'auroraDrift 12s ease-in-out infinite' }} className="absolute -top-24 left-1/4 h-80 w-80 rounded-full bg-cyan-500/25 blur-3xl" />
        </>
      )}

      {/* 9. GOLDEN: Shimmering Champagne Gold Dust + Luxury Light Rays */}
      {theme.key === 'golden' && (
        <>
          <div style={{ animation: 'auroraDrift 16s ease-in-out infinite' }} className="absolute -top-20 -right-20 h-96 w-96 rounded-full bg-amber-400/25 blur-3xl" />
          {PARTICLES.map((p) => (
            <span
              key={p.id}
              style={{
                left: p.left,
                width: 5 + (p.id % 4) * 2,
                height: 5 + (p.id % 4) * 2,
                animation: `bubbleRise ${p.duration} ease-in ${p.delay} infinite`,
              }}
              className="absolute bottom-0 rounded-full bg-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.9)] opacity-0"
            />
          ))}
        </>
      )}

      {/* 10. GLASSMORPHIC: Floating 3D Liquid Refraction Glass Spheres */}
      {theme.key === 'glassmorphic' && (
        <>
          {PARTICLES.slice(0, 12).map((p) => (
            <span
              key={p.id}
              style={{
                left: p.left,
                width: p.size * 2.4,
                height: p.size * 2.4,
                animation: `bubbleRise ${p.duration} ease-in-out ${p.delay} infinite`,
              }}
              className="absolute bottom-0 rounded-full border border-white/75 bg-gradient-to-br from-white/55 via-sky-200/35 to-violet-200/35 shadow-[inset_0_2px_8px_rgba(255,255,255,0.9)] opacity-0"
            />
          ))}
        </>
      )}

      {/* 11. CRYSTAL MINIMAL: Soft Luminous VisionOS Pastel Orbs */}
      {theme.key === 'crystal-glass' && (
        <>
          <div style={{ animation: 'auroraDrift 15s ease-in-out infinite' }} className="absolute -top-28 -left-20 h-96 w-96 rounded-full bg-sky-400/20 blur-3xl" />
          <div style={{ animation: 'auroraDrift 18s ease-in-out 2s infinite reverse' }} className="absolute -bottom-28 -right-20 h-96 w-96 rounded-full bg-indigo-400/20 blur-3xl" />
        </>
      )}
    </div>
  );
};
