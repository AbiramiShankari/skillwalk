import { NextRequest, NextResponse } from "next/server";

const BACKEND_BASE = (process.env.BACKEND_API_URL || "http://localhost:8080").replace(/\/$/, "");

async function proxyToBackend(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const targetUrl = new URL(`${BACKEND_BASE}/api/v1/${path.join("/")}`);
  request.nextUrl.searchParams.forEach((value, key) => {
    targetUrl.searchParams.append(key, value);
  });

  const forwardHeaders = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) forwardHeaders.set("content-type", contentType);
  const cookie = request.headers.get("cookie");
  if (cookie) forwardHeaders.set("cookie", cookie);
  const csrf = request.headers.get("x-csrf-token");
  if (csrf) forwardHeaders.set("x-csrf-token", csrf);
  const auth = request.headers.get("authorization");
  if (auth) forwardHeaders.set("authorization", auth);
  const xff = request.headers.get("x-forwarded-for");
  if (xff) forwardHeaders.set("x-forwarded-for", xff);

  const method = request.method.toUpperCase();
  const hasBody = !["GET", "HEAD"].includes(method);
  const body = hasBody ? await request.arrayBuffer() : undefined;

  try {
    const backendResponse = await fetch(targetUrl.toString(), {
      method,
      headers: forwardHeaders,
      body,
      redirect: "manual",
    });

    const responseHeaders = new Headers();
    const respContentType = backendResponse.headers.get("content-type");
    if (respContentType) responseHeaders.set("content-type", respContentType);
    const respDisposition = backendResponse.headers.get("content-disposition");
    if (respDisposition) responseHeaders.set("content-disposition", respDisposition);

    // Forward all Set-Cookie headers cleanly
    const setCookies =
      typeof backendResponse.headers.getSetCookie === "function"
        ? backendResponse.headers.getSetCookie()
        : [];
    for (const c of setCookies) {
      responseHeaders.append("set-cookie", c);
    }

    const data = await backendResponse.arrayBuffer();
    return new NextResponse(data, {
      status: backendResponse.status,
      headers: responseHeaders,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "BACKEND_UNAVAILABLE",
          message: "Unable to reach the Skillwalk API server. Please ensure the Rust backend is running.",
        },
      },
      { status: 503 },
    );
  }
}

export const GET = proxyToBackend;
export const POST = proxyToBackend;
export const PUT = proxyToBackend;
export const PATCH = proxyToBackend;
export const DELETE = proxyToBackend;
