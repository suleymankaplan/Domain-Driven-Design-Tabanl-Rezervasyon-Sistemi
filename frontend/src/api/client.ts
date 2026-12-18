import type {
  ApiErrorPayload,
  CreateReservationPayload,
  DemandLevel,
  DemandLevelMeta,
  HealthResponse,
  NotificationDTO,
  ReservationDTO,
  ReservationStatus,
  RoomDTO,
} from '../types/api';

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:3001'
).replace(/\/+$/, '');

export class ApiDomainError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    status: number,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiDomainError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

let token = '';
export async function login(user: string, password: string) {
  const result = await request<{token: string}>('/api/login', {
    method: 'POST', body: JSON.stringify({ user, password })
  });
  token = result.token;
}

export async function logout() {
  try { await request('/api/logout', { method: 'POST' }); }
  finally { token = ''; }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  let response: Response;

  try {
    response = await fetch(url, {
      ...init,
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiDomainError(
      'NETWORK_ERROR',
      'Sunucuya bağlanılamadı. Backend servisinin çalıştığından emin olun.',
      0
    );
  }

  let body: unknown = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      body = await response.json();
    } catch {
      body = null;
    }
  } else {
    try {
      const text = await response.text();
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
  }

  if (response.status === 401 && token && path !== '/api/login') {
    token = '';
    window.dispatchEvent(new Event('session-ended'));
  }
  if (!response.ok) {
    const apiErr = body as ApiErrorPayload | null;
    if (apiErr && typeof apiErr === 'object' && apiErr.error) {
      throw new ApiDomainError(
        apiErr.error.code || 'UNKNOWN_ERROR',
        apiErr.error.message || 'Beklenmeyen bir iş kuralı hatası oluştu.',
        response.status,
        apiErr.error.details
      );
    }
    throw new ApiDomainError(
      'INTERNAL_SERVER_ERROR',
      `Sunucu isteği işleyemedi (HTTP ${response.status}).`,
      response.status
    );
  }

  return body as T;
}

export interface Suggestion {
  guests: number;
  checkIn: string;
  checkOut: string;
  rooms: (RoomDTO & {totalPrice:number})[];
  reply: string;
  fallback?: boolean;
}

export const apiClient = {
  assistant(message:string, checkIn:string, checkOut:string, reset:boolean) {
    return request<Suggestion>('/api/assistant', {
      method:'POST', body:JSON.stringify({message,checkIn,checkOut,reset})
    });
  },
  async getHealth(): Promise<HealthResponse> {
    return request<HealthResponse>('/api/health');
  },

  async getDemandLevel(): Promise<DemandLevelMeta> {
    const res = await request<{ data: DemandLevelMeta }>('/api/pricing/demand');
    return res.data;
  },

  async setDemandLevel(level: DemandLevel): Promise<DemandLevelMeta> {
    const res = await request<{ data: DemandLevelMeta }>('/api/pricing/demand', {
      method: 'PUT',
      body: JSON.stringify({ level }),
    });
    return res.data;
  },

  async getRooms(checkIn?: string, checkOut?: string): Promise<RoomDTO[]> {
    const params = new URLSearchParams();
    if (checkIn) params.set('checkIn', checkIn);
    if (checkOut) params.set('checkOut', checkOut);
    const query = params.toString();
    const res = await request<{ data: RoomDTO[] }>(
      `/api/rooms${query ? `?${query}` : ''}`
    );
    return res.data;
  },

  async getReservations(status?: ReservationStatus): Promise<ReservationDTO[]> {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    const res = await request<{ data: ReservationDTO[] }>(
      `/api/reservations${query}`
    );
    return res.data;
  },

  async createReservation(
    payload: CreateReservationPayload
  ): Promise<ReservationDTO> {
    const res = await request<{ data: ReservationDTO }>('/api/reservations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async cancelReservation(
    id: string,
    reason?: string
  ): Promise<ReservationDTO> {
    const res = await request<{ data: ReservationDTO }>(
      `/api/reservations/${encodeURIComponent(id)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify(reason ? { reason } : {}),
      }
    );
    return res.data;
  },

  async getNotifications(): Promise<NotificationDTO[]> {
    const res = await request<{ data: NotificationDTO[] }>(
      '/api/notifications'
    );
    return res.data;
  },
};
