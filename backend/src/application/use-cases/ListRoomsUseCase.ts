import {
  DateRange,
  DynamicPricingService,
  IClock,
  IDemandPolicyStore,
  IReservationRepository,
  IRoomRepository,
  InvalidDateRangeError
} from '../../domain';
import { RoomDTO, toRoomDTO } from '../dto/RoomDTO';

export interface ListRoomsInput {
  checkIn?: string;
  checkOut?: string;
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
    const unavailableRoomIds = new Set(overlapping.map((r) => r.roomId));
    const occupiedRoomCount = unavailableRoomIds.size;
    const totalRoomCount = rooms.length;
    const demandLevel = this.demandPolicyStore.getLevel();
    const now = this.clock.now();

    return rooms.map((room) => {
      const quote = this.pricingService.quote({
        room,
        dateRange: dateRange!,
        now,
        occupiedRoomCount,
        totalRoomCount,
        demandLevel
      });
      return toRoomDTO(room, !unavailableRoomIds.has(room.id), quote);
    });
  }
}
