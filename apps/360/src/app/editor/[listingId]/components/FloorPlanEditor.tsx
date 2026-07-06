"use client";

import React, {
  useMemo,
  useState,
  useRef,
  useCallback,
  useEffect,
} from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface FloorRoom {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  floor: number;
  color?: string;
  surfaceM2?: number;
}

export interface FloorPlanEditorProps {
  rooms: { id: string; name: string; surfaceM2: number | null }[];
  listingTitle: string;
  listingDescription?: string;
  onSave: (plan: FloorRoom[]) => void;
  apiBase: string;
}

// Internal drag state
interface DragState {
  type: "move" | "resize";
  roomId: string;
  startX: number;
  startY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
}

// AI suggestion response shape
interface AISuggestResponse {
  rooms: FloorRoom[];
}

// ─── Constants ────────────────────────────────────────────────────────────────

const SVG_W = 600;
const SVG_H = 400;
const ROOM_W = 150;
const ROOM_H = 100;
const COLS = 3;
const GAP_X = 20;
const GAP_Y = 20;
const MARGIN_X = 30;
const MARGIN_Y = 30;
const RESIZE_HANDLE = 8;
const MIN_ROOM_W = 60;
const MIN_ROOM_H = 40;

const WARM_PALETTE: string[] = [
  "#D4956A", // terracotta
  "#8FA68E", // sage
  "#7B9CB8", // dusty blue
  "#C8AA6E", // ochre
  "#A07868", // sienna
  "#6B9090", // teal slate
  "#B8876E", // canyon
  "#8B9E7A", // moss
  "#9BAAC0", // periwinkle
  "#C8956A", // amber clay
  "#7A8F7A", // fern
  "#A09070", // sand
];

const FLOOR_LABELS: Record<number, string> = {
  0: "RDC",
  1: "Étage 1",
  2: "Étage 2",
  3: "Étage 3",
};

function floorLabel(floor: number): string {
  return FLOOR_LABELS[floor] ?? `Étage ${floor}`;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildInitialRooms(
  rooms: { id: string; name: string; surfaceM2: number | null }[]
): FloorRoom[] {
  return rooms.map((r, i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    return {
      id: r.id,
      name: r.name,
      x: MARGIN_X + col * (ROOM_W + GAP_X),
      y: MARGIN_Y + row * (ROOM_H + GAP_Y),
      w: ROOM_W,
      h: ROOM_H,
      floor: 0,
      color: WARM_PALETTE[i % WARM_PALETTE.length],
      surfaceM2: r.surfaceM2 ?? undefined,
    };
  });
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function svgPoint(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number
): { x: number; y: number } {
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return { x: clientX, y: clientY };
  const transformed = pt.matrixTransform(ctm.inverse());
  return { x: transformed.x, y: transformed.y };
}

// ─── Surface badge area estimate ─────────────────────────────────────────────
// 1 SVG unit ≈ 0.04 m² (calibration: 150×100 room ≈ 6 m² salon)
const PX_TO_M2 = 0.04;

function estimateM2(w: number, h: number): string {
  return ((w * h * PX_TO_M2)).toFixed(1);
}

// ─── Sub-components ──────────────────────────────────────────────────────────

interface RoomRectProps {
  room: FloorRoom;
  isSelected: boolean;
  isEditing: boolean;
  editValue: string;
  onMouseDown: (e: React.MouseEvent<SVGRectElement>, roomId: string) => void;
  onResizeMouseDown: (e: React.MouseEvent<SVGRectElement>, roomId: string) => void;
  onClick: (roomId: string) => void;
  onLabelChange: (val: string) => void;
  onLabelBlur: () => void;
}

function RoomRect({
  room,
  isSelected,
  isEditing,
  editValue,
  onMouseDown,
  onResizeMouseDown,
  onClick,
  onLabelChange,
  onLabelBlur,
}: RoomRectProps) {
  const baseColor = room.color ?? "#D4956A";
  const fillOpacity = isSelected ? 0.28 : 0.18;
  const strokeColor = isSelected ? "oklch(50% 0.13 72)" : baseColor;
  const strokeWidth = isSelected ? 2 : 1.5;

  return (
    <g
      style={{ cursor: "grab" }}
      onClick={() => onClick(room.id)}
    >
      {/* Shadow */}
      <rect
        x={room.x + 3}
        y={room.y + 3}
        width={room.w}
        height={room.h}
        rx={4}
        fill="oklch(30% 0.008 70)"
        opacity={0.08}
        style={{ pointerEvents: "none" }}
      />

      {/* Main room body */}
      <rect
        x={room.x}
        y={room.y}
        width={room.w}
        height={room.h}
        rx={4}
        fill={baseColor}
        fillOpacity={fillOpacity}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        style={{ cursor: "grab", userSelect: "none" }}
        onMouseDown={(e) => onMouseDown(e, room.id)}
      />

      {/* Selected gold top accent bar */}
      {isSelected && (
        <rect
          x={room.x + 4}
          y={room.y}
          width={room.w - 8}
          height={2}
          rx={1}
          fill="oklch(50% 0.13 72)"
          style={{ pointerEvents: "none" }}
        />
      )}

      {/* Room name — foreignObject for editable input */}
      {isEditing ? (
        <foreignObject
          x={room.x + 6}
          y={room.y + room.h / 2 - 14}
          width={room.w - 12}
          height={28}
          style={{ pointerEvents: "all" }}
        >
          <input
            value={editValue}
            onChange={(e) => onLabelChange(e.target.value)}
            onBlur={onLabelBlur}
            autoFocus
            style={{
              width: "100%",
              background: "oklch(100% 0 0 / 0.92)",
              border: "1px solid oklch(50% 0.13 72 / 0.50)",
              borderRadius: "3px",
              padding: "2px 6px",
              fontSize: "12px",
              fontFamily: "var(--font-body, system-ui, sans-serif)",
              color: "oklch(15% 0.015 55)",
              outline: "none",
              textAlign: "center",
            }}
          />
        </foreignObject>
      ) : (
        <text
          x={room.x + room.w / 2}
          y={room.y + room.h / 2 - 4}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={11}
          fontFamily="var(--font-body, system-ui, sans-serif)"
          fill={isSelected ? "oklch(35% 0.012 55)" : "oklch(35% 0.012 55)"}
          fontWeight={isSelected ? "600" : "500"}
          letterSpacing="0.03em"
          style={{ pointerEvents: "none", userSelect: "none" }}
        >
          {room.name}
        </text>
      )}

      {/* Surface badge */}
      {!isEditing && (
        <g style={{ pointerEvents: "none" }}>
          <rect
            x={room.x + room.w - 52}
            y={room.y + room.h - 20}
            width={48}
            height={16}
            rx={4}
            fill="oklch(15% 0.015 55)"
            fillOpacity={0.60}
          />
          <text
            x={room.x + room.w - 28}
            y={room.y + room.h - 12}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={9}
            fontFamily="var(--font-mono, 'Courier New', monospace)"
            fill="oklch(96% 0.007 80)"
            letterSpacing="0.01em"
          >
            {room.surfaceM2 != null ? `${room.surfaceM2} m²` : `${estimateM2(room.w, room.h)} m²`}
          </text>
        </g>
      )}

      {/* Resize handle (bottom-right) */}
      {isSelected && (
        <rect
          x={room.x + room.w - RESIZE_HANDLE}
          y={room.y + room.h - RESIZE_HANDLE}
          width={RESIZE_HANDLE}
          height={RESIZE_HANDLE}
          rx={2}
          fill="oklch(50% 0.13 72)"
          stroke="oklch(100% 0 0)"
          strokeWidth={1}
          style={{ cursor: "se-resize" }}
          onMouseDown={(e) => onResizeMouseDown(e, room.id)}
        />
      )}

      {/* Corner dot decoration (top-left) */}
      <circle
        cx={room.x + 8}
        cy={room.y + 8}
        r={2}
        fill={baseColor}
        opacity={0.7}
        style={{ pointerEvents: "none" }}
      />
    </g>
  );
}

// ─── Skeleton loader ──────────────────────────────────────────────────────────

function SkeletonOverlay() {
  const rects = [
    { x: 30, y: 30, w: 160, h: 110 },
    { x: 210, y: 30, w: 160, h: 110 },
    { x: 390, y: 30, w: 160, h: 110 },
    { x: 30, y: 160, w: 240, h: 110 },
    { x: 290, y: 160, w: 140, h: 110 },
    { x: 30, y: 290, w: 180, h: 90 },
    { x: 230, y: 290, w: 120, h: 90 },
  ];

  return (
    <g>
      <defs>
        <linearGradient id="skel-grad" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor="oklch(88% 0.012 75)" stopOpacity={1} />
          <stop offset="50%" stopColor="oklch(93% 0.008 80)" stopOpacity={1} />
          <stop offset="100%" stopColor="oklch(88% 0.012 75)" stopOpacity={1} />
          <animateTransform
            attributeName="gradientTransform"
            type="translate"
            from="-1 0"
            to="2 0"
            dur="1.4s"
            repeatCount="indefinite"
          />
        </linearGradient>
      </defs>
      {rects.map((r, i) => (
        <rect
          // biome-ignore lint: index key acceptable for static skeleton
          key={i}
          x={r.x}
          y={r.y}
          width={r.w}
          height={r.h}
          rx={4}
          fill="url(#skel-grad)"
          opacity={0.7}
        />
      ))}
    </g>
  );
}

// ─── Grid background ─────────────────────────────────────────────────────────

function GridBackground() {
  return (
    <g style={{ pointerEvents: "none" }}>
      <defs>
        <pattern id="grid-minor" width={20} height={20} patternUnits="userSpaceOnUse">
          <path
            d="M 20 0 L 0 0 0 20"
            fill="none"
            stroke="oklch(88% 0.012 75)"
            strokeWidth={0.5}
            strokeOpacity={0.6}
          />
        </pattern>
        <pattern id="grid-major" width={100} height={100} patternUnits="userSpaceOnUse">
          <rect width={100} height={100} fill="url(#grid-minor)" />
          <path
            d="M 100 0 L 0 0 0 100"
            fill="none"
            stroke="oklch(82% 0.012 75)"
            strokeWidth={1}
            strokeOpacity={0.5}
          />
        </pattern>
      </defs>
      <rect width={SVG_W} height={SVG_H} fill="url(#grid-major)" />
    </g>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function FloorPlanEditor({
  rooms: initialRooms,
  listingTitle,
  listingDescription,
  onSave,
  apiBase,
}: FloorPlanEditorProps) {
  // ── Floor state ─────────────────────────────────────────────────────────────
  const [floors, setFloors] = useState<number[]>([0]);
  const [currentFloor, setCurrentFloor] = useState<number>(0);

  // ── Room state: keyed by floor ───────────────────────────────────────────
  const [floorRooms, setFloorRooms] = useState<Record<number, FloorRoom[]>>({
    0: buildInitialRooms(initialRooms),
  });

  // ── UI state ─────────────────────────────────────────────────────────────
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>("");
  const [isAILoading, setIsAILoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [saveFlash, setSaveFlash] = useState<boolean>(false);

  // ── Drag state ───────────────────────────────────────────────────────────
  const dragRef = useRef<DragState | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const currentRooms: FloorRoom[] = useMemo(
    () => floorRooms[currentFloor] ?? [],
    [floorRooms, currentFloor],
  );

  const setCurrentRooms = useCallback(
    (updater: (prev: FloorRoom[]) => FloorRoom[]) => {
      setFloorRooms((prev) => ({
        ...prev,
        [currentFloor]: updater(prev[currentFloor] ?? []),
      }));
    },
    [currentFloor]
  );

  // ── Floor management ─────────────────────────────────────────────────────

  const addFloor = useCallback(() => {
    const next = floors.length;
    setFloors((prev) => [...prev, next]);
    setFloorRooms((prev) => ({ ...prev, [next]: [] }));
    setCurrentFloor(next);
    setSelectedId(null);
    setEditingId(null);
  }, [floors]);

  // ── Room management ──────────────────────────────────────────────────────

  const addRoom = useCallback(() => {
    const id = `room-${Date.now()}`;
    const colorIndex = currentRooms.length % WARM_PALETTE.length;
    const newRoom: FloorRoom = {
      id,
      name: "Pièce",
      x: SVG_W / 2 - ROOM_W / 2,
      y: SVG_H / 2 - ROOM_H / 2,
      w: ROOM_W,
      h: ROOM_H,
      floor: currentFloor,
      color: WARM_PALETTE[colorIndex],
    };
    setCurrentRooms((prev) => [...prev, newRoom]);
    setSelectedId(id);
    setEditingId(id);
    setEditValue("Pièce");
  }, [currentFloor, currentRooms.length, setCurrentRooms]);

  // ── Drag handlers ────────────────────────────────────────────────────────

  const handleRoomMouseDown = useCallback(
    (e: React.MouseEvent<SVGRectElement>, roomId: string) => {
      e.stopPropagation();
      if (!svgRef.current) return;
      const pt = svgPoint(svgRef.current, e.clientX, e.clientY);
      const room = currentRooms.find((r) => r.id === roomId);
      if (!room) return;
      dragRef.current = {
        type: "move",
        roomId,
        startX: pt.x,
        startY: pt.y,
        origX: room.x,
        origY: room.y,
        origW: room.w,
        origH: room.h,
      };
      setSelectedId(roomId);
    },
    [currentRooms]
  );

  const handleResizeMouseDown = useCallback(
    (e: React.MouseEvent<SVGRectElement>, roomId: string) => {
      e.stopPropagation();
      if (!svgRef.current) return;
      const pt = svgPoint(svgRef.current, e.clientX, e.clientY);
      const room = currentRooms.find((r) => r.id === roomId);
      if (!room) return;
      dragRef.current = {
        type: "resize",
        roomId,
        startX: pt.x,
        startY: pt.y,
        origX: room.x,
        origY: room.y,
        origW: room.w,
        origH: room.h,
      };
    },
    [currentRooms]
  );

  const handleSVGMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!dragRef.current || !svgRef.current) return;
      const pt = svgPoint(svgRef.current, e.clientX, e.clientY);
      const ds = dragRef.current;
      const dx = pt.x - ds.startX;
      const dy = pt.y - ds.startY;

      setCurrentRooms((prev) =>
        prev.map((r) => {
          if (r.id !== ds.roomId) return r;
          if (ds.type === "move") {
            return {
              ...r,
              x: clamp(ds.origX + dx, 0, SVG_W - r.w),
              y: clamp(ds.origY + dy, 0, SVG_H - r.h),
            };
          }
          // resize
          const newW = clamp(ds.origW + dx, MIN_ROOM_W, SVG_W - r.x);
          const newH = clamp(ds.origH + dy, MIN_ROOM_H, SVG_H - r.y);
          return { ...r, w: newW, h: newH };
        })
      );
    },
    [setCurrentRooms]
  );

  const handleSVGMouseUp = useCallback(() => {
    dragRef.current = null;
  }, []);

  // ── Room click / label editing ───────────────────────────────────────────

  const commitEdit = useCallback(() => {
    if (!editingId) return;
    setCurrentRooms((prev) =>
      prev.map((r) =>
        r.id === editingId ? { ...r, name: editValue.trim() || r.name } : r
      )
    );
    setEditingId(null);
  }, [editingId, editValue, setCurrentRooms]);

  const handleLabelBlur = useCallback(() => {
    commitEdit();
  }, [commitEdit]);

  const handleSVGClick = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    // Click on canvas background deselects
    if (e.target === svgRef.current || (e.target as SVGElement).tagName === "rect") {
      // Only deselect if clicking the background patterns
      const target = e.target as SVGElement;
      if (
        target === svgRef.current ||
        target.getAttribute("fill")?.includes("url(#grid")
      ) {
        setSelectedId(null);
        if (editingId) commitEdit();
      }
    }
  }, [editingId, commitEdit]);

  const handleRoomClick = useCallback(
    (roomId: string) => {
      if (selectedId === roomId && !editingId) {
        // Second click → edit
        const room = currentRooms.find((r) => r.id === roomId);
        if (room) {
          setEditingId(roomId);
          setEditValue(room.name);
        }
      } else {
        setSelectedId(roomId);
        if (editingId && editingId !== roomId) commitEdit();
      }
    },
    [selectedId, editingId, currentRooms, commitEdit]
  );

  // ── Global mouse up (handles drag ending outside SVG) ────────────────────
  useEffect(() => {
    const up = () => { dragRef.current = null; };
    window.addEventListener("mouseup", up);
    return () => window.removeEventListener("mouseup", up);
  }, []);

  // ── AI Suggestion ────────────────────────────────────────────────────────

  const handleAISuggest = useCallback(async () => {
    setIsAILoading(true);
    setAiError(null);
    try {
      const res = await fetch(`${apiBase}/ai/suggest-floorplan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingTitle,
          listingDescription,
          rooms: initialRooms,
          floor: currentFloor,
          canvasW: SVG_W,
          canvasH: SVG_H,
        }),
      });
      if (!res.ok) throw new Error(`Erreur ${res.status}`);
      const data: AISuggestResponse = await res.json();
      const suggested = data.rooms.map((r, i) => ({
        ...r,
        floor: currentFloor,
        color: r.color ?? WARM_PALETTE[i % WARM_PALETTE.length],
      }));
      setCurrentRooms(() => suggested);
      setSelectedId(null);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : "Échec de la suggestion IA"
      );
    } finally {
      setIsAILoading(false);
    }
  }, [apiBase, listingTitle, listingDescription, initialRooms, currentFloor, setCurrentRooms]);

  // ── Save ─────────────────────────────────────────────────────────────────

  const handleSave = useCallback(() => {
    if (editingId) commitEdit();
    // Collect all rooms across all floors
    const allRooms: FloorRoom[] = Object.values(floorRooms).flat();
    onSave(allRooms);
    setSaveFlash(true);
    setTimeout(() => setSaveFlash(false), 2000);
  }, [editingId, commitEdit, floorRooms, onSave]);

  // ── Delete selected room ─────────────────────────────────────────────────

  const handleDeleteSelected = useCallback(() => {
    if (!selectedId) return;
    setCurrentRooms((prev) => prev.filter((r) => r.id !== selectedId));
    setSelectedId(null);
    setEditingId(null);
  }, [selectedId, setCurrentRooms]);

  // ── Keyboard shortcuts ───────────────────────────────────────────────────

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Delete" || e.key === "Backspace") {
        const active = document.activeElement;
        if (active?.tagName === "INPUT") return;
        handleDeleteSelected();
      }
      if (e.key === "Escape") {
        if (editingId) commitEdit();
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleDeleteSelected, editingId, commitEdit]);

  // ─────────────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div style={styles.panel}>
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div style={styles.header}>
        <div>
          <p style={styles.headerEyebrow}>Plan d&apos;étage</p>
          <h2 style={styles.headerTitle}>{listingTitle}</h2>
        </div>
        <button
          type="button"
          onClick={handleSave}
          style={{
            ...styles.btnPrimary,
            ...(saveFlash ? styles.btnFlash : {}),
          }}
        >
          {saveFlash ? "✓ Enregistré" : "Enregistrer ce plan"}
        </button>
      </div>

      {/* ── Scrollable body ────────────────────────────────────────────── */}
      <div style={styles.body}>
        {/* ── Floor tabs ─────────────────────────────────────────────── */}
        <div style={styles.floorTabs}>
          {floors.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                if (editingId) commitEdit();
                setCurrentFloor(f);
                setSelectedId(null);
              }}
              style={{
                ...styles.floorTab,
                ...(currentFloor === f ? styles.floorTabActive : {}),
              }}
            >
              {floorLabel(f)}
            </button>
          ))}
          {floors.length < 4 && (
            <button
              type="button"
              onClick={addFloor}
              style={styles.floorTabAdd}
            >
              + Ajouter étage
            </button>
          )}
        </div>

        {/* ── Action bar ─────────────────────────────────────────────── */}
        <div style={styles.actionBar}>
          <button type="button" onClick={addRoom} style={styles.btnSecondary}>
            <span style={styles.btnIcon}>+</span>
            Ajouter pièce
          </button>
          <button
            type="button"
            onClick={handleAISuggest}
            disabled={isAILoading}
            style={{
              ...styles.btnAI,
              ...(isAILoading ? styles.btnDisabled : {}),
            }}
          >
            <span style={styles.sparkle}>✦</span>
            {isAILoading ? "Génération…" : "Suggérer via IA"}
          </button>
          {selectedId && (
            <button
              type="button"
              onClick={handleDeleteSelected}
              style={styles.btnDanger}
              title="Supprimer la pièce sélectionnée (Suppr)"
            >
              ✕
            </button>
          )}
        </div>

        {/* ── AI error ───────────────────────────────────────────────── */}
        {aiError && (
          <div style={styles.errorBanner}>
            <span style={styles.errorIcon}>⚠</span>
            {aiError}
          </div>
        )}

        {/* ── SVG canvas ─────────────────────────────────────────────── */}
        <div style={styles.canvasWrapper}>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            width="100%"
            style={styles.svg}
            onMouseMove={handleSVGMouseMove}
            onMouseUp={handleSVGMouseUp}
            onClick={handleSVGClick}
          >
            {/* Canvas background */}
            <rect
              width={SVG_W}
              height={SVG_H}
              fill="oklch(100% 0 0)"
              rx={0}
            />
            <GridBackground />

            {/* Compass rose (top-right) */}
            <g transform="translate(566, 34)" style={{ pointerEvents: "none" }}>
              <circle cx={0} cy={0} r={14} fill="none" stroke="oklch(88% 0.012 75)" strokeWidth={1} />
              <text
                x={0} y={-4}
                textAnchor="middle" dominantBaseline="middle"
                fontSize={9} fontFamily="var(--font-body, system-ui)" fill="oklch(55% 0.010 65)"
                fontWeight="600" letterSpacing="0.06em"
              >
                N
              </text>
              <polygon points="0,-11 3,0 0,-2 -3,0" fill="oklch(50% 0.13 72)" />
              <polygon points="0,11 3,0 0,2 -3,0" fill="oklch(78% 0.012 75)" />
            </g>

            {/* Scale bar (bottom-left) */}
            <g transform="translate(20, 385)" style={{ pointerEvents: "none" }}>
              <line x1={0} y1={0} x2={50} y2={0} stroke="oklch(78% 0.012 75)" strokeWidth={1} />
              <line x1={0} y1={-4} x2={0} y2={4} stroke="oklch(78% 0.012 75)" strokeWidth={1} />
              <line x1={50} y1={-4} x2={50} y2={4} stroke="oklch(78% 0.012 75)" strokeWidth={1} />
              <text
                x={25} y={-7}
                textAnchor="middle"
                fontSize={7} fontFamily="var(--font-mono, 'Courier New', monospace)"
                fill="oklch(55% 0.010 65)"
              >
                5 m
              </text>
            </g>

            {/* AI loading skeleton */}
            {isAILoading && <SkeletonOverlay />}

            {/* Rooms */}
            {!isAILoading &&
              currentRooms.map((room) => (
                <RoomRect
                  key={room.id}
                  room={room}
                  isSelected={selectedId === room.id}
                  isEditing={editingId === room.id}
                  editValue={editValue}
                  onMouseDown={handleRoomMouseDown}
                  onResizeMouseDown={handleResizeMouseDown}
                  onClick={handleRoomClick}
                  onLabelChange={setEditValue}
                  onLabelBlur={handleLabelBlur}
                />
              ))}

            {/* Empty state */}
            {!isAILoading && currentRooms.length === 0 && (
              <g style={{ pointerEvents: "none" }}>
                <text
                  x={SVG_W / 2}
                  y={SVG_H / 2 - 10}
                  textAnchor="middle"
                  fontSize={13}
                  fontFamily="var(--font-body, system-ui)"
                  fill="oklch(78% 0.012 75)"
                  letterSpacing="0.03em"
                >
                  Cet étage est vide
                </text>
                <text
                  x={SVG_W / 2}
                  y={SVG_H / 2 + 12}
                  textAnchor="middle"
                  fontSize={11}
                  fontFamily="var(--font-body, system-ui)"
                  fill="oklch(82% 0.012 75)"
                >
                  Ajoutez une pièce ou lancez la suggestion IA
                </text>
              </g>
            )}
          </svg>
        </div>

        {/* ── Room list legend ──────────────────────────────────────── */}
        {currentRooms.length > 0 && (
          <div style={styles.legend}>
            <p style={styles.legendTitle}>
              {floorLabel(currentFloor)} — {currentRooms.length} pièce{currentRooms.length > 1 ? "s" : ""}
            </p>
            <div style={styles.legendItems}>
              {currentRooms.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedId(r.id)}
                  style={{
                    ...styles.legendItem,
                    ...(selectedId === r.id ? styles.legendItemActive : {}),
                  }}
                >
                  <span
                    style={{
                      ...styles.legendDot,
                      background: r.color ?? "#D4956A",
                    }}
                  />
                  <span style={styles.legendName}>{r.name}</span>
                  <span style={styles.legendArea}>
                    {r.surfaceM2 != null ? `${r.surfaceM2} m²` : `${estimateM2(r.w, r.h)} m²`}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ── Keyboard hint ────────────────────────────────────────── */}
        <p style={styles.hint}>
          Cliquer pour sélectionner · Double-cliquer pour renommer · Suppr pour effacer · Glisser le coin ▣ pour redimensionner
        </p>
      </div>
    </div>
  );
}

// ─── Styles (inline, using CSS custom properties from globals.css) ────────────

const styles: Record<string, React.CSSProperties> = {
  panel: {
    display: "flex",
    flexDirection: "column",
    maxHeight: "calc(100vh - 130px)",
    background: "var(--surface, #fff)",
    borderRadius: "var(--radius-md, 12px)",
    border: "1px solid var(--border, #e0ddd6)",
    overflow: "hidden",
    fontFamily: "var(--font-body, system-ui, sans-serif)",
    boxShadow: "0 4px 32px oklch(30% 0.008 70 / 0.10)",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "18px 22px 14px",
    borderBottom: "1px solid var(--border, #e0ddd6)",
    background: "var(--surface, #fff)",
    flexShrink: 0,
    position: "relative",
  },
  headerEyebrow: {
    fontSize: "9px",
    letterSpacing: "0.10em",
    textTransform: "uppercase" as const,
    color: "var(--accent, #c9a84c)",
    marginBottom: "4px",
    fontWeight: 500,
  },
  headerTitle: {
    fontFamily: "var(--font-display, Georgia, serif)",
    fontSize: "20px",
    fontWeight: 400,
    color: "var(--fg, #1a1a18)",
    letterSpacing: "0.01em",
    lineHeight: 1.2,
    margin: 0,
  },
  body: {
    overflowY: "auto" as const,
    flex: 1,
    padding: "16px 18px 20px",
    display: "flex",
    flexDirection: "column" as const,
    gap: "14px",
  },
  floorTabs: {
    display: "flex",
    gap: "6px",
    flexWrap: "wrap" as const,
    flexShrink: 0,
  },
  floorTab: {
    padding: "6px 16px",
    borderRadius: "20px",
    border: "1px solid var(--border, #e0ddd6)",
    background: "var(--surface-2, #f6f4f0)",
    color: "var(--muted, #8a8880)",
    fontSize: "12px",
    letterSpacing: "0.04em",
    cursor: "pointer",
    transition: "all 0.18s",
    fontFamily: "var(--font-body, system-ui)",
    outline: "none",
  },
  floorTabActive: {
    background: "oklch(50% 0.13 72 / 0.10)",
    borderColor: "oklch(50% 0.13 72 / 0.40)",
    color: "var(--accent, #c9a84c)",
    fontWeight: 600,
  },
  floorTabAdd: {
    padding: "6px 14px",
    borderRadius: "20px",
    border: "1px dashed var(--border-2, #c8c5be)",
    background: "transparent",
    color: "var(--muted, #8a8880)",
    fontSize: "12px",
    letterSpacing: "0.03em",
    cursor: "pointer",
    transition: "all 0.18s",
    fontFamily: "var(--font-body, system-ui)",
    outline: "none",
  },
  actionBar: {
    display: "flex",
    gap: "8px",
    alignItems: "center",
    flexShrink: 0,
  },
  btnPrimary: {
    padding: "9px 20px",
    borderRadius: "var(--radius-sm, 6px)",
    border: "1px solid oklch(50% 0.13 72 / 0.50)",
    background: "oklch(50% 0.13 72 / 0.12)",
    color: "var(--accent, #c9a84c)",
    fontSize: "12.5px",
    fontWeight: 600,
    letterSpacing: "0.04em",
    cursor: "pointer",
    transition: "all 0.18s",
    fontFamily: "var(--font-body, system-ui)",
    whiteSpace: "nowrap" as const,
    outline: "none",
  },
  btnFlash: {
    background: "oklch(40% 0.18 145 / 0.12)",
    borderColor: "oklch(40% 0.18 145 / 0.40)",
    color: "oklch(40% 0.18 145)",
  },
  btnSecondary: {
    padding: "8px 16px",
    borderRadius: "var(--radius-sm, 6px)",
    border: "1px solid var(--border, #e0ddd6)",
    background: "var(--surface-2, #f6f4f0)",
    color: "var(--fg-2, #4a4a46)",
    fontSize: "12px",
    letterSpacing: "0.03em",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "6px",
    transition: "all 0.18s",
    fontFamily: "var(--font-body, system-ui)",
    outline: "none",
  },
  btnAI: {
    padding: "8px 16px",
    borderRadius: "var(--radius-sm, 6px)",
    border: "1px solid oklch(50% 0.13 72 / 0.30)",
    background: "oklch(50% 0.13 72 / 0.08)",
    color: "var(--accent, #c9a84c)",
    fontSize: "12px",
    letterSpacing: "0.04em",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "6px",
    transition: "all 0.18s",
    fontFamily: "var(--font-body, system-ui)",
    outline: "none",
  },
  btnDisabled: {
    opacity: 0.55,
    cursor: "not-allowed",
  },
  btnDanger: {
    padding: "8px 12px",
    borderRadius: "var(--radius-sm, 6px)",
    border: "1px solid oklch(45% 0.22 25 / 0.30)",
    background: "oklch(45% 0.22 25 / 0.07)",
    color: "var(--danger, #c0392b)",
    fontSize: "13px",
    cursor: "pointer",
    transition: "all 0.18s",
    fontFamily: "var(--font-body, system-ui)",
    outline: "none",
    marginLeft: "auto",
  },
  btnIcon: {
    fontSize: "16px",
    lineHeight: 1,
    fontWeight: 300,
  },
  sparkle: {
    fontSize: "11px",
  },
  errorBanner: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "9px 14px",
    borderRadius: "var(--radius-sm, 6px)",
    background: "oklch(45% 0.22 25 / 0.07)",
    border: "1px solid oklch(45% 0.22 25 / 0.22)",
    color: "var(--danger, #c0392b)",
    fontSize: "12px",
    flexShrink: 0,
  },
  errorIcon: {
    fontSize: "13px",
  },
  canvasWrapper: {
    borderRadius: "var(--radius-sm, 6px)",
    border: "1px solid var(--border, #e0ddd6)",
    overflow: "hidden",
    flexShrink: 0,
    background: "#fff",
    boxShadow: "inset 0 0 0 1px oklch(92% 0.008 78)",
  },
  svg: {
    display: "block",
    cursor: "default",
    userSelect: "none",
  },
  legend: {
    flexShrink: 0,
  },
  legendTitle: {
    fontSize: "10px",
    letterSpacing: "0.08em",
    textTransform: "uppercase" as const,
    color: "var(--muted, #8a8880)",
    marginBottom: "8px",
    fontWeight: 500,
  },
  legendItems: {
    display: "flex",
    flexWrap: "wrap" as const,
    gap: "5px",
  },
  legendItem: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    padding: "5px 10px 5px 8px",
    borderRadius: "20px",
    border: "1px solid var(--border, #e0ddd6)",
    background: "var(--surface-2, #f6f4f0)",
    cursor: "pointer",
    transition: "all 0.15s",
    fontFamily: "var(--font-body, system-ui)",
    outline: "none",
  },
  legendItemActive: {
    borderColor: "oklch(50% 0.13 72 / 0.40)",
    background: "oklch(50% 0.13 72 / 0.08)",
  },
  legendDot: {
    width: "8px",
    height: "8px",
    borderRadius: "50%",
    flexShrink: 0,
  },
  legendName: {
    fontSize: "11.5px",
    color: "var(--fg-2, #4a4a46)",
    letterSpacing: "0.02em",
  },
  legendArea: {
    fontSize: "10px",
    color: "var(--muted, #8a8880)",
    fontFamily: "var(--font-mono, 'Courier New', monospace)",
    marginLeft: "2px",
  },
  hint: {
    fontSize: "10.5px",
    color: "var(--muted, #8a8880)",
    letterSpacing: "0.02em",
    lineHeight: 1.5,
    flexShrink: 0,
    paddingTop: "2px",
  },
};
