import type { DatabaseService } from './service.ts';
import { JourneyService } from './journey.ts';
import { selectPromotion } from '../src/domain/campaignPromotion.ts';
import { fail } from './security.ts';

export class CampaignPromotionService {
  service:DatabaseService;
  constructor(service:DatabaseService){this.service=service;}
  async read(id?:string){
    if(id!==undefined&&!/^[\w-]{1,140}$/.test(id))fail(400,'Invalid campaign reference.');
    return this.service.transaction(async db=>selectPromotion(await new JourneyService(this.service).state(db),id));
  }
}
