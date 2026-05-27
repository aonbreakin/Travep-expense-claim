import { createFileRoute } from "@tanstack/react-router";

function getOrigin(request: Request): string {
  const fwdHost = request.headers.get("x-forwarded-host");
  const fwdProto = request.headers.get("x-forwarded-proto") ?? "https";
  if (fwdHost) return `${fwdProto}://${fwdHost}`;
  return new URL(request.url).origin;
}

export const Route = createFileRoute("/api/public/auth/line/start")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const channelId = process.env.LINE_CHANNEL_ID;
        if (!channelId) {
          return new Response("LINE_CHANNEL_ID not configured", { status: 500 });
        }
        const origin = getOrigin(request);
        const redirectUri = `${origin}/api/public/auth/line/callback`;
        const state = crypto.randomUUID();
        const url = new URL("https://access.line.me/oauth2/v2.1/authorize");
        url.searchParams.set("response_type", "code");
        url.searchParams.set("client_id", channelId);
        url.searchParams.set("redirect_uri", redirectUri);
        url.searchParams.set("state", state);
        url.searchParams.set("scope", "profile openid");
        return new Response(null, {
          status: 302,
          headers: {
            Location: url.toString(),
            "Set-Cookie": `line_oauth_state=${state}; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax`,
          },
        });
      },
    },
  },
});
