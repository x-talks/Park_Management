<script lang="ts">
	import { i18n } from '#lib/stores/i18n.svelte';
	import { toast } from '#lib/stores/toast.svelte';
	import { modalConfirm } from '#lib/stores/modal.svelte';
	import { getSessions, revokeSession } from '#lib/api/endpoints';
	import { timeAgo } from '#lib/utils/time';
	import { Button } from '#lib/components/ui/button';
	import { Badge } from '#lib/components/ui/badge';
	import * as Card from '#lib/components/ui/card';
	import type { Session } from '#lib/types';

	interface Props {
		active: boolean;
	}
	let { active }: Props = $props();

	let sessions = $state<Session[]>([]);
	let error = $state<string | null>(null);
	let updatedAt = $state<string | null>(null);
	let busy = $state<Set<string>>(new Set());

	const groups = $derived.by(() => {
		const byUser = new Map<string, Session[]>();
		for (const s of sessions) byUser.set(s.userId, [...(byUser.get(s.userId) ?? []), s]);
		return [...byUser.values()].map((list) => {
			const u = list[0].user;
			const name = u ? `${u.name ?? ''} ${u.lastName ?? ''}`.trim() || u.username : list[0].userId;
			return { list, name, plate: u?.username ?? '', role: u?.role ?? 'renter' };
		});
	});

	async function load() {
		try {
			sessions = (await getSessions()) ?? [];
			error = null;
			updatedAt = new Date().toLocaleTimeString();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Error';
		}
	}

	async function revoke(ids: string[]) {
		busy = new Set([...busy, ...ids]);
		try {
			await Promise.all(ids.map((id) => revokeSession(id)));
			await load();
		} catch (e) {
			toast(e instanceof Error ? e.message : 'Error', 'error');
		} finally {
			busy = new Set([...busy].filter((id) => !ids.includes(id)));
		}
	}

	async function revokeAll(name: string, list: Session[]) {
		if (!(await modalConfirm(i18n.t('admin.sessions.confirm', name), { danger: true }))) return;
		await revoke(list.map((s) => s.id));
	}

	$effect(() => {
		if (!active) return;
		void load();
		const timer = setInterval(() => void load(), 30_000);
		return () => clearInterval(timer);
	});
</script>

<Card.Root id="sessions-section">
	<Card.Header class="flex-row items-center justify-between">
		<Card.Title>{i18n.t('admin.tab.sessions')}</Card.Title>
		{#if updatedAt}
			<span class="text-xs text-muted-foreground">{i18n.t('admin.users.updated', updatedAt)}</span>
		{/if}
	</Card.Header>
	<Card.Content id="sessions-list">
		{#if error}
			<p class="text-sm text-destructive">{error}</p>
		{:else if groups.length === 0}
			<p class="text-sm text-muted-foreground">{i18n.t('admin.sessions.empty')}</p>
		{:else}
			{#each groups as g (g.list[0].userId)}
				<div class="session-user mb-3 overflow-hidden rounded-md border" data-user={g.plate}>
					<div class="flex flex-wrap items-center justify-between gap-2 bg-muted/50 px-3 py-2">
						<div class="flex flex-wrap items-center gap-2">
							<span>🟢</span>
							<span class="text-sm font-bold">{g.plate ? `${g.plate} · ${g.name}` : g.name}</span>
							<Badge variant={g.role === 'renter' ? 'secondary' : 'default'} class="text-[10px]">{g.role}</Badge>
							<span class="text-xs text-muted-foreground">
								{g.list.length === 1 ? '1 session' : `${g.list.length} sessions`}
							</span>
						</div>
						<Button
							variant="outline"
							size="sm"
							disabled={g.list.some((s) => busy.has(s.id))}
							onclick={() => revokeAll(g.name, g.list)}
						>
							{i18n.t('admin.sessions.revokeAll')}
						</Button>
					</div>
					{#each g.list as s (s.id)}
						<div class="flex flex-wrap items-center gap-3 border-t px-3 py-2">
							<span class="text-base">{s.deviceType === 'desktop' ? '💻' : '📱'}</span>
							<div class="min-w-0 flex-1 text-sm">
								<span class="font-semibold">{s.os ?? '?'} · {s.browser ?? '?'}</span>
								<span class="ml-2 text-xs text-muted-foreground">
									last seen {timeAgo(s.lastSeenAt)} · {s.ipAddress ?? '—'}
								</span>
							</div>
							<Button
								variant="ghost"
								size="sm"
								class="text-destructive"
								disabled={busy.has(s.id)}
								onclick={() => revoke([s.id])}
							>
								{i18n.t('admin.sessions.kick')}
							</Button>
						</div>
					{/each}
				</div>
			{/each}
		{/if}
	</Card.Content>
</Card.Root>
