export async function request<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  const response = await fetch(url, {
    method,
    headers: body && !isForm ? { "Content-Type": "application/json" } : undefined,
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 401) window.location.assign("/login");
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? `Erro ${response.status}`);
  return data as T;
}
