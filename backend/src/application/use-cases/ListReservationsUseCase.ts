import {
  DomainError,
  IReservationRepository,
  ReservationStatus,
  isReservationStatus
} from '../../domain';
import { ReservationDTO, toReservationDTO } from '../dto/ReservationDTO';

export interface ListReservationsInput {
  status?: string;
  ownerId?: string;
}

export class ListReservationsUseCase {
  constructor(private readonly reservationRepository: IReservationRepository) {}

  public async execute(
    input: ListReservationsInput = {}
  ): Promise<ReservationDTO[]> {
    let statusFilter: ReservationStatus | undefined;

    if (typeof input.status === 'string' && input.status.trim().length > 0) {
      const normalized = input.status.trim().toUpperCase();
      if (!isReservationStatus(normalized)) {
        throw new DomainError(
          'INVALID_RESERVATION_STATUS',
          'Geçersiz rezervasyon durumu filtresi. Geçerli değerler: CONFIRMED, CANCELLED.',
          400,
          { provided: input.status }
        );
      }
      statusFilter = normalized;
    }

    const reservations = await this.reservationRepository.findAll(
      statusFilter ? { status: statusFilter } : undefined
    );

    return reservations.filter(r => !input.ownerId || r.ownerId === input.ownerId).map(toReservationDTO);
  }
}
