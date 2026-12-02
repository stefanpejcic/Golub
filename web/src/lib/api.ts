// SPDX-License-Identifier: GPL-3.0-or-later

import { EMBEDDED, u } from './base';
export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit & { headers: Record<string, string> } = {
    method,
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  };
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let res: Response;
  try {
    res = await fetch(u(path), init);
  } catch {
    throw new ApiError('network', 0);
  }
  if (res.status === 204) return undefined as T;
  // A panel that ended its session answers with its own login page: show it.
  if (EMBEDDED && !(res.headers.get('Content-Type') ?? '').includes('json')) {
    location.reload();
    throw new ApiError('auth.required', 401);
  }
  const data = await res.json().catch(() => undefined);
  if (!res.ok) {
    const code = data && typeof data.error === 'string' ? data.error : 'server.error';
    throw new ApiError(code, res.status);
  }
  return data as T;
}
