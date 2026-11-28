import {
  IClock,
  IReservationRepository,
  ReservationNotFoundError
} from '../../domain';
import { ReservationDTO, toReservationDTO } from '../dto/ReservationDTO';
import { DomainEventDispatcher } from '../events/DomainEventDispatcher';

export interface CancelReservationInput {
  id: string;
  reason?: string;
}

export class CancelReservationUseCase {
  constructor(
    private readonly reservationRepository: IReservationRepository,
    private readonly eventDispatcher: DomainEventDispatcher,
    private readonly clock: IClock
  ) {}

  public async execute(input: CancelReservationInput): Promise<ReservationDTO> {
    const reservation = await this.reservationRepository.findById(input.id);
    if (!reservation) {
      throw new ReservationNotFoundError(input.id);
    }

    reservation.cancel(this.clock.now(), input.reason);

    await this.reservationRepository.update(reservation);

    const events = reservation.pullDomainEvents();
    await this.eventDispatcher.dispatchAll(events);

    return toReservationDTO(reservation);
  }
}
