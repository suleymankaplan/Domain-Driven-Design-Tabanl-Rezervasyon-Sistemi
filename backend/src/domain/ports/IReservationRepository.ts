import { Reservation } from '../entities/Reservation';
import { DateRange } from '../value-objects/DateRange';
import { ReservationStatus } from '../value-objects/ReservationStatus';

export interface ReservationFilter {
  status?: ReservationStatus;
}

export interface IReservationRepository {
  findAll(filter?: ReservationFilter): Promise<Reservation[]>;
  findById(id: string): Promise<Reservation | null>;
  findConfirmedOverlapping(
    roomId: string,
    dateRange: DateRange
  ): Promise<Reservation[]>;
  findAllConfirmedOverlapping(dateRange: DateRange): Promise<Reservation[]>;
  createIfAvailable(reservation: Reservation): Promise<void>;
  update(reservation: Reservation): Promise<void>;
}
