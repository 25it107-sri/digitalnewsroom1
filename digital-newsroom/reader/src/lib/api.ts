export class PublicApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = 'PublicApiError';
  }
}

export async function getPublic<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/public${path}`);
  } catch {
    throw new PublicApiError('The news service is unavailable. Please try again shortly.', 0);
  }

  if (!response.ok) {
    let message = 'We could not load this page.';
    try {
      const payload = (await response.json()) as { error?: string };
      message = payload.error || message;
    } catch {
      // Keep the readable default when the server does not return JSON.
    }
    throw new PublicApiError(message, response.status);
  }

  return response.status === 204 ? (undefined as T) : (response.json() as Promise<T>);
}

export async function recordArticleView(id: string) {
  let response: Response;
  try {
    response = await fetch(`/api/public/articles/${encodeURIComponent(id)}/views`, { method: 'POST' });
  } catch {
    return;
  }
  if (!response.ok && response.status !== 404) {
    throw new PublicApiError('This article view could not be recorded.', response.status);
  }
}
