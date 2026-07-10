"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import type { HotspotDef } from "@/components/tour/PanoCanvas";
import type { HotspotData, RoomData, TourData } from "@/types/tour";
import { sanitizeAriaHtml } from "@/lib/sanitize";

const API_BASE = process.env.INTERNAL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
const LISTING_360_ID = "77777777-0000-0000-0000-000000000001";

/* ─── HOTSPOT DETAIL TYPE ────────────────────────────── */
interface HotspotDetail {
  tag: string;
  title: string;
  body: string;
  ariaText: string;
}

const HOTSPOT_TYPE_LABELS: Record<string, string> = {
  PREMIUM: "Prestation premium",
  VIEW: "Vue remarquable",
  INFO: "Information",
  DEFECT: "Point de vigilance",
  MEASURE: "Mesure",
  FAVORITE: "Coup de cœur",
};

/* ─── DYNAMIC IMPORT (Three.js needs browser) ─────────── */
const PanoCanvas = dynamic(() => import("@/components/tour/PanoCanvas"), {
  ssr: false,
  loading: () => (
    <div style={{ position: "absolute", inset: 0, background: "#F7F5F1", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: "48px", height: "48px", borderRadius: "50%", background: "linear-gradient(135deg,#9B7A3D,#7A6030)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Georgia,serif", fontSize: "20px", color: "#F9F6F0" }}>IV</div>
    </div>
  ),
});

/* ─── ROOM DATA ──────────────────────────────────────── */
const ROOMS = [
  {
    id: "salon", label: "Salon", desc: "Grand Salon · 85 m²",
    hotspots: [
      { id: "vue-seine", lon: -40, lat: 8, label: "Vue Seine & Tour Eiffel", info: { tag: "Vue protégée", title: "Panorama Seine & Tour Eiffel", body: "Vue à 180° sur la Seine et la Tour Eiffel depuis les trois fenêtres. Protégée par le PLU 16e — aucune obstruction possible.", aria: 'Vue protégée réglementairement — <span class="hi">+12–18%</span> de valorisation. Moins de 140 biens en IDF offrent une protection légale équivalente.' } },
      { id: "salon-principal", lon: 30, lat: 5, label: "Salon de réception 85 m²", info: { tag: "Salon", title: "Salon de réception · 85 m²", body: "Double hauteur 3,8 m. Parquet chêne massif point de Hongrie. Cheminée d'architecte marbre noir.", aria: 'Salon <span class="hi">85 m²</span> double hauteur. Parquet + cheminée + moulures ≈ <span class="hi">280 000 € de finitions</span> au neuf.' } },
    ],
    navNext: 1,
  },
  {
    id: "cuisine", label: "Cuisine", desc: "Cuisine ouverte · 45 m²",
    hotspots: [
      { id: "cuisine-marbre", lon: -10, lat: 8, label: "Marbre Carrare · Gaggenau", info: { tag: "Cuisine équipée", title: "Marbre de Carrare · Gaggenau intégral", body: "Plan de travail 3,2 m en marbre de Carrare. Îlot central. Électroménager Gaggenau. Cave à vin 120 bouteilles.", aria: 'Cuisine Gaggenau + marbre Carrare ≈ <span class="hi">95 000 € inclus</span>. Cave à vin 120 bouteilles tempérée.' } },
    ],
    navNext: 2,
  },
  {
    id: "suite", label: "Suite", desc: "Suite principale · 65 m²",
    hotspots: [
      { id: "suite-dressing", lon: 50, lat: 5, label: "Dressing · Salle de bain", info: { tag: "Suite principale", title: "Dressing & Salle de bain — 40 m²", body: "Dressing 18 m² boiseries ivoire. Salle de bain 22 m² marbre Bianco Lasa. Baignoire îlot Kallista.", aria: 'Dressing + SDB = <span class="hi">40 m² dédiés</span>. Location courte durée : <span class="hi">850–1 200 €/nuit</span>.' } },
    ],
    navNext: 3,
  },
  {
    id: "terrasse", label: "Terrasse", desc: "Terrasse panoramique · 80 m²",
    hotspots: [
      { id: "terrasse-vue", lon: 0, lat: 12, label: "Vue Tour Eiffel · 900 m", info: { tag: "Vue classée", title: "Tour Eiffel · 900 m · Protégée", body: "Vue directe dégagée sur la Tour Eiffel à 900 m. Protégée par arrêté préfectoral — garantie réglementaire.", aria: 'Vue protégée par arrêté préfectoral. Valorisation estimée de la terrasse : <span class="hi">1,0–1,4 M€</span>.' } },
    ],
    navNext: 4,
  },
  {
    id: "lobby", label: "Hall", desc: "Hall d'entrée · 30 m²",
    hotspots: [
      { id: "hall-entree", lon: 0, lat: 5, label: "Double porte biométrique", info: { tag: "Hall d'entrée", title: "Hall · Double porte · 30 m²", body: "Double porte sécurisée biométrique. Plafond 3,8 m. Sconces laiton massif. 2 places parking incluses.", aria: "Double porte biométrique, plafonds 3,8 m, deux parkings sécurisés inclus dans le prix." } },
    ],
    navNext: 0,
  },
];

type RoomIdx = 0 | 1 | 2 | 3 | 4;

const ARIA_RULES: { re: RegExp; r: string }[] = [
  { re: /vue|seine|eiffel|trocad|panorama/i, r: 'Vue protégée réglementairement sur la Tour Eiffel à <span class="hi">900 m</span>. Valorisation : <span class="hi">+18%</span> vs comparables. Rareté absolue à Paris.' },
  { re: /rendement|locatif|loyer|invest|rdt|rapport/i, r: 'Rendement net <span class="hi">3,8%</span> en longue durée ou <span class="hi">5,2–6,4%</span> en courte durée premium (850–1 200 €/nuit). Taux d\'occupation &gt; 88% sur le 16e.' },
  { re: /prix|€|euro|valeur|m2|m²/i, r: 'Prix : <span class="hi">6,2 M€ FAI</span>, soit 22 100 €/m². Prime de vue : <span class="hi">+15%</span> estimée. Potentiel de valorisation 5 ans : +12–18%.' },
  { re: /suite|chambre|dressing|salle.?de.?bain/i, r: 'Suite principale <span class="hi">65 m²</span> — dressing 18 m² + SDB Bianco Lasa 22 m². Finitions ≈ 320 000 € au neuf.' },
  { re: /cuisine|gaggenau|marbre/i, r: 'Cuisine Gaggenau + marbre Carrare = <span class="hi">95 000 € inclus</span>. Cave à vin 120 bouteilles.' },
  { re: /terrasse|extérieur/i, r: 'Terrasse <span class="hi">80 m²</span> vue protégée Tour Eiffel. Valorisation estimée : <span class="hi">1,0–1,4 M€</span>.' },
  { re: /charges|copropri/i, r: 'Charges copropriété : <span class="hi">1 800 €/mois</span> — gardien, ascenseurs, entretien inclus.' },
];

const ARIA_API = `${API_BASE}/ai/chat`;

const FP_ROOMS = [
  { id: "salon",    label: "Salon",    area: "85m²",  x: 6,   y: 6,   w: 155, h: 155 },
  { id: "cuisine",  label: "Cuisine",  area: "45m²",  x: 161, y: 6,   w: 133, h: 100 },
  { id: "suite",    label: "Suite",    area: "65m²",  x: 161, y: 106, w: 133, h: 100 },
  { id: "terrasse", label: "Terrasse", area: "80m²",  x: 6,   y: 206, w: 288, h: 48  },
  { id: "lobby",    label: "Hall",     area: "30m²",  x: 6,   y: 161, w: 155, h: 45  },
] as const;

/* ─── MAIN COMPONENT ─────────────────────────────────── */
export default function VirtualTour() {
  const [curIdx, setCurIdx] = useState<RoomIdx>(0);
  const [pendingIdx, setPendingIdx] = useState(-1);
  const [autoOn, setAutoOn] = useState(false);
  const [fpOpen, setFpOpen] = useState(false);
  const [activeHs, setActiveHs] = useState<HotspotDetail | null>(null);
  const [tourData, setTourData] = useState<TourData | null>(null);
  const [msgs, setMsgs] = useState<{ from: "aria" | "user" | "error"; html: string }[]>([{
    from: "aria",
    html: 'Bienvenue dans le <span class="hi">Penthouse Trocadéro</span>. Je suis ARIA, votre guide IA. Chargement des panoramas en cours — 5 pièces d\'exception vous attendent.',
  }]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);
  const autoTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoStep = useRef(0);

  /* FETCH TOUR DATA FROM API */
  useEffect(() => {
    fetch(`${API_BASE}/tours/listing/${LISTING_360_ID}`)
      .then((r) => r.json())
      .then((data: TourData) => setTourData(data))
      .catch(() => null);
  }, []);

  /* DERIVED STATE */
  const apiRooms: RoomData[] | null = tourData?.rooms ?? null;
  const roomUrls = apiRooms
    ? apiRooms.map((r) => r.panoramaUrl ?? ROOMS[0].id)
    : undefined;

  function buildDetail(hs: HotspotData): HotspotDetail {
    return {
      tag: HOTSPOT_TYPE_LABELS[hs.type] ?? hs.type,
      title: hs.title,
      body: hs.content,
      ariaText: hs.content,
    };
  }

  /* ARIA CHAT (déclaré avant NAVIGATION car goTo/toggleAuto s'en servent) */
  const addAria = useCallback((html: string) => {
    setMsgs((p) => [...p, { from: "aria", html }]);
    setTimeout(() => chatRef.current?.scrollTo({ top: 99999, behavior: "smooth" }), 60);
  }, []);

  const addError = useCallback((text: string) => {
    setMsgs((p) => [...p, { from: "error", html: text }]);
    setTimeout(() => chatRef.current?.scrollTo({ top: 99999, behavior: "smooth" }), 60);
  }, []);

  /* NAVIGATION */
  const goTo = useCallback((idx: RoomIdx, withMsg = true) => {
    setPendingIdx(idx);
    if (withMsg) {
      const roomMsgs: Partial<Record<number, string>> = {
        1: 'Bienvenue dans la <span class="hi">cuisine ouverte</span>. Gaggenau intégral, marbre Carrare. Tout inclus.',
        2: 'La <span class="hi">suite principale 65 m²</span> — dressing et salle de bain en marbre. Pour les locataires HNWI : <span class="hi">6 500–8 500 €/mois</span>.',
        3: 'La <span class="hi">terrasse 80 m²</span> avec vue protégée sur la Tour Eiffel. L\'actif le plus rare de ce bien.',
        4: "Le <span class=\"hi\">hall d'entrée</span> — double porte biométrique, deux parkings sécurisés inclus.",
      };
      const m = roomMsgs[idx];
      if (m) setTimeout(() => addAria(m!), 650);
    }
  }, [addAria]);

  const onTransitionDone = useCallback(() => {
    if (pendingIdx >= 0) {
      setCurIdx(pendingIdx as RoomIdx);
      setPendingIdx(-1);
    }
  }, [pendingIdx]);

  /* BUILD HOTSPOTS FOR CANVAS */
  const canvasHotspots: HotspotDef[] = apiRooms
    ? apiRooms[curIdx].hotspots.map((hs) => {
        if (hs.linkedRoomId) {
          const targetIdx = apiRooms.findIndex((r) => r.id === hs.linkedRoomId);
          return {
            id: hs.id,
            lon: hs.position.lon,
            lat: hs.position.lat,
            label: hs.title,
            isNav: true,
            onClick: () => goTo(Math.max(0, targetIdx) as RoomIdx),
          };
        }
        return {
          id: hs.id,
          lon: hs.position.lon,
          lat: hs.position.lat,
          label: hs.title,
          isNav: false,
          onClick: () => setActiveHs(buildDetail(hs)),
        };
      })
    : [
        ...ROOMS[curIdx].hotspots.map((hs) => ({
          id: hs.id, lon: hs.lon, lat: hs.lat, label: hs.label, isNav: false,
          onClick: () => setActiveHs({ tag: hs.info.tag, title: hs.info.title, body: hs.info.body, ariaText: hs.info.aria }),
        })),
        {
          id: `nav-${ROOMS[curIdx].navNext}`,
          lon: 118, lat: -14,
          label: `→ ${ROOMS[ROOMS[curIdx].navNext].label}`,
          isNav: true,
          onClick: () => goTo(ROOMS[curIdx].navNext as RoomIdx),
        },
      ];

  /* AUTO-TOUR */
  const AUTO_SCRIPT: { idx: RoomIdx; msg: string }[] = [
    { idx: 0, msg: 'Le <span class="hi">Grand Salon 85 m²</span> double hauteur. Parquet point de Hongrie, cheminée marbre noir. Des finitions irremplaçables.' },
    { idx: 1, msg: 'La <span class="hi">cuisine Gaggenau</span> entièrement équipée. Marbre de Carrare, îlot central, cave à vin 120 bouteilles — tout inclus.' },
    { idx: 2, msg: 'La <span class="hi">suite principale 65 m²</span>. Dressing 18 m² + salle de bain Bianco Lasa. Positionnement locatif HNWI.' },
    { idx: 3, msg: 'La <span class="hi">terrasse panoramique 80 m²</span> — vue protégée sur la Tour Eiffel à 900 m. Garantie réglementaire.' },
    { idx: 4, msg: "Le <span class=\"hi\">hall d'entrée</span> — double porte biométrique, plafonds 3,8 m. Deux parkings sécurisés inclus." },
  ];

  const toggleAuto = () => {
    if (autoOn) {
      clearInterval(autoTimer.current!);
      setAutoOn(false);
      addAria("Tour automatique suspendu. Explorez à votre rythme.");
    } else {
      setAutoOn(true);
      autoStep.current = 0;
      addAria("Tour guidé automatique activé — chaque espace présenté avec ses données d'investissement.");
      const run = () => {
        const s = AUTO_SCRIPT[autoStep.current];
        goTo(s.idx, false);
        setTimeout(() => addAria(s.msg), 700);
        autoStep.current = (autoStep.current + 1) % AUTO_SCRIPT.length;
      };
      run();
      autoTimer.current = setInterval(run, 7500);
    }
  };

  useEffect(() => () => { if (autoTimer.current) clearInterval(autoTimer.current); }, []);

  /* ARIA CHAT */
  const sendMsg = async () => {
    const text = input.trim();
    if (!text) return;
    setInput("");
    setMsgs((p) => [...p, { from: "user", html: text }]);
    setTyping(true);

    const local = ARIA_RULES.find((r) => r.re.test(text));
    if (local) {
      await new Promise((r) => setTimeout(r, 600 + Math.random() * 500));
      setTyping(false);
      addAria(local.r);
      return;
    }

    try {
      const res = await fetch(ARIA_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          roomContext: curDesc,
          propertyId: tourData?.listing.id ?? LISTING_360_ID,
        }),
        signal: AbortSignal.timeout(125_000),
      });
      setTyping(false);
      if (!res.ok) {
        addError("ARIA est temporairement indisponible. Le modèle IA est en cours de chargement — réessayez dans quelques instants.");
        return;
      }
      const data = await res.json() as { response?: string; navigateTo?: string };
      addAria(data.response ?? "");
      if (data.navigateTo) {
        const idx = ROOMS.findIndex((r) => r.id === data.navigateTo);
        if (idx >= 0) setTimeout(() => goTo(idx as RoomIdx), 600);
      }
    } catch {
      setTyping(false);
      addError("Connexion impossible au service ARIA. Vérifiez que le serveur est démarré.");
    }
  };

  /* KEYBOARD */
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") goTo(((curIdx + 1) % 5) as RoomIdx);
      if (e.key === "ArrowLeft")  goTo(((curIdx + 4) % 5) as RoomIdx);
      if (e.key === "f" || e.key === "F") setFpOpen((v) => !v);
      if (e.key === "Escape") { setFpOpen(false); setActiveHs(null); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [curIdx, goTo]);

  const cur = ROOMS[curIdx];
  const curApiRoom = apiRooms?.[curIdx] ?? null;
  const curDesc = curApiRoom
    ? `${curApiRoom.name}${curApiRoom.surfaceM2 ? ` · ${curApiRoom.surfaceM2} m²` : ""}`
    : cur.desc;

  return (
    <>
      {/* ═══ 3D PANORAMA CANVAS ═══════════════════════ */}
      <div style={{ position: "fixed", top: 0, left: 0, bottom: 0, right: "var(--panel-w)", overflow: "hidden" }}>
        <PanoCanvas
          curIdx={curIdx}
          pendingIdx={pendingIdx}
          onTransitionDone={onTransitionDone}
          hotspots={canvasHotspots}
          autoRotate={autoOn}
          roomUrls={roomUrls}
        />
      </div>

      {/* ═══ TOP NAV ══════════════════════════════════ */}
      <div id="top-nav">
        <div className="nav-brand">
          <div className="nav-logo">IV</div>
          <div className="nav-sep" />
          <div>
            <div className="prop-name">{tourData?.listing.title ?? "Penthouse Trocadéro"}</div>
            <div className="prop-address">{tourData ? `${tourData.listing.city} ${tourData.listing.district ?? ""} · ${tourData.listing.surfaceM2} m²` : "Paris 16e · 280 m²"}</div>
          </div>
        </div>
        <div className="nav-actions">
          <button className="ico-btn ico-btn-gold" title="Plan du bien (F)" onClick={() => setFpOpen(true)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 3v6M15 9v12M9 9h12" /></svg>
          </button>
          <button className="ico-btn" title="Plein écran" onClick={() => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3" /></svg>
          </button>
          <button className="ico-btn" title="Partager">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" /></svg>
          </button>
        </div>
      </div>

      {/* ═══ MINI-MAP ══════════════════════════════════ */}
      <div id="mini-map">
        <div className="mm-label">Plan · 8e ét.</div>
        {(apiRooms ?? ROOMS.map((r) => ({ id: r.id, name: r.label }))).map((r, i) => (
          <div key={r.id} className={`mm-room${i === curIdx ? " active" : ""}`} onClick={() => goTo(i as RoomIdx)}>
            {"name" in r ? r.name : (r as typeof ROOMS[number]).label}
          </div>
        ))}
      </div>

      {/* ═══ ROOM BAR ═════════════════════════════════ */}
      <div id="room-bar">
        {(apiRooms ?? ROOMS.map((r) => ({ id: r.id, name: r.label }))).map((r, i) => (
          <div key={r.id} className={`room-pill${i === curIdx ? " active" : ""}`} onClick={() => goTo(i as RoomIdx)}>
            <div className="rp-dot" /><span>{"name" in r ? r.name : (r as typeof ROOMS[number]).label}</span>
          </div>
        ))}
      </div>

      {/* ═══ ANGLE ════════════════════════════════════ */}
      <div id="angle-ind">
        {["N","NE","E","SE","S","SO","O","NO"][(curIdx * 1) % 8]} · {curIdx * 72}°
      </div>

      {/* ═══ HOTSPOT DETAIL ═══════════════════════════ */}
      {activeHs && (
        <div id="hs-detail" className="show">
          <div className="hd-tag">{activeHs.tag}</div>
          <div className="hd-title">{activeHs.title}</div>
          <div className="hd-desc">{activeHs.body}</div>
          <div className="hd-actions">
            <button className="hd-btn hd-primary" onClick={() => { addAria(activeHs.ariaText); setActiveHs(null); }}>Demander à ARIA</button>
            <button className="hd-btn hd-secondary" onClick={() => setActiveHs(null)}>Fermer</button>
          </div>
        </div>
      )}

      {/* ═══ FLOOR PLAN MODAL ═════════════════════════ */}
      {fpOpen && (
        <div id="fp-modal" className="show" onClick={(e) => { if (e.target === e.currentTarget) setFpOpen(false); }}>
          <div className="fp-card">
            <div className="fp-head">
              <div>
                <div className="fp-head-title">Plan — Penthouse Trocadéro</div>
                <div className="fp-head-sub">8e étage · 280 m² habitables + 80 m² terrasse</div>
              </div>
              <button className="fp-close" onClick={() => setFpOpen(false)}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>
            <div className="fp-body">
              <div className="fp-plan-area">
                <svg viewBox="0 0 295 260" style={{ width: "100%" }}>
                  {FP_ROOMS.map((r) => {
                    const active = ROOMS[curIdx].id === r.id;
                    return (
                      <g key={r.id} onClick={() => { goTo(ROOMS.findIndex((rm) => rm.id === r.id) as RoomIdx); setFpOpen(false); }} style={{ cursor: "pointer" }}>
                        <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={active ? "oklch(50% 0.13 72 / 0.15)" : "oklch(90% 0.010 78 / 0.5)"} stroke={active ? "oklch(50% 0.13 72 / 0.6)" : "oklch(72% 0.012 75 / 0.5)"} strokeWidth="1" rx="2" />
                        <text x={r.x + r.w / 2} y={r.y + r.h / 2 - 5} textAnchor="middle" fill="oklch(35% 0.010 55)" fontSize="10" fontFamily="system-ui">{r.label}</text>
                        <text x={r.x + r.w / 2} y={r.y + r.h / 2 + 9} textAnchor="middle" fill="oklch(55% 0.010 65)" fontSize="8" fontFamily="ui-monospace">{r.area}</text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="fp-sidebar">
                <div className="fp-side-label">Pièces</div>
                {FP_ROOMS.map((r) => (
                  <div key={r.id} className={`fp-rm${ROOMS[curIdx].id === r.id ? " active" : ""}`} onClick={() => { goTo(ROOMS.findIndex((rm) => rm.id === r.id) as RoomIdx); setFpOpen(false); }}>
                    <div className="fp-rm-dot" />{r.label}<span className="fp-area-badge">{r.area}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══ AI PANEL ════════════════════════════════ */}
      <div id="ai-panel">
        <div className="panel-top">
          <div className="aria-orb">A</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="aria-name">ARIA</div>
            <div className="aria-status"><div className="s-dot" />Guide IA · En écoute</div>
          </div>
        </div>
        <div className="ctx-banner"><span>◉</span><span>{curDesc}</span></div>
        <div id="chat" ref={chatRef}>
          {msgs.map((m, i) => (
            <div key={i} className={`msg ${m.from === "error" ? "aria" : m.from}`}>
              {m.from === "aria" && <div className="msg-who">ARIA</div>}
              {m.from === "error" && <div className="msg-who">Erreur système</div>}
              <div className={`msg-bub${m.from === "error" ? " msg-bub-error" : ""}`} dangerouslySetInnerHTML={{ __html: sanitizeAriaHtml(m.html) }} />
            </div>
          ))}
          {typing && (
            <div className="msg aria">
              <div className="typing-bub"><div className="t-dot" /><div className="t-dot" /><div className="t-dot" /></div>
            </div>
          )}
          {msgs.length === 1 && (
            <div className="sugg-row">
              <button className="sugg" onClick={() => { setInput("Parlez-moi de la vue"); setTimeout(sendMsg, 0); }}>Parlez-moi de la vue</button>
              <button className="sugg" onClick={() => { setInput("Quel est le rendement locatif ?"); setTimeout(sendMsg, 0); }}>Quel est le rendement locatif ?</button>
              <button className="sugg" onClick={() => goTo(2)}>Montrez-moi la suite</button>
            </div>
          )}
        </div>
        <div className="input-area">
          <div className="input-row">
            <input id="chat-in" type="text" placeholder="Posez votre question à ARIA…" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendMsg()} />
            <button className="send-btn" onClick={sendMsg}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
            </button>
          </div>
          <div className="input-meta">
            <span className="input-hint">Entrée · ← → naviguer · F plan</span>
            <label className="auto-toggle" onClick={toggleAuto} style={{ cursor: "pointer" }}>
              <div className={`tog${autoOn ? " on" : ""}`}><div className="tog-th" /></div>
              Tour auto
            </label>
          </div>
        </div>
        <div className="stats-bar">
          <div className="stat">
            <div className="stat-v">{tourData ? `${(tourData.listing.price / 1_000_000).toFixed(1)}M€` : "6,2M€"}</div>
            <div className="stat-l">Prix FAI</div>
          </div>
          <div className="stat">
            <div className="stat-v">{tourData ? `${Math.round(tourData.listing.price / tourData.listing.surfaceM2).toLocaleString("fr-FR")}` : "22 100"}</div>
            <div className="stat-l">€/m²</div>
          </div>
          <div className="stat">
            <div className="stat-v">{tourData?.listing.aiScore ? `${tourData.listing.aiScore}/10` : "9,4/10"}</div>
            <div className="stat-l">Score IA</div>
          </div>
        </div>
      </div>
    </>
  );
}
