import { ApiError } from './index';
import { authFetch } from './auth';

const baseUrl = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, '');
const REPORT_TIMEOUT_MS = 100_000;

type FavoritesReportOptions = {
  sessionId?: string | null;
  authToken?: string | null;
  mode?: 'raising' | 'investing';
  signal?: AbortSignal;
};

export async function requestFavoritesReport(
  entityIds: string[],
  opts: FavoritesReportOptions = {},
): Promise<{ blob: Blob; notIncluded: string[] }> {
  if (process.env.EXPO_PUBLIC_MOCK === '1') {
    throw new ApiError('mock_unavailable', 'El informe PDF necesita el servidor en marcha.', 503);
  }

  const ids = [...new Set(entityIds)].slice(0, 10);
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  if (opts.signal?.aborted) controller.abort();
  else opts.signal?.addEventListener('abort', abortFromCaller, { once: true });
  const timer = setTimeout(() => controller.abort(), REPORT_TIMEOUT_MS);

  try {
    let response: Response;
    try {
      response = await authFetch(`${baseUrl}/api/favorites/report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(opts.authToken ? { Authorization: `Bearer ${opts.authToken}` } : {}),
        },
        body: JSON.stringify({
          entity_ids: ids,
          ...(opts.sessionId ? { session_id: opts.sessionId } : {}),
          ...(opts.mode ? { mode: opts.mode } : {}),
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        throw new ApiError('report_timeout', 'El informe ha tardado demasiado. Inténtalo de nuevo.', 504);
      }
      throw new ApiError('network_error', 'No se puede conectar con el servidor.', 0);
    }

    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      const payload = body as { error?: { code?: string; message?: string } } | null;
      const stateMessages: Record<number, string> = {
        401: 'Entra en tu cuenta para descargar el informe.',
        422: 'Algún favorito no es una empresa válida de Cala.',
        429: 'Demasiados informes. Prueba en un minuto.',
        404: 'Ninguno de tus favoritos está en Cala.',
        503: 'Cala ha llegado a su límite diario. Prueba más tarde.',
        502: 'Cala no puede cargar tus favoritos ahora mismo.',
        504: 'El informe ha tardado demasiado. Inténtalo de nuevo.',
      };
      throw new ApiError(
        payload?.error?.code ?? 'http_error',
        stateMessages[response.status] ?? payload?.error?.message ?? `La petición ha fallado (${response.status}).`,
        response.status,
      );
    }

    let blob: Blob;
    try {
      blob = await response.blob();
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        throw new ApiError('report_timeout', 'El informe ha tardado demasiado. Inténtalo de nuevo.', 504);
      }
      throw new ApiError('network_error', 'No se puede conectar con el servidor.', 0);
    }
    const notIncludedHeader = response.headers.get('X-Favorites-Not-Included') ?? '';
    const notIncluded = notIncludedHeader.split(',').map((id) => id.trim()).filter(Boolean);
    return { blob, notIncluded };
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', abortFromCaller);
  }
}
