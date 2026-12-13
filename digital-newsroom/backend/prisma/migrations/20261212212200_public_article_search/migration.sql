CREATE INDEX "Story_public_search_idx"
ON "Story"
USING GIN (
  to_tsvector(
    'simple'::regconfig,
    coalesce("headline", '') || ' ' || coalesce("standfirst", '') || ' ' || coalesce("body", '')
  )
);
