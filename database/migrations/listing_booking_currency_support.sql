
-- Oceanora: Listing and Booking Currency Support
-- Adds listing currency and snapshots it into every new booking.
-- Preserves existing booking availability safeguards.

BEGIN;

ALTER TABLE public.listings
ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'USD';

ALTER TABLE public.listings
DROP CONSTRAINT IF EXISTS listings_currency_format_check;

ALTER TABLE public.listings
ADD CONSTRAINT listings_currency_format_check
CHECK (currency ~ '^[A-Z]{3}$');

-- Historical bookings remain NULL; new bookings receive listing currency.
ALTER TABLE public.bookings
ADD COLUMN IF NOT EXISTS currency text;

ALTER TABLE public.bookings
DROP CONSTRAINT IF EXISTS bookings_currency_format_check;

ALTER TABLE public.bookings
ADD CONSTRAINT bookings_currency_format_check
CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$');

CREATE OR REPLACE FUNCTION public.create_booking_if_available(
 p_booking_id uuid,
 p_user_id uuid,
 p_listing_id uuid,
 p_customer_name text,
 p_customer_email text,
 p_customer_phone text,
 p_start_date date,
 p_end_date date,
 p_total_price numeric,
 p_booking_details jsonb
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
 v_category text;
 v_currency text;
BEGIN
 IF p_booking_id IS NULL OR p_listing_id IS NULL OR p_start_date IS NULL
 OR p_end_date IS NULL OR p_end_date < p_start_date
 OR p_total_price IS NULL OR p_total_price <= 0
 OR p_customer_name IS NULL OR length(trim(p_customer_name)) = 0
 OR p_customer_email IS NULL OR p_customer_phone IS NULL
 THEN
   RAISE EXCEPTION 'INVALID_BOOKING_DETAILS';
 END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended(p_listing_id::text,0));

 SELECT category, currency
 INTO v_category, v_currency
 FROM public.listings
 WHERE id = p_listing_id
 FOR UPDATE;

 IF NOT FOUND THEN
   RAISE EXCEPTION 'LISTING_NOT_FOUND';
 END IF;

 IF v_currency IS NULL OR v_currency !~ '^[A-Z]{3}$' THEN
   RAISE EXCEPTION 'INVALID_LISTING_CURRENCY';
 END IF;

 -- Tours do not use accommodation date-overlap checks.
 IF lower(v_category) NOT LIKE '%tour%' AND p_end_date > p_start_date THEN
   IF EXISTS (
     SELECT 1
     FROM public.bookings b
     WHERE b.listing_id = p_listing_id
       AND (
         b.status = 'confirmed'
         OR (
           b.status = 'pending_payment'
           AND b.payment_status IN ('unpaid','pending')
           AND COALESCE(
             b.payment_expires_at,
             b.created_at + interval '10 minutes'
           ) > now()
         )
       )
       AND p_start_date < b.end_date
       AND p_end_date > b.start_date
   ) THEN
     RAISE EXCEPTION 'BOOKING_CONFLICT';
   END IF;
 END IF;

 INSERT INTO public.bookings (
   id, user_id, listing_id,
   customer_name, customer_email, customer_phone,
   start_date, end_date,
   status, payment_status, total_price,
   currency, booking_details, payment_expires_at
 )
 VALUES (
   p_booking_id, p_user_id, p_listing_id,
   trim(p_customer_name), trim(p_customer_email), trim(p_customer_phone),
   p_start_date, p_end_date,
   'pending_payment', 'unpaid', p_total_price,
   v_currency, COALESCE(p_booking_details,'{}'::jsonb),
   now() + interval '10 minutes'
 );

 RETURN p_booking_id;
END;
$function$;

COMMIT;
