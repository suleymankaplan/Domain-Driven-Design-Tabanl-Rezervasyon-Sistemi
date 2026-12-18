import {
  DateRange,
  DemandLevel,
  DynamicPricingService,
  IClock,
  IDemandPolicyStore,
  IReservationRepository,
  IRoomRepository,
  InvalidDateRangeError,
  Reservation,
  Room
} from '../../domain';
import { RoomDTO, toRoomDTO } from '../dto/RoomDTO';

export interface ListRoomsInput {
  checkIn?: string;
  checkOut?: string;
}

export interface RoomPricingSnapshot {
  rooms: Room[];
  confirmedReservations: Reservation[];
  demandLevel: DemandLevel;
  now: Date;
}

export class ListRoomsUseCase {
  constructor(
    private readonly roomRepository: IRoomRepository,
    private readonly reservationRepository: IReservationRepository,
    private readonly pricingService: DynamicPricingService,
    private readonly demandPolicyStore: IDemandPolicyStore,
    private readonly clock: IClock
  ) {}

  public async execute(input: ListRoomsInput = {}): Promise<RoomDTO[]> {
    const hasCheckIn =
      typeof input.checkIn === 'string' && input.checkIn.trim().length > 0;
    const hasCheckOut =
      typeof input.checkOut === 'string' && input.checkOut.trim().length > 0;

    let dateRange: DateRange | null = null;
    if (hasCheckIn || hasCheckOut) {
      if (!hasCheckIn || !hasCheckOut) {
        throw new InvalidDateRangeError(
          'Müsaitlik sorgusu için hem giriş (checkIn) hem çıkış (checkOut) tarihi belirtilmelidir.'
        );
      }
      dateRange = DateRange.create(input.checkIn!, input.checkOut!);
    }

    const rooms = await this.roomRepository.findAll();

    if (!dateRange) {
      return rooms.map((room) => toRoomDTO(room, true));
    }

    const overlapping =
      await this.reservationRepository.findAllConfirmedOverlapping(dateRange);
    return this.evaluateForDateRange(
      {
        rooms,
        confirmedReservations: overlapping,
        demandLevel: this.demandPolicyStore.getLevel(),
        now: this.clock.now()
      },
      dateRange
    );
  }

  public async loadPricingSnapshot(): Promise<RoomPricingSnapshot> {
    const [rooms, confirmedReservations] = await Promise.all([
      this.roomRepository.findAll(),
      this.reservationRepository.findAll({ status: 'CONFIRMED' })
    ]);
    return {
      rooms,
      confirmedReservations,
      demandLevel: this.demandPolicyStore.getLevel(),
      now: this.clock.now()
    };
  }

  public evaluateForDateRange(
    snapshot: RoomPricingSnapshot,
    dateRange: DateRange
  ): RoomDTO[] {
    const unavailableRoomIds = new Set(
      snapshot.confirmedReservations
        .filter((res) => res.overlapsActiveStay(dateRange))
        .map((res) => res.roomId)
    );
    const occupiedRoomCount = unavailableRoomIds.size;
    const totalRoomCount = snapshot.rooms.length;

    return snapshot.rooms.map((room) => {
      const quote = this.pricingService.quote({
        room,
        dateRange,
        now: snapshot.now,
        occupiedRoomCount,
        totalRoomCount,
        demandLevel: snapshot.demandLevel
      });
      return toRoomDTO(room, !unavailableRoomIds.has(room.id), quote);
    });
  }
}
