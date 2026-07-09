"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sanitizeAriaHtml } from "@/lib/sanitize";

/* ─── DATA ───────────────────────────────────────────── */
const ROOMS = [
  {
    id: "salon",
    label: "Salon",
    desc: "Grand Salon · 85 m²",
    bg: "r-salon",
    hotspots: [
      {
        id: "vue-seine",
        x: 22,
        y: 54,
        label: "Vue Seine & Tour Eiffel",
        tag: "Vue protégée",
        title: "Panorama Seine & Tour Eiffel",
        desc: "Vue à 180° sur la Seine et la Tour Eiffel depuis les trois fenêtres. Orientée plein sud-ouest, protégée par le PLU 16e.",
        ariaMsg:
          'Vue protégée réglementairement — <span class="hi">+12–18%</span> de valorisation vs comparables sans vue. Moins de 140 biens en Île-de-France offrent une protection légale équivalente.',
      },
      {
        id: "salon-principal",
        x: 58,
        y: 48,
        label: "Salon de réception",
        tag: "Salon",
        title: "Salon de réception · 85 m²",
        desc: "Double hauteur 3,8 m. Parquet chêne massif point de Hongrie. Cheminée architecte marbre noir.",
        ariaMsg:
          'Un salon <span class="hi">85 m²</span> double hauteur — exceptionnel dans le 16e. Parquet + cheminée + moulures = environ <span class="hi">280 000 € de finitions</span> au neuf.',
      },
    ],
    navNext: "cuisine",
  },
  {
    id: "cuisine",
    label: "Cuisine",
    desc: "Cuisine ouverte · 45 m²",
    bg: "r-cuisine",
    hotspots: [
      {
        id: "cuisine-marbre",
        x: 38,
        y: 46,
        label: "Marbre de Carrare",
        tag: "Cuisine équipée",
        title: "Marbre Carrare · Gaggenau",
        desc: "Plan de travail 3,2 m en marbre de Carrare. Îlot central. Électroménager Gaggenau intégral. Cave à vin 120 bouteilles.",
        ariaMsg:
          'Cuisine Gaggenau + marbre Carrare ≈ <span class="hi">95 000 €</span> de prestations incluses dans le prix. Cave à vin 120 bouteilles tempérée.',
      },
    ],
    navNext: "suite",
  },
  {
    id: "suite",
    label: "Suite",
    desc: "Suite principale · 65 m²",
    bg: "r-suite",
    hotspots: [
      {
        id: "suite-dressing",
        x: 62,
        y: 44,
        label: "Dressing · Salle de bain",
        tag: "Suite principale",
        title: "Dressing & Salle de bain — 40 m²",
        desc: "Dressing 18 m² boiseries ivoire. Salle de bain 22 m² marbre Bianco Lasa. Baignoire îlot Kallista.",
        ariaMsg:
          'Dressing + salle de bain = <span class="hi">40 m² dédiés</span>. Marbre Bianco Lasa + Kallista = segment ultra-premium. Location courte durée : <span class="hi">850–1 200 €/nuit</span>.',
      },
    ],
    navNext: "terrasse",
  },
  {
    id: "terrasse",
    label: "Terrasse",
    desc: "Terrasse panoramique · 80 m²",
    bg: "r-terrasse",
    hotspots: [
      {
        id: "terrasse-vue",
        x: 50,
        y: 32,
        label: "Vue Tour Eiffel · 900 m",
        tag: "Vue classée",
        title: "Tour Eiffel · 900 m · Protégée",
        desc: "Axe visuel dégagé sur la Tour Eiffel à 900 m. Protégée par arrêté préfectoral — aucune construction ne peut l'obstruer.",
        ariaMsg:
          'Protection légale de la vue — garantie réglementaire que peu de biens peuvent offrir. Valorisation de la terrasse estimée à <span class="hi">1,0–1,4 M€</span>.',
      },
    ],
    navNext: "lobby",
  },
  {
    id: "lobby",
    label: "Hall",
    desc: "Hall d'entrée · 30 m²",
    bg: "r-lobby",
    hotspots: [
      {
        id: "hall-entree",
        x: 50,
        y: 48,
        label: "Double porte biométrique",
        tag: "Hall d'entrée",
        title: "Hall d'entrée · Double porte",
        desc: "Double porte sécurisée biométrique. Plafond 3,8 m. Sconces laiton massif. Console marbre Calacatta. 2 parkings inclus.",
        ariaMsg:
          "Le hall donne immédiatement le ton. Double porte biométrique, plafonds 3,8 m. Deux places de parking sécurisé incluses.",
      },
    ],
    navNext: "salon",
  },
] as const;

type RoomId = (typeof ROOMS)[number]["id"];

const ARIA_RULES: { re: RegExp; r: string }[] = [
  {
    re: /vue|seine|eiffel|trocad|panorama/i,
    r: 'Vue protégée réglementairement sur la Tour Eiffel à <span class="hi">900 m</span>. Les experts estiment cette orientation à <span class="hi">+18%</span> vs comparables. Une rareté absolue à Paris.',
  },
  {
    re: /rendement|locatif|loyer|invest|rdt|rapport/i,
    r: 'Rendement net <span class="hi">3,8%</span> en longue durée (6 200 €/mois) ou <span class="hi">5,2–6,4%</span> en courte durée premium (850–1 200 €/nuit). Taux d\'occupation &gt; 88% sur le 16e.',
  },
  {
    re: /prix|€|euro|valeur|m2|m²/i,
    r: 'Prix : <span class="hi">6,2 M€ FAI</span>, soit 22 100 €/m². Prime de vue et de rareté : <span class="hi">+15%</span> estimée. Potentiel de valorisation 5 ans : +12–18%.',
  },
  {
    re: /suite|chambre|dressing|salle.?de.?bain/i,
    r: 'Suite principale <span class="hi">65 m²</span> — dressing 18 m² + salle de bain Bianco Lasa 22 m². Finitions ≈ 320 000 € au neuf.',
  },
  {
    re: /cuisine|gaggenau|équip/i,
    r: 'Cuisine Gaggenau + marbre Carrare = <span class="hi">95 000 €</span> inclus. Cave à vin 120 bouteilles.',
  },
  {
    re: /terrasse|extérieur/i,
    r: 'Terrasse <span class="hi">80 m²</span> avec vue protégée sur la Tour Eiffel. Valorisation estimée de la terrasse : <span class="hi">1,0–1,4 M€</span>.',
  },
  {
    re: /charges|copropri/i,
    r: 'Charges copropriété : <span class="hi">1 800 €/mois</span>, incluant gardien, ascenseurs, entretien.',
  },
];

const ARIA_API = "http://localhost:3001/ai/chat";

/* ─── COMPONENT ─────────────────────────────────────── */
export default function MobileTour() {
  const [curIdx, setCurIdx] = useState(0);
  const [panX, setPanX] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [fpOpen, setFpOpen] = useState(false);
  const [toast, setToast] = useState<(typeof ROOMS)[number]["hotspots"][number] | null>(null);
  const [msgs, setMsgs] = useState<{ from: "aria" | "user"; html: string }[]>([
    {
      from: "aria",
      html: 'Bienvenue dans le <span class="hi">Penthouse Trocadéro</span>. Je suis ARIA, votre guide IA. Commençons par le Grand Salon ?',
    },
  ]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const drag = useRef({ active: false, startX: 0, panX: 0 });

  const getW = () => wrapRef.current?.offsetWidth ?? window.innerWidth;

  // Déclaré avant goTo (qui s'en sert dans un useCallback).
  const addAria = useCallback((html: string) => {
    setMsgs((prev) => [...prev, { from: "aria", html }]);
  }, []);

  const goTo = useCallback(
    (name: RoomId, withMsg = true) => {
      const idx = ROOMS.findIndex((r) => r.id === name);
      if (idx < 0) return;
      const target = -(getW() * idx);
      setPanX(target);
      setCurIdx(idx);

      if (withMsg) {
        const roomMsgs: Partial<Record<RoomId, string>> = {
          cuisine:
            'Bienvenue dans la <span class="hi">cuisine ouverte</span>. Gaggenau intégral, marbre Carrare, cave à vin. Tout inclus dans le prix.',
          suite:
            'La <span class="hi">suite principale 65 m²</span> — dressing + salle de bain marbre. Pour les locataires HNWI : <span class="hi">6 500–8 500 €/mois</span>.',
          terrasse:
            'La <span class="hi">terrasse 80 m²</span> avec vue protégée sur la Tour Eiffel. Valorisation estimée : <span class="hi">1,0–1,4 M€</span>.',
          lobby:
            "Le <span class=\"hi\">hall d'entrée</span> avec double porte biométrique. Deux parkings inclus.",
        };
        const msg = roomMsgs[name];
        if (msg) {
          setTimeout(() => addAria(msg!), 300);
          if (chatOpen)
            setTimeout(
              () => chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" }),
              400,
            );
        }
      }
    },
    [chatOpen, addAria],
  );

  /* drag */
  const onTouchStart = (e: React.TouchEvent) => {
    drag.current = { active: true, startX: e.touches[0].clientX - panX, panX };
    if (trackRef.current) trackRef.current.style.transition = "none";
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!drag.current.active) return;
    const maxPan = -(getW() * (ROOMS.length - 1));
    const x = Math.max(maxPan, Math.min(0, e.touches[0].clientX - drag.current.startX));
    setPanX(x);
  };
  const onTouchEnd = () => {
    if (!drag.current.active) return;
    drag.current.active = false;
    if (trackRef.current) trackRef.current.style.transition = "";
    const idx = Math.round(-panX / getW());
    const clamped = Math.max(0, Math.min(ROOMS.length - 1, idx));
    goTo(ROOMS[clamped].id);
  };

  const sendMsg = async () => {
    const text = input.trim();
    if (!text) return;
    setInput("");
    setMsgs((prev) => [...prev, { from: "user", html: text }]);
    setTyping(true);

    const local = ARIA_RULES.find((r) => r.re.test(text));
    if (local) {
      await delay(700 + Math.random() * 500);
      setTyping(false);
      addAria(local.r);
      return;
    }

    try {
      const res = await fetch(ARIA_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, roomContext: ROOMS[curIdx].desc }),
        signal: AbortSignal.timeout(10_000),
      });
      const data = await res.json();
      setTyping(false);
      addAria(data.response ?? "Je suis désolée, une erreur s'est produite.");
      if (data.navigateTo) setTimeout(() => goTo(data.navigateTo as RoomId), 600);
    } catch {
      setTyping(false);
      addAria(
        `J'ai noté votre question sur <span class="hi">"${text}"</span>. Je peux vous fournir les données financières détaillées ou organiser une contre-visite.`,
      );
    }
  };

  useEffect(() => {
    if (chatRef.current)
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [msgs, typing]);

  const cur = ROOMS[curIdx];

  return (
    <>
      <style>{CSS}</style>

      {/* PANORAMA */}
      <div
        id="pano"
        ref={wrapRef}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <div
          id="track"
          ref={trackRef}
          style={{ transform: `translateX(${panX}px)` }}
        >
          {ROOMS.map((room) => (
            <div key={room.id} className={`room ${room.bg}`}>
              <RoomSvg id={room.id} />
              {room.hotspots.map((hs) => (
                <div
                  key={hs.id}
                  className="hs"
                  style={{ left: `${hs.x}%`, top: `${hs.y}%` }}
                  onClick={() => setToast(hs)}
                >
                  <div className="hs-ring">
                    <div className="hs-core" />
                  </div>
                  <div className="hs-lbl">{hs.label}</div>
                </div>
              ))}
              {room.navNext && (
                <div
                  className="hs hs-nav"
                  style={{ left: "84%", top: "56%" }}
                  onClick={() => goTo(room.navNext as RoomId)}
                >
                  <div className="hs-ring">
                    <div className="hs-core" />
                  </div>
                  <div className="hs-lbl">→ {ROOMS.find((r) => r.id === room.navNext)?.label}</div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* TOP BAR */}
      <div id="top-bar">
        <div className="tb-back" onClick={() => window.history.back()}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6" /></svg>
        </div>
        <div className="tb-prop">
          <div className="tb-name">Penthouse Trocadéro</div>
          <div className="tb-addr">Paris 16e · 280 m²</div>
        </div>
        <button className="tb-plan" onClick={() => setFpOpen(true)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 3v6M15 9v12M9 9h12" /></svg>
        </button>
      </div>

      {/* ROOM SCROLL */}
      <div id="room-scroll">
        {ROOMS.map((room, i) => (
          <div
            key={room.id}
            className={`rpill${i === curIdx ? " active" : ""}`}
            onClick={() => goTo(room.id)}
          >
            <div className="rpill-dot" />
            {room.label}
          </div>
        ))}
      </div>

      {/* BOTTOM BAR */}
      <div id="bot-bar">
        <div className="stat-m">
          <div className="stat-m-v">6,2M€</div>
          <div className="stat-m-l">Prix FAI</div>
        </div>
        <div className="sep-v" />
        <div className="stat-m">
          <div className="stat-m-v">22 100</div>
          <div className="stat-m-l">€/m²</div>
        </div>
        <div className="sep-v" />
        <div className="stat-m">
          <div className="stat-m-v">3,8%</div>
          <div className="stat-m-l">Rdt net</div>
        </div>
        <div className="sep-v" />
        <button className="chat-fab" onClick={() => setChatOpen(true)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
          </svg>
          <div className="fab-badge">A</div>
        </button>
      </div>

      {/* HOTSPOT TOAST */}
      {toast && (
        <div id="hs-toast" className="show">
          <div className="ht-tag">{toast.tag}</div>
          <div className="ht-title">{toast.title}</div>
          <div className="ht-desc">{toast.desc}</div>
          <div className="ht-actions">
            <button
              className="ht-btn ht-primary"
              onClick={() => { addAria(toast.ariaMsg); setChatOpen(true); setToast(null); }}
            >
              Demander à ARIA
            </button>
            <button className="ht-btn ht-secondary" onClick={() => setToast(null)}>
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* CHAT SHEET */}
      <div id="sheet-overlay" className={chatOpen ? "show" : ""} onClick={() => setChatOpen(false)} />
      <div id="chat-sheet" className={chatOpen ? "show" : ""}>
        <div className="sheet-handle" onClick={() => setChatOpen(false)}>
          <div className="handle-bar" />
        </div>
        <div className="sheet-head">
          <div className="aria-orb-sm">A</div>
          <div className="aria-info-sm">
            <div className="aria-name-sm">ARIA</div>
            <div className="aria-status-sm"><div className="s-dot-sm" />Guide IA · En écoute</div>
          </div>
        </div>
        <div className="ctx-room-sm">
          <span>◉</span>
          <span>{cur.desc}</span>
        </div>
        <div id="msgs" ref={chatRef}>
          {msgs.map((m, i) => (
            <div key={i} className={`msg ${m.from}`}>
              {m.from === "aria" && <div className="msg-who">ARIA</div>}
              <div className="msg-bub" dangerouslySetInnerHTML={{ __html: sanitizeAriaHtml(m.html) }} />
            </div>
          ))}
          {typing && (
            <div className="msg aria">
              <div className="typing-b">
                <div className="td" /><div className="td" /><div className="td" />
              </div>
            </div>
          )}
        </div>
        <div className="sheet-input">
          <div className="inp-row">
            <input
              id="msg-in"
              type="text"
              placeholder="Posez votre question…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMsg()}
            />
            <button className="send-m" onClick={sendMsg}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
            </button>
          </div>
        </div>
      </div>

      {/* FLOOR PLAN SHEET */}
      <div id="sheet-overlay" className={fpOpen ? "show" : ""} style={{ zIndex: 210 }} onClick={() => setFpOpen(false)} />
      <div id="fp-sheet" className={fpOpen ? "show" : ""}>
        <div className="fps-handle" onClick={() => setFpOpen(false)}>
          <div className="fps-hbar" />
        </div>
        <div className="fps-head">
          <div className="fps-title">Plan du bien</div>
          <div className="fps-sub">8e étage · 280 m² habitables + 80 m² terrasse</div>
        </div>
        <div className="fps-body">
          <svg className="fps-svg" viewBox="0 0 300 260">
            {[
              { room: "salon", x: 6, y: 6, w: 155, h: 155, label: "Salon", area: "85m²" },
              { room: "cuisine", x: 161, y: 6, w: 133, h: 100, label: "Cuisine", area: "45m²" },
              { room: "suite", x: 161, y: 106, w: 133, h: 100, label: "Suite", area: "65m²" },
              { room: "terrasse", x: 6, y: 206, w: 288, h: 48, label: "Terrasse · 80m²", area: "" },
              { room: "lobby", x: 6, y: 161, w: 155, h: 45, label: "Hall", area: "30m²" },
            ].map((r) => (
              <g key={r.room} onClick={() => { goTo(r.room as RoomId); setFpOpen(false); }} style={{ cursor: "pointer" }}>
                <rect
                  x={r.x} y={r.y} width={r.w} height={r.h}
                  fill={curIdx === ROOMS.findIndex((rm) => rm.id === r.room) ? "oklch(50% 0.13 72 / 0.15)" : "oklch(90% 0.010 78 / 0.5)"}
                  stroke={curIdx === ROOMS.findIndex((rm) => rm.id === r.room) ? "oklch(50% 0.13 72 / 0.6)" : "oklch(72% 0.012 75 / 0.5)"}
                  strokeWidth="1" rx="2"
                />
                <text x={r.x + r.w / 2} y={r.y + r.h / 2} textAnchor="middle" fill="oklch(35% 0.010 55)" fontSize="10" fontFamily="system-ui">{r.label}</text>
                {r.area && <text x={r.x + r.w / 2} y={r.y + r.h / 2 + 13} textAnchor="middle" fill="oklch(55% 0.010 65)" fontSize="8" fontFamily="ui-monospace">{r.area}</text>}
              </g>
            ))}
          </svg>
          <div className="fps-rooms">
            {ROOMS.map((room, i) => (
              <div
                key={room.id}
                className={`fps-rm${i === curIdx ? " active" : ""}`}
                onClick={() => { goTo(room.id); setFpOpen(false); }}
              >
                <div className="fps-rm-name">{room.label}</div>
                <div className="fps-rm-area">{["85m²","45m²","65m²","80m²","30m²"][i]}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

function delay(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

/* ─── SVG ROOMS ─────────────────────────────────────── */
function RoomSvg({ id }: { id: RoomId }) {
  if (id === "terrasse") return (
    <svg className="arch" viewBox="0 0 900 620" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="oklch(76% 0.068 228)" stopOpacity=".65" /><stop offset="100%" stopColor="oklch(88% 0.038 220)" stopOpacity=".45" /></linearGradient></defs>
      <rect x="0" y="0" width="900" height="280" fill="url(#sky)" />
      <path d="M598,238 L618,238 L612,48 L614,110 L612,190 L608,238Z" fill="oklch(58% 0.030 218 / 0.55)" />
      <rect x="604" y="238" width="18" height="4" fill="oklch(58% 0.030 218 / 0.55)" />
      <rect x="0" y="335" width="900" height="8" rx="2" fill="oklch(72% 0.018 78 / 0.65)" />
      <path d="M0,285 L50,265 L70,265 L100,275 L120,250 L145,260 L175,270 L192,232 L210,270 L255,255 L280,270 L325,245 L345,270 L400,250 L428,238 L450,270 L515,255 L560,265 L620,242 L660,260 L720,272 L780,248 L820,268 L900,268 L900,285Z" fill="oklch(62% 0.038 220 / 0.38)" />
      <g fill="oklch(74% 0.016 78 / 0.45)">{[0,90,180,270,360,450,540,630,720,810,896].map((x) => <rect key={x} x={x} y="282" width="4" height="53" rx="2" />)}</g>
      <rect x="270" y="352" width="220" height="80" rx="6" fill="oklch(72% 0.018 75 / 0.65)" />
    </svg>
  );
  return null;
}

/* ─── CSS ────────────────────────────────────────────── */
const CSS = `
:root {
  --bg: oklch(97% 0.007 80); --surface: oklch(100% 0 0);
  --surface-2: oklch(96% 0.007 80); --fg: oklch(15% 0.015 55);
  --fg-2: oklch(35% 0.012 55); --muted: oklch(55% 0.010 65);
  --border: oklch(88% 0.012 75); --accent: oklch(50% 0.13 72);
  --accent-dim: oklch(50% 0.13 72 / 0.09); --success: oklch(40% 0.18 145);
  --sheet-h: 72vh; --bar-h: 80px;
}
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
html, body { height: 100%; overflow: hidden; background: var(--bg); color: var(--fg);
  font-family: -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
  -webkit-font-smoothing: antialiased; user-select: none; -webkit-user-select: none; }
button { background: none; border: none; cursor: pointer; font-family: inherit; }

#pano { position: fixed; inset: 0; bottom: var(--bar-h); overflow: hidden; }
#track { position: absolute; height: 100%; width: 500%; display: flex; will-change: transform; transition: transform 0.5s cubic-bezier(0.22,1,0.36,1); }
.room { width: 20%; height: 100%; position: relative; flex-shrink: 0; overflow: hidden; }
.r-salon { background: radial-gradient(ellipse 100% 60% at 35% 0%, oklch(92% 0.028 82 / 0.60) 0%, transparent 55%), linear-gradient(175deg, oklch(94% 0.016 80) 0%, oklch(87% 0.022 76) 60%, oklch(92% 0.013 78) 100%); }
.r-cuisine { background: linear-gradient(175deg, oklch(95% 0.012 80) 0%, oklch(88% 0.018 76) 65%, oklch(93% 0.011 78) 100%); }
.r-suite { background: radial-gradient(ellipse 90% 60% at 20% 0%, oklch(92% 0.020 80 / 0.44) 0%, transparent 55%), linear-gradient(175deg, oklch(96% 0.010 80) 0%, oklch(89% 0.016 76) 65%, oklch(94% 0.009 78) 100%); }
.r-terrasse { background: radial-gradient(ellipse 100% 50% at 50% 0%, oklch(82% 0.058 222 / 0.58) 0%, transparent 50%), linear-gradient(180deg, oklch(78% 0.068 225) 0%, oklch(96% 0.014 210) 100%); }
.r-lobby { background: linear-gradient(175deg, oklch(94% 0.012 80) 0%, oklch(87% 0.018 76) 60%, oklch(92% 0.011 78) 100%); }
.room::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 30%; background: linear-gradient(0deg, oklch(87% 0.022 78 / 0.72) 0%, transparent 100%); pointer-events: none; }
.room::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 20%; background: linear-gradient(180deg, oklch(92% 0.015 80 / 0.62) 0%, transparent 100%); pointer-events: none; z-index: 2; }
.arch { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }

.hs { position: absolute; z-index: 15; cursor: pointer; transform: translate(-50%,-50%); }
.hs-ring { width: 48px; height: 48px; border-radius: 50%; border: 1.5px solid var(--accent); display: flex; align-items: center; justify-content: center; animation: hsp 3.5s ease-in-out infinite; }
.hs-core { width: 15px; height: 15px; border-radius: 50%; background: radial-gradient(circle, oklch(56% 0.06 70), var(--accent)); box-shadow: 0 0 18px oklch(50% 0.13 72 / 0.22); }
.hs-nav .hs-ring { border-color: oklch(40% 0.18 145 / 0.8); }
.hs-nav .hs-core { background: radial-gradient(circle, oklch(65% 0.12 145), oklch(40% 0.18 145)); box-shadow: 0 0 16px oklch(40% 0.18 145 / 0.4); }
.hs-lbl { position: absolute; bottom: 54px; left: 50%; transform: translateX(-50%); white-space: nowrap; font-size: 10px; letter-spacing: .06em; text-transform: uppercase; color: var(--fg-2); background: oklch(99% 0.004 80 / 0.90); border: 1px solid oklch(82% 0.012 75 / 0.65); padding: 4px 10px; border-radius: 4px; pointer-events: none; backdrop-filter: blur(6px); }
@keyframes hsp { 0%,100% { box-shadow: 0 0 0 0 oklch(50% 0.13 72 / 0.38); } 50% { box-shadow: 0 0 0 12px oklch(50% 0.13 72 / 0); } }

#top-bar { position: fixed; top: 0; left: 0; right: 0; height: 56px; display: flex; align-items: center; justify-content: space-between; padding: 0 16px; z-index: 80; background: linear-gradient(180deg, oklch(97% 0.006 80 / 0.88) 0%, transparent 100%); }
.tb-back { width: 40px; height: 40px; border-radius: 50%; background: oklch(99% 0.004 80 / 0.85); border: 1px solid oklch(84% 0.012 75 / 0.6); display: flex; align-items: center; justify-content: center; color: var(--fg-2); cursor: pointer; backdrop-filter: blur(8px); }
.tb-back svg, .tb-plan svg { width: 18px; height: 18px; }
.tb-prop { flex: 1; text-align: center; padding: 0 8px; }
.tb-name { font-family: Georgia, serif; font-size: 16px; color: var(--fg); font-weight: 400; letter-spacing: .02em; line-height: 1; }
.tb-addr { font-size: 10px; color: var(--muted); letter-spacing: .05em; text-transform: uppercase; margin-top: 2px; }
.tb-plan { width: 40px; height: 40px; border-radius: 50%; background: oklch(50% 0.13 72 / 0.10); border: 1px solid oklch(50% 0.13 72 / 0.32); display: flex; align-items: center; justify-content: center; color: var(--accent); cursor: pointer; backdrop-filter: blur(8px); transition: all .2s; }

#room-scroll { position: fixed; bottom: calc(var(--bar-h) + 12px); left: 0; right: 0; display: flex; align-items: center; gap: 8px; padding: 0 16px; z-index: 80; overflow-x: auto; scrollbar-width: none; }
#room-scroll::-webkit-scrollbar { display: none; }
.rpill { display: flex; align-items: center; gap: 6px; padding: 6px 14px; border-radius: 50px; border: 1px solid oklch(82% 0.012 75 / 0.6); background: oklch(99% 0.004 80 / 0.85); color: var(--muted); font-size: 11px; letter-spacing: .04em; text-transform: uppercase; cursor: pointer; flex-shrink: 0; backdrop-filter: blur(12px); transition: all .25s; white-space: nowrap; }
.rpill.active { background: var(--accent-dim); border-color: oklch(50% 0.13 72 / 0.38); color: var(--accent); }
.rpill-dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }

#bot-bar { position: fixed; bottom: 0; left: 0; right: 0; height: var(--bar-h); background: var(--surface); border-top: 1px solid var(--border); display: flex; align-items: center; padding: 0 16px; gap: 12px; z-index: 90; }
#bot-bar::before { content: ''; position: absolute; top: 0; left: 15%; right: 15%; height: 1px; background: linear-gradient(90deg, transparent, var(--accent), transparent); }
.stat-m { flex: 1; display: flex; flex-direction: column; align-items: center; }
.stat-m-v { font-family: Georgia, serif; font-size: 18px; color: var(--accent); font-weight: 400; line-height: 1; }
.stat-m-l { font-size: 9px; color: var(--muted); text-transform: uppercase; letter-spacing: .07em; margin-top: 3px; }
.sep-v { width: 1px; height: 36px; background: var(--border); }
.chat-fab { width: 52px; height: 52px; border-radius: 50%; background: linear-gradient(135deg, oklch(52% 0.14 72), oklch(44% 0.11 68)); display: flex; align-items: center; justify-content: center; color: oklch(98% 0.004 80); box-shadow: 0 4px 24px oklch(50% 0.13 72 / 0.22); flex-shrink: 0; transition: transform .2s; position: relative; }
.chat-fab:active { transform: scale(0.92); }
.chat-fab svg { width: 22px; height: 22px; }
.fab-badge { position: absolute; top: -2px; right: -2px; width: 18px; height: 18px; border-radius: 50%; background: oklch(40% 0.18 145); border: 2px solid var(--surface); display: flex; align-items: center; justify-content: center; font-size: 9px; color: oklch(98% 0.004 80); font-weight: 600; font-family: Georgia, serif; }

#sheet-overlay { position: fixed; inset: 0; background: oklch(15% 0.005 260 / 0.45); z-index: 200; display: none; backdrop-filter: blur(2px); }
#sheet-overlay.show { display: block; }
#chat-sheet { position: fixed; left: 0; right: 0; bottom: 0; height: var(--sheet-h); background: var(--surface); border-radius: 20px 20px 0 0; border-top: 1px solid var(--border); z-index: 201; display: flex; flex-direction: column; transform: translateY(100%); transition: transform .4s cubic-bezier(0.22,1,0.36,1); }
#chat-sheet.show { transform: translateY(0); }
#chat-sheet::before { content: ''; position: absolute; top: 0; left: 25%; right: 25%; height: 1px; background: linear-gradient(90deg, transparent, var(--accent), transparent); }
.sheet-handle { display: flex; justify-content: center; padding: 12px 0 8px; cursor: pointer; }
.handle-bar { width: 36px; height: 4px; border-radius: 2px; background: oklch(78% 0.010 75 / 0.60); }
.sheet-head { padding: 0 20px 14px; border-bottom: 1px solid var(--border); display: flex; align-items: center; gap: 12px; }
.aria-orb-sm { width: 38px; height: 38px; border-radius: 50%; background: linear-gradient(135deg, oklch(52% 0.14 72), oklch(44% 0.11 68)); display: flex; align-items: center; justify-content: center; font-family: Georgia, serif; font-size: 16px; color: oklch(98% 0.004 80); flex-shrink: 0; box-shadow: 0 0 20px oklch(50% 0.13 72 / 0.28); }
.aria-info-sm { flex: 1; }
.aria-name-sm { font-family: Georgia, serif; font-size: 16px; color: var(--fg); font-weight: 400; line-height: 1; }
.aria-status-sm { font-size: 11px; color: var(--success); display: flex; align-items: center; gap: 5px; margin-top: 3px; }
.s-dot-sm { width: 5px; height: 5px; border-radius: 50%; background: var(--success); animation: sdot 2.5s ease-in-out infinite; }
.ctx-room-sm { padding: 8px 20px; background: var(--accent-dim); border-bottom: 1px solid oklch(50% 0.13 72 / 0.11); font-size: 10px; color: var(--accent); letter-spacing: .06em; text-transform: uppercase; display: flex; align-items: center; gap: 7px; }
#msgs { flex: 1; overflow-y: auto; padding: 16px 20px; display: flex; flex-direction: column; gap: 14px; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
#msgs::-webkit-scrollbar { display: none; }
.msg { display: flex; flex-direction: column; gap: 3px; }
.msg.aria { align-items: flex-start; }
.msg.user { align-items: flex-end; }
.msg-who { font-size: 9px; color: var(--muted); letter-spacing: .07em; text-transform: uppercase; padding: 0 3px; }
.msg-bub { max-width: 90%; padding: 11px 15px; font-size: 13px; line-height: 1.65; }
.msg.aria .msg-bub { background: var(--surface-2); border: 1px solid var(--border); border-radius: 4px 14px 14px 14px; color: var(--fg-2); }
.msg.user .msg-bub { background: var(--accent-dim); border: 1px solid oklch(50% 0.13 72 / 0.22); border-radius: 14px 4px 14px 14px; color: var(--fg); }
.msg-bub .hi { color: var(--accent); font-weight: 500; }
.typing-b { display: flex; gap: 5px; padding: 13px 15px; background: var(--surface-2); border: 1px solid var(--border); border-radius: 4px 14px 14px 14px; width: fit-content; }
.td { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); animation: tda 1.4s ease-in-out infinite; }
.td:nth-child(2) { animation-delay: .2s; }
.td:nth-child(3) { animation-delay: .4s; }
.sheet-input { padding: 12px 20px 24px; border-top: 1px solid var(--border); }
.inp-row { display: flex; align-items: center; gap: 8px; background: var(--surface-2); border: 1px solid var(--border); border-radius: 50px; padding: 4px 4px 4px 16px; transition: border-color .2s; }
.inp-row:focus-within { border-color: oklch(50% 0.13 72 / 0.40); }
#msg-in { flex: 1; background: none; border: none; outline: none; color: var(--fg); font-size: 14px; padding: 10px 0; font-family: inherit; }
#msg-in::placeholder { color: var(--muted); }
.send-m { width: 40px; height: 40px; border-radius: 50%; background: linear-gradient(135deg, oklch(52% 0.14 72), oklch(44% 0.11 68)); display: flex; align-items: center; justify-content: center; color: oklch(98% 0.004 80); flex-shrink: 0; transition: transform .2s; }
.send-m:active { transform: scale(0.92); }
.send-m svg { width: 15px; height: 15px; }

#hs-toast { position: fixed; bottom: calc(var(--bar-h) + 100px); left: 16px; right: 16px; background: oklch(100% 0 0 / 0.97); border: 1px solid var(--border); border-radius: 14px; padding: 16px 18px; z-index: 100; backdrop-filter: blur(20px); box-shadow: 0 8px 40px oklch(60% 0.010 75 / 0.16); display: none; }
#hs-toast.show { display: block; }
#hs-toast::before { content: ''; position: absolute; top: 0; left: 25%; right: 25%; height: 1px; background: linear-gradient(90deg, transparent, var(--accent), transparent); }
.ht-tag { font-size: 9px; letter-spacing: .10em; text-transform: uppercase; color: var(--accent); margin-bottom: 5px; }
.ht-title { font-family: Georgia, serif; font-size: 18px; color: var(--fg); margin-bottom: 5px; line-height: 1.2; }
.ht-desc { font-size: 12px; color: var(--fg-2); line-height: 1.6; }
.ht-actions { display: flex; gap: 8px; margin-top: 12px; }
.ht-btn { flex: 1; padding: 9px 0; font-size: 11px; border-radius: 8px; cursor: pointer; text-align: center; letter-spacing: .04em; border: 1px solid; font-family: inherit; transition: all .2s; }
.ht-primary { background: var(--accent-dim); border-color: oklch(50% 0.13 72 / 0.35); color: var(--accent); }
.ht-secondary { background: var(--surface-2); border-color: var(--border); color: var(--fg-2); }

#fp-sheet { position: fixed; left: 0; right: 0; bottom: 0; height: 75vh; background: var(--surface); border-radius: 20px 20px 0 0; border-top: 1px solid var(--border); z-index: 220; display: flex; flex-direction: column; transform: translateY(100%); transition: transform .4s cubic-bezier(0.22,1,0.36,1); }
#fp-sheet::before { content: ''; position: absolute; top: 0; left: 25%; right: 25%; height: 1px; background: linear-gradient(90deg, transparent, var(--accent), transparent); }
#fp-sheet.show { transform: translateY(0); }
.fps-handle { display: flex; justify-content: center; padding: 10px 0 6px; cursor: pointer; }
.fps-hbar { width: 36px; height: 4px; border-radius: 2px; background: oklch(78% 0.010 75 / 0.60); }
.fps-head { padding: 0 20px 12px; border-bottom: 1px solid var(--border); }
.fps-title { font-family: Georgia, serif; font-size: 19px; color: var(--fg); }
.fps-sub { font-size: 11px; color: var(--muted); margin-top: 3px; }
.fps-body { flex: 1; overflow-y: auto; padding: 20px; }
.fps-svg { width: 100%; }
.fps-rooms { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 16px; }
.fps-rm { padding: 12px 14px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface-2); cursor: pointer; transition: all .2s; }
.fps-rm.active { background: var(--accent-dim); border-color: oklch(50% 0.13 72 / 0.32); }
.fps-rm-name { font-size: 12px; color: var(--fg-2); margin-bottom: 2px; }
.fps-rm.active .fps-rm-name { color: var(--accent); }
.fps-rm-area { font-size: 10px; color: var(--muted); font-family: ui-monospace, monospace; }

@keyframes sdot { 0%,100% { opacity: 1; } 50% { opacity: 0.2; } }
@keyframes tda { 0%,60%,100% { transform: translateY(0); opacity: 0.35; } 30% { transform: translateY(-5px); opacity: 1; } }
`;
