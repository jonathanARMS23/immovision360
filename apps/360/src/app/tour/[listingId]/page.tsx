import type { TourData } from "@/types/tour";
import TourViewer from "./TourViewer";

const API_BASE = process.env.INTERNAL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

interface PageProps {
  params: Promise<{ listingId: string }>;
}

async function fetchTour(listingId: string): Promise<TourData | null> {
  try {
    const res = await fetch(`${API_BASE}/tours/listing/${listingId}/public`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as TourData;
  } catch {
    return null;
  }
}

function TourUnavailable() {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "18px",
        background: "var(--bg)",
        padding: "24px",
        textAlign: "center",
      }}
    >
      <div
        style={{
          width: "56px",
          height: "56px",
          borderRadius: "50%",
          background: "linear-gradient(135deg, oklch(52% 0.14 72), oklch(44% 0.11 68))",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "var(--font-display)",
          fontSize: "22px",
          color: "oklch(98% 0.004 80)",
          letterSpacing: "0.08em",
        }}
      >
        IV
      </div>
      <div>
        <div
          style={{
            fontSize: "17px",
            fontFamily: "var(--font-display)",
            color: "var(--fg)",
            letterSpacing: "0.02em",
          }}
        >
          Visite virtuelle non disponible pour ce bien
        </div>
        <div style={{ fontSize: "12px", color: "var(--muted)", marginTop: "8px", lineHeight: 1.6 }}>
          Aucune visite 360° n&apos;a été publiée pour cette annonce pour le moment.
        </div>
      </div>
    </div>
  );
}

export default async function PublicTourPage({ params }: PageProps) {
  const { listingId } = await params;
  const tourData = await fetchTour(listingId);

  if (!tourData) {
    return <TourUnavailable />;
  }

  return <TourViewer tourData={tourData} />;
}
