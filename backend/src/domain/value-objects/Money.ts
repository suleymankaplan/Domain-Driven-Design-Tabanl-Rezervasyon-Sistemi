export type Currency = 'TRY';

function roundToTwoDecimals(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export class Money {
  public readonly amount: number;
  public readonly currency: Currency;

  private constructor(amount: number, currency: Currency) {
    this.amount = amount;
    this.currency = currency;
    Object.freeze(this);
  }

  public static create(amount: number, currency: Currency = 'TRY'): Money {
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
      throw new Error('Tutar sıfır veya pozitif sonlu bir sayı olmalıdır.');
    }
    if (currency !== 'TRY') {
      throw new Error(`Desteklenmeyen para birimi: ${String(currency)}`);
    }
    return new Money(roundToTwoDecimals(amount), currency);
  }

  public multiply(factor: number): Money {
    if (typeof factor !== 'number' || !Number.isFinite(factor) || factor < 0) {
      throw new Error('Çarpan negatif olmayan sonlu bir sayı olmalıdır.');
    }
    return Money.create(this.amount * factor, this.currency);
  }

  public equals(other: Money): boolean {
    return this.amount === other.amount && this.currency === other.currency;
  }

  public format(): string {
    return `${this.amount.toFixed(2)} ${this.currency}`;
  }
}
