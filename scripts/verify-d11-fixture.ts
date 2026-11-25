/** Isolated evidence generation. Never reads or changes the browser's saved dataset. */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { numericFixture, CAPTURE } from '../tests/managementFixture.ts';
import { buildManagementSnapshot } from '../src/domain/managementSnapshot.ts';
import { managementOverview, deriveManagementReport } from '../src/domain/managementReports.ts';
import { defaultManagementQuery } from '../src/domain/managementDefinitions.ts';
import { exportSnapshotCsv } from '../src/domain/managementCsv.ts';
const source=numericFixture(),before=JSON.stringify(source),snapshot=buildManagementSnapshot(source,CAPTURE,'d11-numeric-fixture');
const current=managementOverview(snapshot,'meadows'),query={...defaultManagementQuery('2026-11-24'),venture:'meadows'};
const bookings=deriveManagementReport(snapshot,{...query,report:'bookings'}),collections=deriveManagementReport(snapshot,{...query,report:'collections'});
assert.equal(current.purchases,3);assert.equal(current.bookable,1);
assert.equal(current.metrics.sale.sum,150000000);assert.equal(current.metrics.collected.sum,29000000);assert.equal(current.metrics.outstanding.sum,91000000);assert.equal(current.metrics.due.sum,47500000);
assert.equal(bookings.count,2);assert.equal(bookings.metrics.sale.sum,130000000);assert.equal(collections.count,2);assert.equal(collections.metrics.amount.sum,24000000);assert.equal(collections.excludedPurchases,1);assert.equal(JSON.stringify(source),before);
const evidence={capturedAt:CAPTURE,currency:'INR',moneyUnit:'integer paise',current,period:{start:query.start,end:query.end,bookings:{count:bookings.count,metrics:bookings.metrics},collections:{count:collections.count,metrics:collections.metrics,excludedPurchases:collections.excludedPurchases}},sourcePreserved:true};
writeFileSync(new URL('../verification/d11-numeric-fixture.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
writeFileSync(new URL('../verification/d11-fixture-purchases.csv',import.meta.url),exportSnapshotCsv(snapshot,{...query,report:'purchases'},CAPTURE,'Controlled isolated fixture').text);
console.log(JSON.stringify({purchases:current.purchases,bookable:current.bookable,salePaise:current.metrics.sale.sum,collectedPaise:current.metrics.collected.sum,outstandingPaise:current.metrics.outstanding.sum,currentlyDuePaise:current.metrics.due.sum,financialCoverage:'2/3',dueCoverage:'1/3',periodPayments:collections.count,periodCollectedPaise:collections.metrics.amount.sum,sourcePreserved:true},null,2));
