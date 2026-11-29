CREATE OR REPLACE FUNCTION public.offer_image_review_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.offer_image_review_updated_at() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS offer_image_reviews_updated ON public.offer_image_reviews;
CREATE TRIGGER offer_image_reviews_updated
BEFORE UPDATE ON public.offer_image_reviews
FOR EACH ROW EXECUTE FUNCTION public.offer_image_review_updated_at();