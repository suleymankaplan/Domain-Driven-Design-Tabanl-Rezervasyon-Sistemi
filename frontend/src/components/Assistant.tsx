import { useEffect, useRef, useState } from 'react';
import { apiClient, ApiDomainError, type Suggestion } from '../api/client';
import { suggest } from '../suggest';
import type { RoomDTO } from '../types/api';
import { calculateNights, formatCurrency, formatDate } from '../utils/format';

interface Props {
  checkIn: string;
  checkOut: string;
  disabled: boolean;
  rooms: RoomDTO[];
  count: number;
  apply: (
    room: string,
    guests: number,
    checkIn?: string,
    checkOut?: string
  ) => void;
}

interface Turn {
  id: number;
  message: string;
  reply: string;
}

export function Assistant({ checkIn, checkOut, disabled, rooms, count, apply }: Props) {
  const [query, setQuery] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [result, setResult] = useState<Suggestion>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [reset, setReset] = useState(true);
  const [open, setOpen] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const conversation = useRef<HTMLDivElement>(null);
  const turnSeq = useRef(0);
  const prevDates = useRef(`${checkIn}/${checkOut}`);

  function close() {
    setOpen(false);
    launcher.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (open) input.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    const currentDates = `${checkIn}/${checkOut}`;
    if (prevDates.current !== currentDates) {
      prevDates.current = currentDates;
      setReset(true);
      setResult(undefined);
      setNotice('');
    }
  }, [checkIn, checkOut]);

  useEffect(() => {
    const panel = conversation.current;
    if (panel && open) {
      const latest = panel.querySelector<HTMLElement>('.exchange:last-of-type');
      panel.scrollTop = latest?.offsetTop ?? panel.scrollHeight;
    }
  }, [open, turns, result, notice, busy]);

  return (
    <div
      className="chat-dock"
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') close();
      }}
    >
      <button
        type="button"
        ref={launcher}
        className="btn btn-primary chat-toggle"
        aria-expanded={open}
        aria-controls="room-chat"
        aria-label={open ? 'Sohbeti küçült' : 'Oda asistanını aç'}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {open ? (
            <path d="m6 9 6 6 6-6" />
          ) : (
            <path d="M20 11.5a8 8 0 0 1-8 8H8l-5 2 1.5-5A8.5 8.5 0 1 1 20 11.5ZM8 10h8m-8 4h5" />
          )}
        </svg>
        {!open && <span>Oda asistanı</span>}
      </button>
      {open && (
        <section
          className="concierge"
          id="room-chat"
          role="dialog"
          aria-label="Oda asistanı"
        >
          <header className="assistant-title">
            <div>
              <strong>Oda asistanı</strong>
              <small>
                {formatDate(result?.checkIn ?? checkIn)} –{' '}
                {formatDate(result?.checkOut ?? checkOut)}
              </small>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setTurns([]);
                setResult(undefined);
                setReset(true);
                setNotice('');
                setQuery('');
                input.current?.focus();
              }}
            >
              Yeni sohbet
            </button>
            <button type="button" aria-label="Sohbeti kapat" onClick={close}>
              ×
            </button>
          </header>
          <div className="chat-scroll" ref={conversation} aria-live="polite">
            <p className="chat-welcome">
              Kaç kişisiniz? Bütçenizi ve nasıl bir oda istediğinizi yazın.
            </p>
            {turns.slice(-3).map(({ id, message, reply }) => (
              <article key={id} className="exchange">
                <p>{message}</p>
                <p>{reply}</p>
              </article>
            ))}
            <div className="offers">
              {result?.rooms.map((room) => {
                const sameDates =
                  result.checkIn === checkIn && result.checkOut === checkOut;
                const available = sameDates
                  ? rooms.some((r) => r.id === room.id && r.available)
                  : room.available;
                const offerNights = calculateNights(
                  result.checkIn,
                  result.checkOut
                );
                return (
                  <article key={room.id}>
                    <strong>
                      {room.roomNumber} · {room.name}
                    </strong>
                    <p className="offer-dates">
                      {formatDate(result.checkIn)} – {formatDate(result.checkOut)}
                      {offerNights ? ` (${offerNights} gece)` : ''}
                      {room.pricing?.seasonLabel
                        ? ` · ${room.pricing.seasonLabel}`
                        : ''}
                    </p>
                    <p>
                      {result.guests} kişi · {room.capacity} kişilik oda
                    </p>
                    <p>{room.amenities.join(' · ')}</p>
                    <p>
                      Gecelik {formatCurrency(room.pricePerNight, room.currency)} ·
                      Toplam {formatCurrency(room.totalPrice, room.currency)}
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={!available || disabled || busy}
                      onClick={() => {
                        apply(
                          room.id,
                          result.guests,
                          result.checkIn,
                          result.checkOut
                        );
                        close();
                      }}
                    >
                      {available ? 'Forma aktar' : 'Artık müsait değil'}
                    </button>
                  </article>
                );
              })}
            </div>
            {busy && <p>Uygun odalara bakıyorum…</p>}
            {notice && <p role="status">{notice}</p>}
          </div>
          <form
            className="room-helper"
            onSubmit={async (event) => {
              event.preventDefault();
              const message = query.trim();
              if (!message || disabled || busy) return;
              setBusy(true);
              setNotice('');
              setResult(undefined);
              try {
                const data = await apiClient.assistant(
                  message,
                  checkIn,
                  checkOut,
                  reset
                );
                setReset(false);
                setResult(data);
                turnSeq.current += 1;
                setTurns((old) => [
                  ...old.slice(-2),
                  { id: turnSeq.current, message, reply: data.reply }
                ]);
                if (data.fallback) {
                  setNotice(
                    'Gemini geçici olarak yanıt veremedi; öneriler sunucudaki yerel kurallarla hazırlandı.'
                  );
                }
                setQuery('');
              } catch (error) {
                if (
                  error instanceof ApiDomainError &&
                  (error.status === 400 || error.status === 429 || error.status === 401)
                ) {
                  setNotice(error.message);
                } else {
                  const nights = calculateNights(checkIn, checkOut) ?? 1;
                  const { rooms: matchedRooms, guests } = suggest(
                    message,
                    rooms,
                    count,
                    nights
                  );
                  setReset(true);
                  if (matchedRooms.length > 0) {
                    setResult({
                      guests,
                      checkIn,
                      checkOut,
                      rooms: matchedRooms.map((room) => ({
                        ...room,
                        totalPrice: room.pricePerNight * nights
                      })),
                      reply: '',
                      fallback: true
                    });
                    setNotice(
                      'Sunucuya ulaşılamadı. Tarayıcıdaki yerel arama yalnızca son mesajı kullandı; isterseniz Forma aktar ile seçebilirsiniz.'
                    );
                  } else {
                    setNotice(
                      'Sunucuya ulaşılamadı. Tarayıcıdaki yerel aramada uygun oda bulunamadı.'
                    );
                  }
                  setQuery('');
                }
              } finally {
                setBusy(false);
              }
            }}
          >
            <input
              className="form-input"
              aria-label="Oda tercihiniz"
              ref={input}
              placeholder="3 kişi, deniz manzaralı…"
              required
              maxLength={320}
              readOnly={busy}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              className="btn btn-primary"
              aria-label="Mesaj gönder"
              disabled={!query.trim() || disabled || busy}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                fill="none"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 3l18 9-18 9 3-9-3-9Zm3 9h15" />
              </svg>
            </button>
          </form>
          <small className="chat-note">
            {disabled
              ? 'Tarihleri ve oda durumunu kontrol edin.'
              : 'Mesajınız Google’a gönderilmez.'}
          </small>
        </section>
      )}
    </div>
  );
}
