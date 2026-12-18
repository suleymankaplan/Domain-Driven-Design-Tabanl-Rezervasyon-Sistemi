import type { RoomDTO } from '../types/api';
import { formatCurrency, ROOM_TYPE_LABELS } from '../utils/format';

interface RoomCardProps {
  room: RoomDTO;
  selected: boolean;
  justBooked?: boolean;
  onSelect: (roomId: string) => void;
}

export function RoomCard({
  room,
  selected,
  justBooked = false,
  onSelect,
}: RoomCardProps) {
  const hasDynamicDelta =
    room.basePricePerNight !== undefined &&
    room.pricePerNight !== room.basePricePerNight;
  const deltaPercent = room.pricing
    ? Math.round((room.pricing.multiplier - 1) * 100)
    : hasDynamicDelta && room.basePricePerNight
      ? Math.round(
          ((room.pricePerNight - room.basePricePerNight) /
            room.basePricePerNight) *
            100
        )
      : 0;
  const primaryFactor = room.pricing?.factors[0];

  return (
    <button
      type="button"
      className={`room-card ${selected ? 'room-card--selected' : ''} ${
        !room.available && !justBooked ? 'room-card--unavailable' : ''
      } ${justBooked ? 'room-card--just-booked' : ''}`}
      onClick={() => onSelect(room.id)}
      aria-pressed={selected}
      data-testid={`room-card-${room.id}`}
    >
      <div className="room-card-top">
        <div className="room-card-meta">
          <span className="room-number">Oda {room.roomNumber}</span>
          <span className={`room-type-badge room-type--${room.type.toLowerCase()}`}>
            {ROOM_TYPE_LABELS[room.type]}
          </span>
        </div>
        <span
          className={`availability-badge ${
            room.available
              ? 'availability-badge--available'
              : 'availability-badge--booked'
          }`}
        >
          {room.available ? 'Müsait' : 'Dolu'}
        </span>
      </div>

      <div className="room-card-name">{room.name}</div>

      <div className="room-card-capacity">
        <span>Maksimum {room.capacity} kişi</span>
      </div>

      {room.amenities.length > 0 && (
        <ul className="room-amenities" aria-label="Oda olanakları">
          {room.amenities.map((amenity) => (
            <li key={amenity} className="amenity-chip">
              {amenity}
            </li>
          ))}
        </ul>
      )}

      {hasDynamicDelta && deltaPercent !== 0 && (
        <div className="room-pricing-tag-row">
          <span
            className={`price-delta-badge ${
              deltaPercent > 0
                ? 'price-delta-badge--up'
                : 'price-delta-badge--down'
            }`}
          >
            {deltaPercent > 0 ? `+%${deltaPercent}` : `-%${Math.abs(deltaPercent)}`}
            {primaryFactor ? ` · ${primaryFactor.label}` : ''}
          </span>
        </div>
      )}

      <div className="room-card-footer">
        <div className="room-price">
          {hasDynamicDelta && room.basePricePerNight !== undefined && (
            <span className="room-price-base">
              {formatCurrency(room.basePricePerNight, room.currency)}
            </span>
          )}
          <span className="room-price-amount">
            {formatCurrency(room.pricePerNight, room.currency)}
          </span>
          <span className="room-price-unit"> / gece</span>
        </div>
        <span className="room-select-indicator">
          {selected ? 'Seçili ✓' : 'Seç'}
        </span>
      </div>
    </button>
  );
}
