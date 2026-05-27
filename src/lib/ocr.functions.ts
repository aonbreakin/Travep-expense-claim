import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const OcrSchema = z.object({
  imageBase64: z.string().min(20).max(15_000_000),
  mimeType: z.string().default("image/jpeg"),
});

export const ocrMileage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => OcrSchema.parse(input))
  .handler(async ({ data }) => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY missing");

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content:
              "You read odometer photos. Return ONLY the numeric reading in kilometers as a plain number, no units, no commas. If unreadable, return 0.",
          },
          {
            role: "user",
            content: [
              { type: "text", text: "What is the odometer reading?" },
              {
                type: "image_url",
                image_url: { url: `data:${data.mimeType};base64,${data.imageBase64}` },
              },
            ],
          },
        ],
      }),
    });

    if (!res.ok) {
      const t = await res.text();
      console.error("AI OCR error", res.status, t);
      if (res.status === 429) return { value: null, error: "rate_limited" as const };
      if (res.status === 402) return { value: null, error: "no_credits" as const };
      return { value: null, error: "ocr_failed" as const };
    }
    const json = await res.json() as { choices: Array<{ message: { content: string } }> };
    const raw = json.choices?.[0]?.message?.content ?? "";
    const num = parseFloat(raw.replace(/[^0-9.]/g, ""));
    if (!isFinite(num)) return { value: null, error: "parse_failed" as const };
    return { value: num, error: null };
  });
