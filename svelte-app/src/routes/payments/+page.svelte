<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { session } from '$lib/stores/session.svelte';
	import { getSpots, getUsers, getPayments } from '$lib/api/supabase';
	import { PollStore } from '$lib/stores/poll';
	import MyPayments from '$lib/components/MyPayments.svelte';
	import type { Spot, User, Payment } from '$lib/types';

	let spots = $state<Spot[]>([]);
	let users = $state<User[]>([]);
	let payments = $state<Payment[]>([]);

	const meUser = $derived(users.find((u) => u.id === session.user?.id) ?? null);

	async function loadAll() {
		[spots, users, payments] = await Promise.all([getSpots(), getUsers(), getPayments()]);
	}

	const poll = new PollStore();

	onMount(async () => {
		if (!session.user) { void goto(resolve('/')); return; }
		await loadAll();
		poll.start(loadAll);
	});

	onDestroy(() => poll.stop());
</script>

<div class="pb-24 pt-2">
	{#if meUser}
		<MyPayments {meUser} {spots} {payments} />
	{/if}
</div>
