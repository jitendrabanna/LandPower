import type {PoolClient} from 'pg';
import {fail,uuid} from './security.ts';
/** Internal lookup: authorise the caller first and supply the stable account ID, never a shared contact. */
export async function currentAccountContact(db:PoolClient,accountId:string){
 const row=(await db.query('SELECT id AS "accountId",contact_email AS email,contact_mobile AS mobile,contact_email_verified_at AS "emailVerifiedAt",contact_mobile_verified_at AS "phoneVerifiedAt",contact_revision AS revision FROM rt_accounts WHERE id=$1',[uuid(accountId)])).rows[0];
 if(!row)fail(404,'Account contact is unavailable.');return row as {accountId:string;email:string|null;mobile:string|null;emailVerifiedAt:string|null;phoneVerifiedAt:string|null;revision:number};
}
