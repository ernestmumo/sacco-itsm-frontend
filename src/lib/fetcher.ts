export interface FetcherError extends Error {
  status?: number;
  info?: unknown;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const fetcher = async (url: string): Promise<any> => {
  const res = await fetch(url);
  let payload: unknown = null;

  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const serverMessage =
      payload &&
      typeof payload === "object" &&
      "error" in payload &&
      typeof (payload as { error?: unknown }).error === "string"
        ? (payload as { error: string }).error
        : `Request failed (${res.status})`;

    const err: FetcherError = new Error(serverMessage);
    err.status = res.status;
    err.info = payload;
    throw err;
  }

  return payload;
};
