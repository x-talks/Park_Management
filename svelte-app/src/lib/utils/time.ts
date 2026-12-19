/** Compact relative time like vanilla admin: "42s ago", "5min ago", "3h ago", "2d ago". */
export function timeAgo(iso: string, now: number = Date.now()): string {
	const s = Math.floor((now - new Date(iso).getTime()) / 1000);
	if (s < 60) return `${s}s ago`;
	if (s < 3600) return `${Math.floor(s / 60)}min ago`;
	if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
	return `${Math.floor(s / 86400)}d ago`;
}
