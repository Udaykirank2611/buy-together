CREATE TABLE public.offer_image_reviews (
 path text PRIMARY KEY, owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 decision text NOT NULL DEFAULT 'processing', reason text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.offer_image_reviews TO authenticated;
GRANT ALL ON public.offer_image_reviews TO service_role;
ALTER TABLE public.offer_image_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY offer_image_review_read ON public.offer_image_reviews FOR SELECT TO authenticated USING ((SELECT public.is_active()) AND (owner_id=(SELECT auth.uid()) OR (SELECT public.is_admin())));
CREATE INDEX offer_image_reviews_owner_idx ON public.offer_image_reviews(owner_id);
CREATE TRIGGER offer_image_reviews_updated BEFORE UPDATE ON public.offer_image_reviews FOR EACH ROW EXECUTE FUNCTION public.updated_at();
ALTER TABLE public.offers ADD COLUMN "reviewReason" text NOT NULL DEFAULT '';
ALTER TABLE public.offers ADD COLUMN "imageReview" text NOT NULL DEFAULT '';
ALTER TABLE public.offers DROP CONSTRAINT offers_status_check;
ALTER TABLE public.offers ADD CONSTRAINT offers_status_check CHECK (status IN ('Open','Full','Closed','Cancelled','Processing','Rejected'));
CREATE INDEX IF NOT EXISTS offers_owner_idx ON public.offers("ownerId");
ALTER POLICY offer_read ON public.offers USING ((status IN ('Open','Full')) OR "ownerId"=auth.uid() OR public.is_admin() OR (status IN ('Closed','Cancelled') AND public.is_member('offer',id)));

CREATE FUNCTION public.guard_offer_image_review() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.offer_image_reviews; image_path text;
BEGIN
 image_path=replace(NEW.image,'/api/public/media/listing-images/','');
 IF TG_OP='INSERT' OR NEW.image IS DISTINCT FROM OLD.image THEN
  SELECT * INTO r FROM public.offer_image_reviews WHERE path=image_path FOR SHARE;
  IF r.path IS NOT NULL THEN
   IF r.owner_id<>NEW."ownerId" THEN RAISE EXCEPTION 'Upload your own product image.'; END IF;
   NEW."imageReview"=r.decision; NEW."reviewReason"=r.reason;
   IF r.decision='processing' THEN NEW.status='Processing';
   ELSIF r.decision='rejected' THEN NEW.status='Rejected'; END IF;
  END IF;
 ELSIF OLD."imageReview" IN ('processing','rejected') AND
  (NEW."imageReview" IS DISTINCT FROM OLD."imageReview" OR NEW.status NOT IN ('Processing','Rejected','Closed','Cancelled')) AND
  coalesce(current_setting('bt.offer_review',true),'')<>NEW.id::text THEN
  RAISE EXCEPTION 'Admin image approval is required.';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_offer_image_review() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_offer_image_review BEFORE INSERT OR UPDATE ON public.offers FOR EACH ROW EXECUTE FUNCTION public.guard_offer_image_review();

CREATE FUNCTION public.guard_pending_offer_member() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.offers;
BEGIN
 SELECT * INTO o FROM public.offers WHERE id=NEW."offerId" FOR UPDATE;
 IF o.status IN ('Processing','Rejected') AND NEW."userId"<>o."ownerId" THEN RAISE EXCEPTION 'This offer is awaiting image approval.'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_pending_offer_member() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_pending_offer_member BEFORE INSERT OR UPDATE ON public.offer_participants FOR EACH ROW EXECUTE FUNCTION public.guard_pending_offer_member();

-- Preserve the legacy publisher, but do not announce an unpublished image.
DO $$ DECLARE definition text; before_text text := 'and (payload->>''category'')=any(pref.interests) loop'; BEGIN
 definition=pg_get_functiondef('public.market_action_unmoderated(text,jsonb)'::regprocedure);
 IF position(before_text IN definition)=0 THEN RAISE EXCEPTION 'Publisher notification definition changed.'; END IF;
 definition=replace(definition,before_text,'and (payload->>''category'')=any(pref.interests) and not exists(select 1 from public.offers pending where pending.id=target and pending.status in (''Processing'',''Rejected'')) loop');
 definition=replace(definition,'''Published ''||listing_title','case when exists(select 1 from public.offers pending where pending.id=target and pending.status=''Processing'') then ''Submitted for review '' else ''Published '' end||listing_title');
 EXECUTE definition;
END $$;

ALTER FUNCTION public.market_action(text,jsonb) RENAME TO market_action_before_image_review;
REVOKE ALL ON FUNCTION public.market_action_before_image_review(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.market_action_before_image_review(text,jsonb) TO service_role;
CREATE FUNCTION public.market_action(action text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target uuid;
BEGIN
 IF NOT public.is_active() THEN RAISE EXCEPTION 'An active account is required.'; END IF;
 IF action='open_offer_chat' OR (payload->>'kind'='offer' AND action IN ('join','save','open_thread')) THEN
  target=nullif(payload->>'id','')::uuid;
  IF EXISTS(SELECT 1 FROM public.offers WHERE id=target AND status IN ('Processing','Rejected') AND "ownerId"<>auth.uid()) THEN RAISE EXCEPTION 'This offer is awaiting image approval.'; END IF;
 END IF;
 RETURN public.market_action_before_image_review(action,payload);
END $$;
REVOKE ALL ON FUNCTION public.market_action(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.market_action(text,jsonb) TO authenticated,service_role;

ALTER FUNCTION public.moderate(text,jsonb) RENAME TO moderate_before_image_review;
REVOKE ALL ON FUNCTION public.moderate_before_image_review(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.moderate_before_image_review(text,jsonb) TO service_role;
CREATE FUNCTION public.moderate(action text,payload jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.offers; note text; recipient uuid;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator access required.' USING errcode='42501'; END IF;
 IF action NOT IN ('approveOffer','rejectOffer') THEN PERFORM public.moderate_before_image_review(action,payload); RETURN; END IF;
 IF jsonb_typeof(payload) IS DISTINCT FROM 'object' OR octet_length(payload::text)>30000 THEN RAISE EXCEPTION 'Invalid request.'; END IF;
 SELECT * INTO o FROM public.offers WHERE id=nullif(payload->>'id','')::uuid FOR UPDATE;
 IF o.id IS NULL THEN RAISE EXCEPTION 'Offer unavailable.'; END IF;
 IF o.status NOT IN ('Processing','Rejected') THEN
  IF action='approveOffer' THEN PERFORM public.moderate_before_image_review(action,payload); RETURN; END IF;
  RAISE EXCEPTION 'Only an offer awaiting review can be rejected.';
 END IF;
 IF o.status<>'Processing' THEN RAISE EXCEPTION 'This image has already been reviewed.'; END IF;
 note=trim(coalesce(payload->>'reason',''));
 IF action='rejectOffer' AND (length(note)<1 OR length(note)>2000) THEN RAISE EXCEPTION 'Give a rejection reason (up to 2,000 characters).'; END IF;
 IF action='approveOffer' AND o."expiresAt"<=now() THEN RAISE EXCEPTION 'This offer has expired and cannot be approved.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='listing-images' AND name=replace(o.image,'/api/public/media/listing-images/','')) THEN RAISE EXCEPTION 'The uploaded image is unavailable.'; END IF;
 PERFORM public.rate_limit(auth.uid(),'moderation',100,60);
 PERFORM set_config('bt.offer_review',o.id::text,true);
 UPDATE public.offer_image_reviews SET decision=CASE WHEN action='approveOffer' THEN 'approved' ELSE 'rejected' END,reason=CASE WHEN action='rejectOffer' THEN note ELSE '' END WHERE path=replace(o.image,'/api/public/media/listing-images/','');
 UPDATE public.offers SET status=CASE WHEN action='rejectOffer' THEN 'Rejected' WHEN "claimedPieces">=quantity OR joined>=capacity THEN 'Full' ELSE 'Open' END,
 "imageReview"=CASE WHEN action='approveOffer' THEN 'approved' ELSE 'rejected' END,"reviewReason"=CASE WHEN action='rejectOffer' THEN note ELSE '' END WHERE id=o.id;
 PERFORM set_config('bt.offer_review','',true);
 PERFORM public.deliver_notice(o."ownerId",CASE WHEN action='approveOffer' THEN 'Split-bill image approved' ELSE 'Split-bill image rejected' END,CASE WHEN action='rejectOffer' THEN note ELSE o.title END,'/dashboard/offers/'||o.id);
 IF action='approveOffer' THEN
  FOR recipient IN SELECT p.id FROM public.profiles p JOIN public.user_preferences pref ON pref."userId"=p.id WHERE p.id<>o."ownerId" AND p.status='active' AND p.city=o.city AND o.category=any(pref.interests) LOOP
   PERFORM public.deliver_notice(recipient,'New compatible offer',o.title,'/dashboard/offers/'||o.id);
  END LOOP;
 END IF;
 INSERT INTO public.admin_audit_logs("actorId",action,"targetId") VALUES(auth.uid(),action,o.id);
END $$;
REVOKE ALL ON FUNCTION public.moderate(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.moderate(text,jsonb) TO authenticated,service_role;