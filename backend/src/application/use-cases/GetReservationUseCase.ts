import { IReservationRepository, ReservationNotFoundError } from '../../domain';
import { ReservationDTO, toReservationDTO } from '../dto/ReservationDTO';

export class GetReservationUseCase {
  constructor(private readonly reservationRepository: IReservationRepository) {}

  public async execute(id: string): Promise<ReservationDTO> {
    const reservation = await this.reservationRepository.findById(id);
    if (!reservation) {
      throw new ReservationNotFoundError(id);
    }
    return toReservationDTO(reservation);
  }
}
