export interface DomainEvent<TPayload = unknown> {
  readonly eventId: string;
  readonly eventName: string;
  readonly occurredAt: string;
  readonly payload: TPayload;
}

export function generateDomainEventId(): string {
  const maybeCrypto = (
    globalThis as { crypto?: { randomUUID?: () => string } }
  ).crypto;
  if (maybeCrypto && typeof maybeCrypto.randomUUID === 'function') {
    return maybeCrypto.randomUUID();
  }
  return `evt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
