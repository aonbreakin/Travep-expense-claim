import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

function getOrigin(request: Request): string {
  const fwdHost = request.headers.get("x-forwarded-host");
  const fwdProto = request.headers.get("x-forwarded-proto") ?? "https";
  if (fwdHost) return `${fwdProto}://${fwdHost}`;
  return new URL(request.url).origin;
}

function getCookie(request: Request, name: string): string | null {
  const cookie = request.headers.get("cookie");
  if (!cookie) return null;
  const m = cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : null;
}

export const Route = createFileRoute("/api/public/auth/line/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const cookieState = getCookie(request, "line_oauth_state");
        const origin = getOrigin(request);

        if (!code || !state || !cookieState || state !== cookieState) {
          return Response.redirect(`${origin}/login?error=invalid_state`, 302);
        }

        const channelId = process.env.LINE_CHANNEL_ID!;
        const channelSecret = process.env.LINE_CHANNEL_SECRET!;
        const redirectUri = `${origin}/api/public/auth/line/callback`;

        // Exchange code for token
        const tokenRes = await fetch("https://api.line.me/oauth2/v2.1/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code,
            redirect_uri: redirectUri,
            client_id: channelId,
            client_secret: channelSecret,
          }),
        });
        if (!tokenRes.ok) {
          console.error("LINE token error", await tokenRes.text());
          return Response.redirect(`${origin}/login?error=token`, 302);
        }
        const token = await tokenRes.json() as { access_token: string };

        // Fetch profile
        const profRes = await fetch("https://api.line.me/v2/profile", {
          headers: { Authorization: `Bearer ${token.access_token}` },
        });
        if (!profRes.ok) {
          return Response.redirect(`${origin}/login?error=profile`, 302);
        }
        const profile = await profRes.json() as {
          userId: string;
          displayName: string;
          pictureUrl?: string;
        };

        const email = `line_${profile.userId.toLowerCase()}@line.local`;

        // Create user (ignore if exists)
        const created = await supabaseAdmin.auth.admin.createUser({
          email,
          email_confirm: true,
          user_metadata: {
            line_user_id: profile.userId,
            display_name: profile.displayName,
            picture_url: profile.pictureUrl,
            provider: "line",
          },
        });

        let userId: string | undefined = created.data.user?.id;
        if (!userId) {
          // find existing
          const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
          userId = list.users.find((u) => u.email === email)?.id;
        }
        if (!userId) {
          return Response.redirect(`${origin}/login?error=user`, 302);
        }

        // Upsert profile
        await supabaseAdmin.from("profiles").upsert(
          {
            user_id: userId,
            line_user_id: profile.userId,
            display_name: profile.displayName,
            picture_url: profile.pictureUrl ?? null,
          },
          { onConflict: "user_id" },
        );

        // Generate magic link to log them in
        const { data: link, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
          type: "magiclink",
          email,
        });
        if (linkErr || !link.properties?.hashed_token) {
          console.error("magic link err", linkErr);
          return Response.redirect(`${origin}/login?error=link`, 302);
        }

        const verifyUrl = new URL(`${origin}/auth/verify`);
        verifyUrl.searchParams.set("token_hash", link.properties.hashed_token);
        verifyUrl.searchParams.set("type", "magiclink");
        return new Response(null, {
          status: 302,
          headers: {
            Location: verifyUrl.toString(),
            "Set-Cookie": `line_oauth_state=; Path=/; Max-Age=0`,
          },
        });
      },
    },
  },
});
