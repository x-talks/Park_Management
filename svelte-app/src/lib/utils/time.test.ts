import { describe, it, expect } from 'vitest';
import { timeAgo } from './time';

const NOW = Date.parse('2026-12-18T12:00:00Z');
const ago = (sec: number) => new Date(NOW - sec * 1000).toISOString();

describe('timeAgo', () => {
	it('seconds', () => expect(timeAgo(ago(42), NOW)).toBe('42s ago'));
	it('minutes', () => expect(timeAgo(ago(5 * 60), NOW)).toBe('5min ago'));
	it('hours', () => expect(timeAgo(ago(3 * 3600), NOW)).toBe('3h ago'));
	it('days', () => expect(timeAgo(ago(2 * 86400), NOW)).toBe('2d ago'));
});
