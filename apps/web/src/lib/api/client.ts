const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

const REQUEST_TIMEOUT_MS = 10000;

const NETWORK_ERROR_MESSAGE = "Неполадки с сетью, проверьте наличие интернета";

class NetworkError extends Error {
  constructor() {
    super(NETWORK_ERROR_MESSAGE);
    this.name = "NetworkError";
  }
}

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(message: string, status: number, body?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  private getToken(): string | null {
    if (typeof window === "undefined") return null;
    return localStorage.getItem("auth_token");
  }

  setToken(token: string | null): void {
    if (typeof window === "undefined") return;
    if (token) {
      localStorage.setItem("auth_token", token);
    } else {
      localStorage.removeItem("auth_token");
    }
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
    externalSignal?: AbortSignal,
    timeoutMs = REQUEST_TIMEOUT_MS,
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;

    const token = this.getToken();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) controller.abort();
      else externalSignal.addEventListener("abort", onExternalAbort);
    }

    try {
      let response: Response;
      try {
        response = await fetch(url, {
          ...options,
          headers,
          signal: controller.signal,
        });
      } catch (fetchErr) {
        if (externalSignal?.aborted) throw fetchErr;
        if (fetchErr instanceof Error && fetchErr.name === "TypeError") {
          throw new NetworkError();
        }
        throw fetchErr;
      }

      clearTimeout(timeoutId);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }

      if (!response.ok) {
        if (response.status === 401) {
          this.setToken(null);
          if (
            typeof window !== "undefined" &&
            !window.location.pathname.includes("/login")
          ) {
            window.location.href = "/login";
          }
        }

        let errorMessage = `HTTP ${response.status}`;
        let errorBody: unknown;
        try {
          errorBody = await response.json();
          const parsed = errorBody as { error?: string; message?: string };
          errorMessage = parsed.error || parsed.message || errorMessage;
        } catch {
          const text = await response.text().catch(() => "");
          if (text) {
            errorMessage = text;
          }
        }

        throw new ApiError(errorMessage, response.status, errorBody);
      }

      if (response.status === 204) {
        return null as T;
      }

      return response.json();
    } catch (err) {
      clearTimeout(timeoutId);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
      if (externalSignal?.aborted) {
        throw err;
      }
      if (err instanceof Error && err.name === "AbortError") {
        throw new NetworkError();
      }
      throw err;
    }
  }

  async get<T>(
    endpoint: string,
    params?: Record<string, any>,
    options?: { timeoutMs?: number },
  ): Promise<T> {
    const queryString = params
      ? "?" +
        new URLSearchParams(
          Object.entries(params).reduce(
            (acc, [key, value]) => {
              if (value !== undefined && value !== null && value !== "") {
                acc[key] = String(value);
              }
              return acc;
            },
            {} as Record<string, string>,
          ),
        ).toString()
      : "";

    return this.request<T>(
      `${endpoint}${queryString}`,
      { method: "GET" },
      undefined,
      options?.timeoutMs,
    );
  }

  async post<T>(
    endpoint: string,
    data?: any,
    options?: { timeoutMs?: number },
  ): Promise<T> {
    return this.request<T>(
      endpoint,
      {
        method: "POST",
        body: data ? JSON.stringify(data) : undefined,
      },
      undefined,
      options?.timeoutMs,
    );
  }

  async postFile<T>(
    endpoint: string,
    file: File,
    options?: { timeoutMs?: number },
  ): Promise<T> {
    return this.request<T>(
      endpoint,
      {
        method: "POST",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          "X-File-Name": encodeURIComponent(file.name),
        },
        body: file,
      },
      undefined,
      options?.timeoutMs,
    );
  }

  async getBlob(endpoint: string, timeoutMs = 60_000): Promise<Blob> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const token = this.getToken();

    try {
      const response = await fetch(this.baseUrl + endpoint, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}`;
        try {
          const error = await response.json();
          errorMessage = error.error || error.message || errorMessage;
        } catch {
          const responseText = await response.text().catch(() => "");
          if (responseText) errorMessage = responseText;
        }
        throw new Error(errorMessage);
      }

      return response.blob();
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async postBlob(
    endpoint: string,
    data: unknown,
    timeoutMs = 60_000,
  ): Promise<Blob> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const token = this.getToken();

    try {
      const response = await fetch(this.baseUrl + endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(data),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}`;
        try {
          const error = await response.json();
          errorMessage = error.error || error.message || errorMessage;
        } catch {
          const responseText = await response.text().catch(() => "");
          if (responseText) errorMessage = responseText;
        }
        throw new Error(errorMessage);
      }

      return response.blob();
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async put<T>(endpoint: string, data: any, signal?: AbortSignal): Promise<T> {
    return this.request<T>(
      endpoint,
      {
        method: "PUT",
        body: JSON.stringify(data),
      },
      signal,
    );
  }

  async patch<T>(endpoint: string, data: any): Promise<T> {
    return this.request<T>(endpoint, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  async delete<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, {
      method: "DELETE",
      headers: {
        "Content-Type": "text/plain",
      },
    });
  }
}

export const apiClient = new ApiClient(API_BASE_URL);
