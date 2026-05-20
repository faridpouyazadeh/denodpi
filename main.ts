const TARGET_BASE = (Deno.env.get("TARGET_DOMAIN") || "").replace(/\/$/, "");

const STRIP_HEADERS = new Set([
  "host",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "forwarded",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-forwarded-port",
]);

Deno.serve(async (req: Request): Promise<Response> => {
  if (!TARGET_BASE) {
    return new Response(
      "Misconfigured: TARGET_DOMAIN is not set",
      { status: 500 },
    );
  }

  try {
    const url = new URL(req.url);

    const targetUrl =
      TARGET_BASE + url.pathname + url.search;

    const headers = new Headers();

    let clientIp: string | null = null;

    for (const [k, v] of req.headers) {
      const key = k.toLowerCase();

      if (STRIP_HEADERS.has(key)) continue;

      // حذف هدرهای مخصوص Vercel
      if (key.startsWith("x-vercel-")) continue;

      if (key === "x-real-ip") {
        clientIp = v;
        continue;
      }

      if (key === "x-forwarded-for") {
        if (!clientIp) clientIp = v;
        continue;
      }

      headers.set(k, v);
    }

    if (clientIp) {
      headers.set("x-forwarded-for", clientIp);
    }

    const method = req.method;

    const hasBody =
      method !== "GET" &&
      method !== "HEAD";

    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body: hasBody ? req.body : undefined,
      redirect: "manual",
    });

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: upstream.headers,
    });
  } catch (err) {
    console.error("relay error:", err);

    return new Response(
      "Bad Gateway: Tunnel Failed",
      { status: 502 },
    );
  }
});