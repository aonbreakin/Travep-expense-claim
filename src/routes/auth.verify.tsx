import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth/verify")({
  component: VerifyPage,
  validateSearch: (s: Record<string, unknown>) => ({
    token_hash: (s.token_hash as string) ?? "",
    type: ((s.type as string) ?? "magiclink") as "magiclink",
  }),
});

function VerifyPage() {
  const { token_hash, type } = Route.useSearch();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!token_hash) {
        setError("Missing token");
        return;
      }
      const { error } = await supabase.auth.verifyOtp({ token_hash, type });
      if (error) {
        setError(error.message);
        return;
      }
      navigate({ to: "/", replace: true });
    })();
  }, [token_hash, type, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center">
        {error ? (
          <p className="text-destructive">Login failed: {error}</p>
        ) : (
          <p className="text-muted-foreground">Signing you in…</p>
        )}
      </div>
    </div>
  );
}
