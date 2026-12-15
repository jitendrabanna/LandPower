import type {PoolClient} from 'pg';
import type {DatabaseService} from './service.ts';
import {exact,fail,uuid} from './security.ts';
import {validAppearance} from '../src/domain/websiteAppearance.ts';
import type {WebsiteAppearance} from '../src/domain/websiteAppearance.ts';

export class WebsiteAppearanceService {
  service: DatabaseService;
  constructor(service: DatabaseService) { this.service = service; }
  async read(db: PoolClient | DatabaseService['pool'] = this.service.pool, lock = false): Promise<WebsiteAppearance> {
    const row = (await db.query('SELECT home_hero_animation_enabled AS "homeHeroAnimationEnabled",revision FROM rt_website_settings WHERE id=1'+(lock?' FOR UPDATE':''))).rows[0];
    if (!validAppearance(row)) fail(503,'Website appearance settings are unavailable.');
    return row;
  }
  async adminRead(session: string) {
    return this.service.transaction(async db => {
      const actor = await this.service.actor(db,session); this.service.admin(actor);
      this.service.moduleAccess(actor,'administration');
      return this.read(db);
    });
  }
  async change(session: string, csrf: string, input: unknown): Promise<WebsiteAppearance> {
    return this.service.transaction(async db => {
      const actor = await this.service.actor(db,session,csrf); this.service.admin(actor);
      this.service.moduleAccess(actor,'administration','change');
      const b = exact(input,['homeHeroAnimationEnabled','expectedRevision','operationId']), op = uuid(b.operationId);
      if (typeof b.homeHeroAnimationEnabled !== 'boolean' || !Number.isSafeInteger(b.expectedRevision) || (b.expectedRevision as number) < 0) fail(400,'Choose On or Off with the current settings revision.');
      const fingerprint = this.service.secrets.lookup(JSON.stringify([b.homeHeroAnimationEnabled,b.expectedRevision]));
      const current = await this.read(db,true);
      const previous = (await db.query('SELECT actor_id,action,fingerprint,result FROM rt_operations WHERE id=$1',[op])).rows[0];
      if (previous) {
        if (previous.actor_id !== actor.id || previous.action !== 'website-appearance' || previous.fingerprint !== fingerprint) fail(409,'Operation identity already belongs to different input.');
        return previous.result;
      }
      if (current.revision !== b.expectedRevision) fail(409,'Website appearance changed. Reload the setting before trying again.');
      const result = current.homeHeroAnimationEnabled === b.homeHeroAnimationEnabled ? current :
        (await db.query('UPDATE rt_website_settings SET home_hero_animation_enabled=$1,revision=revision+1 WHERE id=1 RETURNING home_hero_animation_enabled AS "homeHeroAnimationEnabled",revision',[b.homeHeroAnimationEnabled])).rows[0];
      await db.query("INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,'website-appearance',$3,$4)",[op,actor.id,fingerprint,result]);
      return result;
    });
  }
}
