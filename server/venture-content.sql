-- Extend the gallery registry without changing any gallery or campaign records.
ALTER TABLE rt_gallery_ventures DROP CONSTRAINT rt_gallery_ventures_venture_id_check;
ALTER TABLE rt_gallery_ventures ADD CONSTRAINT rt_gallery_ventures_venture_id_check CHECK(venture_id IN ('grove','meadows','palm-springs'));
