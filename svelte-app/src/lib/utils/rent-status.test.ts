import { describe, it, expect } from 'vitest';
import { getRentStatus } from './payments';
import type { Payment } from '#lib/types';

const NOW = new Date(2026, 11, 18); // Dec 2026
const rent = (month: number, year: number): Payment =>
	({ id: `${year}-${month}`, spotId: 's1', userId: 'u', month, year, type: 'rent', paidDate: '', markedByAdminId: 'a' }) as Payment;

describe('getRentStatus', () => {
	it('all months since registration paid → nothing unpaid', () => {
		const p = [rent(10, 2026), rent(11, 2026), rent(12, 2026)];
		expect(getRentStatus(p, 's1', '2026-10-01', NOW)).toEqual({ thisMonthPaid: true, unpaid: [] });
	});

	it('current month unpaid + one older gap', () => {
		const s = getRentStatus([rent(11, 2026)], 's1', '2026-10-05', NOW);
		expect(s.thisMonthPaid).toBe(false);
		expect(s.unpaid).toEqual([{ month: 12, year: 2026 }, { month: 10, year: 2026 }]);
	});

	it('ignores other spots and commission rows', () => {
		const other = { ...rent(12, 2026), spotId: 's2' };
		const comm = { ...rent(12, 2026), type: 'commission' } as Payment;
		expect(getRentStatus([other, comm], 's1', '2026-12-01', NOW).thisMonthPaid).toBe(false);
	});

	it('no registration date → caps lookback at 24 months', () => {
		expect(getRentStatus([], 's1', null, NOW).unpaid).toHaveLength(24);
	});
});
