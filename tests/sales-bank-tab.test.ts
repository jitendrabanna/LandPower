import assert from 'node:assert/strict';
import test from 'node:test';
import {salesBookingPlotNumber} from '../src/domain/salesWorkspace.ts';

test('Bank Assistance needs a booking and a specific number, independent of bank or funding',()=>{
 for(const funding of ['bank','own',null]){
  const booking={booking:true,funding,preferredBank:null,plot:{id:null,number:'  A-206/1  '}};
  assert.equal(salesBookingPlotNumber(booking),'A-206/1');
  assert.equal(salesBookingPlotNumber({...booking,booking:false},{number:'206'}),null);
 }
});

test('Missing numbers and placeholder text cannot enable Bank Assistance, even with an ID',()=>{
 for(const number of [null,'','   ','—','--','N/A','NA','None','Not selected','No plot selected','No plot number','Not recorded','[placeholder]','General enquiry','unassigned','TBD']){
  const booking={booking:true,plot:{id:'internal-link',number}};
  assert.equal(salesBookingPlotNumber(booking),null,number??'null');
  assert.equal(salesBookingPlotNumber(booking,{number:' 111B '}),'111B');
  assert.equal(salesBookingPlotNumber(booking,{number:'   '}),null);
 }
});

test('The saved plot number takes precedence over the linked catalogue number',()=>{
 const booking={booking:true,plot:{id:'linked',number:'111'}};
 assert.equal(salesBookingPlotNumber(booking,{number:'112'}),'111');
});
