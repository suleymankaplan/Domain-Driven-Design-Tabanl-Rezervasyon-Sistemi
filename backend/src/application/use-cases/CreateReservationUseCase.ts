import {
  DateRange,
  GuestInfo,
  IClock,
  IIdGenerator,
  IReservationRepository,
  IRoomRepository,
  Reservation,
  RoomNotFoundError
} from '../../domain';
import { ReservationDTO, toReservationDTO } from '../dto/ReservationDTO';
import { DomainEventDispatcher } from '../events/DomainEventDispatcher';

export interface CreateReservationInput {
  ownerId?: string;
  roomId: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
}

export class CreateReservationUseCase {
  constructor(
    private readonly roomRepository: IRoomRepository,
    private readonly reservationRepository: IReservationRepository,
    private readonly eventDispatcher: DomainEventDispatcher,
    private readonly clock: IClock,
    private readonly idGenerator: IIdGenerator
  ) {}

  public async execute(input: CreateReservationInput): Promise<ReservationDTO> {
    const dateRange = DateRange.create(input.checkIn, input.checkOut);
    const guest = GuestInfo.create({
      fullName: input.guestName,
      email: input.guestEmail,
      phone: input.guestPhone
    });

    const roomId = typeof input.roomId === 'string' ? input.roomId.trim() : '';
    const room = await this.roomRepository.findById(roomId);
    if (!room) {
      throw new RoomNotFoundError(roomId || undefined);
    }

    const reservation = Reservation.create({
      id: this.idGenerator.generate(),
      ownerId: input.ownerId,
      room,
      guest,
      dateRange,
      guestCount: input.guestCount,
      now: this.clock.now()
    });

    await this.reservationRepository.createIfAvailable(reservation);

    const events = reservation.pullDomainEvents();
    await this.eventDispatcher.dispatchAll(events);

    return toReservationDTO(reservation);
  }
}
