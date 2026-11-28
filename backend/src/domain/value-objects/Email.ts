import { InvalidEmailError } from '../errors/DomainError';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export class Email {
  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
    Object.freeze(this);
  }

  public static create(raw: string): Email {
    if (typeof raw !== 'string') {
      throw new InvalidEmailError();
    }

    const normalized = raw.trim().toLowerCase();
    if (
      normalized.length === 0 ||
      normalized.length > 254 ||
      normalized.includes('..') ||
      !EMAIL_REGEX.test(normalized)
    ) {
      throw new InvalidEmailError('Geçerli bir e-posta adresi girilmelidir.', {
        provided: raw
      });
    }

    return new Email(normalized);
  }

  public equals(other: Email): boolean {
    return this.value === other.value;
  }

  public toString(): string {
    return this.value;
  }
}
