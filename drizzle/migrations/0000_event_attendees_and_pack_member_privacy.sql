-- Read-only audience changes; retain existing write and verified-session rules.
-- Restrictive SELECT also gates the older owner FOR ALL policy: an RSVP does
-- not itself grant access to an event whose invitation has been revoked.
CREATE POLICY "Attendees require a visible event"
ON public.event_rsvps AS RESTRICTIVE FOR SELECT TO anon, authenticated
USING (EXISTS (
  SELECT 1 FROM public.events AS visible_event
  WHERE visible_event.id = event_rsvps.event_id
));

ALTER POLICY "Pack members are viewable by everyone"
ON public.starter_pack_members TO authenticated USING (true);