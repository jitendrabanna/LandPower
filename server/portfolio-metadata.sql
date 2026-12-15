-- B5-02: reviewed portfolio metadata for the existing stable venture identities.
-- No plot, map, CMS publication, provenance, campaign or account changes.
SELECT pg_advisory_xact_lock(735104316);
DO $$
BEGIN
 IF EXISTS (
  SELECT 1 FROM rt_demo_journey j,
    LATERAL jsonb_array_elements(j.state->'catalog'->'ventures') v
  WHERE j.id=1 AND ((v->>'id'='grove' AND v->>'name'<>'River Oaks Phase-II')
    OR (v->>'id'='palm-springs' AND v->>'name'<>'Palm Springs'))
 ) THEN RAISE EXCEPTION 'Portfolio venture identity requires review'; END IF;
END $$;
WITH reviewed(id,location) AS (
 VALUES ('grove','Ragolu, Srikakulam'),('palm-springs','Bhogapuram, Visakhapatnam')
), corrected AS (
 SELECT j.id,jsonb_agg(
  CASE WHEN r.id IS NOT NULL AND
    (v->>'lifecycleStatus' IS DISTINCT FROM 'ongoing' OR v->>'portfolioLocation' IS DISTINCT FROM r.location)
  THEN v || jsonb_build_object('lifecycleStatus','ongoing','portfolioLocation',r.location,
    'revision',coalesce((v->>'revision')::integer,0)+1)
  ELSE v END ORDER BY position) AS ventures
 FROM rt_demo_journey j
 CROSS JOIN LATERAL jsonb_array_elements(j.state->'catalog'->'ventures') WITH ORDINALITY AS item(v,position)
 LEFT JOIN reviewed r ON r.id=v->>'id'
 WHERE j.id=1 GROUP BY j.id
)
UPDATE rt_demo_journey j SET
 state=jsonb_set(jsonb_set(j.state,'{catalog,ventures}',c.ventures),'{revision}',
   to_jsonb(coalesce((j.state->>'revision')::integer,0)+1)),
 revision=j.revision+1
FROM corrected c WHERE j.id=c.id AND j.state->'catalog'->'ventures' IS DISTINCT FROM c.ventures;
