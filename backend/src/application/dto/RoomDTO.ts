import {
  Currency,
  DemandLevel,
  PriceQuote,
  PricingFactor,
  Room,
  RoomType
} from '../../domain';

export interface RoomPricingDTO {
  multiplier: number;
  totalPrice: number;
  baseTotalPrice: number;
  occupancyRate: number;
  demandLevel: DemandLevel;
  seasonLabel: string;
  factors: PricingFactor[];
}

export interface RoomDTO {
  id: string;
  roomNumber: string;
  name: string;
  type: RoomType;
  capacity: number;
  pricePerNight: number;
  basePricePerNight: number;
  currency: Currency;
  amenities: string[];
  available: boolean;
  pricing?: RoomPricingDTO;
}

export function toRoomDTO(
  room: Room,
  available: boolean,
  quote?: PriceQuote
): RoomDTO {
  return {
    id: room.id,
    roomNumber: room.roomNumber,
    name: room.name,
    type: room.type,
    capacity: room.capacity,
    pricePerNight: quote
      ? quote.effectivePricePerNight.amount
      : room.pricePerNight.amount,
    basePricePerNight: room.pricePerNight.amount,
    currency: room.pricePerNight.currency,
    amenities: [...room.amenities],
    available,
    ...(quote
      ? {
          pricing: {
            multiplier: quote.multiplier,
            totalPrice: quote.totalPrice.amount,
            baseTotalPrice: quote.baseTotalPrice.amount,
            occupancyRate: quote.occupancyRate,
            demandLevel: quote.demandLevel,
            seasonLabel: quote.seasonLabel,
            factors: quote.factors
          }
        }
      : {})
  };
}
