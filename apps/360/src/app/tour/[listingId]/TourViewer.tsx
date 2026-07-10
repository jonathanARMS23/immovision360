"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { HotspotDef } from "@/components/tour/PanoCanvas";
import GuidedTourProgress from "@/components/tour/GuidedTourProgress";
import type { HotspotData, RoomData, TourData } from "@/types/tour";
import { sanitizeAriaHtml } from "@/lib/sanitize";

const API_BASE =
  process.env.INTERNAL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
const ARIA_API = `${API_BASE}/ai/chat`;

/** Durée d'affichage d'une pièce pendant la visite guidée (ms). */
const GUIDED_DWELL_MS = 8000;

/* ─── HOTSPOT DETAIL TYPE ────────────────────────────── */
interface HotspotDetail {
  tag: string;
  title: string;
  body: string;
}

interface ChatMsg {
  from: "aria" | "user" | "error";
  html: string;
}

const HOTSPOT_TYPE_LABELS: Record<string, string> = {
  PREMIUM: "Prestation premium",
  VIEW: "Vue remarquable",
  INFO: "Information",
  DEFECT: "Point de vigilance",
  MEASURE: "Mesure",
  FAVORITE: "Coup de cœur",
};

/* ─── FLOOR PLAN GEOMETRY ─────────────────────────────
   Même algorithme de placement en grille que l'éditeur
   (FloorPlanEditor.buildInitialRooms), en lecture seule et
   généralisé au nombre réel de pièces. Aucun champ en base :
   le placement est purement géométrique à partir de l'ordre. */
const FP_ROOM_W = 150;
const FP_ROOM_H = 100;
const FP_GAP = 20;
const FP_MARGIN = 30;
const FP_MAX_COLS = 3;

interface FpRect {
  id: string;
  name: string;
  area: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

function buildFloorPlan(rooms: RoomData[]): { rects: FpRect[]; vbW: number; vbH: number } {
  const cols = Math.min(FP_MAX_COLS, Math.max(1, rooms.length));
  const rows = Math.max(1, Math.ceil(rooms.length / cols));
  const rects: FpRect[] = rooms.map((r, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    return {
      id: r.id,
      name: r.name,
      area: r.surfaceM2 != null ? `${r.surfaceM2} m²` : "",
      x: FP_MARGIN + col * (FP_ROOM_W + FP_GAP),
      y: FP_MARGIN + row * (FP_ROOM_H + FP_GAP),
      w: FP_ROOM_W,
      h: FP_ROOM_H,
    };
  });
  const vbW = FP_MARGIN * 2 + cols * FP_ROOM_W + (cols - 1) * FP_GAP;
  const vbH = FP_MARGIN * 2 + rows * FP_ROOM_H + (rows - 1) * FP_GAP;
  return { rects, vbW, vbH };
}

/* ─── DYNAMIC IMPORT (Three.js needs browser) ─────────── */
const PanoCanvas = dynamic(() => import("@/components/tour/PanoCanvas"), {
  ssr: false,
  loading: () => (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "var(--bg)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: "48px",
          height: "48px",
          borderRadius: "50%",
          background: "linear-gradient(135deg,#9B7A3D,#7A6030)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "Georgia,serif",
          fontSize: "20px",
          color: "#F9F6F0",
        }}
      >
        IV
      </div>
    </div>
  ),
});

interface TourViewerProps {
  tourData: TourData;
}

/* ─── MAIN COMPONENT (read-only public viewer) ────────── */
export default function TourViewer({ tourData }: TourViewerProps) {
  const rooms = tourData.rooms;
  const listing = tourData.listing;

  const [curIdx, setCurIdx] = useState(0);
  const [pendingIdx, setPendingIdx] = useState(-1);
  const [fpOpen, setFpOpen] = useState(false);
  const [activeHs, setActiveHs] = useState<HotspotDetail | null>(null);

  /* ARIA chat state */
  const [msgs, setMsgs] = useState<ChatMsg[]>([
    {
      from: "aria",
      html: `Bienvenue dans <span class="hi">${listing.title}</span>. Je suis ARIA, votre guide IA. Posez-moi vos questions ou lancez la visite guidée — ${rooms.length} pièce${rooms.length > 1 ? "s" : ""} à découvrir.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);

  /* Guided tour state */
  const [guided, setGuided] = useState(false);
  const [paused, setPaused] = useState(false);

  const roomUrls = rooms.map((r) => r.panoramaUrl ?? "/panoramas/salon.jpg");

  const floorPlan = useMemo(() => buildFloorPlan(rooms), [rooms]);

  const curRoom = rooms[curIdx] ?? null;
  const curDesc = curRoom
    ? `${curRoom.name}${curRoom.surfaceM2 ? ` · ${curRoom.surfaceM2} m²` : ""}`
    : "";

  /* ─── NAVIGATION ─────────────────────────────────── */
  const goTo = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= rooms.length || idx === curIdx) return;
      setActiveHs(null);
      setFpOpen(false);
      setPendingIdx(idx);
    },
    [curIdx, rooms.length],
  );

  const onTransitionDone = useCallback(() => {
    setPendingIdx((prev) => {
      if (prev >= 0) setCurIdx(prev);
      return -1;
    });
  }, []);

  /* ─── ARIA CHAT ──────────────────────────────────── */
  const scrollChat = useCallback(() => {
    setTimeout(() => chatRef.current?.scrollTo({ top: 99999, behavior: "smooth" }), 60);
  }, []);

  const addAria = useCallback(
    (html: string) => {
      setMsgs((p) => [...p, { from: "aria", html }]);
      scrollChat();
    },
    [scrollChat],
  );

  const addError = useCallback(
    (text: string) => {
      setMsgs((p) => [...p, { from: "error", html: text }]);
      scrollChat();
    },
    [scrollChat],
  );

  /** Trouve l'index d'une pièce à partir du mot-clé `navigateTo` renvoyé par l'API. */
  const findRoomIdxByNav = useCallback(
    (nav: string): number => {
      const n = nav.toLowerCase().trim();
      if (!n) return -1;
      return rooms.findIndex(
        (r) => r.id === nav || r.name.toLowerCase().includes(n) || n.includes(r.name.toLowerCase()),
      );
    },
    [rooms],
  );

  /** Appel générique à ARIA. `handleNav` déclenche la navigation auto pour les
   *  requêtes utilisateur, désactivé pendant la visite guidée pour ne pas sauter. */
  const askAria = useCallback(
    async (message: string, roomContext: string, handleNav: boolean) => {
      setTyping(true);
      try {
        const res = await fetch(ARIA_API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, roomContext, propertyId: listing.id }),
          signal: AbortSignal.timeout(125_000),
        });
        setTyping(false);
        if (!res.ok) {
          addError(
            "ARIA est temporairement indisponible. Le modèle IA est en cours de chargement — réessayez dans quelques instants.",
          );
          return;
        }
        const data = (await res.json()) as { response?: string; navigateTo?: string };
        addAria(data.response ?? "");
        if (handleNav && data.navigateTo) {
          const idx = findRoomIdxByNav(data.navigateTo);
          if (idx >= 0) setTimeout(() => goTo(idx), 600);
        }
      } catch {
        setTyping(false);
        addError("Connexion impossible au service ARIA. Vérifiez que le serveur est démarré.");
      }
    },
    [addAria, addError, findRoomIdxByNav, goTo, listing.id],
  );

  const sendMsg = useCallback(
    (preset?: string) => {
      const text = (preset ?? input).trim();
      if (!text) return;
      setInput("");
      setMsgs((p) => [...p, { from: "user", html: text }]);
      scrollChat();
      void askAria(text, curDesc, true);
    },
    [input, curDesc, askAria, scrollChat],
  );

  /* ─── GUIDED TOUR ────────────────────────────────── */
  /** Navigue vers une pièce et demande à ARIA de la présenter (message réel,
   *  pas de script codé en dur — fonctionne pour n'importe quel bien). */
  const presentRoom = useCallback(
    (idx: number) => {
      const room = rooms[idx];
      if (!room) return;
      goTo(idx);
      const ctx = `${room.name}${room.surfaceM2 ? ` · ${room.surfaceM2} m²` : ""}`;
      void askAria(
        "Présente brièvement cette pièce en valorisant ses atouts pour un acheteur ou investisseur.",
        ctx,
        false,
      );
    },
    [rooms, goTo, askAria],
  );

  const stopGuided = useCallback(
    (completed: boolean) => {
      setGuided(false);
      setPaused(false);
      if (completed) {
        addAria(
          "Visite guidée terminée. Explorez le bien à votre rythme ou posez-moi vos questions.",
        );
      }
    },
    [addAria],
  );

  const startGuided = useCallback(() => {
    setGuided(true);
    setPaused(false);
    if (curIdx === 0) presentRoom(0);
    else goTo(0);
  }, [curIdx, presentRoom, goTo]);

  const skipGuided = useCallback(() => {
    const next = curIdx + 1;
    if (next >= rooms.length) stopGuided(true);
    else presentRoom(next);
  }, [curIdx, rooms.length, presentRoom, stopGuided]);

  const toggleGuided = useCallback(() => {
    if (guided) stopGuided(false);
    else startGuided();
  }, [guided, stopGuided, startGuided]);

  /* Auto-avance : replanifie un délai à chaque changement de pièce tant que la
     visite est active et non en pause. */
  useEffect(() => {
    if (!guided || paused) return;
    const t = setTimeout(() => {
      const next = curIdx + 1;
      if (next >= rooms.length) stopGuided(true);
      else presentRoom(next);
    }, GUIDED_DWELL_MS);
    return () => clearTimeout(t);
  }, [guided, paused, curIdx, rooms.length, presentRoom, stopGuided]);

  /* ─── HOTSPOTS ───────────────────────────────────── */
  function buildDetail(hs: HotspotData): HotspotDetail {
    return {
      tag: HOTSPOT_TYPE_LABELS[hs.type] ?? hs.type,
      title: hs.title,
      body: hs.content,
    };
  }

  const canvasHotspots: HotspotDef[] = (rooms[curIdx]?.hotspots ?? []).map((hs) => {
    if (hs.linkedRoomId) {
      const targetIdx = rooms.findIndex((r) => r.id === hs.linkedRoomId);
      return {
        id: hs.id,
        lon: hs.position.lon,
        lat: hs.position.lat,
        label: hs.title,
        isNav: true,
        onClick: () => goTo(Math.max(0, targetIdx)),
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
  });

  /* ─── KEYBOARD ───────────────────────────────────── */
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") goTo((curIdx + 1) % rooms.length);
      if (e.key === "ArrowLeft") goTo((curIdx - 1 + rooms.length) % rooms.length);
      if (e.key === "f" || e.key === "F") setFpOpen((v) => !v);
      if (e.key === "Escape") {
        setFpOpen(false);
        setActiveHs(null);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [curIdx, rooms.length, goTo]);

  const pricePerM2 = listing.surfaceM2 > 0 ? Math.round(listing.price / listing.surfaceM2) : 0;

  return (
    <>
      {/* ═══ 3D PANORAMA CANVAS ═══════════════════════ */}
      <div style={{ position: "fixed", top: 0, left: 0, bottom: 0, right: "var(--panel-w)", overflow: "hidden" }}>
        <PanoCanvas
          curIdx={curIdx}
          pendingIdx={pendingIdx}
          onTransitionDone={onTransitionDone}
          hotspots={canvasHotspots}
          autoRotate={guided && !paused}
          roomUrls={roomUrls}
        />
      </div>

      {/* ═══ GUIDED TOUR PROGRESS BAR ═════════════════ */}
      {guided && (
        <GuidedTourProgress
          currentIndex={curIdx}
          total={rooms.length}
          roomName={curRoom?.name ?? ""}
          paused={paused}
          onPauseToggle={() => setPaused((v) => !v)}
          onSkip={skipGuided}
          onStop={() => stopGuided(false)}
        />
      )}

      {/* ═══ TOP NAV ══════════════════════════════════ */}
      <div id="top-nav">
        <div className="nav-brand">
          <div className="nav-logo">IV</div>
          <div className="nav-sep" />
          <div>
            <div className="prop-name">{listing.title}</div>
            <div className="prop-address">
              {listing.city} {listing.district ?? ""} · {listing.surfaceM2} m²
            </div>
          </div>
        </div>
        <div className="nav-actions">
          <button className="ico-btn ico-btn-gold" title="Plan du bien (F)" onClick={() => setFpOpen(true)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <path d="M3 9h18M9 3v6M15 9v12M9 9h12" />
            </svg>
          </button>
          <button
            className="ico-btn"
            title="Plein écran"
            onClick={() => {
              if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
              else document.exitFullscreen?.();
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3" />
            </svg>
          </button>
        </div>
      </div>

      {/* ═══ MINI-MAP ══════════════════════════════════ */}
      <div id="mini-map">
        <div className="mm-label">Pièces</div>
        {rooms.map((r, i) => (
          <div key={r.id} className={`mm-room${i === curIdx ? " active" : ""}`} onClick={() => goTo(i)}>
            {r.name}
          </div>
        ))}
      </div>

      {/* ═══ ROOM BAR ═════════════════════════════════ */}
      <div id="room-bar">
        {rooms.map((r, i) => (
          <div key={r.id} className={`room-pill${i === curIdx ? " active" : ""}`} onClick={() => goTo(i)}>
            <div className="rp-dot" />
            <span>{r.name}</span>
          </div>
        ))}
      </div>

      {/* ═══ HOTSPOT DETAIL ═══════════════════════════ */}
      {activeHs && (
        <div id="hs-detail" className="show">
          <div className="hd-tag">{activeHs.tag}</div>
          <div className="hd-title">{activeHs.title}</div>
          <div className="hd-desc">{activeHs.body}</div>
          <div className="hd-actions">
            <button
              className="hd-btn hd-primary"
              onClick={() => {
                addAria(activeHs.body);
                setActiveHs(null);
              }}
            >
              Demander à ARIA
            </button>
            <button className="hd-btn hd-secondary" onClick={() => setActiveHs(null)}>
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* ═══ FLOOR PLAN MODAL (plan SVG dynamique) ════ */}
      {fpOpen && (
        <div
          id="fp-modal"
          className="show"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFpOpen(false);
          }}
        >
          <div className="fp-card">
            <div className="fp-head">
              <div>
                <div className="fp-head-title">Plan — {listing.title}</div>
                <div className="fp-head-sub">
                  {rooms.length} pièce{rooms.length > 1 ? "s" : ""} · {listing.surfaceM2} m²
                </div>
              </div>
              <button className="fp-close" onClick={() => setFpOpen(false)}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div className="fp-body">
              <div className="fp-plan-area">
                <svg viewBox={`0 0 ${floorPlan.vbW} ${floorPlan.vbH}`} style={{ width: "100%" }}>
                  {floorPlan.rects.map((r, i) => {
                    const active = i === curIdx;
                    return (
                      <g
                        key={r.id}
                        onClick={() => {
                          goTo(i);
                          setFpOpen(false);
                        }}
                        style={{ cursor: "pointer" }}
                      >
                        <rect
                          x={r.x}
                          y={r.y}
                          width={r.w}
                          height={r.h}
                          fill={active ? "oklch(50% 0.13 72 / 0.15)" : "oklch(90% 0.010 78 / 0.5)"}
                          stroke={active ? "oklch(50% 0.13 72 / 0.6)" : "oklch(72% 0.012 75 / 0.5)"}
                          strokeWidth="1"
                          rx="3"
                        />
                        <text
                          x={r.x + r.w / 2}
                          y={r.y + r.h / 2 - 4}
                          textAnchor="middle"
                          fill="oklch(35% 0.010 55)"
                          fontSize="12"
                          fontFamily="system-ui"
                        >
                          {r.name}
                        </text>
                        {r.area && (
                          <text
                            x={r.x + r.w / 2}
                            y={r.y + r.h / 2 + 12}
                            textAnchor="middle"
                            fill="oklch(55% 0.010 65)"
                            fontSize="10"
                            fontFamily="ui-monospace"
                          >
                            {r.area}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="fp-sidebar">
                <div className="fp-side-label">Pièces</div>
                {rooms.map((r, i) => (
                  <div
                    key={r.id}
                    className={`fp-rm${i === curIdx ? " active" : ""}`}
                    onClick={() => {
                      goTo(i);
                      setFpOpen(false);
                    }}
                  >
                    <div className="fp-rm-dot" />
                    {r.name}
                    {r.surfaceM2 != null && <span className="fp-area-badge">{r.surfaceM2}m²</span>}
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
            <div className="aria-status">
              <div className="s-dot" />
              Guide IA · En écoute
            </div>
          </div>
        </div>
        <div className="ctx-banner">
          <span>◉</span>
          <span>{curDesc}</span>
        </div>
        <div id="chat" ref={chatRef}>
          {msgs.map((m, i) => (
            <div key={i} className={`msg ${m.from === "error" ? "aria" : m.from}`}>
              {m.from === "aria" && <div className="msg-who">ARIA</div>}
              {m.from === "error" && <div className="msg-who">Erreur système</div>}
              <div
                className={`msg-bub${m.from === "error" ? " msg-bub-error" : ""}`}
                dangerouslySetInnerHTML={{ __html: sanitizeAriaHtml(m.html) }}
              />
            </div>
          ))}
          {typing && (
            <div className="msg aria">
              <div className="typing-bub">
                <div className="t-dot" />
                <div className="t-dot" />
                <div className="t-dot" />
              </div>
            </div>
          )}
          {msgs.length === 1 && (
            <div className="sugg-row">
              <button className="sugg" onClick={() => sendMsg("Parlez-moi de cette pièce")}>
                Parlez-moi de cette pièce
              </button>
              <button className="sugg" onClick={() => sendMsg("Quels sont les atouts de ce bien ?")}>
                Quels sont les atouts de ce bien ?
              </button>
              {!guided && (
                <button className="sugg" onClick={startGuided}>
                  Démarrer la visite guidée
                </button>
              )}
            </div>
          )}
        </div>
        <div className="input-area">
          <div className="input-row">
            <input
              id="chat-in"
              type="text"
              placeholder="Posez votre question à ARIA…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMsg()}
            />
            <button className="send-btn" onClick={() => sendMsg()}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </div>
          <div className="input-meta">
            <span className="input-hint">Entrée · ← → naviguer · F plan</span>
            <label className="auto-toggle" onClick={toggleGuided} style={{ cursor: "pointer" }}>
              <div className={`tog${guided ? " on" : ""}`}>
                <div className="tog-th" />
              </div>
              Visite guidée
            </label>
          </div>
        </div>
        <div className="stats-bar">
          <div className="stat">
            <div className="stat-v">
              {listing.price >= 1_000_000
                ? `${(listing.price / 1_000_000).toFixed(1)}M€`
                : `${Math.round(listing.price / 1000)}k€`}
            </div>
            <div className="stat-l">Prix</div>
          </div>
          <div className="stat">
            <div className="stat-v">{pricePerM2 ? pricePerM2.toLocaleString("fr-FR") : "—"}</div>
            <div className="stat-l">€/m²</div>
          </div>
          <div className="stat">
            <div className="stat-v">{listing.aiScore != null ? `${listing.aiScore}/10` : "—"}</div>
            <div className="stat-l">Score IA</div>
          </div>
        </div>
      </div>
    </>
  );
}
