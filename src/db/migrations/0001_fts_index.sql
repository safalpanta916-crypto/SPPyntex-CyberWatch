-- PostgreSQL Full-Text Search GIN index for high-scale (100,000+ record) queries
-- Matches the expression used in server.ts GET /api/cases when `q` is provided.
CREATE INDEX IF NOT EXISTS cases_fts_idx
  ON public.cases
  USING gin (
    to_tsvector(
      'english',
      coalesce(title, '') || ' ' ||
      coalesce(summary, '') || ' ' ||
      coalesce(source_reports, '') || ' ' ||
      coalesce(country_name, '')
    )
  );
