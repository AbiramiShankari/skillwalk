import type { ApiEnvelope, ApiErrorEnvelope } from "@/types/api";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly fields?: Record<string, string[]>;

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string[]>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split("=")[1]) : null;
}

export function getClientApiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL || "/api/v1";
}

export function getServerApiBase(): string {
  const base = process.env.BACKEND_API_URL || "http://localhost:8080";
  return `${base.replace(/\/$/, "")}/api/v1`;
}

export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  isMultipart?: boolean;
  tags?: string[];
  revalidate?: number | false;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiEnvelope<T>> {
  const isServer = typeof window === "undefined";
  const base = isServer ? getServerApiBase() : getClientApiBase();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${base}${normalizedPath}`;

  const headers = new Headers(options.headers);
  const method = (options.method || "GET").toUpperCase();

  if (!options.isMultipart && options.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (!isServer && ["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const csrf = readCookie("skillwalk_csrf");
    if (csrf) {
      headers.set("X-CSRF-Token", csrf);
    }
  }

  const nextConfig =
    isServer && (options.tags || options.revalidate !== undefined)
      ? {
          tags: options.tags,
          revalidate: options.revalidate,
        }
      : undefined;

  const response = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: "include",
    body: options.isMultipart
      ? (options.body as BodyInit)
      : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
    ...(nextConfig ? { next: nextConfig } : {}),
  });

  if (!response.ok) {
    let errBody: ApiErrorEnvelope | null = null;
    try {
      errBody = (await response.json()) as ApiErrorEnvelope;
    } catch {
      // ignore non-JSON error
    }
    throw new ApiClientError(
      response.status,
      errBody?.error?.code || "HTTP_ERROR",
      errBody?.error?.message || `Request failed (${response.status})`,
      errBody?.error?.fields,
    );
  }

  return (await response.json()) as ApiEnvelope<T>;
}
