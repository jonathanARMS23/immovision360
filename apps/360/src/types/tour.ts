/* ImmoVision360 — Tour API types */

export type HotspotType = 'PREMIUM' | 'VIEW' | 'INFO' | 'DEFECT' | 'MEASURE' | 'FAVORITE';
export type RoomType = 'LIVING' | 'BEDROOM' | 'KITCHEN' | 'BATHROOM' | 'DINING' | 'OFFICE' | 'GARDEN' | 'TERRACE' | 'GARAGE' | 'CELLAR' | 'OTHER';
export type TourType = 'PANORAMA' | 'MATTERPORT' | 'R3F' | 'WEBXR';
export type TourStatus = 'DRAFT' | 'PROCESSING' | 'PUBLISHED' | 'ARCHIVED';

export interface HotspotPosition {
  lon: number;
  lat: number;
}

export interface HotspotData {
  id: string;
  type: HotspotType;
  position: HotspotPosition;
  title: string;
  content: string;
  mediaUrl: string | null;
  linkedRoomId: string | null;
}

export interface RoomData {
  id: string;
  name: string;
  type: RoomType;
  surfaceM2: number | null;
  orderIndex: number;
  panoramaUrl: string | null;
  thumbnailUrl: string | null;
  description: string | null;
  hotspots: HotspotData[];
}

export interface ListingData {
  id: string;
  title: string;
  price: number;
  surfaceM2: number;
  city: string;
  district: string | null;
  address: string;
  aiScore: number | null;
  features: Record<string, unknown>;
  images: string[];
}

export interface TourData {
  id: string;
  title: string;
  type: TourType;
  status: TourStatus;
  listing: ListingData;
  rooms: RoomData[];
}
