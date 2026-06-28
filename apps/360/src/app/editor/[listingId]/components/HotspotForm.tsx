"use client";

import { useEffect, useRef, useState, useCallback } from "react";

/* ─── TYPES ──────────────────────────────────────────────── */

export interface HotspotInitial {
  id?: string;
  type: string;
  title: string;
  content: string;
  linkedRoomId?: string;
  isNav: boolean;
  lon: number;
  lat: number;
}

export interface HotspotFormProps {
  pos: { x: number; y: number };
  initial?: HotspotInitial;
  rooms: { id: string; name: string }[];
  hotspotTypes: string[];
  onSave: (data: {
    type: string;
    title: string;
    content: string;
    linkedRoomId?: string;
    isNav: boolean;
  }) => void;
  onDelete?: () => void;
  onClose: () => void;
}

/* ─── TYPE METADATA ──────────────────────────────────────── */

const TYPE_LABELS: Record<string, string> = {
  PREMIUM:  "Premium",
  VIEW:     "Vue",
  INFO:     "Info",
  DEFECT:   "Défaut",
  MEASURE:  "Mesure",
  FAVORITE: "Favori",
};

const TYPE_COLORS: Record<string, string> = {
  PREMIUM:  "var(--accent)",
  VIEW:     "oklch(42% 0.18 220)",
  INFO:     "oklch(40% 0.16 250)",
  DEFECT:   "var(--danger)",
  MEASURE:  "oklch(40% 0.15 160)",
  FAVORITE: "oklch(50% 0.20 340)",
};

/* ─── OVERFLOW-AWARE POSITION ────────────────────────────── */

const FORM_W = 312;
const FORM_H_ESTIMATE = 360;
const GUTTER = 16;

function resolvePosition(
  raw: { x: number; y: number }
): { left?: number; right?: number; top?: number; bottom?: number } {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
  const vh = typeof window !== "undefined" ? window.innerHeight : 900;

  let left: number | undefined = raw.x + 16;
  let right: number | undefined;
  let top: number | undefined = raw.y - 24;
  let bottom: number | undefined;

  // Flip horizontal if overflowing right
  if (raw.x + 16 + FORM_W > vw - GUTTER) {
    left = undefined;
    right = vw - raw.x + 16;
  }

  // Flip vertical if overflowing bottom
  if (raw.y - 24 + FORM_H_ESTIMATE > vh - GUTTER) {
    top = undefined;
    bottom = vh - raw.y + 24;
  }

  return { left, right, top, bottom };
}

/* ─── COMPONENT ──────────────────────────────────────────── */

export default function HotspotForm({
  pos,
  initial,
  rooms,
  hotspotTypes,
  onSave,
  onDelete,
  onClose,
}: HotspotFormProps) {
  const isEditing = Boolean(initial?.id);

  const [type, setType] = useState<string>(
    initial?.type ?? hotspotTypes[0] ?? "INFO"
  );
  const [isNav, setIsNav] = useState<boolean>(initial?.isNav ?? false);
  const [title, setTitle] = useState<string>(initial?.title ?? "");
  const [content, setContent] = useState<string>(initial?.content ?? "");
  const [linkedRoomId, setLinkedRoomId] = useState<string>(
    initial?.linkedRoomId ?? rooms[0]?.id ?? ""
  );

  const cardRef = useRef<HTMLDivElement>(null);
  const firstFocusRef = useRef<HTMLButtonElement>(null);

  // Focus first interactive element on mount
  useEffect(() => {
    firstFocusRef.current?.focus();
  }, []);

  // Escape key handler
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    },
    [onClose]
  );

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const handleSave = () => {
    const navRoom = isNav ? rooms.find((r) => r.id === linkedRoomId) : undefined;
    onSave({
      type,
      title: isNav ? `Navigation → ${navRoom?.name ?? "Pièce"}` : title,
      content: isNav ? "" : content,
      linkedRoomId: isNav ? linkedRoomId : undefined,
      isNav,
    });
  };

  const resolved = resolvePosition(pos);

  const posStyle: React.CSSProperties = {
    position: "fixed",
    zIndex: 300,
    width: FORM_W,
    ...(resolved.left  !== undefined ? { left:   resolved.left  } : {}),
    ...(resolved.right !== undefined ? { right:  resolved.right } : {}),
    ...(resolved.top   !== undefined ? { top:    resolved.top   } : {}),
    ...(resolved.bottom !== undefined ? { bottom: resolved.bottom } : {}),
  };

  return (
    <>
      {/* Transparent backdrop — click to close */}
      <div
        aria-label="Fermer le formulaire"
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 299,
          cursor: "default",
        }}
      />

      {/* Floating card */}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? "Modifier le hotspot" : "Nouveau hotspot"}
        style={posStyle}
      >
        {/* Gold accent line at top */}
        <div style={styles.accentLine} />

        <div style={styles.card}>
          {/* ── Header ── */}
          <div style={styles.header}>
            <div style={styles.headerLeft}>
              <span style={styles.eyebrow}>
                {isEditing ? "Modifier" : "Nouveau hotspot"}
              </span>
              {initial?.lon !== undefined && (
                <span style={styles.coords}>
                  {initial.lon.toFixed(1)}° · {initial.lat.toFixed(1)}°
                </span>
              )}
            </div>
            <button
              onClick={onClose}
              style={styles.closeBtn}
              aria-label="Fermer"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            </button>
          </div>

          {/* ── Type pills ── */}
          <section style={styles.section}>
            <label style={styles.fieldLabel}>Type</label>
            <div style={styles.pillRow}>
              {hotspotTypes.map((t) => {
                const active = t === type;
                const color = TYPE_COLORS[t] ?? "var(--fg-2)";
                return (
                  <button
                    key={t}
                    ref={t === hotspotTypes[0] ? firstFocusRef : undefined}
                    onClick={() => setType(t)}
                    style={{
                      ...styles.typePill,
                      ...(active ? {
                        background: `color-mix(in oklch, ${color} 12%, transparent)`,
                        borderColor: `color-mix(in oklch, ${color} 35%, transparent)`,
                        color,
                      } : styles.typePillInactive),
                    }}
                    aria-pressed={active}
                  >
                    {TYPE_LABELS[t] ?? t}
                  </button>
                );
              })}
            </div>
          </section>

          {/* ── Mode toggle ── */}
          <section style={styles.section}>
            <div style={styles.toggleRow}>
              <button
                onClick={() => setIsNav(false)}
                style={{
                  ...styles.modeTab,
                  ...(isNav ? styles.modeTabInactive : styles.modeTabActive),
                }}
                aria-pressed={!isNav}
              >
                Informatif
              </button>
              <button
                onClick={() => setIsNav(true)}
                style={{
                  ...styles.modeTab,
                  ...(isNav ? styles.modeTabActive : styles.modeTabInactive),
                }}
                aria-pressed={isNav}
              >
                Navigation
              </button>
            </div>
          </section>

          {/* ── Conditional fields ── */}
          {isNav ? (
            <section style={styles.section}>
              <label htmlFor="hs-linked-room" style={styles.fieldLabel}>
                Pièce liée
              </label>
              {rooms.length === 0 ? (
                <p style={styles.emptyHint}>Aucune pièce disponible.</p>
              ) : (
                <div style={styles.selectWrapper}>
                  <select
                    id="hs-linked-room"
                    value={linkedRoomId}
                    onChange={(e) => setLinkedRoomId(e.target.value)}
                    style={styles.select}
                  >
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  <svg
                    style={styles.selectChevron}
                    width="11"
                    height="7"
                    viewBox="0 0 11 7"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M1 1l4.5 4.5L10 1"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              )}
            </section>
          ) : (
            <>
              <section style={styles.section}>
                <label htmlFor="hs-title" style={styles.fieldLabel}>
                  Titre
                </label>
                <input
                  id="hs-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex : Vue sur jardin"
                  maxLength={80}
                  style={styles.input}
                />
              </section>

              <section style={{ ...styles.section, marginBottom: 0 }}>
                <label htmlFor="hs-content" style={styles.fieldLabel}>
                  Description
                </label>
                <textarea
                  id="hs-content"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Informations complémentaires…"
                  rows={3}
                  maxLength={400}
                  style={styles.textarea}
                />
                <div style={styles.charCount}>
                  {content.length}/400
                </div>
              </section>
            </>
          )}

          {/* ── Divider ── */}
          <div style={styles.divider} />

          {/* ── Actions ── */}
          <div style={styles.actions}>
            {/* Delete (edit mode only) */}
            {isEditing && onDelete && (
              <button
                onClick={onDelete}
                style={styles.deleteBtn}
                aria-label="Supprimer le hotspot"
              >
                <svg width="12" height="12" viewBox="0 0 14 16" fill="none" aria-hidden="true">
                  <path
                    d="M1 4h12M5 4V2h4v2M3 4l1 10h6l1-10"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                Supprimer
              </button>
            )}

            <div style={styles.actionsPrimary}>
              <button onClick={onClose} style={styles.cancelBtn}>
                Annuler
              </button>
              <button
                onClick={handleSave}
                disabled={!isNav && title.trim() === ""}
                style={{
                  ...styles.saveBtn,
                  ...((!isNav && title.trim() === "") ? styles.saveBtnDisabled : {}),
                }}
              >
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/* ─── STYLES ─────────────────────────────────────────────── */

const styles: Record<string, React.CSSProperties> = {
  accentLine: {
    height: 1,
    background:
      "linear-gradient(90deg, transparent, oklch(50% 0.13 72) 30%, oklch(56% 0.06 70) 60%, transparent)",
    borderRadius: "4px 4px 0 0",
  },

  card: {
    background: "oklch(100% 0 0 / 0.97)",
    border: "1px solid oklch(88% 0.012 75)",
    borderTop: "none",
    borderRadius: "0 0 var(--radius-md, 12px) var(--radius-md, 12px)",
    boxShadow:
      "0 16px 48px oklch(25% 0.008 70 / 0.18), 0 4px 12px oklch(25% 0.008 70 / 0.08)",
    backdropFilter: "blur(24px)",
    overflow: "hidden",
  },

  header: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    padding: "14px 16px 10px",
    borderBottom: "1px solid oklch(93% 0.008 80)",
  },

  headerLeft: {
    display: "flex",
    flexDirection: "column",
    gap: 3,
  },

  eyebrow: {
    fontFamily: "var(--font-body, system-ui)",
    fontSize: 11,
    fontWeight: 500,
    letterSpacing: "0.07em",
    textTransform: "uppercase" as const,
    color: "var(--accent, oklch(50% 0.13 72))",
  },

  coords: {
    fontFamily: "var(--font-mono, monospace)",
    fontSize: 10,
    color: "var(--muted, oklch(55% 0.010 65))",
    letterSpacing: "0.04em",
  },

  closeBtn: {
    width: 24,
    height: 24,
    borderRadius: "50%",
    background: "oklch(96% 0.007 80)",
    border: "1px solid oklch(88% 0.012 75)",
    color: "var(--muted, oklch(55% 0.010 65))",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    transition: "color 0.15s, background 0.15s",
    flexShrink: 0,
    marginTop: 1,
  },

  section: {
    padding: "12px 16px",
    borderBottom: "1px solid oklch(96% 0.006 80)",
  },

  fieldLabel: {
    display: "block",
    fontSize: 10,
    fontWeight: 500,
    letterSpacing: "0.08em",
    textTransform: "uppercase" as const,
    color: "var(--muted, oklch(55% 0.010 65))",
    marginBottom: 8,
    fontFamily: "var(--font-body, system-ui)",
  },

  pillRow: {
    display: "flex",
    flexWrap: "wrap" as const,
    gap: 5,
  },

  typePill: {
    padding: "4px 10px",
    borderRadius: 20,
    border: "1px solid",
    fontSize: 11,
    fontFamily: "var(--font-body, system-ui)",
    fontWeight: 500,
    letterSpacing: "0.03em",
    cursor: "pointer",
    transition: "all 0.15s",
    lineHeight: 1.4,
  },

  typePillInactive: {
    background: "oklch(96% 0.007 80)",
    borderColor: "oklch(88% 0.012 75)",
    color: "var(--fg-2, oklch(35% 0.012 55))",
  },

  toggleRow: {
    display: "flex",
    gap: 0,
    background: "oklch(96% 0.007 80)",
    borderRadius: 6,
    padding: 2,
    border: "1px solid oklch(90% 0.010 78)",
  },

  modeTab: {
    flex: 1,
    padding: "5px 0",
    borderRadius: 4,
    border: "1px solid transparent",
    fontSize: 11.5,
    fontFamily: "var(--font-body, system-ui)",
    fontWeight: 500,
    letterSpacing: "0.03em",
    cursor: "pointer",
    transition: "all 0.15s",
    textAlign: "center" as const,
  },

  modeTabActive: {
    background: "oklch(100% 0 0)",
    borderColor: "oklch(88% 0.012 75)",
    color: "var(--fg, oklch(15% 0.015 55))",
    boxShadow: "0 1px 4px oklch(60% 0.008 70 / 0.10)",
  },

  modeTabInactive: {
    background: "transparent",
    borderColor: "transparent",
    color: "var(--muted, oklch(55% 0.010 65))",
  },

  input: {
    width: "100%",
    padding: "8px 10px",
    background: "oklch(97.5% 0.005 80)",
    border: "1px solid oklch(88% 0.012 75)",
    borderRadius: 6,
    fontSize: 13,
    fontFamily: "var(--font-body, system-ui)",
    color: "var(--fg, oklch(15% 0.015 55))",
    outline: "none",
    transition: "border-color 0.15s, box-shadow 0.15s",
    boxSizing: "border-box" as const,
  },

  textarea: {
    width: "100%",
    padding: "8px 10px",
    background: "oklch(97.5% 0.005 80)",
    border: "1px solid oklch(88% 0.012 75)",
    borderRadius: 6,
    fontSize: 12.5,
    fontFamily: "var(--font-body, system-ui)",
    color: "var(--fg, oklch(15% 0.015 55))",
    outline: "none",
    resize: "vertical" as const,
    lineHeight: 1.6,
    minHeight: 70,
    boxSizing: "border-box" as const,
    transition: "border-color 0.15s",
  },

  charCount: {
    textAlign: "right" as const,
    fontSize: 10,
    color: "var(--muted, oklch(55% 0.010 65))",
    marginTop: 4,
    fontFamily: "var(--font-mono, monospace)",
    fontVariantNumeric: "tabular-nums",
  },

  selectWrapper: {
    position: "relative" as const,
    display: "flex",
    alignItems: "center",
  },

  select: {
    width: "100%",
    padding: "8px 32px 8px 10px",
    background: "oklch(97.5% 0.005 80)",
    border: "1px solid oklch(88% 0.012 75)",
    borderRadius: 6,
    fontSize: 13,
    fontFamily: "var(--font-body, system-ui)",
    color: "var(--fg, oklch(15% 0.015 55))",
    outline: "none",
    appearance: "none" as const,
    cursor: "pointer",
    transition: "border-color 0.15s",
  },

  selectChevron: {
    position: "absolute" as const,
    right: 10,
    color: "var(--muted, oklch(55% 0.010 65))",
    pointerEvents: "none" as const,
  },

  emptyHint: {
    fontSize: 12,
    color: "var(--muted, oklch(55% 0.010 65))",
    fontStyle: "italic",
  },

  divider: {
    height: 1,
    background: "oklch(93% 0.008 80)",
    margin: "0 16px",
  },

  actions: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "12px 16px",
    gap: 8,
  },

  actionsPrimary: {
    display: "flex",
    gap: 6,
    marginLeft: "auto",
  },

  cancelBtn: {
    padding: "7px 14px",
    borderRadius: 6,
    border: "1px solid oklch(88% 0.012 75)",
    background: "oklch(96% 0.007 80)",
    color: "var(--fg-2, oklch(35% 0.012 55))",
    fontSize: 12,
    fontFamily: "var(--font-body, system-ui)",
    fontWeight: 500,
    letterSpacing: "0.02em",
    cursor: "pointer",
    transition: "background 0.15s",
  },

  saveBtn: {
    padding: "7px 16px",
    borderRadius: 6,
    border: "1px solid oklch(50% 0.13 72 / 0.35)",
    background: "oklch(50% 0.13 72 / 0.10)",
    color: "var(--accent, oklch(50% 0.13 72))",
    fontSize: 12,
    fontFamily: "var(--font-body, system-ui)",
    fontWeight: 500,
    letterSpacing: "0.02em",
    cursor: "pointer",
    transition: "background 0.15s, box-shadow 0.15s",
  },

  saveBtnDisabled: {
    opacity: 0.4,
    cursor: "not-allowed",
  },

  deleteBtn: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "7px 12px",
    borderRadius: 6,
    border: "1px solid oklch(45% 0.22 25 / 0.25)",
    background: "oklch(45% 0.22 25 / 0.06)",
    color: "var(--danger, oklch(45% 0.22 25))",
    fontSize: 12,
    fontFamily: "var(--font-body, system-ui)",
    fontWeight: 500,
    letterSpacing: "0.02em",
    cursor: "pointer",
    transition: "background 0.15s",
  },
};
