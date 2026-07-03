"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import type { HotspotDef } from "@/components/tour/PanoCanvas";
import type { HotspotData, TourData } from "@/types/tour";

/* ─── HOTSPOT DETAIL TYPE ────────────────────────────── */
interface HotspotDetail {
  tag: string;
  title: string;
  body: string;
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
  const [curIdx, setCurIdx] = useState(0);
  const [pendingIdx, setPendingIdx] = useState(-1);
  const [fpOpen, setFpOpen] = useState(false);
  const [activeHs, setActiveHs] = useState<HotspotDetail | null>(null);

  const roomUrls = rooms.map((r) => r.panoramaUrl ?? "/panoramas/salon.jpg");

  function buildDetail(hs: HotspotData): HotspotDetail {
    return {
      tag: HOTSPOT_TYPE_LABELS[hs.type] ?? hs.type,
      title: hs.title,
      body: hs.content,
    };
  }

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
    if (pendingIdx >= 0) {
      setCurIdx(pendingIdx);
      setPendingIdx(-1);
    }
  }, [pendingIdx]);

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

  const curRoom = rooms[curIdx] ?? null;
  const curDesc = curRoom
    ? `${curRoom.name}${curRoom.surfaceM2 ? ` · ${curRoom.surfaceM2} m²` : ""}`
    : "";

  return (
    <div style={{ ["--panel-w" as string]: "0px" }}>
      {/* ═══ 3D PANORAMA CANVAS ═══════════════════════ */}
      <div style={{ position: "fixed", inset: 0, overflow: "hidden" }}>
        <PanoCanvas
          curIdx={curIdx}
          pendingIdx={pendingIdx}
          onTransitionDone={onTransitionDone}
          hotspots={canvasHotspots}
          autoRotate={false}
          roomUrls={roomUrls}
        />
      </div>

      {/* ═══ TOP NAV ══════════════════════════════════ */}
      <div id="top-nav">
        <div className="nav-brand">
          <div className="nav-logo">IV</div>
          <div className="nav-sep" />
          <div>
            <div className="prop-name">{tourData.listing.title}</div>
            <div className="prop-address">
              {tourData.listing.city} {tourData.listing.district ?? ""} · {tourData.listing.surfaceM2} m²
            </div>
          </div>
        </div>
        <div className="nav-actions">
          <button className="ico-btn ico-btn-gold" title="Plan du bien" onClick={() => setFpOpen(true)}>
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
            <button className="hd-btn hd-secondary" onClick={() => setActiveHs(null)}>
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* ═══ FLOOR PLAN MODAL ═════════════════════════ */}
      {fpOpen && (
        <div id="fp-modal" className="show" onClick={(e) => { if (e.target === e.currentTarget) setFpOpen(false); }}>
          <div className="fp-card">
            <div className="fp-head">
              <div>
                <div className="fp-head-title">Plan — {tourData.listing.title}</div>
                <div className="fp-head-sub">{curDesc}</div>
              </div>
              <button className="fp-close" onClick={() => setFpOpen(false)}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div className="fp-body">
              <div className="fp-sidebar">
                <div className="fp-side-label">Pièces</div>
                {rooms.map((r, i) => (
                  <div key={r.id} className={`fp-rm${i === curIdx ? " active" : ""}`} onClick={() => { goTo(i); setFpOpen(false); }}>
                    <div className="fp-rm-dot" />
                    {r.name}
                    {r.surfaceM2 && <span className="fp-area-badge">{r.surfaceM2}m²</span>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
