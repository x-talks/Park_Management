<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { session } from '#lib/stores/session.svelte';
	import { i18n } from '#lib/stores/i18n.svelte';
	import { toast } from '#lib/stores/toast.svelte';
	import { getSpots, getUsers, getPayments, getPendingRegistrations } from '#lib/api/supabase';
	import { assignSpot, releaseSpot } from '#lib/api/endpoints';
	import { PollStore } from '#lib/stores/poll';
	import { getRentStatus } from '#lib/utils/payments';
	import ParkingMap from './ParkingMap.svelte';
	import Chip, { type Variant as ChipVariant } from '#lib/components/Chip.svelte';
	import { Button } from '#lib/components/ui/button';
	import type { Spot, User, Payment, PendingRegistration } from '#lib/types';

	const ADDRESS = 'Kaiser-Wilhelm-Straße 63, 67059 Ludwigshafen';
	const MAPS_URL = `https://maps.google.com/?q=${encodeURIComponent(ADDRESS)}`;

	let spots = $state<Spot[]>([]);
	let users = $state<User[]>([]);
	let payments = $state<Payment[]>([]);
	let pendingRegs = $state<PendingRegistration[]>([]);

	const pendingSpotIds = $derived(new Set(pendingRegs.map((pr) => pr.spotId)));

	let selectedSpotId = $state<string | null>(null);
	let sheetMode = $state<'info' | 'assign' | 'occupant'>('info');
	let sheetOpen = $state(false);

	const selectedSpot = $derived(spots.find((s) => s.id === selectedSpotId) ?? null);
	const renter = $derived(
		selectedSpot?.assignedUserId ? users.find((u) => u.id === selectedSpot.assignedUserId) ?? null : null
	);
	const isAdmin = $derived(session.hasRole('admin'));
	const isMySpot = $derived(!!renter && renter.id === session.user?.id);
	const meUser = $derived(users.find((u) => u.id === session.user?.id) ?? null);
	const hasOwnSpot = $derived((meUser?.assignedSpots?.length ?? 0) > 0);
	const assignableUsers = $derived(users.filter((u) => u.active && u.role === 'renter'));

	const rentStatus = $derived(
		selectedSpot && renter && (isMySpot || isAdmin)
			? getRentStatus(payments, selectedSpot.id, renter.registeredAt ?? null)
			: null
	);

	const status = $derived.by((): { variant: ChipVariant; label: string } | null => {
		const s = selectedSpot;
		if (!s) return null;
		if (s.reserved) return { variant: 'reserved', label: i18n.t('sheet.status.reserved') };
		if (pendingSpotIds.has(s.id)) return { variant: 'pending', label: i18n.t('sheet.status.pending') };
		if (s.state === 'occupied') {
			return isMySpot ? null : { variant: 'occupied', label: i18n.t('sheet.status.occupied') };
		}
		return { variant: 'free', label: i18n.t('sheet.status.free') };
	});

	const fullName = (u: User) => `${u.name ?? ''} ${u.lastName ?? ''}`.trim() || u.username;
	const plateOf = (u: User) => (u.licensePlate ?? u.username).toUpperCase();

	async function loadAll() {
		[spots, users, payments, pendingRegs] = await Promise.all([
			getSpots(), getUsers(), getPayments(), getPendingRegistrations()
		]);
	}

	const poll = new PollStore();

	onMount(async () => {
		if (!session.user) { void goto(resolve('/')); return; }
		await loadAll();
		poll.start(loadAll);
	});

	onDestroy(() => poll.stop());

	function openSheet(spotId: string) {
		if (selectedSpotId === spotId && sheetOpen) { closeSheet(); return; }
		selectedSpotId = spotId;
		sheetMode = 'info';
		sheetOpen = true;
	}

	function closeSheet() { sheetOpen = false; selectedSpotId = null; }

	function report() {
		if (!selectedSpot) return;
		const id = selectedSpot.id;
		closeSheet();
		void goto(resolve(`/incident?spot=${id}`));
	}

	async function doRelease() {
		if (!selectedSpot) return;
		try { await releaseSpot(selectedSpot.id); toast(i18n.t('sheet.released'), 'success'); closeSheet(); await loadAll(); }
		catch (err) { toast(err instanceof Error ? err.message : 'Error', 'error'); }
	}

	async function doAssign(userId: string) {
		if (!selectedSpot) return;
		try { await assignSpot(selectedSpot.id, userId); closeSheet(); await loadAll(); }
		catch (err) { toast(err instanceof Error ? err.message : 'Error', 'error'); }
	}
</script>

<div class="parking-page">
	<a href={MAPS_URL} target="_blank" rel="noopener" class="map-address" data-testid="map-address">📍 {ADDRESS}</a>
	<div class="map-container">
		<ParkingMap
			{spots} {users} {payments}
			currentUserId={session.user?.id ?? null}
			{pendingSpotIds} {selectedSpotId}
			onSpotClick={openSheet}
		/>
	</div>

	{#if sheetOpen && selectedSpot}
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="sheet-backdrop" onclick={closeSheet}></div>
		<div class="bottom-sheet" id="spot-sheet" aria-modal="true" role="dialog">
			<div class="sheet-handle"></div>
			<div id="sheet-content">
				{#if sheetMode === 'info'}
					<div class="sheet-title">
						Spot {selectedSpot.label}
						{#if renter}<span class="sheet-plate">{plateOf(renter)}</span>{/if}
						{#if isMySpot}<span class="my-spot-star">{i18n.t('sheet.yours')}</span>{/if}
						{#if status}<Chip label={status.label} variant={status.variant} />{/if}
					</div>
					{#if rentStatus && renter}
						<div class="pay-row" data-testid="sheet-pay-status">
							<Chip
								label={i18n.t(rentStatus.thisMonthPaid ? 'sheet.pay.paid' : 'sheet.pay.unpaid')}
								variant={rentStatus.thisMonthPaid ? 'paid' : 'unpaid'}
							/>
							{#if rentStatus.unpaid.length > 1}
								<span class="overdue">{i18n.t('sheet.pay.overdue', rentStatus.unpaid.length)}</span>
							{/if}
						</div>
						{#if renter.carModel || renter.carColor}
							<div class="sheet-meta">{[renter.carModel, renter.carColor].filter(Boolean).join(' · ')}</div>
						{/if}
					{/if}
					<div class="sheet-actions">
						{#if isMySpot}
							<Button size="sm" variant="outline" href={resolve('/payments')}>{i18n.t('sheet.btn.payments')}</Button>
							<Button size="sm" variant="outline" onclick={report}>{i18n.t('sheet.btn.report')}</Button>
						{:else if renter && !isAdmin}
							<Button size="sm" variant="outline" onclick={() => (sheetMode = 'occupant')}>{i18n.t('sheet.btn.information')}</Button>
							<Button size="sm" variant="outline" onclick={report}>{i18n.t('sheet.btn.report')}</Button>
						{:else}
							{#if !isAdmin && selectedSpot.state === 'free' && !selectedSpot.reserved && !hasOwnSpot && !pendingSpotIds.has(selectedSpot.id)}
								<Button size="sm" onclick={() => { closeSheet(); toast(i18n.t('sheet.btn.reserve'), 'info'); }}>{i18n.t('sheet.btn.reserve')}</Button>
							{/if}
							<Button size="sm" variant="outline" onclick={report}>{i18n.t('sheet.btn.report')}</Button>
						{/if}
						{#if isAdmin && selectedSpot.state === 'occupied' && selectedSpot.assignedUserId}
							<Button size="sm" variant="destructive" onclick={doRelease}>{i18n.t('sheet.btn.release')}</Button>
						{/if}
						{#if isAdmin && !selectedSpot.assignedUserId && !selectedSpot.reserved}
							<Button size="sm" onclick={() => (sheetMode = 'assign')}>{i18n.t('sheet.btn.assign')}</Button>
						{/if}
					</div>
				{:else if sheetMode === 'occupant' && renter}
					<Button size="sm" variant="outline" class="mb-3" onclick={() => (sheetMode = 'info')}>← Back</Button>
					<div class="sheet-title">{i18n.t('sheet.occupant.title', selectedSpot.label)}</div>
					<div class="occupant-row"><span>🪪</span><span>{plateOf(renter)}</span></div>
					<div class="occupant-row"><span>👤</span><span>{fullName(renter)}</span></div>
					{#if renter.phone}<div class="occupant-row"><span>📞</span><span>{renter.phone}</span></div>{/if}
					{#if renter.carModel}
						<div class="occupant-row"><span>🚗</span><span>{[renter.carModel, renter.carColor].filter(Boolean).join(' · ')}</span></div>
					{/if}
				{:else}
					<div class="sheet-title">{i18n.t('sheet.assign.title')}</div>
					{#if assignableUsers.length === 0}
						<p class="mt-2 text-sm text-muted-foreground">{i18n.t('sheet.assign.empty')}</p>
					{:else}
						<div class="mt-2 space-y-1.5">
							{#each assignableUsers as u (u.id)}
								<Button variant="outline" class="sheet-btn w-full justify-start text-sm" onclick={() => doAssign(u.id)}>
									{fullName(u)} · {plateOf(u)}
								</Button>
							{/each}
						</div>
					{/if}
					<Button size="sm" variant="ghost" class="mt-3" onclick={() => (sheetMode = 'info')}>{i18n.t('sheet.btn.cancel')}</Button>
				{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.parking-page { display: flex; flex-direction: column; gap: 0.75rem; padding-bottom: 6rem; }
	.map-address { font-size: 0.8rem; color: var(--text-secondary); text-decoration: none; padding-top: 0.5rem; }
	.map-address:hover { text-decoration: underline; }
	.map-container { padding: 0.25rem 0; }
	.sheet-backdrop { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.4); z-index: 90; }
	.bottom-sheet {
		position: fixed; left: 0; right: 0; bottom: 0; max-height: 60vh; overflow-y: auto;
		background: var(--bg-card); border-radius: 16px 16px 0 0; padding: 0.75rem 1.25rem 2rem;
		z-index: 100; box-shadow: 0 -4px 24px rgba(0, 0, 0, 0.25);
	}
	.sheet-handle { width: 36px; height: 4px; background: var(--border); border-radius: 2px; margin: 0 auto 0.75rem; }
	.sheet-title { font-size: 1.1rem; font-weight: 800; margin-bottom: 0.5rem; display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
	.sheet-plate { font-family: monospace; font-size: 0.8rem; color: var(--text-secondary); }
	.my-spot-star { font-size: 0.75rem; color: var(--accent); font-weight: 700; }
	.pay-row { display: flex; align-items: center; gap: 0.5rem; margin: 0.25rem 0 0.5rem; flex-wrap: wrap; font-size: 0.82rem; }
	.overdue { font-size: 0.78rem; color: var(--red, #ef4444); font-weight: 600; }
	.sheet-meta { font-size: 0.8rem; color: var(--text-secondary); margin-bottom: 0.75rem; }
	.sheet-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	.occupant-row { display: flex; align-items: center; gap: 0.5rem; padding: 0.35rem 0; font-size: 0.88rem; border-bottom: 1px solid var(--border); }
</style>
