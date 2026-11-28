import {
  DateRange,
  IReservationRepository,
  Reservation,
  ReservationFilter,
  RoomNotAvailableError
} from '../../../domain';

interface StoredEntry {
  reservation: Reservation;
  sequence: number;
}

export class InMemoryReservationRepository implements IReservationRepository {
  private readonly store = new Map<string, StoredEntry>();
  private sequenceCounter = 0;

  public async findAll(filter?: ReservationFilter): Promise<Reservation[]> {
    const entries = Array.from(this.store.values());
    const filtered = filter?.status
      ? entries.filter((entry) => entry.reservation.status === filter.status)
      : entries;

    return filtered
      .sort((a, b) => {
        const timeDiff =
          b.reservation.createdAt.getTime() - a.reservation.createdAt.getTime();
        if (timeDiff !== 0) {
          return timeDiff;
        }
        return b.sequence - a.sequence;
      })
      .map((entry) => entry.reservation);
  }

  public async findById(id: string): Promise<Reservation | null> {
    return this.store.get(id)?.reservation ?? null;
  }

  public async findConfirmedOverlapping(
    roomId: string,
    dateRange: DateRange
  ): Promise<Reservation[]> {
    const matches: Reservation[] = [];
    for (const { reservation } of this.store.values()) {
      if (
        reservation.roomId === roomId &&
        reservation.overlapsActiveStay(dateRange)
      ) {
        matches.push(reservation);
      }
    }
    return matches;
  }

  public async findAllConfirmedOverlapping(
    dateRange: DateRange
  ): Promise<Reservation[]> {
    const matches: Reservation[] = [];
    for (const { reservation } of this.store.values()) {
      if (reservation.overlapsActiveStay(dateRange)) {
        matches.push(reservation);
      }
    }
    return matches;
  }

  public async createIfAvailable(reservation: Reservation): Promise<void> {
    const overlapping = await this.findConfirmedOverlapping(
      reservation.roomId,
      reservation.dateRange
    );

    if (overlapping.length > 0) {
      throw new RoomNotAvailableError(
        `Oda ${reservation.roomNumber}, ${reservation.dateRange.checkIn} - ${reservation.dateRange.checkOut} tarihleri arasında başka bir aktif rezervasyonla çakışıyor.`,
        {
          roomId: reservation.roomId,
          roomNumber: reservation.roomNumber,
          checkIn: reservation.dateRange.checkIn,
          checkOut: reservation.dateRange.checkOut,
          conflictingReservationId: overlapping[0].id
        }
      );
    }

    this.sequenceCounter += 1;
    this.store.set(reservation.id, {
      reservation,
      sequence: this.sequenceCounter
    });
  }

  public async update(reservation: Reservation): Promise<void> {
    const existing = this.store.get(reservation.id);
    const sequence = existing ? existing.sequence : ++this.sequenceCounter;
    this.store.set(reservation.id, { reservation, sequence });
  }
}
