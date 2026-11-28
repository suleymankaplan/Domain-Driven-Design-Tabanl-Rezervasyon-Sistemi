import { InvalidGuestInfoError } from '../errors/DomainError';
import { Email } from './Email';

const ALLOWED_PHONE_CHARS_REGEX = /^[\d\s+\-().]+$/;

export interface CreateGuestInfoProps {
  fullName: string;
  email: string | Email;
  phone: string;
}

export class GuestInfo {
  public readonly fullName: string;
  public readonly email: Email;
  public readonly phone: string;

  private constructor(fullName: string, email: Email, phone: string) {
    this.fullName = fullName;
    this.email = email;
    this.phone = phone;
    Object.freeze(this);
  }

  public static create(props: CreateGuestInfoProps): GuestInfo {
    const rawName = typeof props.fullName === 'string' ? props.fullName.trim() : '';
    if (rawName.length < 2 || rawName.length > 120) {
      throw new InvalidGuestInfoError(
        'Misafir adı en az 2, en fazla 120 karakter olmalıdır.',
        { field: 'guestName' }
      );
    }

    const email =
      props.email instanceof Email ? props.email : Email.create(props.email);

    const rawPhone = typeof props.phone === 'string' ? props.phone.trim() : '';
    const digitsOnly = rawPhone.replace(/\D/g, '');
    if (
      !rawPhone ||
      !ALLOWED_PHONE_CHARS_REGEX.test(rawPhone) ||
      digitsOnly.length < 10 ||
      digitsOnly.length > 15
    ) {
      throw new InvalidGuestInfoError(
        'Geçerli bir telefon numarası girilmelidir (en az 10 rakam).',
        { field: 'guestPhone' }
      );
    }

    return new GuestInfo(rawName, email, rawPhone);
  }

  public equals(other: GuestInfo): boolean {
    return (
      this.fullName === other.fullName &&
      this.email.equals(other.email) &&
      this.phone === other.phone
    );
  }
}
