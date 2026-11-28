import { IClock } from '../../domain';

export class SystemClock implements IClock {
  public now(): Date {
    return new Date();
  }
}
