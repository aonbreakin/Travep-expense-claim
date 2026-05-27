import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, FileSpreadsheet, LogOut, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/")({
  component: Dashboard,
  head: () => ({ meta: [{ title: "Travel Expense" }] }),
});

type Trip = {
  id: string;
  trip_date: string;
  name: string;
  car_type: string;
  start_location: string;
  destination: string;
  mile_begin: number | null;
  mile_end: number | null;
  distance: number | null;
  thb_per_km: number;
  total: number | null;
  status: "draft" | "submitted";
};

function Dashboard() {
  const { session, user, loading } = useAuth();
  const navigate = useNavigate();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [displayName, setDisplayName] = useState<string>("");

  useEffect(() => {
    if (!loading && !session) navigate({ to: "/login", replace: true });
  }, [loading, session, navigate]);

  const load = useCallback(async () => {
    if (!user) return;
    const [{ data: tr }, { data: prof }] = await Promise.all([
      supabase.from("trips").select("*").order("trip_date", { ascending: false }),
      supabase.from("profiles").select("display_name").eq("user_id", user.id).maybeSingle(),
    ]);
    setTrips((tr ?? []) as Trip[]);
    setDisplayName(prof?.display_name ?? user.email ?? "");
  }, [user]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const exportExcel = () => {
    const submitted = trips.filter((t) => t.status === "submitted");
    if (submitted.length === 0) {
      toast.error("No submitted trips to export");
      return;
    }
    const rows = submitted.map((t) => ({
      Date: t.trip_date,
      Name: t.name,
      "Car Type": t.car_type,
      Start: t.start_location,
      Destination: t.destination,
      "Mile Begin": t.mile_begin,
      "Mile End": t.mile_end,
      Distance: t.distance,
      "THB/km": t.thb_per_km,
      Total: t.total,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [
      { wch: 12 }, { wch: 18 }, { wch: 16 }, { wch: 16 }, { wch: 16 },
      { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 12 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Travel Expenses");
    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `travel-expense-${stamp}.xlsx`);
  };

  const logout = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/login", replace: true });
  };

  if (loading || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="bg-background border-b sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          <div>
            <h1 className="font-semibold">Travel Expense</h1>
            <p className="text-xs text-muted-foreground">{displayName}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={logout}>
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Link to="/trip/new">
            <Button className="w-full h-12">
              <Plus className="w-4 h-4 mr-1" /> New trip
            </Button>
          </Link>
          <Button variant="secondary" className="h-12" onClick={exportExcel}>
            <FileSpreadsheet className="w-4 h-4 mr-1" /> Export Excel
          </Button>
        </div>

        <div className="space-y-2">
          {trips.length === 0 ? (
            <Card className="p-8 text-center text-muted-foreground">
              No trips yet. Create your first one.
            </Card>
          ) : (
            trips.map((t) => (
              <Link key={t.id} to="/trip/$id" params={{ id: t.id }}>
                <Card className="p-4 hover:bg-accent/40 transition-colors">
                  <div className="flex justify-between items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{t.trip_date}</span>
                        <Badge variant={t.status === "submitted" ? "default" : "secondary"} className="text-[10px]">
                          {t.status}
                        </Badge>
                      </div>
                      <p className="font-medium mt-1 truncate">
                        {t.start_location || "—"} → {t.destination || "—"}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {t.name} · {t.car_type}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-muted-foreground">{t.distance ?? 0} km</p>
                      <p className="font-semibold">฿ {(t.total ?? 0).toFixed(2)}</p>
                    </div>
                  </div>
                </Card>
              </Link>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
