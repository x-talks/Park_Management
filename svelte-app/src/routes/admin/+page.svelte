<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { session } from '#lib/stores/session.svelte';
	import { i18n } from '#lib/stores/i18n.svelte';
	import { getSpots, getUsers, getPayments, getInvites, getPendingRegistrations } from '#lib/api/supabase';
	import { PollStore } from '#lib/stores/poll';
	import * as Tabs from '#lib/components/ui/tabs';
	import { Badge } from '#lib/components/ui/badge';
	import * as Card from '#lib/components/ui/card';
	import type { Spot, User, Payment, Invite, PendingRegistration } from '#lib/types';
	import AdminUsers from './AdminUsers.svelte';
	import AdminSpots from './AdminSpots.svelte';
	import AdminPayments from './AdminPayments.svelte';
	import AdminCreate from './AdminCreate.svelte';
	import AdminSessions from './AdminSessions.svelte';

	let tab = $state('renters');

	let spots = $state<Spot[]>([]);
	let users = $state<User[]>([]);
	let payments = $state<Payment[]>([]);
	let invites = $state<Invite[]>([]);
	let pendingRegs = $state<PendingRegistration[]>([]);
	let loading = $state(true);

	const pendingRegsCount = $derived(pendingRegs.length);
	const pendingEditsCount = $derived(users.filter((u) => u.pendingEdits).length);
	const totalPending = $derived(pendingRegsCount + pendingEditsCount);

	async function loadAll() {
		[spots, users, payments, invites, pendingRegs] = await Promise.all([
			getSpots(), getUsers(), getPayments(), getInvites(), getPendingRegistrations()
		]);
		loading = false;
	}

	const poll = new PollStore();

	onMount(async () => {
		if (!session.hasRole('admin')) { void goto(resolve('/parking')); return; }
		await loadAll();
		poll.start(loadAll);
	});

	onDestroy(() => poll.stop());
</script>

<div class="pt-2">
	<Tabs.Root bind:value={tab}>
		<Tabs.List class="mb-5 flex-wrap">
			<Tabs.Trigger value="renters" id="tab-btn-renters" class="relative">
				{i18n.t('admin.tab.renters')}
				{#if totalPending > 0}
					<Badge variant="destructive" class="ml-1.5 h-4 px-1.5 text-[10px]">{totalPending}</Badge>
				{/if}
			</Tabs.Trigger>
			<Tabs.Trigger value="spots" id="tab-btn-spots">{i18n.t('admin.tab.spots')}</Tabs.Trigger>
			<Tabs.Trigger value="payments" id="tab-btn-payments">{i18n.t('admin.tab.payments')}</Tabs.Trigger>
			<Tabs.Trigger value="create" id="tab-btn-create">{i18n.t('admin.tab.create')}</Tabs.Trigger>
			<Tabs.Trigger value="sessions" id="tab-btn-sessions">{i18n.t('admin.tab.sessions')}</Tabs.Trigger>
		</Tabs.List>

		{#if loading}
			<Card.Root>
				<Card.Content class="py-8 text-center text-sm text-muted-foreground">
					{i18n.t('app.loading')}
				</Card.Content>
			</Card.Root>
		{:else}
			<Tabs.Content value="renters">
				<AdminUsers {spots} {users} {pendingRegs} onRefresh={loadAll} />
			</Tabs.Content>
			<Tabs.Content value="spots">
				<AdminSpots {spots} {users} onRefresh={loadAll} />
			</Tabs.Content>
			<Tabs.Content value="payments">
				<AdminPayments {spots} {users} {payments} onRefresh={loadAll} />
			</Tabs.Content>
			<Tabs.Content value="create">
				<AdminCreate {spots} onRefresh={loadAll} />
			</Tabs.Content>
			<Tabs.Content value="sessions">
				<AdminSessions active={tab === 'sessions'} />
			</Tabs.Content>
		{/if}
	</Tabs.Root>
</div>
