export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    // Reads are safe to repeat. Writes are not (a lost reply could duplicate a task), so those just report.
    if (method !== 'GET') throw new ApiError(0, 'Sem conexão com o servidor.');
    await wait(400);
    try {
      response = await fetch(path, init);
    } catch {
      throw new ApiError(0, 'Sem conexão com o servidor.');
    }
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.error ?? 'Algo deu errado. Tente de novo.');
  return data as T;
}
