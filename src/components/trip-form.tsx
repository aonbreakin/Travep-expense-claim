import { useState, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { ocrMileage } from "@/lib/ocr.functions";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Camera, ScanLine } from "lucide-react";

export type TripRow = {
  id: string;
  trip_date: string;
  name: string;
  car_type: string;
  start_location: string;
  destination: string;
  mile_begin: number | null;
  mile_end: number | null;
  thb_per_km: number;
  photo_before_path: string | null;
  photo_after_path: string | null;
  status: "draft" | "submitted";
};

type Props = {
  userId: string;
  initial?: TripRow;
};

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = r.result as string;
      resolve(s.split(",")[1] ?? "");
    };
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

export function TripForm({ userId, initial }: Props) {
  const navigate = useNavigate();
  const ocr = useServerFn(ocrMileage);
  const tripId = useRef(initial?.id ?? crypto.randomUUID());
  const [date, setDate] = useState(initial?.trip_date ?? new Date().toISOString().slice(0, 10));
  const [name, setName] = useState(initial?.name ?? "");
  const [carType, setCarType] = useState(initial?.car_type ?? "");
  const [start, setStart] = useState(initial?.start_location ?? "");
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [mileBegin, setMileBegin] = useState<string>(initial?.mile_begin?.toString() ?? "");
  const [mileEnd, setMileEnd] = useState<string>(initial?.mile_end?.toString() ?? "");
  const [rate, setRate] = useState<string>(initial?.thb_per_km?.toString() ?? "4");

  const [photoBefore, setPhotoBefore] = useState<File | null>(null);
  const [photoAfter, setPhotoAfter] = useState<File | null>(null);
  const [previewBefore, setPreviewBefore] = useState<string | null>(null);
  const [previewAfter, setPreviewAfter] = useState<string | null>(null);
  const [ocrLoading, setOcrLoading] = useState<"before" | "after" | null>(null);
  const [saving, setSaving] = useState(false);

  const distance =
    mileEnd && mileBegin ? Math.max(0, parseFloat(mileEnd) - parseFloat(mileBegin)) : 0;
  const total = distance * (parseFloat(rate) || 0);

  const handleFile = async (which: "before" | "after", file: File) => {
    const url = URL.createObjectURL(file);
    if (which === "before") {
      setPhotoBefore(file);
      setPreviewBefore(url);
    } else {
      setPhotoAfter(file);
      setPreviewAfter(url);
    }
  };

  const runOcr = async (which: "before" | "after") => {
    const file = which === "before" ? photoBefore : photoAfter;
    if (!file) {
      toast.error("Upload a photo first");
      return;
    }
    setOcrLoading(which);
    try {
      const base64 = await fileToBase64(file);
      const result = await ocr({ data: { imageBase64: base64, mimeType: file.type } });
      if (result.error === "rate_limited") {
        toast.error("AI rate limit reached. Please wait a moment.");
      } else if (result.error === "no_credits") {
        toast.error("AI credits exhausted. Add credits in workspace settings.");
      } else if (result.error || result.value == null) {
        toast.error("Could not read odometer. Type the number manually.");
      } else {
        const v = result.value.toString();
        if (which === "before") setMileBegin(v);
        else setMileEnd(v);
        toast.success(`Read: ${v} km`);
      }
    } finally {
      setOcrLoading(null);
    }
  };

  const uploadPhoto = async (file: File, which: "before" | "after"): Promise<string> => {
    const ext = file.name.split(".").pop() ?? "jpg";
    const path = `${userId}/${tripId.current}/${which}.${ext}`;
    const { error } = await supabase.storage
      .from("trip-photos")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (error) throw error;
    return path;
  };

  const save = async (status: "draft" | "submitted") => {
    const begin = mileBegin ? parseFloat(mileBegin) : null;
    const end = mileEnd ? parseFloat(mileEnd) : null;
    if (status === "submitted") {
      if (!name || !carType || !start || !destination) {
        toast.error("Fill all fields before submitting");
        return;
      }
      if (begin == null || end == null) {
        toast.error("Both mileage values required");
        return;
      }
      if (end < begin) {
        toast.error("Mileage end must be greater than or equal to begin");
        return;
      }
    }

    setSaving(true);
    try {
      let beforePath = initial?.photo_before_path ?? null;
      let afterPath = initial?.photo_after_path ?? null;
      if (photoBefore) beforePath = await uploadPhoto(photoBefore, "before");
      if (photoAfter) afterPath = await uploadPhoto(photoAfter, "after");

      const payload = {
        id: tripId.current,
        user_id: userId,
        trip_date: date,
        name,
        car_type: carType,
        start_location: start,
        destination,
        mile_begin: begin,
        mile_end: end,
        thb_per_km: parseFloat(rate) || 0,
        photo_before_path: beforePath,
        photo_after_path: afterPath,
        status,
      };

      const { error } = await supabase.from("trips").upsert(payload, { onConflict: "id" });
      if (error) throw error;
      toast.success(status === "submitted" ? "Submitted!" : "Draft saved");
      navigate({ to: "/", replace: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Save failed";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4">
        <PhotoCard
          label="Odometer — Before"
          preview={previewBefore ?? null}
          onPick={(f) => handleFile("before", f)}
          onOcr={() => runOcr("before")}
          ocrLoading={ocrLoading === "before"}
        />
        <PhotoCard
          label="Odometer — After"
          preview={previewAfter ?? null}
          onPick={(f) => handleFile("after", f)}
          onOcr={() => runOcr("after")}
          ocrLoading={ocrLoading === "after"}
        />
      </div>

      <Card className="p-4 space-y-4">
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
        </Field>
        <Field label="Car type">
          <Input value={carType} onChange={(e) => setCarType(e.target.value)} placeholder="e.g. Toyota Vios" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start">
            <Input value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Destination">
            <Input value={destination} onChange={(e) => setDestination(e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Mile begin">
            <Input
              type="number"
              inputMode="decimal"
              value={mileBegin}
              onChange={(e) => setMileBegin(e.target.value)}
            />
          </Field>
          <Field label="Mile end">
            <Input
              type="number"
              inputMode="decimal"
              value={mileEnd}
              onChange={(e) => setMileEnd(e.target.value)}
            />
          </Field>
        </div>
        <Field label="THB / km">
          <Input
            type="number"
            inputMode="decimal"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3 pt-2 border-t">
          <Stat label="Distance" value={`${distance.toFixed(2)} km`} />
          <Stat label="Total" value={`฿ ${total.toFixed(2)}`} />
        </div>
      </Card>

      <div className="flex gap-3">
        <Button variant="outline" className="flex-1" disabled={saving} onClick={() => save("draft")}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save draft"}
        </Button>
        <Button className="flex-1" disabled={saving} onClick={() => save("submitted")}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Submit"}
        </Button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs uppercase tracking-wide text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold">{value}</p>
    </div>
  );
}

function PhotoCard({
  label,
  preview,
  onPick,
  onOcr,
  ocrLoading,
}: {
  label: string;
  preview: string | null;
  onPick: (f: File) => void;
  onOcr: () => void;
  ocrLoading: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <Card className="p-3 space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="w-full aspect-square rounded-md border-2 border-dashed border-border bg-muted/30 flex items-center justify-center overflow-hidden"
      >
        {preview ? (
          <img src={preview} alt={label} className="w-full h-full object-cover" />
        ) : (
          <Camera className="w-8 h-8 text-muted-foreground" />
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && onPick(e.target.files[0])}
      />
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="w-full"
        disabled={ocrLoading || !preview}
        onClick={onOcr}
      >
        {ocrLoading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <>
            <ScanLine className="w-4 h-4 mr-1" /> Read odometer
          </>
        )}
      </Button>
    </Card>
  );
}
