-- Association removal is separate from publication/access to already-public bytes.
-- Preserve all existing media, flags, metadata, identities and publication evidence.
ALTER TABLE rt_gallery_media ADD COLUMN gallery_removed_at timestamptz;
CREATE INDEX rt_gallery_managed ON rt_gallery_media(venture_id,position,id)
  WHERE state <> 'archived' AND gallery_removed_at IS NULL;
