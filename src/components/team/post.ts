/** Kirim ke /api/pesan (JSON atau FormData). Kegagalan apa pun menjadi Error dengan pesan untuk pengguna. */
export async function teamPost<T = object>(body: object | FormData): Promise<T> {
  const form = body instanceof FormData;
  const res = await fetch("/api/pesan", { method: "POST", ...(form ? { body } : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) }).catch(() => null);
  if (!res) throw new Error("Sinyal terputus. Coba lagi.");
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!data.ok) throw new Error(data.error ?? "Gagal. Coba lagi.");
  return data as T;
}
