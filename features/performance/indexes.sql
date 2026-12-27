-- Run once on the matching Supabase project as separate statements outside
-- a transaction. Existing indexes cover owner, membership and saved-item reads.
-- Keep the existing conversation index until production plans have been observed.
CREATE INDEX CONCURRENTLY IF NOT EXISTS offers_feed_cursor_idx
  ON public.offers ("createdAt" DESC, id ASC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS groups_feed_cursor_idx
  ON public.buying_groups ("createdAt" DESC, id ASC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS messages_history_cursor_idx
  ON public.messages ("conversationId", "createdAt" DESC, id DESC);
