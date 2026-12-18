import {
  AssistantScene,
  DateRange,
  IAssistantReplyService,
  IClock,
  PastDateNotAllowedError
} from '../../domain';
import {
  AssistantSuggestionDTO,
  SuggestedRoomDTO
} from '../dto/AssistantSuggestionDTO';
import {
  classifyTurkishPreference,
  parseTurkishBudget,
  parseTurkishDateRange,
  parseTurkishGuestCount,
  stripBudgetExpressions
} from '../services/TurkishPreferenceClassifier';
import { ListRoomsUseCase } from './ListRoomsUseCase';

export interface SuggestRoomsInput {
  userId: string;
  sessionToken: string;
  message: string;
  checkIn: string;
  checkOut: string;
  reset?: boolean;
}

interface ConversationState {
  token: string;
  inputDates: string;
  effectiveCheckIn: string;
  effectiveCheckOut: string;
  guests: number;
  budget: number;
  total: boolean;
  preference: string;
  first: string;
  lastPrice: number;
  pendingExplicit: string[];
  updatedAt: number;
}

const HISTORY_TTL_MS = 60 * 60 * 1000;

const FALLBACK_REPLIES: Record<AssistantScene, string> = {
  count:
    'Size uygun odaları önerebilmem için kaç kişi konaklayacağınızı yazabilir misiniz?',
  offerSingle:
    'Önerilen oda kartını inceleyip isterseniz Forma aktar düğmesini kullanabilirsiniz.',
  offerMultiple:
    'Önerilen oda kartlarını inceleyip uygun bulduğunuz oda için Forma aktar düğmesini kullanabilirsiniz.',
  cheaper:
    'Daha ekonomik bir seçenek buldum; kartı inceleyebilir veya bütçe tercihinizi yeniden belirleyebilirsiniz.',
  compare:
    'Seçtiğiniz odaların olanaklarını ve toplam fiyatlarını kartlardan karşılaştırabilirsiniz.',
  empty:
    'Bu kriterlere uygun müsait oda bulunamadı; tarih, bütçe veya özellik tercihinizi değiştirerek tekrar deneyebilirsiniz.',
  first:
    'İlk öneriyi tekrar gösterdim; isterseniz Forma aktar düğmesiyle rezervasyon formuna aktarabilirsiniz.'
};

export class SuggestRoomsUseCase {
  private readonly history = new Map<string, ConversationState>();

  constructor(
    private readonly listRooms: ListRoomsUseCase,
    private readonly replyService: IAssistantReplyService,
    private readonly clock: IClock
  ) {}

  public async execute(input: SuggestRoomsInput): Promise<AssistantSuggestionDTO> {
    const now = this.clock.now();
    const baseRange = DateRange.create(input.checkIn, input.checkOut);
    if (baseRange.isCheckInInPast(now)) {
      throw new PastDateNotAllowedError(input.checkIn);
    }

    const nowMs = now.getTime();
    this.pruneExpiredHistory(nowMs);

    const saved = this.history.get(input.userId);
    const inputDates = `${input.checkIn}/${input.checkOut}`;
    const prev =
      !input.reset &&
      saved &&
      saved.token === input.sessionToken &&
      saved.inputDates === inputDates
        ? saved
        : undefined;

    const normalized = input.message.toLocaleLowerCase('tr');

    let range = baseRange;
    const parsedRange = parseTurkishDateRange(
      normalized,
      now,
      baseRange.nights()
    );
    if (parsedRange) {
      try {
        const candidate = DateRange.create(
          parsedRange.checkIn,
          parsedRange.checkOut
        );
        if (!candidate.isCheckInInPast(now)) {
          range = candidate;
        }
      } catch {
        // Keep baseRange if parsed calendar range is invalid (e.g. >30 nights)
      }
    } else if (prev) {
      range = DateRange.create(prev.effectiveCheckIn, prev.effectiveCheckOut);
    }

    const parsedGuests = parseTurkishGuestCount(normalized);
    const guests = parsedGuests ?? prev?.guests ?? 0;

    const parsedBudget = parseTurkishBudget(normalized);
    const budget = parsedBudget.clearBudget
      ? Infinity
      : parsedBudget.budget ?? prev?.budget ?? Infinity;
    const total = parsedBudget.clearBudget
      ? false
      : parsedBudget.budget !== null
        ? parsedBudget.total
        : prev?.total ?? false;

    const cheaper = /daha (?:ucuz|ekonomik|uygun|hesaplı)/.test(normalized);
    const first = Boolean(prev?.first) && /ilk öner|ilk oda|ilkini/.test(normalized);

    const rooms = await this.listRooms.execute(range);

    const strippedForRoomNumbers = stripBudgetExpressions(normalized);
    const roomTokens = new Set(strippedForRoomNumbers.split(/\D+/).filter(Boolean));
    const currentExplicit = rooms.filter((r) => roomTokens.has(r.roomNumber));

    const prefResult = classifyTurkishPreference(normalized);
    const hasFreshFilter =
      cheaper ||
      first ||
      currentExplicit.length > 0 ||
      prefResult.preference !== null ||
      prefResult.clearPreference ||
      parsedBudget.budget !== null ||
      parsedBudget.clearBudget;

    const activeExplicitNumbers =
      currentExplicit.length > 0
        ? currentExplicit.map((r) => r.roomNumber)
        : !hasFreshFilter && prev?.pendingExplicit.length
          ? prev.pendingExplicit
          : [];

    const explicitRooms = rooms.filter((r) =>
      activeExplicitNumbers.includes(r.roomNumber)
    );

    const preference =
      cheaper || first || explicitRooms.length > 0 || prefResult.clearPreference
        ? ''
        : prefResult.preference ?? prev?.preference ?? '';

    const nights = range.nights();
    const matches: SuggestedRoomDTO[] = rooms
      .filter((room) => {
        if (!room.available || guests <= 0 || room.capacity < guests) {
          return false;
        }
        if (room.pricePerNight * (total ? nights : 1) > budget) {
          return false;
        }
        if (first && room.id !== prev?.first) {
          return false;
        }
        if (explicitRooms.length > 0 && !explicitRooms.includes(room)) {
          return false;
        }
        if (cheaper && room.pricePerNight >= (prev?.lastPrice ?? Infinity)) {
          return false;
        }
        if (preference) {
          const searchable = [room.name, ...room.amenities]
            .join(' ')
            .toLocaleLowerCase('tr');
          if (!searchable.includes(preference)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => a.pricePerNight - b.pricePerNight)
      .slice(0, 3)
      .map((room) => ({
        ...room,
        totalPrice: room.pricing?.totalPrice ?? room.pricePerNight * nights
      }));

    const scene: AssistantScene = !guests
      ? 'count'
      : matches.length === 0
        ? 'empty'
        : first
          ? 'first'
          : cheaper
            ? 'cheaper'
            : explicitRooms.length > 1
              ? 'compare'
              : matches.length === 1
                ? 'offerSingle'
                : 'offerMultiple';

    let reply: string;
    let fallback = false;

    try {
      reply = await this.replyService.generateReply(scene);
    } catch {
      reply = FALLBACK_REPLIES[scene];
      fallback = true;
    }

    const nextPendingExplicit =
      guests <= 0 && activeExplicitNumbers.length > 0
        ? activeExplicitNumbers
        : [];

    this.history.set(input.userId, {
      token: input.sessionToken,
      inputDates,
      effectiveCheckIn: range.checkIn,
      effectiveCheckOut: range.checkOut,
      guests,
      budget,
      total,
      preference,
      first: prev?.first || matches[0]?.id || '',
      lastPrice: matches[0]?.pricePerNight ?? prev?.lastPrice ?? Infinity,
      pendingExplicit: nextPendingExplicit,
      updatedAt: nowMs
    });

    return {
      guests,
      checkIn: range.checkIn,
      checkOut: range.checkOut,
      rooms: matches,
      reply,
      fallback
    };
  }

  private pruneExpiredHistory(nowMs: number): void {
    for (const [key, state] of this.history) {
      if (nowMs - state.updatedAt > HISTORY_TTL_MS) {
        this.history.delete(key);
      }
    }
  }
}
