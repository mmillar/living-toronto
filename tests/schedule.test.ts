import { describe, expect, it } from 'vitest';
import { activeServices, positionAt, secs } from '../server/src/adapters/transit/_schedule.ts';

const CAL = 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nWK,1,1,1,1,1,0,0,20261201,20261231\nSA,0,0,0,0,0,1,0,20261201,20261231\n';
const DATES = 'service_id,date,exception_type\nWK,20261225,2\nHOL,20261225,1\n';

describe('which services run', () => {
  it('follows the week and its dates', () => {
    expect([...activeServices(CAL, DATES, '20261218')].sort()).toEqual(['WK']);
    expect([...activeServices(CAL, DATES, '20261219')].sort()).toEqual(['SA']);
  });
  it('honours the exceptions', () => {
    expect([...activeServices(CAL, DATES, '20261225')].sort()).toEqual(['HOL']);
    expect([...activeServices(CAL, DATES, '20270105')]).toEqual([]);
  });
});

describe('where a trip is', () => {
  // stops at 0 m, 1000 m and 3000 m; waits a minute at the middle one
  const S = [{ arr: secs('08:00:00'), dep: secs('08:00:00'), d: 0 }, { arr: secs('08:02:00'), dep: secs('08:03:00'), d: 1000 }, { arr: secs('08:07:00'), dep: secs('08:07:00'), d: 3000 }];
  it('reads times past midnight', () => { expect(secs('25:10:00')).toBe(25 * 3600 + 600); });
  it('is between stops in proportion to the time', () => { expect(positionAt(S, secs('08:01:00'))).toEqual({ d: 500, next: 1, stopped: false }); });
  it('waits at a stop', () => { expect(positionAt(S, secs('08:02:30'))).toEqual({ d: 1000, next: 2, stopped: true }); });
  it('is nowhere before it starts or after it ends', () => {
    expect(positionAt(S, secs('07:59:00'))).toBeUndefined(); expect(positionAt(S, secs('08:07:01'))).toBeUndefined();
  });
});

import { serviceDays } from '../server/src/adapters/transit/_schedule.ts';
describe('service days across a clock change', () => {
  it('counts GTFS time from noon less twelve hours, which moves on the day the clocks do', () => {
    const d = serviceDays(Date.UTC(2027, 2, 14, 15)); // 14 March 2027, the clocks went forward at 02:00
    expect(d.find((x) => x.day === '20270314')!.ref).toBe(Date.UTC(2027, 2, 14, 4));
  });
  it('looks back to the day before, even just after midnight on the day after a change', () => {
    const d = serviceDays(Date.UTC(2027, 2, 15, 4, 30)); // 00:30 on 15 March, local
    expect(d.map((x) => x.day)).toEqual(['20270315', '20270314']);
  });
});
