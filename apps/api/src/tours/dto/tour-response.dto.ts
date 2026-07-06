export type HotspotType =
  | 'PREMIUM'
  | 'VIEW'
  | 'INFO'
  | 'DEFECT'
  | 'MEASURE'
  | 'FAVORITE';
export type RoomType =
  | 'LIVING'
  | 'BEDROOM'
  | 'KITCHEN'
  | 'BATHROOM'
  | 'DINING'
  | 'OFFICE'
  | 'GARDEN'
  | 'TERRACE'
  | 'GARAGE'
  | 'CELLAR'
  | 'OTHER';
export type TourType = 'PANORAMA' | 'MATTERPORT' | 'R3F' | 'WEBXR';
export type TourStatus = 'DRAFT' | 'PROCESSING' | 'PUBLISHED' | 'ARCHIVED';

export interface HotspotPosition {
  lon: number;
  lat: number;
}

export interface HotspotResponseDto {
  id: string;
  type: HotspotType;
  position: HotspotPosition;
  title: string;
  content: string;
  mediaUrl: string | null;
  linkedRoomId: string | null;
}

export interface RoomResponseDto {
  id: string;
  name: string;
  type: RoomType;
  surfaceM2: number | null;
  orderIndex: number;
  panoramaUrl: string | null;
  thumbnailUrl: string | null;
  description: string | null;
  hotspots: HotspotResponseDto[];
}

export interface TourResponseDto {
  id: string;
  title: string;
  type: TourType;
  status: TourStatus;
  listing: {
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
  };
  rooms: RoomResponseDto[];
}

export class CreateSessionDto {
  visitorProfile?: Record<string, string | number | boolean | null>;
}

export interface SessionResponseDto {
  id: string;
  tourId: string;
  visitorToken: string;
  startedAt: string;
}
