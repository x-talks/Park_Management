<script lang="ts">
	import { i18n } from '#lib/stores/i18n.svelte';
	import { toast } from '#lib/stores/toast.svelte';
	import { createInvite, createUser as apiCreateUser } from '#lib/api/endpoints';
	import { sortSpots } from '#lib/utils/spots';
	import { Button } from '#lib/components/ui/button';
	import { Input } from '#lib/components/ui/input';
	import { Label } from '#lib/components/ui/label';
	import * as Card from '#lib/components/ui/card';
	import type { Spot } from '#lib/types';

	interface Props {
		spots: Spot[];
		onRefresh: () => Promise<void>;
	}

	let { spots, onRefresh }: Props = $props();

	let inviteName = $state('');
	let inviteLastName = $state('');
	let invitePhone = $state('');
	let inviteAddress = $state('');
	let inviteSpotId = $state('');
	let inviteRent = $state('80');
	let invitePlate = $state('');
	let inviteModel = $state('');
	let inviteColor = $state('');
	let inviteLoading = $state(false);
	let inviteResult = $state<{ url: string; waLink: string } | null>(null);

	let dcName = $state('');
	let dcLastName = $state('');
	let dcPhone = $state('');
	let dcAddress = $state('');
	let dcPlate = $state('');
	let dcPassword = $state('');
	let dcSpotId = $state('');
	let dcRent = $state('80');
	let dcModel = $state('');
	let dcColor = $state('');
	let dcLoading = $state(false);
	let dcResult = $state<string | null>(null);

	const freeSpots = $derived(sortSpots(spots).filter((s) => !s.assignedUserId && !s.reserved));

	function onInviteSpotChange() {
		const s = freeSpots.find((sp) => sp.id === inviteSpotId);
		if (s) inviteRent = String(s.monthlyRent ?? 80);
	}

	function onDcSpotChange() {
		const s = freeSpots.find((sp) => sp.id === dcSpotId);
		if (s) dcRent = String(s.monthlyRent ?? 80);
	}

	const ORIGIN = typeof window !== 'undefined' ? window.location.origin : '';
	const BASE = import.meta.env.BASE_URL ?? '';

	async function submitInvite(e: SubmitEvent) {
		e.preventDefault();
		inviteLoading = true;
		inviteResult = null;
		try {
			const res = await createInvite({
				name: inviteName, lastName: inviteLastName, phone: invitePhone,
				address: inviteAddress, spotId: inviteSpotId,
				licensePlate: invitePlate || null, carModel: inviteModel || null,
				carColor: inviteColor || null, monthlyRent: parseFloat(inviteRent) || 80
			});
			if (!res) throw new Error('No response');
			const url = `${ORIGIN}${BASE}register?token=${res.token}`;
			const waText = encodeURIComponent(
				`Hallo ${inviteName},\n\nHier ist dein Einladungslink zur Parkplatzverwaltung:\n${url}\n\nBitte registriere dich innerhalb von 7 Tagen.`
			);
			inviteResult = { url, waLink: `https://wa.me/?text=${waText}` };
			toast(i18n.t('admin.create.success'), 'success');
			inviteName = ''; inviteLastName = ''; invitePhone = ''; inviteAddress = '';
			inviteSpotId = ''; inviteRent = '80'; invitePlate = ''; inviteModel = ''; inviteColor = '';
			await onRefresh();
		} catch (err) { toast(err instanceof Error ? err.message : 'Error', 'error'); }
		finally { inviteLoading = false; }
	}

	async function submitDirect(e: SubmitEvent) {
		e.preventDefault();
		dcLoading = true;
		dcResult = null;
		const plate = dcPlate.trim().toUpperCase();
		try {
			await apiCreateUser({
				name: dcName, lastName: dcLastName, phone: dcPhone, address: dcAddress,
				licensePlate: plate, password: dcPassword,
				spotId: dcSpotId || undefined, monthlyRent: parseFloat(dcRent) || 80,
				carModel: dcModel || undefined, carColor: dcColor || undefined
			});
			dcResult = `✓ User created. Username: ${plate} · Password: ${dcPassword}`;
			dcName = ''; dcLastName = ''; dcPhone = ''; dcAddress = ''; dcPlate = '';
			dcPassword = ''; dcSpotId = ''; dcRent = '80'; dcModel = ''; dcColor = '';
			await onRefresh();
		} catch (err) { toast(err instanceof Error ? err.message : 'Error', 'error'); }
		finally { dcLoading = false; }
	}

	const selectClass = "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring";
</script>

<!-- Invite form -->
<Card.Root class="mb-4">
	<Card.Header>
		<Card.Title>{i18n.t('admin.create.title')}</Card.Title>
	</Card.Header>
	<Card.Content>
		<form onsubmit={submitInvite} class="space-y-4">
			<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
				<div class="space-y-1.5">
					<Label for="cu-fname">{i18n.t('admin.create.label.fname')}</Label>
					<Input id="cu-fname" bind:value={inviteName} required />
				</div>
				<div class="space-y-1.5">
					<Label for="cu-lname">{i18n.t('admin.create.label.lname')}</Label>
					<Input id="cu-lname" bind:value={inviteLastName} required />
				</div>
				<div class="space-y-1.5">
					<Label for="cu-phone">{i18n.t('admin.create.label.phone')}</Label>
					<Input id="cu-phone" bind:value={invitePhone} required />
				</div>
				<div class="space-y-1.5">
					<Label for="cu-address">{i18n.t('admin.create.label.address')}</Label>
					<Input id="cu-address" bind:value={inviteAddress} required />
				</div>
				<div class="space-y-1.5">
					<Label for="cu-spot">{i18n.t('admin.create.label.spot')} <span class="text-xs text-muted-foreground">{i18n.t('admin.create.spot.hint')}</span></Label>
					<select id="cu-spot" bind:value={inviteSpotId} onchange={onInviteSpotChange} required class={selectClass}>
						<option value="">{i18n.t('admin.create.spot.default')}</option>
						{#each freeSpots as s (s.id)}
							<option value={s.id}>Spot {s.label}</option>
						{/each}
					</select>
				</div>
				<div class="space-y-1.5">
					<Label for="cu-rent">{i18n.t('admin.create.label.rent')} <span class="text-xs text-muted-foreground">{i18n.t('admin.create.rent.hint')}</span></Label>
					<Input id="cu-rent" type="number" min="1" step="0.01" bind:value={inviteRent} />
				</div>
			</div>
			<p class="text-xs text-muted-foreground">{i18n.t('admin.create.car.note')}</p>
			<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
				<div class="space-y-1.5">
					<Label for="cu-plate">{i18n.t('admin.create.label.plate')}</Label>
					<Input id="cu-plate" bind:value={invitePlate} class="uppercase" />
				</div>
				<div class="space-y-1.5">
					<Label for="cu-model">{i18n.t('admin.create.label.model')}</Label>
					<Input id="cu-model" bind:value={inviteModel} />
				</div>
				<div class="space-y-1.5">
					<Label for="cu-color">{i18n.t('admin.create.label.color')}</Label>
					<Input id="cu-color" bind:value={inviteColor} />
				</div>
			</div>
			<Button type="submit" disabled={inviteLoading}>
				{inviteLoading ? i18n.t('admin.create.btn.loading') : i18n.t('admin.create.btn')}
			</Button>
		</form>
		{#if inviteResult}
			<div class="mt-4 rounded-md border border-green-500/30 bg-green-500/10 p-3 space-y-2">
				<strong class="text-sm">{i18n.t('admin.invite.label')}</strong>
				<code class="block font-mono text-xs break-all bg-background rounded px-2 py-1">{inviteResult.url}</code>
				<a href={inviteResult.waLink} target="_blank" rel="noopener">
					<Button variant="outline" size="sm">{i18n.t('admin.invite.wa')}</Button>
				</a>
			</div>
		{/if}
	</Card.Content>
</Card.Root>

<!-- Direct create form -->
<Card.Root id="direct-create-section">
	<Card.Header>
		<Card.Title>{i18n.t('admin.direct.title')}</Card.Title>
		<p class="text-xs text-muted-foreground">{i18n.t('admin.direct.note')}</p>
	</Card.Header>
	<Card.Content>
		<form onsubmit={submitDirect} class="space-y-4">
			<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
				<div class="space-y-1.5">
					<Label for="dc-fname">{i18n.t('admin.create.label.fname')}</Label>
					<Input id="dc-fname" bind:value={dcName} required />
				</div>
				<div class="space-y-1.5">
					<Label for="dc-lname">{i18n.t('admin.create.label.lname')}</Label>
					<Input id="dc-lname" bind:value={dcLastName} required />
				</div>
				<div class="space-y-1.5">
					<Label for="dc-phone">{i18n.t('admin.create.label.phone')}</Label>
					<Input id="dc-phone" bind:value={dcPhone} required />
				</div>
				<div class="space-y-1.5">
					<Label for="dc-address">{i18n.t('admin.create.label.address')}</Label>
					<Input id="dc-address" bind:value={dcAddress} required />
				</div>
				<div class="space-y-1.5">
					<Label for="dc-plate">License Plate *</Label>
					<Input id="dc-plate" bind:value={dcPlate} class="uppercase" required />
				</div>
				<div class="space-y-1.5">
					<Label for="dc-password">{i18n.t('admin.create.label.password')}</Label>
					<Input id="dc-password" type="password" bind:value={dcPassword} minlength={8} required autocomplete="new-password" />
				</div>
				<div class="space-y-1.5">
					<Label for="dc-spot">Spot (optional)</Label>
					<select id="dc-spot" bind:value={dcSpotId} onchange={onDcSpotChange} class={selectClass}>
						<option value="">{i18n.t('admin.direct.spot.optional')}</option>
						{#each freeSpots as s (s.id)}
							<option value={s.id}>Spot {s.label}</option>
						{/each}
					</select>
				</div>
				<div class="space-y-1.5">
					<Label for="dc-rent">{i18n.t('admin.create.label.rent')}</Label>
					<Input id="dc-rent" type="number" min="1" step="0.01" bind:value={dcRent} />
				</div>
			</div>
			<Button type="submit" disabled={dcLoading}>
				{dcLoading ? i18n.t('admin.create.btn.loading') : i18n.t('admin.direct.btn')}
			</Button>
		</form>
		{#if dcResult}
			<div class="mt-3 rounded-md border border-green-500/30 bg-green-500/10 px-3 py-2 text-sm">{dcResult}</div>
		{/if}
	</Card.Content>
</Card.Root>
