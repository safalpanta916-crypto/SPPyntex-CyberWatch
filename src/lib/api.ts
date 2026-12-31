/**
 * Fetches JSON from an API route with safe content-type checks and
 * user-friendly error messages (never exposes raw HTML or stack traces).
 */
export async function fetchApiJson<T>(
  url: string,
  fallbackMessage: string,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new Error(fallbackMessage);
  }

  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');

  if (!response.ok) {
    if (isJson) {
      try {
        const body = (await response.json()) as { error?: unknown };
        if (typeof body.error === 'string' && body.error.trim().length > 0) {
          throw new Error(body.error.trim());
        }
      } catch (err) {
        if (err instanceof Error && err.message !== 'Unexpected end of JSON input') {
          throw err;
        }
      }
    }
    throw new Error(fallbackMessage);
  }

  if (!isJson) {
    throw new Error(fallbackMessage);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new Error(fallbackMessage);
  }
}
