export type RoomType = 'STANDARD' | 'DELUXE' | 'SUITE';

export type DemandLevel = 'LOW' | 'NORMAL' | 'HIGH' | 'PEAK';

export interface DemandLevelMeta {
  level: DemandLevel;
  label: string;
  adjustmentPercent: number;
}

export interface PricingFactor {
  code:
    | 'OCCUPANCY'
    | 'WEEKEND'
    | 'SEASON'
    | 'LAST_MINUTE'
    | 'EARLY_BIRD'
    | 'DEMAND_LEVEL';
  label: string;
  percent: number;
}

export interface RoomPricingDTO {
  multiplier: number;
  totalPrice: number;
  baseTotalPrice: number;
  occupancyRate: number;
  demandLevel: DemandLevel;
  seasonLabel?: string;
  factors: PricingFactor[];
}

export type ReservationStatus = 'CONFIRMED' | 'CANCELLED';

export type ReservationFilter = 'ALL' | ReservationStatus;

export type KnownDomainErrorCode =
  | 'INVALID_DATE_RANGE'
  | 'PAST_DATE_NOT_ALLOWED'
  | 'MAX_STAY_EXCEEDED'
  | 'INVALID_GUEST_INFO'
  | 'INVALID_EMAIL'
  | 'INVALID_GUEST_COUNT'
  | 'CAPACITY_EXCEEDED'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_NOT_AVAILABLE'
  | 'RESERVATION_NOT_FOUND'
  | 'ALREADY_CANCELLED'
  | 'CANCELLATION_DEADLINE_PASSED'
  | 'NETWORK_ERROR'
  | 'INTERNAL_SERVER_ERROR';

export interface HealthResponse {
  status: string;
  storage: 'postgres' | 'memory';
  timestamp: string;
}

export interface RoomDTO {
  id: string;
  roomNumber: string;
  name: string;
  type: RoomType;
  capacity: number;
  pricePerNight: number;
  basePricePerNight?: number;
  currency: 'TRY';
  amenities: string[];
  available: boolean;
  pricing?: RoomPricingDTO;
}

export interface ReservationDTO {
  id: string;
  roomId: string;
  roomNumber: string;
  roomName: string;
  roomType: RoomType;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guestCount: number;
  totalPrice: number;
  currency: 'TRY';
  status: ReservationStatus;
  createdAt: string;
  cancelledAt: string | null;
}

export interface NotificationDTO {
  id: string;
  eventName: string;
  reservationId: string;
  recipientEmail: string;
  subject: string;
  body: string;
  sentAt: string;
  channel: string;
}

export interface CreateReservationPayload {
  roomId: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export interface DomainRuleSummary {
  code: KnownDomainErrorCode;
  title: string;
  description: string;
  layer: string;
}
