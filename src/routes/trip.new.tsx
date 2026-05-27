import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { TripForm } from "@/components/trip-form";
import { Button } from "@/components/ui/button";
import { ChevronLeft, Loader2 } from "lucide-react";

export const Route = createFileRoute("/trip/new")({
  component: NewTripPage,
  head: () => ({ meta: [{ title: "New Trip · Travel Expense" }] }),
});

function NewTripPage() {
  const { user, loading, session } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !session) navigate({ to: "/login", replace: true });
  }, [loading, session, navigate]);

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="bg-background border-b sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-2">
          <Link to="/">
            <Button variant="ghost" size="icon">
              <ChevronLeft className="w-4 h-4" />
            </Button>
          </Link>
          <h1 className="font-semibold">New Trip</h1>
        </div>
      </header>
      <main className="max-w-2xl mx-auto px-4 py-6">
        <TripForm userId={user.id} />
      </main>
    </div>
  );
}
