import { DomainEvent } from '../../domain';

export type DomainEventHandler<TEvent extends DomainEvent = DomainEvent> = (
  event: TEvent
) => Promise<void> | void;

export class DomainEventDispatcher {
  private readonly handlers = new Map<string, DomainEventHandler[]>();

  public register<TEvent extends DomainEvent>(
    eventName: string,
    handler: DomainEventHandler<TEvent>
  ): void {
    const existing = this.handlers.get(eventName) ?? [];
    existing.push(handler as DomainEventHandler);
    this.handlers.set(eventName, existing);
  }

  public async dispatch(event: DomainEvent): Promise<void> {
    const eventHandlers = this.handlers.get(event.eventName) ?? [];
    for (const handler of eventHandlers) {
      await handler(event);
    }
  }

  public async dispatchAll(events: readonly DomainEvent[]): Promise<void> {
    for (const event of events) {
      await this.dispatch(event);
    }
  }
}
