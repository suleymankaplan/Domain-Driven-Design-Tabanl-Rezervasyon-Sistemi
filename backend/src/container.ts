import {
  CancelReservationUseCase,
  CreateReservationUseCase,
  DomainEventDispatcher,
  GetReservationUseCase,
  ListNotificationsUseCase,
  ListReservationsUseCase,
  ListRoomsUseCase,
  ManageDemandLevelUseCase,
  ReservationCancelledNotificationHandler,
  ReservationCreatedNotificationHandler,
  SuggestRoomsUseCase
} from './application';
import {
  DynamicPricingService,
  IAssistantReplyService,
  IClock,
  IDemandPolicyStore,
  IIdGenerator,
  INotificationRepository,
  INotificationService,
  IReservationRepository,
  IRoomRepository,
  ReservationCancelledEvent,
  ReservationCreatedEvent
} from './domain';
import {
  GeminiAssistantReplyService,
  InMemoryDemandPolicyStore,
  InMemoryNotificationRepository,
  InMemoryReservationRepository,
  InMemoryRoomRepository,
  PostgresDatabase,
  PostgresNotificationRepository,
  PostgresReservationRepository,
  PostgresRoomRepository,
  SimulatedEmailNotificationService,
  SystemClock,
  UuidGenerator
} from './infrastructure';

export type StorageMode = 'postgres' | 'memory';

export interface AppContainer {
  storageMode: StorageMode;
  corsOrigin: string;
  silentLogs: boolean;
  clock: IClock;
  idGenerator: IIdGenerator;
  repositories: {
    rooms: IRoomRepository;
    reservations: IReservationRepository;
    notifications: INotificationRepository;
  };
  notificationService: INotificationService;
  assistantReplyService: IAssistantReplyService;
  pricingService: DynamicPricingService;
  demandPolicyStore: IDemandPolicyStore;
  eventDispatcher: DomainEventDispatcher;
  useCases: {
    listRooms: ListRoomsUseCase;
    createReservation: CreateReservationUseCase;
    listReservations: ListReservationsUseCase;
    getReservation: GetReservationUseCase;
    cancelReservation: CancelReservationUseCase;
    listNotifications: ListNotificationsUseCase;
    suggestRooms: SuggestRoomsUseCase;
    manageDemandLevel: ManageDemandLevelUseCase;
  };
  close: () => Promise<void>;
}

export interface ContainerOptions {
  databaseUrl?: string;
  corsOrigin?: string;
  clock?: IClock;
  idGenerator?: IIdGenerator;
  silentLogs?: boolean;
}

function wireContainer(params: {
  storageMode: StorageMode;
  corsOrigin: string;
  silentLogs: boolean;
  clock: IClock;
  idGenerator: IIdGenerator;
  rooms: IRoomRepository;
  reservations: IReservationRepository;
  notifications: INotificationRepository;
  close: () => Promise<void>;
}): AppContainer {
  const notificationService = new SimulatedEmailNotificationService(
    params.notifications,
    params.idGenerator,
    params.clock,
    { silent: params.silentLogs }
  );
  const assistantReplyService = new GeminiAssistantReplyService({
    silent: params.silentLogs
  });
  const pricingService = new DynamicPricingService();
  const demandPolicyStore = new InMemoryDemandPolicyStore('NORMAL');
  const listRooms = new ListRoomsUseCase(
    params.rooms,
    params.reservations,
    pricingService,
    demandPolicyStore,
    params.clock
  );

  const eventDispatcher = new DomainEventDispatcher();
  const createdHandler = new ReservationCreatedNotificationHandler(
    notificationService
  );
  const cancelledHandler = new ReservationCancelledNotificationHandler(
    notificationService
  );

  eventDispatcher.register<ReservationCreatedEvent>(
    ReservationCreatedEvent.EVENT_NAME,
    (event) => createdHandler.handle(event)
  );
  eventDispatcher.register<ReservationCancelledEvent>(
    ReservationCancelledEvent.EVENT_NAME,
    (event) => cancelledHandler.handle(event)
  );

  return {
    storageMode: params.storageMode,
    corsOrigin: params.corsOrigin,
    silentLogs: params.silentLogs,
    clock: params.clock,
    idGenerator: params.idGenerator,
    repositories: {
      rooms: params.rooms,
      reservations: params.reservations,
      notifications: params.notifications
    },
    notificationService,
    assistantReplyService,
    pricingService,
    demandPolicyStore,
    eventDispatcher,
    useCases: {
      listRooms,
      createReservation: new CreateReservationUseCase(
        params.rooms,
        params.reservations,
        eventDispatcher,
        params.clock,
        params.idGenerator,
        pricingService,
        demandPolicyStore
      ),
      listReservations: new ListReservationsUseCase(params.reservations),
      getReservation: new GetReservationUseCase(params.reservations),
      cancelReservation: new CancelReservationUseCase(
        params.reservations,
        eventDispatcher,
        params.clock
      ),
      listNotifications: new ListNotificationsUseCase(params.notifications),
      suggestRooms: new SuggestRoomsUseCase(
        listRooms,
        assistantReplyService,
        params.clock
      ),
      manageDemandLevel: new ManageDemandLevelUseCase(demandPolicyStore)
    },
    close: params.close
  };
}

export function createInMemoryContainer(
  options: Omit<ContainerOptions, 'databaseUrl'> = {}
): AppContainer {
  const clock = options.clock ?? new SystemClock();
  const idGenerator = options.idGenerator ?? new UuidGenerator();
  const corsOrigin = options.corsOrigin ?? process.env.CORS_ORIGIN ?? '*';
  const silentLogs = options.silentLogs ?? process.env.NODE_ENV === 'test';

  return wireContainer({
    storageMode: 'memory',
    corsOrigin,
    silentLogs,
    clock,
    idGenerator,
    rooms: new InMemoryRoomRepository(),
    reservations: new InMemoryReservationRepository(),
    notifications: new InMemoryNotificationRepository(),
    close: async () => undefined
  });
}

export async function createAppContainer(
  options: ContainerOptions = {}
): Promise<AppContainer> {
  const databaseUrl = (
    options.databaseUrl ??
    process.env.DATABASE_URL ??
    ''
  ).trim();
  const clock = options.clock ?? new SystemClock();
  const idGenerator = options.idGenerator ?? new UuidGenerator();
  const corsOrigin = options.corsOrigin ?? process.env.CORS_ORIGIN ?? '*';
  const silentLogs = options.silentLogs ?? process.env.NODE_ENV === 'test';

  if (databaseUrl.length > 0) {
    const database = new PostgresDatabase(databaseUrl);
    await database.initialize();

    return wireContainer({
      storageMode: 'postgres',
      corsOrigin,
      silentLogs,
      clock,
      idGenerator,
      rooms: new PostgresRoomRepository(database.pool),
      reservations: new PostgresReservationRepository(database.pool),
      notifications: new PostgresNotificationRepository(database.pool),
      close: () => database.close()
    });
  }

  return createInMemoryContainer({
    clock,
    idGenerator,
    corsOrigin,
    silentLogs
  });
}
