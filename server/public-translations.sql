-- Additive descriptive text only. One shared gallery; no copied images or inventory.
ALTER TABLE rt_gallery_media ADD COLUMN translations jsonb;
