import {
  IClock,
  IIdGenerator,
  INotificationRepository,
  INotificationService,
  NotificationRecord,
  ROOM_TYPE_LABELS,
  ReservationCancelledEvent,
  ReservationCreatedEvent
} from '../../domain';

export interface SimulatedEmailOptions {
  silent?: boolean;
}

function formatTry(amount: number): string {
  return `${amount.toLocaleString('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })} TRY`;
}

export class SimulatedEmailNotificationService implements INotificationService {
  private readonly silent: boolean;

  constructor(
    private readonly notificationRepository: INotificationRepository,
    private readonly idGenerator: IIdGenerator,
    private readonly clock: IClock,
    options: SimulatedEmailOptions = {}
  ) {
    this.silent = options.silent ?? process.env.NODE_ENV === 'test';
  }

  public async sendReservationConfirmation(
    event: ReservationCreatedEvent
  ): Promise<NotificationRecord> {
    const p = event.payload;
    const roomTypeLabel = ROOM_TYPE_LABELS[p.roomType];

    const subject = `Rezervasyon Onayı - Oda ${p.roomNumber} (${p.checkIn} / ${p.checkOut})`;
    const body = [
      `Sayın ${p.guestName},`,
      '',
      'Otel rezervasyonunuz başarıyla onaylanmıştır.',
      '',
      `Rezervasyon Kodu: ${p.reservationId}`,
      `Oda: ${p.roomNumber} - ${p.roomName} (${roomTypeLabel})`,
      `Giriş Tarihi: ${p.checkIn} (14:00 UTC)`,
      `Çıkış Tarihi: ${p.checkOut}`,
      `Konaklama Süresi: ${p.nights} gece`,
      `Misafir Sayısı: ${p.guestCount} kişi`,
      `Toplam Tutar: ${formatTry(p.totalPrice)}`,
      '',
      'İptal Politikası: Giriş saatinden en az 24 saat öncesine kadar ücretsiz iptal yapabilirsiniz.',
      'İyi konaklamalar dileriz.'
    ].join('\n');

    const record: NotificationRecord = {
      id: this.idGenerator.generate(),
      eventName: event.eventName,
      reservationId: p.reservationId,
      recipientEmail: p.guestEmail,
      subject,
      body,
      sentAt: this.clock.now().toISOString(),
      channel: 'EMAIL_SIMULATION'
    };

    await this.notificationRepository.save(record);
    this.logSimulatedEmail(record);
    return record;
  }

  public async sendReservationCancellation(
    event: ReservationCancelledEvent
  ): Promise<NotificationRecord> {
    const p = event.payload;
    const roomTypeLabel = ROOM_TYPE_LABELS[p.roomType];

    const subject = `Rezervasyon İptal Bildirimi - Oda ${p.roomNumber} (${p.checkIn} / ${p.checkOut})`;
    const lines = [
      `Sayın ${p.guestName},`,
      '',
      'Rezervasyonunuz talebiniz doğrultusunda iptal edilmiştir.',
      '',
      `Rezervasyon Kodu: ${p.reservationId}`,
      `Oda: ${p.roomNumber} - ${p.roomName} (${roomTypeLabel})`,
      `Tarih Aralığı: ${p.checkIn} / ${p.checkOut} (${p.nights} gece)`,
      `İptal Edilen Tutar: ${formatTry(p.totalPrice)}`,
      `İptal Zamanı: ${p.cancelledAt}`
    ];

    if (p.reason) {
      lines.push(`İptal Nedeni: ${p.reason}`);
    }

    lines.push(
      '',
      'İlgili oda tarihleri yeniden müsait duruma getirilmiştir. Yeni bir rezervasyon için her zaman bekleriz.'
    );

    const record: NotificationRecord = {
      id: this.idGenerator.generate(),
      eventName: event.eventName,
      reservationId: p.reservationId,
      recipientEmail: p.guestEmail,
      subject,
      body: lines.join('\n'),
      sentAt: this.clock.now().toISOString(),
      channel: 'EMAIL_SIMULATION'
    };

    await this.notificationRepository.save(record);
    this.logSimulatedEmail(record);
    return record;
  }

  private logSimulatedEmail(record: NotificationRecord): void {
    if (this.silent) {
      return;
    }

    console.info(
      [
        '================ [EMAIL_SIMULATION] ================',
        `Event     : ${record.eventName}`,
        `To        : ${record.recipientEmail}`,
        `Subject   : ${record.subject}`,
        `Sent At   : ${record.sentAt}`,
        '----------------------------------------------------',
        record.body,
        '===================================================='
      ].join('\n')
    );
  }
}
