import { randomUUID } from 'crypto';
import { IIdGenerator } from '../../domain';

export class UuidGenerator implements IIdGenerator {
  public generate(): string {
    return randomUUID();
  }
}
