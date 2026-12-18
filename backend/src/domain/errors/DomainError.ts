export type DomainErrorCode =
  | 'INVALID_DATE_RANGE'
  | 'PAST_DATE_NOT_ALLOWED'
  | 'MAX_STAY_EXCEEDED'
  | 'INVALID_GUEST_INFO'
  | 'INVALID_EMAIL'
  | 'INVALID_GUEST_COUNT'
  | 'CAPACITY_EXCEEDED'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_NOT_AVAILABLE'
  | 'RESERVATION_NOT_FOUND'
  | 'ALREADY_CANCELLED'
  | 'CANCELLATION_DEADLINE_PASSED'
  | 'INVALID_RESERVATION_STATUS'
  | 'INVALID_DEMAND_LEVEL';

export class DomainError extends Error {
  public readonly code: DomainErrorCode;
  public readonly httpStatus: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: DomainErrorCode,
    message: string,
    httpStatus: number,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class InvalidDateRangeError extends DomainError {
  constructor(
    message = 'Geçersiz tarih aralığı. Giriş ve çıkış tarihleri YYYY-AA-GG biçiminde olmalı ve çıkış tarihi giriş tarihinden en az 1 gün sonra olmalıdır.',
    details?: Record<string, unknown>
  ) {
    super('INVALID_DATE_RANGE', message, 400, details);
  }
}

export class PastDateNotAllowedError extends DomainError {
  constructor(
    message = 'Giriş tarihi bugünden önce olamaz.',
    details?: Record<string, unknown>
  ) {
    super('PAST_DATE_NOT_ALLOWED', message, 400, details);
  }
}

export class MaxStayExceededError extends DomainError {
  constructor(
    message = 'Maksimum konaklama süresi 30 gecedir.',
    details?: Record<string, unknown>
  ) {
    super('MAX_STAY_EXCEEDED', message, 400, details);
  }
}

export class InvalidGuestInfoError extends DomainError {
  constructor(
    message = 'Misafir adı (en az 2 karakter) veya telefon numarası (en az 10 rakam) geçersiz.',
    details?: Record<string, unknown>
  ) {
    super('INVALID_GUEST_INFO', message, 400, details);
  }
}

export class InvalidEmailError extends DomainError {
  constructor(
    message = 'Geçerli bir e-posta adresi girilmelidir.',
    details?: Record<string, unknown>
  ) {
    super('INVALID_EMAIL', message, 400, details);
  }
}

export class InvalidGuestCountError extends DomainError {
  constructor(
    message = 'Misafir sayısı en az 1 tam sayı olmalıdır.',
    details?: Record<string, unknown>
  ) {
    super('INVALID_GUEST_COUNT', message, 400, details);
  }
}

export class CapacityExceededError extends DomainError {
  constructor(
    message = 'Misafir sayısı oda kapasitesini aşamaz.',
    details?: Record<string, unknown>
  ) {
    super('CAPACITY_EXCEEDED', message, 400, details);
  }
}

export class RoomNotFoundError extends DomainError {
  constructor(roomId?: string) {
    super(
      'ROOM_NOT_FOUND',
      'Seçilen oda bulunamadı.',
      404,
      roomId ? { roomId } : undefined
    );
  }
}

export class RoomNotAvailableError extends DomainError {
  constructor(
    message = 'Seçilen oda bu tarih aralığında başka bir aktif rezervasyonla çakışıyor.',
    details?: Record<string, unknown>
  ) {
    super('ROOM_NOT_AVAILABLE', message, 409, details);
  }
}

export class ReservationNotFoundError extends DomainError {
  constructor(reservationId?: string) {
    super(
      'RESERVATION_NOT_FOUND',
      'Rezervasyon bulunamadı.',
      404,
      reservationId ? { reservationId } : undefined
    );
  }
}

export class AlreadyCancelledError extends DomainError {
  constructor(reservationId?: string) {
    super(
      'ALREADY_CANCELLED',
      'Rezervasyon zaten iptal edilmiş.',
      409,
      reservationId ? { reservationId } : undefined
    );
  }
}

export class CancellationDeadlinePassedError extends DomainError {
  constructor(
    message = 'Giriş saatine (14:00 UTC) 24 saatten az kaldığı için rezervasyon iptal edilemez.',
    details?: Record<string, unknown>
  ) {
    super('CANCELLATION_DEADLINE_PASSED', message, 409, details);
  }
}

export class InvalidDemandLevelError extends DomainError {
  constructor(provided?: unknown) {
    super(
      'INVALID_DEMAND_LEVEL',
      'Geçersiz talep seviyesi. Beklenen değerler: LOW, NORMAL, HIGH, PEAK.',
      400,
      provided !== undefined ? { provided } : undefined
    );
  }
}
