
-- Profiles table
CREATE TABLE public.profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  line_user_id TEXT UNIQUE,
  display_name TEXT,
  picture_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = user_id);

-- Trips table
CREATE TABLE public.trips (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trip_date DATE NOT NULL DEFAULT CURRENT_DATE,
  name TEXT NOT NULL DEFAULT '',
  car_type TEXT NOT NULL DEFAULT '',
  start_location TEXT NOT NULL DEFAULT '',
  destination TEXT NOT NULL DEFAULT '',
  mile_begin NUMERIC(10,2),
  mile_end NUMERIC(10,2),
  distance NUMERIC(10,2) GENERATED ALWAYS AS (
    CASE WHEN mile_end IS NOT NULL AND mile_begin IS NOT NULL THEN mile_end - mile_begin ELSE NULL END
  ) STORED,
  thb_per_km NUMERIC(10,2) NOT NULL DEFAULT 4,
  total NUMERIC(12,2) GENERATED ALWAYS AS (
    CASE WHEN mile_end IS NOT NULL AND mile_begin IS NOT NULL
      THEN (mile_end - mile_begin) * thb_per_km ELSE NULL END
  ) STORED,
  photo_before_path TEXT,
  photo_after_path TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT mileage_order CHECK (mile_end IS NULL OR mile_begin IS NULL OR mile_end >= mile_begin)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trips TO authenticated;
GRANT ALL ON public.trips TO service_role;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own trips" ON public.trips FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users insert own trips" ON public.trips FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own trips" ON public.trips FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users delete own trips" ON public.trips FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER trips_updated_at BEFORE UPDATE ON public.trips FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Storage bucket for trip photos
INSERT INTO storage.buckets (id, name, public) VALUES ('trip-photos', 'trip-photos', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Users view own trip photos" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'trip-photos' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users upload own trip photos" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'trip-photos' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users update own trip photos" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'trip-photos' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users delete own trip photos" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'trip-photos' AND auth.uid()::text = (storage.foldername(name))[1]);
