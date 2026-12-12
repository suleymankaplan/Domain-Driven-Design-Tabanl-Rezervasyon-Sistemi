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

      <div className="room-card-footer">
        <div className="room-price">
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
