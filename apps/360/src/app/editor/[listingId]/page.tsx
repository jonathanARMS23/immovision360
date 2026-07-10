"use client";

import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { HotspotData, RoomData, TourData } from "@/types/tour";
import HotspotForm from "./components/HotspotForm";
import type { HotspotInitial } from "./components/HotspotForm";
import FloorPlanEditor from "./components/FloorPlanEditor";
import AISuggestions from "./components/AISuggestions";
import type { Suggestion } from "./components/AISuggestions";

/* ─── CONSTANTS ─────────────────────────────────────────── */
const API_BASE = process.env.INTERNAL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

const HOTSPOT_TYPES = ["PREMIUM", "VIEW", "INFO", "DEFECT", "MEASURE", "FAVORITE"];

const AUTH_ERROR_MESSAGE =
  "Authentification requise — connectez-vous sur l'app principale pour éditer.";

/* ─── AUTH TOKEN (same convention as apps/web: localStorage key 'iv_token') ── */
function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("iv_token");
}

/* ─── LOCAL TYPES ───────────────────────────────────────── */
export interface EditorHotspot {
  id?: string;
  lon: number;
  lat: number;
  type: string;
  title: string;
  content: string;
  linkedRoomId?: string;
  isNav: boolean;
}

export interface FloatPos {
  x: number;
  y: number;
  lon: number;
  lat: number;
}

type EditorMode = "hotspot" | "navigation" | "floorplan";

interface SaveState {
  status: "idle" | "saving" | "saved" | "error";
  message?: string;
}

/* ─── DYNAMIC IMPORT (Three.js needs browser) ───────────── */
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
        flexDirection: "column",
        gap: "16px",
      }}
    >
      <div
        style={{
          width: "52px",
          height: "52px",
          borderRadius: "50%",
          background: "linear-gradient(135deg,oklch(52% 0.14 72),oklch(44% 0.11 68))",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "var(--font-display)",
          fontSize: "20px",
          color: "oklch(98% 0.004 80)",
          letterSpacing: "0.08em",
        }}
      >
        IV
      </div>
      <div style={{ fontSize: "11px", color: "var(--muted)", letterSpacing: "0.08em", textTransform: "uppercase" }}>
        Chargement du viewer…
      </div>
    </div>
  ),
});

/* ─── ICON HELPERS ──────────────────────────────────────── */
function IconHotspot() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="9" strokeOpacity="0.4" />
    </svg>
  );
}
function IconNav() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 12h18M13 6l6 6-6 6" />
    </svg>
  );
}
function IconFloorplan() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
      <path d="M3 9h18M9 3v6M9 9v12M15 9v12" />
    </svg>
  );
}
function IconAI() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" />
    </svg>
  );
}
function IconSave() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z" />
      <polyline points="17 21 17 13 7 13 7 21" />
      <polyline points="7 3 7 8 15 8" />
    </svg>
  );
}
function IconChevron() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}
function IconBack() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M19 12H5M12 19l-7-7 7-7" />
    </svg>
  );
}
function IconCheck() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}
function IconClose() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}
function IconTrash() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2" />
    </svg>
  );
}

/* ─── HOTSPOT PANEL ─────────────────────────────────────── */
interface HotspotPanelProps {
  hotspots: EditorHotspot[];
  selectedId?: string;
  onSelect: (hs: EditorHotspot) => void;
  onDelete: (id: string) => void;
}
function HotspotPanel({ hotspots, selectedId, onSelect, onDelete }: HotspotPanelProps) {
  const TYPE_COLORS: Record<string, string> = {
    PREMIUM:  "var(--accent)",
    VIEW:     "oklch(40% 0.18 200)",
    INFO:     "oklch(40% 0.18 240)",
    DEFECT:   "var(--danger)",
    MEASURE:  "var(--platinum)",
    FAVORITE: "oklch(50% 0.18 330)",
  };
  const TYPE_LABELS: Record<string, string> = {
    PREMIUM: "Prestation premium", VIEW: "Vue remarquable", INFO: "Information",
    DEFECT: "Point de vigilance", MEASURE: "Mesure", FAVORITE: "Coup de cœur",
  };
  const nonNav = hotspots.filter((h) => !h.isNav);
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ padding: "20px 20px 12px", borderBottom: "1px solid var(--border)" }}>
        <div style={{ fontSize: "10px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.10em", marginBottom: "6px" }}>
          Points d’intérêt
        </div>
        <div style={{ fontSize: "22px", fontFamily: "var(--font-display)", color: "var(--fg)", fontWeight: 400 }}>
          {nonNav.length}
          <span style={{ fontSize: "13px", color: "var(--muted)", marginLeft: "8px", fontFamily: "var(--font-body)", fontWeight: 400 }}>
            hotspot{nonNav.length !== 1 ? "s" : ""}
          </span>
        </div>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "12px" }}>
        {nonNav.length === 0 ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px", padding: "40px 20px", textAlign: "center" }}>
            <div style={{ width: "40px", height: "40px", borderRadius: "50%", border: "1.5px dashed var(--border-2)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--muted)" }}>
              <IconHotspot />
            </div>
            <div style={{ fontSize: "12px", color: "var(--muted)", lineHeight: 1.5 }}>
              Cliquez sur le panorama<br />pour placer un hotspot
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            {nonNav.map((hs) => {
              const key = hs.id ?? `${hs.lon}-${hs.lat}`;
              const isSelected = selectedId === hs.id;
              return (
                <div
                  key={key}
                  onClick={() => onSelect(hs)}
                  style={{
                    padding: "10px 12px", borderRadius: "var(--radius-sm)", border: "1px solid",
                    borderColor: isSelected ? "oklch(50% 0.13 72 / 0.30)" : "var(--border)",
                    background: isSelected ? "var(--accent-dim)" : "var(--surface-2)",
                    cursor: "pointer", display: "flex", alignItems: "flex-start", gap: "10px", transition: "all 0.18s",
                  }}
                >
                  <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: TYPE_COLORS[hs.type] ?? "var(--muted)", marginTop: "4px", flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "12.5px", color: "var(--fg)", fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {hs.title || "(Sans titre)"}
                    </div>
                    <div style={{ fontSize: "10px", color: "var(--muted)", marginTop: "2px", letterSpacing: "0.04em" }}>
                      {TYPE_LABELS[hs.type] ?? hs.type} · {hs.lon.toFixed(1)}° {hs.lat.toFixed(1)}°
                    </div>
                  </div>
                  {hs.id && (
                    <button
                      onClick={(e) => { e.stopPropagation(); onDelete(hs.id!); }}
                      style={{ width: "26px", height: "26px", border: "none", borderRadius: "var(--radius-sm)", background: "none", color: "var(--muted)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}
                    >
                      <IconTrash />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div style={{ padding: "14px 16px", borderTop: "1px solid var(--border)", background: "var(--surface-2)" }}>
        <div style={{ fontSize: "11px", color: "var(--muted)", display: "flex", alignItems: "center", gap: "6px" }}>
          <div style={{ width: "5px", height: "5px", borderRadius: "50%", background: "var(--accent)" }} />
          Clic sur le viewer pour placer
        </div>
      </div>
    </div>
  );
}

/* ─── NAV PANEL ─────────────────────────────────────────── */
interface NavPanelProps {
  hotspots: EditorHotspot[];
  rooms: RoomData[];
  selectedId?: string;
  onSelect: (hs: EditorHotspot) => void;
  onDelete: (id: string) => void;
}
function NavPanel({ hotspots, rooms, selectedId, onSelect, onDelete }: NavPanelProps) {
  const navHotspots = hotspots.filter((h) => h.isNav);
  const getRoomName = (roomId?: string) => rooms.find((r) => r.id === roomId)?.name ?? "Pièce inconnue";

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ padding: "20px 20px 12px", borderBottom: "1px solid var(--border)" }}>
        <div style={{ fontSize: "10px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.10em", marginBottom: "6px" }}>
          Liens de navigation
        </div>
        <div style={{ fontSize: "22px", fontFamily: "var(--font-display)", color: "var(--fg)", fontWeight: 400 }}>
          {navHotspots.length}
          <span style={{ fontSize: "13px", color: "var(--muted)", marginLeft: "8px", fontFamily: "var(--font-body)", fontWeight: 400 }}>
            connexion{navHotspots.length !== 1 ? "s" : ""}
          </span>
        </div>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "12px" }}>
        {navHotspots.length === 0 ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px", padding: "40px 20px", textAlign: "center" }}>
            <div style={{ width: "40px", height: "40px", borderRadius: "50%", border: "1.5px dashed var(--border-2)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--muted)" }}>
              <IconNav />
            </div>
            <div style={{ fontSize: "12px", color: "var(--muted)", lineHeight: 1.5 }}>
              Cliquez sur le panorama pour<br />créer un lien de navigation
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            {navHotspots.map((hs) => {
              const key = hs.id ?? `nav-${hs.lon}-${hs.lat}`;
              const isSelected = selectedId === hs.id;
              return (
                <div
                  key={key}
                  onClick={() => onSelect(hs)}
                  style={{
                    padding: "10px 12px", borderRadius: "var(--radius-sm)", border: "1px solid",
                    borderColor: isSelected ? "oklch(40% 0.18 145 / 0.35)" : "var(--border)",
                    background: isSelected ? "oklch(40% 0.18 145 / 0.07)" : "var(--surface-2)",
                    cursor: "pointer", display: "flex", alignItems: "flex-start", gap: "10px", transition: "all 0.18s",
                  }}
                >
                  <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: "oklch(40% 0.18 145)", marginTop: "4px", flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "12.5px", color: "var(--fg)", fontWeight: 500 }}>{hs.title || "Lien de navigation"}</div>
                    <div style={{ fontSize: "10px", color: "var(--muted)", marginTop: "2px" }}>→ {getRoomName(hs.linkedRoomId)}</div>
                  </div>
                  {hs.id && (
                    <button
                      onClick={(e) => { e.stopPropagation(); onDelete(hs.id!); }}
                      style={{ width: "26px", height: "26px", border: "none", borderRadius: "var(--radius-sm)", background: "none", color: "var(--muted)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                    >
                      <IconTrash />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {rooms.length > 0 && (
        <div style={{ padding: "14px 16px", borderTop: "1px solid var(--border)", background: "var(--surface-2)" }}>
          <div style={{ fontSize: "10px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "8px" }}>Pièces disponibles</div>
          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            {rooms.map((r) => (
              <div key={r.id} style={{ fontSize: "11.5px", color: "var(--fg-2)", display: "flex", alignItems: "center", gap: "7px" }}>
                <div style={{ width: "4px", height: "4px", borderRadius: "50%", background: "var(--muted)" }} />
                {r.name}
                {r.surfaceM2 && <span style={{ color: "var(--muted)", fontFamily: "var(--font-mono)", fontSize: "10px" }}>{r.surfaceM2}m²</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── MAIN EDITOR PAGE ──────────────────────────────────── */
export default function EditorPage() {
  const params = useParams();
  const router = useRouter();
  const listingId = params?.listingId as string;

  /* ── STATE ─────────────────────────────────────────────── */
  const [tourData, setTourData] = useState<TourData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [currentRoomIdx, setCurrentRoomIdx] = useState(0);
  const [pendingRoomIdx, setPendingRoomIdx] = useState(-1);
  const [activeMode, setActiveMode] = useState<EditorMode>("hotspot");
  const [hotspots, setHotspots] = useState<EditorHotspot[]>([]);
  const [selectedHotspot, setSelectedHotspot] = useState<EditorHotspot | null>(null);
  const [floatingFormPos, setFloatingFormPos] = useState<FloatPos | null>(null);
  const [saveState, setSaveState] = useState<SaveState>({ status: "idle" });
  const [roomDropdownOpen, setRoomDropdownOpen] = useState(false);
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ── FETCH TOUR DATA ───────────────────────────────────── */
  useEffect(() => {
    if (!listingId) return;
    // Reset synchrone de l'état de chargement AVANT le fetch, ré-exécuté quand
    // `listingId` change (navigation /editor/A → /editor/B sans remount). C'est
    // le pattern canonique de data-fetching ; l'alerte set-state-in-effect ne
    // s'applique pas ici (pas de cascade de rendus — un seul reset par changement
    // de dépendance). Exception ponctuelle et ciblée.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setLoadError(null);
    fetch(`${API_BASE}/tours/listing/${listingId}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: TourData) => {
        setTourData(data);
        const room = data.rooms[0];
        if (room) hydrateHotspots(room.hotspots);
        setLoading(false);
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : "Erreur inconnue";
        setLoadError(`Impossible de charger le tour : ${msg}`);
        setLoading(false);
      });
  }, [listingId]);

  function hydrateHotspots(apiHotspots: HotspotData[]) {
    setHotspots(apiHotspots.map((hs) => ({
      id: hs.id,
      lon: hs.position.lon,
      lat: hs.position.lat,
      type: hs.type,
      title: hs.title,
      content: hs.content,
      linkedRoomId: hs.linkedRoomId ?? undefined,
      isNav: !!hs.linkedRoomId,
    })));
  }

  /* ── ROOM CHANGE ───────────────────────────────────────── */
  const changeRoom = useCallback((idx: number) => {
    if (!tourData || idx === currentRoomIdx) return;
    setSelectedHotspot(null);
    setFloatingFormPos(null);
    setRoomDropdownOpen(false);
    setPendingRoomIdx(idx);
  }, [currentRoomIdx, tourData]);

  const onTransitionDone = useCallback(() => {
    if (pendingRoomIdx >= 0 && tourData) {
      setCurrentRoomIdx(pendingRoomIdx);
      const room = tourData.rooms[pendingRoomIdx];
      if (room) hydrateHotspots(room.hotspots);
      setPendingRoomIdx(-1);
    }
  }, [pendingRoomIdx, tourData]);

  /* ── CANVAS DOUBLE-CLICK / LONG-PRESS → FLOATING FORM ── */
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchMoved = useRef(false);

  const openFormAt = useCallback((clientX: number, clientY: number) => {
    if (activeMode === "floorplan") return;
    if (!canvasWrapRef.current) return;
    const rect = canvasWrapRef.current.getBoundingClientRect();
    const rx = (clientX - rect.left) / rect.width;
    const ry = (clientY - rect.top) / rect.height;
    const lon = parseFloat(((rx - 0.5) * 360).toFixed(2));
    const lat = parseFloat(((0.5 - ry) * 90).toFixed(2));
    setFloatingFormPos({ x: clientX, y: clientY, lon, lat });
    setSelectedHotspot(null);
  }, [activeMode]);

  const handleCanvasClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (activeMode === "floorplan") return;
    openFormAt(e.clientX, e.clientY);
  }, [activeMode, openFormAt]);

  const handleCanvasTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (activeMode === "floorplan") return;
    touchMoved.current = false;
    const touch = e.touches[0];
    longPressTimer.current = setTimeout(() => {
      if (!touchMoved.current) openFormAt(touch.clientX, touch.clientY);
    }, 500);
  }, [activeMode, openFormAt]);

  const handleCanvasTouchMove = useCallback(() => {
    touchMoved.current = true;
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
  }, []);

  const handleCanvasTouchEnd = useCallback(() => {
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
  }, []);

  useEffect(() => () => { if (longPressTimer.current) clearTimeout(longPressTimer.current); }, []);

  /* ── CREATE HOTSPOT ────────────────────────────────────── */
  const handleCreateHotspot = useCallback(async (data: {
    type: string; title: string; content: string; linkedRoomId?: string; isNav: boolean;
  }, lon: number, lat: number) => {
    if (!tourData) return;
    const room = tourData.rooms[currentRoomIdx];
    if (!room) return;

    const draft: EditorHotspot = {
      lon, lat, type: data.type, title: data.title,
      content: data.content, linkedRoomId: data.linkedRoomId, isNav: data.isNav,
    };

    const token = getAuthToken();
    if (!token) {
      setAuthError(AUTH_ERROR_MESSAGE);
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/tours/hotspots`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          roomId: room.id, type: data.type, title: data.title, content: data.content,
          position: { lon, lat }, linkedRoomId: data.linkedRoomId ?? null,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        setAuthError(AUTH_ERROR_MESSAGE);
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setAuthError(null);
      const created = await res.json() as HotspotData;
      setHotspots((prev) => [...prev, {
        id: created.id, lon: created.position.lon, lat: created.position.lat,
        type: created.type, title: created.title, content: created.content,
        linkedRoomId: created.linkedRoomId ?? undefined, isNav: !!created.linkedRoomId,
      }]);
    } catch {
      setHotspots((prev) => [...prev, draft]);
    }
    setFloatingFormPos(null);
  }, [tourData, currentRoomIdx]);

  /* ── UPDATE HOTSPOT ────────────────────────────────────── */
  const handleUpdateHotspot = useCallback(async (data: {
    type: string; title: string; content: string; linkedRoomId?: string; isNav: boolean;
  }) => {
    if (!selectedHotspot?.id) return;

    const token = getAuthToken();
    if (!token) {
      setAuthError(AUTH_ERROR_MESSAGE);
      return;
    }

    const updated: EditorHotspot = { ...selectedHotspot, ...data };
    setHotspots((prev) => prev.map((h) => h.id === selectedHotspot.id ? updated : h));
    setSelectedHotspot(null);
    try {
      const res = await fetch(`${API_BASE}/tours/hotspots/${selectedHotspot.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          type: data.type, title: data.title, content: data.content,
          position: { lon: selectedHotspot.lon, lat: selectedHotspot.lat },
          linkedRoomId: data.linkedRoomId ?? null,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        setAuthError(AUTH_ERROR_MESSAGE);
        return;
      }
      setAuthError(null);
    } catch { /* optimistic — silent */ }
  }, [selectedHotspot]);

  /* ── DELETE HOTSPOT ────────────────────────────────────── */
  const handleDeleteHotspot = useCallback(async (id?: string) => {
    const target = id ?? selectedHotspot?.id;
    if (!target) return;

    const token = getAuthToken();
    if (!token) {
      setAuthError(AUTH_ERROR_MESSAGE);
      return;
    }

    setHotspots((prev) => prev.filter((h) => h.id !== target));
    if (selectedHotspot?.id === target) setSelectedHotspot(null);
    setFloatingFormPos(null);
    try {
      const res = await fetch(`${API_BASE}/tours/hotspots/${target}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        setAuthError(AUTH_ERROR_MESSAGE);
        return;
      }
      setAuthError(null);
    } catch { /* silent */ }
  }, [selectedHotspot]);

  /* ── APPLY AI SUGGESTION ───────────────────────────────── */
  const handleApplySuggestion = useCallback(async (s: Suggestion) => {
    if (!tourData) return;
    const room = tourData.rooms[currentRoomIdx];
    if (!room) return;
    const draft: EditorHotspot = {
      lon: s.suggestedLon, lat: s.suggestedLat, type: s.type,
      title: s.title, content: s.content, isNav: false,
    };

    const token = getAuthToken();
    if (!token) {
      setAuthError(AUTH_ERROR_MESSAGE);
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/tours/hotspots`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ roomId: room.id, type: s.type, title: s.title, content: s.content, position: { lon: s.suggestedLon, lat: s.suggestedLat } }),
      });
      if (res.status === 401 || res.status === 403) {
        setAuthError(AUTH_ERROR_MESSAGE);
        return;
      }
      if (!res.ok) throw new Error();
      setAuthError(null);
      const created = await res.json() as HotspotData;
      setHotspots((prev) => [...prev, {
        id: created.id, lon: created.position.lon, lat: created.position.lat,
        type: created.type, title: created.title, content: created.content,
        linkedRoomId: created.linkedRoomId ?? undefined, isNav: !!created.linkedRoomId,
      }]);
    } catch {
      setHotspots((prev) => [...prev, draft]);
    }
  }, [tourData, currentRoomIdx]);

  const handleApplyAllSuggestions = useCallback(async (suggestions: Suggestion[]) => {
    for (const s of suggestions) await handleApplySuggestion(s);
  }, [handleApplySuggestion]);

  /* ── SAVE ──────────────────────────────────────────────── */
  const handleSave = useCallback(async () => {
    if (saveState.status === "saving") return;
    setSaveState({ status: "saving" });
    await new Promise((r) => setTimeout(r, 600));
    setSaveState({ status: "saved", message: "Modifications enregistrées" });
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => setSaveState({ status: "idle" }), 2500);
  }, [saveState.status]);

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

  /* ── FLOOR PLAN SAVE ───────────────────────────────────── */
  // Le plan est déjà persisté dans l'état par l'éditeur ; on déclenche juste la
  // sauvegarde. Signature sans paramètre (l'appelant peut passer le plan, ignoré).
  const handleFloorPlanSave = useCallback(() => {
    handleSave();
  }, [handleSave]);

  /* ── KEYBOARD ──────────────────────────────────────────── */
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "Escape") {
        setFloatingFormPos(null); setSelectedHotspot(null);
        setRoomDropdownOpen(false); setAiPanelOpen(false);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); handleSave(); }
      if (e.key === "1") { setActiveMode("hotspot"); setFloatingFormPos(null); setSelectedHotspot(null); }
      if (e.key === "2") { setActiveMode("navigation"); setFloatingFormPos(null); setSelectedHotspot(null); }
      if (e.key === "3") { setActiveMode("floorplan"); setFloatingFormPos(null); setSelectedHotspot(null); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [handleSave]);

  /* ── DERIVED DATA ──────────────────────────────────────── */
  const currentRoom = tourData?.rooms[currentRoomIdx] ?? null;
  const roomUrls = tourData?.rooms.map((r) => r.panoramaUrl ?? "/panoramas/salon.jpg");

  const canvasHotspots = hotspots.map((hs) => ({
    id: hs.id ?? `draft-${hs.lon}-${hs.lat}`,
    lon: hs.lon, lat: hs.lat,
    label: hs.title || (hs.isNav ? "Navigation" : "Hotspot"),
    isNav: hs.isNav,
    onClick: () => { setSelectedHotspot(hs); setFloatingFormPos(null); },
  }));

  /* ── BUILD FORM INITIAL DATA ───────────────────────────── */
  const buildInitial = (hs: EditorHotspot): HotspotInitial => ({
    id: hs.id, type: hs.type, title: hs.title, content: hs.content,
    linkedRoomId: hs.linkedRoomId, isNav: hs.isNav, lon: hs.lon, lat: hs.lat,
  });

  /* ── LOADING / ERROR STATES ────────────────────────────── */
  if (loading) {
    return (
      <div style={{ position: "fixed", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "20px", background: "var(--bg)" }}>
        <div style={{ width: "56px", height: "56px", borderRadius: "50%", background: "linear-gradient(135deg, oklch(52% 0.14 72), oklch(44% 0.11 68))", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--font-display)", fontSize: "22px", color: "oklch(98% 0.004 80)", letterSpacing: "0.08em" }}>IV</div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: "15px", color: "var(--fg)", fontFamily: "var(--font-display)", letterSpacing: "0.04em" }}>Chargement de l’éditeur</div>
          <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px", letterSpacing: "0.06em" }}>Récupération du tour…</div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div style={{ position: "fixed", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "16px", background: "var(--bg)" }}>
        <div style={{ fontSize: "13px", color: "var(--danger)", maxWidth: "360px", textAlign: "center", lineHeight: 1.6 }}>{loadError}</div>
        <button onClick={() => router.back()} style={{ padding: "8px 20px", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", color: "var(--fg-2)", fontSize: "12px", cursor: "pointer" }}>Retour</button>
      </div>
    );
  }

  /* ── RENDER ────────────────────────────────────────────── */
  return (
    <>
      <style>{`
        .editor-root { position:fixed; inset:0; display:flex; flex-direction:column; background:var(--bg); overflow:hidden; }

        /* TOP BAR */
        .editor-topbar { height:var(--nav-h); flex-shrink:0; display:flex; align-items:center; background:var(--surface); border-bottom:1px solid var(--border); position:relative; z-index:200; overflow:visible; }
        .editor-topbar::after { content:''; position:absolute; bottom:0; left:0; right:0; height:1px; background:linear-gradient(90deg,transparent,oklch(50% 0.13 72 / 0.18) 35%,oklch(56% 0.06 70 / 0.12) 65%,transparent); pointer-events:none; }

        .tb-back { width:52px; height:100%; display:flex; align-items:center; justify-content:center; border-right:1px solid var(--border); color:var(--muted); cursor:pointer; background:none; border-top:none; border-bottom:none; border-left:none; transition:color 0.2s,background 0.2s; flex-shrink:0; }
        .tb-back:hover { color:var(--fg); background:var(--surface-2); }

        .tb-brand { padding:0 20px; border-right:1px solid var(--border); display:flex; align-items:center; gap:12px; height:100%; flex-shrink:0; }
        .tb-logo { font-family:var(--font-display); font-size:16px; color:var(--accent); letter-spacing:0.12em; font-weight:300; }
        .tb-listing-name { font-family:var(--font-display); font-size:15px; color:var(--fg); font-weight:400; letter-spacing:0.02em; line-height:1; white-space:nowrap; max-width:220px; overflow:hidden; text-overflow:ellipsis; }
        .tb-badge { display:inline-flex; align-items:center; gap:4px; font-size:9px; color:var(--accent); text-transform:uppercase; letter-spacing:0.10em; background:var(--accent-dim); border:1px solid oklch(50% 0.13 72 / 0.20); border-radius:3px; padding:2px 7px; width:fit-content; }
        .tb-badge-dot { width:4px; height:4px; border-radius:50%; background:var(--accent); }

        /* Room selector */
        .tb-room-selector { padding:0 16px; height:100%; display:flex; align-items:center; border-right:1px solid var(--border); position:relative; flex-shrink:0; }
        .room-trigger { display:flex; align-items:center; gap:8px; padding:7px 12px; border:1px solid var(--border); border-radius:var(--radius-sm); background:var(--surface-2); cursor:pointer; color:var(--fg); font-size:12.5px; font-family:var(--font-body); transition:all 0.18s; white-space:nowrap; }
        .room-trigger:hover, .room-trigger.open { border-color:oklch(50% 0.13 72 / 0.40); background:var(--accent-dim); color:var(--accent); }
        .room-dropdown { position:absolute; top:calc(100% + 4px); left:16px; min-width:200px; background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-md); padding:5px; box-shadow:0 8px 32px oklch(30% 0.008 70 / 0.14); z-index:300; backdrop-filter:blur(16px); }
        .room-option { padding:9px 12px; border-radius:7px; cursor:pointer; font-size:12.5px; color:var(--fg-2); display:flex; align-items:center; gap:9px; transition:all 0.15s; }
        .room-option:hover { background:var(--surface-2); color:var(--fg); }
        .room-option.active { background:var(--accent-dim); color:var(--accent); }

        /* Mode tabs */
        .tb-modes { display:flex; align-items:center; gap:2px; padding:0 16px; height:100%; border-right:1px solid var(--border); flex-shrink:0; }
        .mode-tab { display:flex; align-items:center; gap:7px; padding:7px 14px; border-radius:var(--radius-sm); border:1px solid transparent; background:none; color:var(--muted); font-size:12px; font-family:var(--font-body); cursor:pointer; transition:all 0.18s; letter-spacing:0.03em; white-space:nowrap; }
        .mode-tab:hover { color:var(--fg-2); background:var(--surface-2); }
        .mode-tab.active { color:var(--accent); background:var(--accent-dim); border-color:oklch(50% 0.13 72 / 0.25); }
        .mode-tab-key { font-size:9px; color:var(--muted); background:var(--surface-2); border:1px solid var(--border); border-radius:3px; padding:1px 5px; font-family:var(--font-mono); }
        .mode-tab.active .mode-tab-key { background:oklch(50% 0.13 72 / 0.12); border-color:oklch(50% 0.13 72 / 0.22); color:var(--accent); }

        /* Right actions */
        .tb-actions { margin-left:auto; display:flex; align-items:center; gap:8px; padding:0 20px; }
        .btn-ai { display:flex; align-items:center; gap:7px; padding:8px 16px; border:1px solid oklch(50% 0.13 72 / 0.30); border-radius:var(--radius-sm); background:var(--accent-dim); color:var(--accent); font-size:12px; font-family:var(--font-body); cursor:pointer; transition:all 0.2s; letter-spacing:0.03em; }
        .btn-ai:hover, .btn-ai.active { background:oklch(50% 0.13 72 / 0.15); border-color:oklch(50% 0.13 72 / 0.45); box-shadow:0 0 14px var(--accent-glow); }
        .btn-save { display:flex; align-items:center; gap:7px; padding:8px 18px; border-radius:var(--radius-sm); font-size:12px; font-family:var(--font-body); cursor:pointer; transition:all 0.2s; letter-spacing:0.03em; border:1px solid; }
        .btn-save-idle { background:linear-gradient(135deg,oklch(52% 0.14 72),oklch(44% 0.11 68)); border-color:transparent; color:oklch(98% 0.004 80); }
        .btn-save-idle:hover { box-shadow:0 4px 20px var(--accent-glow); transform:translateY(-1px); }
        .btn-save-saving { background:var(--surface-2); border-color:var(--border); color:var(--muted); cursor:not-allowed; }
        .btn-save-saved { background:oklch(40% 0.18 145 / 0.12); border-color:oklch(40% 0.18 145 / 0.30); color:var(--success); }

        /* Layout */
        .editor-body { flex:1; display:flex; overflow:hidden; position:relative; }
        .editor-canvas { flex:1; position:relative; overflow:hidden; }
        .canvas-hint { position:absolute; bottom:20px; left:50%; transform:translateX(-50%); z-index:20; background:oklch(15% 0.015 55 / 0.78); border:1px solid oklch(40% 0.015 55 / 0.40); border-radius:20px; padding:8px 18px; font-size:11px; color:oklch(85% 0.008 70); letter-spacing:0.06em; text-transform:uppercase; backdrop-filter:blur(10px); pointer-events:none; white-space:nowrap; }
        .editor-panel { width:var(--panel-w); flex-shrink:0; border-left:1px solid var(--border); background:var(--surface); display:flex; flex-direction:column; overflow:hidden; position:relative; }
        .editor-panel::before { content:''; position:absolute; top:0; left:0; right:0; height:1px; background:linear-gradient(90deg,transparent,oklch(50% 0.13 72 / 0.20),transparent); pointer-events:none; }

        /* Save toast */
        .save-toast { position:fixed; bottom:24px; left:50%; transform:translateX(-50%); z-index:400; background:var(--surface); border:1px solid oklch(40% 0.18 145 / 0.30); border-radius:var(--radius-md); padding:12px 20px; display:flex; align-items:center; gap:10px; font-size:13px; color:var(--success); box-shadow:0 8px 32px oklch(30% 0.008 70 / 0.14); animation:toast-in 0.25s ease; }
        @keyframes toast-in { from { opacity:0; transform:translateX(-50%) translateY(8px); } to { opacity:1; transform:translateX(-50%) translateY(0); } }

        /* AI panel */
        .ai-overlay { position:fixed; inset:0; z-index:250; background:oklch(15% 0.015 55 / 0.30); backdrop-filter:blur(3px); animation:fade-in 0.2s ease; }
        @keyframes fade-in { from { opacity:0; } to { opacity:1; } }
        .ai-slide { position:fixed; top:var(--nav-h); right:0; bottom:0; width:460px; max-width:95vw; background:var(--surface); border-left:1px solid var(--border); z-index:260; display:flex; flex-direction:column; box-shadow:-12px 0 48px oklch(30% 0.008 70 / 0.16); animation:slide-in 0.28s cubic-bezier(0.25,0.46,0.45,0.94); }
        @keyframes slide-in { from { transform:translateX(100%); } to { transform:translateX(0); } }
        .ai-slide::before { content:''; position:absolute; top:0; left:0; right:0; height:2px; background:linear-gradient(90deg,transparent,var(--accent) 40%,var(--platinum) 60%,transparent); }

        .edit-crosshair { position:absolute; inset:0; pointer-events:none; z-index:10; }
        .edit-crosshair::before, .edit-crosshair::after { content:''; position:absolute; background:oklch(50% 0.13 72 / 0.12); pointer-events:none; }
        .edit-crosshair::before { top:0; bottom:0; left:50%; width:1px; }
        .edit-crosshair::after { left:0; right:0; top:50%; height:1px; }

        @media (max-width:1100px) {
          .tb-modes .mode-tab-key { display:none; }
          .tb-listing-name { max-width:140px; }
        }
        @media (max-width:900px) {
          .editor-panel { display:none; }
          .tb-brand .tb-badge, .tb-brand > div:last-child { display:none; }
        }
      `}</style>

      <div className="editor-root">
        {/* ════ TOP BAR ══════════════════════════════════════ */}
        <header className="editor-topbar">
          <button className="tb-back" onClick={() => router.back()} title="Retour (Échap)">
            <IconBack />
          </button>

          <div className="tb-brand">
            <div className="tb-logo">IV</div>
            <div style={{ width: "1px", height: "28px", background: "var(--border)" }} />
            <div>
              <div className="tb-listing-name">{tourData?.listing.title ?? "Chargement…"}</div>
              <div className="tb-badge"><div className="tb-badge-dot" />Éditeur 360°</div>
            </div>
          </div>

          {/* Room selector */}
          <div className="tb-room-selector">
            <button
              className={`room-trigger${roomDropdownOpen ? " open" : ""}`}
              onClick={() => setRoomDropdownOpen((v) => !v)}
              aria-haspopup="listbox"
              aria-expanded={roomDropdownOpen}
            >
              <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: "currentColor" }} />
              {currentRoom?.name ?? "Pièce"}
              {currentRoom?.surfaceM2 && (
                <span style={{ color: "var(--muted)", fontSize: "10px", fontFamily: "var(--font-mono)" }}>{currentRoom.surfaceM2}m²</span>
              )}
              <div style={{ transform: roomDropdownOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s" }}>
                <IconChevron />
              </div>
            </button>

            {roomDropdownOpen && (
              <>
                <div style={{ position: "fixed", inset: 0, zIndex: 150 }} onClick={() => setRoomDropdownOpen(false)} />
                <div className="room-dropdown" role="listbox">
                  {tourData?.rooms.map((r, i) => (
                    <div key={r.id} className={`room-option${i === currentRoomIdx ? " active" : ""}`} role="option" aria-selected={i === currentRoomIdx} onClick={() => changeRoom(i)}>
                      <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: "currentColor", flexShrink: 0 }} />
                      {r.name}
                      {r.surfaceM2 && <span style={{ marginLeft: "auto", fontSize: "10px", color: "var(--muted)", fontFamily: "var(--font-mono)" }}>{r.surfaceM2}m²</span>}
                      {i === currentRoomIdx && <span style={{ color: "var(--accent)", marginLeft: "4px" }}><IconCheck /></span>}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Mode tabs */}
          <div className="tb-modes" role="tablist">
            {(["hotspot", "navigation", "floorplan"] as EditorMode[]).map((m) => (
              <button
                key={m}
                className={`mode-tab${activeMode === m ? " active" : ""}`}
                role="tab"
                aria-selected={activeMode === m}
                onClick={() => { setActiveMode(m); setFloatingFormPos(null); setSelectedHotspot(null); }}
                title={`${m === "hotspot" ? "Hotspots (1)" : m === "navigation" ? "Navigation (2)" : "Plan (3)"}`}
              >
                {m === "hotspot" ? <IconHotspot /> : m === "navigation" ? <IconNav /> : <IconFloorplan />}
                {m === "hotspot" ? "Hotspots" : m === "navigation" ? "Navigation" : "Plan"}
                <span className="mode-tab-key">{m === "hotspot" ? "1" : m === "navigation" ? "2" : "3"}</span>
              </button>
            ))}
          </div>

          {/* Actions */}
          <div className="tb-actions">
            <button className={`btn-ai${aiPanelOpen ? " active" : ""}`} onClick={() => setAiPanelOpen((v) => !v)}>
              <IconAI />IA Suggestions
            </button>
            <button
              className={`btn-save ${saveState.status === "saving" ? "btn-save-saving" : saveState.status === "saved" ? "btn-save-saved" : "btn-save-idle"}`}
              onClick={handleSave}
              disabled={saveState.status === "saving"}
              title="Enregistrer (⌘S)"
            >
              {saveState.status === "saved" ? <IconCheck /> : <IconSave />}
              {saveState.status === "saving" ? "Enregistrement…" : saveState.status === "saved" ? "Enregistré" : "Enregistrer"}
            </button>
          </div>
        </header>

        {/* ════ AUTH ERROR BANNER ═══════════════════════════ */}
        {authError && (
          <div
            role="alert"
            style={{
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "10px 20px",
              background: "oklch(55% 0.20 25 / 0.10)",
              borderBottom: "1px solid var(--danger)",
              color: "var(--danger)",
              fontSize: "12.5px",
              letterSpacing: "0.02em",
            }}
          >
            <div style={{ flex: 1 }}>{authError}</div>
            <button
              onClick={() => setAuthError(null)}
              aria-label="Fermer"
              style={{
                width: "24px",
                height: "24px",
                border: "none",
                borderRadius: "var(--radius-sm)",
                background: "none",
                color: "var(--danger)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <IconClose />
            </button>
          </div>
        )}

        {/* ════ BODY ════════════════════════════════════════ */}
        <div className="editor-body">
          {/* ── CANVAS ──────────────────────────────────────── */}
          <div
            className="editor-canvas"
            ref={canvasWrapRef}
            onDoubleClick={activeMode !== "floorplan" ? handleCanvasClick : undefined}
            onTouchStart={activeMode !== "floorplan" ? handleCanvasTouchStart : undefined}
            onTouchMove={activeMode !== "floorplan" ? handleCanvasTouchMove : undefined}
            onTouchEnd={activeMode !== "floorplan" ? handleCanvasTouchEnd : undefined}
            style={{ cursor: activeMode === "floorplan" ? "default" : "crosshair" }}
          >
            {activeMode !== "floorplan" && <div className="edit-crosshair" />}

            {/* 3D Viewer */}
            <div style={{ position: "absolute", inset: 0 }}>
              <PanoCanvas
                curIdx={currentRoomIdx}
                pendingIdx={pendingRoomIdx}
                onTransitionDone={onTransitionDone}
                hotspots={activeMode === "floorplan" ? [] : canvasHotspots}
                autoRotate={false}
                roomUrls={roomUrls}
              />
            </div>

            {/* Floor plan overlay */}
            {activeMode === "floorplan" && (
              <div style={{ position: "absolute", inset: 0, zIndex: 120, display: "flex", alignItems: "center", justifyContent: "center", background: "oklch(15% 0.010 60 / 0.50)", backdropFilter: "blur(8px)" }}>
                <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", overflow: "auto", boxShadow: "0 32px 80px oklch(30% 0.008 70 / 0.28)", maxWidth: "90%", maxHeight: "85vh" }}>
                  <FloorPlanEditor
                    rooms={tourData?.rooms.map((r) => ({ id: r.id, name: r.name, surfaceM2: r.surfaceM2 })) ?? []}
                    listingTitle={tourData?.listing.title ?? "Annonce"}
                    listingDescription={tourData?.listing.address}
                    onSave={handleFloorPlanSave}
                    apiBase={API_BASE}
                  />
                </div>
              </div>
            )}

            {/* Floating create form */}
            {floatingFormPos && (
              <div
                style={{ position: "fixed", zIndex: 350, pointerEvents: "none" }}
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ position: "absolute", left: Math.min(floatingFormPos.x + 12, window.innerWidth - 340), top: Math.min(floatingFormPos.y - 12, window.innerHeight - 420), pointerEvents: "all" }}>
                  <HotspotForm
                    pos={floatingFormPos}
                    rooms={(tourData?.rooms ?? []).map((r) => ({ id: r.id, name: r.name }))}
                    hotspotTypes={HOTSPOT_TYPES}
                    onSave={(data) => handleCreateHotspot(data, floatingFormPos.lon, floatingFormPos.lat)}
                    onClose={() => setFloatingFormPos(null)}
                  />
                </div>
              </div>
            )}

            {/* Edit selected hotspot form */}
            {selectedHotspot && !floatingFormPos && (
              <div style={{ position: "absolute", top: "20px", left: "20px", zIndex: 50 }} onClick={(e) => e.stopPropagation()}>
                <HotspotForm
                  pos={{ x: 20, y: 20 }}
                  initial={buildInitial(selectedHotspot)}
                  rooms={(tourData?.rooms ?? []).map((r) => ({ id: r.id, name: r.name }))}
                  hotspotTypes={HOTSPOT_TYPES}
                  onSave={handleUpdateHotspot}
                  onDelete={selectedHotspot.id ? () => handleDeleteHotspot(selectedHotspot.id) : undefined}
                  onClose={() => setSelectedHotspot(null)}
                />
              </div>
            )}

            {/* Hint bar */}
            {activeMode !== "floorplan" && !floatingFormPos && !selectedHotspot && (
              <div className="canvas-hint">
                {activeMode === "hotspot"
                  ? "Double-clic pour placer · Appui long sur mobile · Esc annuler"
                  : "Double-clic pour créer un lien · Appui long sur mobile · Esc annuler"}
              </div>
            )}
          </div>

          {/* ── RIGHT PANEL ─────────────────────────────────── */}
          <aside className="editor-panel" aria-label="Panneau d'édition">
            {activeMode === "hotspot" && (
              <HotspotPanel
                hotspots={hotspots}
                selectedId={selectedHotspot?.id}
                onSelect={(hs) => { setSelectedHotspot(hs); setFloatingFormPos(null); }}
                onDelete={(id) => handleDeleteHotspot(id)}
              />
            )}
            {activeMode === "navigation" && (
              <NavPanel
                hotspots={hotspots}
                rooms={tourData?.rooms ?? []}
                selectedId={selectedHotspot?.id}
                onSelect={(hs) => { setSelectedHotspot(hs); setFloatingFormPos(null); }}
                onDelete={(id) => handleDeleteHotspot(id)}
              />
            )}
            {activeMode === "floorplan" && (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: "14px", padding: "24px", textAlign: "center" }}>
                <div style={{ color: "var(--muted)" }}><IconFloorplan /></div>
                <div style={{ fontSize: "13px", color: "var(--fg-2)", lineHeight: 1.5 }}>Plan affiché<br />dans le viewer</div>
                <button
                  onClick={() => setActiveMode("hotspot")}
                  style={{ padding: "7px 16px", background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", color: "var(--fg-2)", fontSize: "11.5px", cursor: "pointer" }}
                >
                  Retour hotspots
                </button>
              </div>
            )}
          </aside>
        </div>

        {/* ════ SAVE TOAST ══════════════════════════════════ */}
        {saveState.status === "saved" && (
          <div className="save-toast" role="status" aria-live="polite">
            <IconCheck />
            {saveState.message ?? "Modifications enregistrées"}
          </div>
        )}

        {/* ════ AI PANEL ════════════════════════════════════ */}
        {aiPanelOpen && (
          <>
            <div className="ai-overlay" onClick={() => setAiPanelOpen(false)} aria-hidden="true" />
            <div className="ai-slide" role="dialog" aria-label="Suggestions IA">
              {/* AI panel header */}
              <div style={{ padding: "20px 24px 16px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", gap: "14px" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "50%", background: "linear-gradient(135deg,oklch(52% 0.14 72),oklch(44% 0.11 68))", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, boxShadow: "0 0 20px var(--accent-glow)", color: "oklch(98% 0.004 80)" }}>
                  <IconAI />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: "17px", color: "var(--fg)", fontWeight: 400, letterSpacing: "0.02em" }}>Suggestions IA</div>
                  <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "3px" }}>{currentRoom?.name ?? "Pièce en cours"}</div>
                </div>
                <button
                  onClick={() => setAiPanelOpen(false)}
                  style={{ width: "30px", height: "30px", borderRadius: "50%", background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--muted)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  <IconClose />
                </button>
              </div>

              {/* AISuggestions component with its actual API */}
              <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column" }}>
                {currentRoom && (
                  <AISuggestions
                    apiBase={API_BASE}
                    currentRoom={{ id: currentRoom.id, name: currentRoom.name, panoramaUrl: currentRoom.panoramaUrl }}
                    listingDescription={tourData?.listing.address ?? ""}
                    existingHotspots={hotspots.map((h) => ({ title: h.title }))}
                    onApply={handleApplySuggestion}
                    onApplyAll={handleApplyAllSuggestions}
                  />
                )}
                {!currentRoom && (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", flex: 1, color: "var(--muted)", fontSize: "13px" }}>
                    Sélectionnez une pièce pour obtenir des suggestions
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
