-- B4-01: a once-only additive migration; ordinary startup never re-seeds settings.
CREATE TABLE rt_website_settings (
 id integer PRIMARY KEY CHECK (id=1),
 home_hero_animation_enabled boolean NOT NULL DEFAULT true,
 revision integer NOT NULL DEFAULT 0 CHECK (revision>=0)
);
INSERT INTO rt_website_settings(id) VALUES(1);
