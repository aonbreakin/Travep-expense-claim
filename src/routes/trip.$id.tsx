import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { TripForm, type TripRow } from "@/components/trip-form";
import { Button } from "@/components/ui/button";
import { ChevronLeft, Loader2 } from "lucide-react";

export const Route = createFileRoute("/trip/$id")({
  component: EditTripPage,
  head: () => ({ meta: [{ title: "Edit Trip · Travel Expense" }] }),
});

function EditTripPage() {
  const { id } = Route.useParams();
  const { user, loading, session } = useAuth();
  const navigate = useNavigate();
  const [trip, setTrip] = useState<TripRow | null>(null);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (!loading && !session) navigate({ to: "/login", replace: true });
  }, [loading, session, navigate]);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("trips")
      .select("*")
      .eq("id", id)
      .maybeSingle()
      .then(({ data }) => {
        setTrip(data as TripRow | null);
        setFetching(false);
      });
  }, [user, id]);

  if (!user || fetching) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!trip) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Trip not found</p>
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
          <h1 className="font-semibold">Edit Trip</h1>
        </div>
      </header>
      <main className="max-w-2xl mx-auto px-4 py-6">
        <TripForm userId={user.id} initial={trip} />
      </main>
    </div>
  );
}
