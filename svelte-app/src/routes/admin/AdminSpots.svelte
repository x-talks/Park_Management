<script lang="ts">
	import { i18n } from '#lib/stores/i18n.svelte';
	import { session } from '#lib/stores/session.svelte';
	import { toast } from '#lib/stores/toast.svelte';
	import { modalAlert, modalConfirm } from '#lib/stores/modal.svelte';
	import { patchSpot, assignSpot, releaseSpot } from '#lib/api/endpoints';
	import { sortSpots } from '#lib/utils/spots';
	import Chip, { type Variant as ChipVariant } from '#lib/components/Chip.svelte';
	import { Button } from '#lib/components/ui/button';
	import * as Card from '#lib/components/ui/card';
	import * as Table from '#lib/components/ui/table';
	import { Pencil, Save, X, Play, UserMinus } from 'lucide-svelte';
	import type { Spot, User } from '#lib/types';

	interface Props {
		spots: Spot[];
		users: User[];
		onRefresh: () => Promise<void>;
	}

	let { spots, users, onRefresh }: Props = $props();

	const EXTERN = '__extern__';
	const sortedSpots = $derived(sortSpots(spots));
	const activeRenters = $derived(users.filter((u) => u.active && u.role === 'renter'));
	const canEdit = $derived(session.hasRole('admin'));

	let editing = $state<string | null>(null);
	let editAssign = $state('');
	let editRent = $state('');

	const rentOf = (s: Spot) => (s.monthlyRent != null ? Number(s.monthlyRent) : 80);
	const renterFor = (s: Spot) => users.find((u) => u.id === s.assignedUserId);

	function chipVariant(s: Spot): ChipVariant {
		if (s.reserved) return 'reserved';
		return s.state === 'free' ? 'free' : 'occupied';
	}

	function chipLabel(s: Spot): string {
		if (s.reserved) return i18n.t('admin.spots.chip.reserved');
		return i18n.t(s.state === 'free' ? 'admin.spots.chip.free' : 'admin.spots.chip.occupied');
	}

	async function run(action: () => Promise<unknown>) {
		try {
			await action();
			await onRefresh();
			return true;
		} catch (err) {
			toast(err instanceof Error ? err.message : 'Error', 'error');
			return false;
		}
	}

	function startEdit(s: Spot) {
		editing = s.id;
		editAssign = s.reserved ? EXTERN : (s.assignedUserId ?? '');
		editRent = String(rentOf(s));
	}

	function rentPatch(s: Spot, rent: number) {
		const now = new Date();
		const from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
		const history = [...(s.rentHistory ?? []).filter((h) => h.from !== from), { from, rent }];
		return { monthlyRent: rent, rentHistory: history };
	}

	async function saveEdit(s: Spot) {
		const rent = parseFloat(editRent);
		if (isNaN(rent) || rent < 0) { await modalAlert(i18n.t('admin.alert.invalidrent')); return; }
		const ok = await run(async () => {
			if (editAssign === EXTERN) {
				if (!s.reserved) await patchSpot(s.id, { reserved: true });
			} else {
				if (s.reserved) await patchSpot(s.id, { reserved: false });
				if (editAssign && editAssign !== s.assignedUserId) await assignSpot(s.id, editAssign);
				else if (!editAssign && s.assignedUserId) await releaseSpot(s.id);
			}
			if (Math.abs(rent - rentOf(s)) >= 0.001) await patchSpot(s.id, rentPatch(s, rent));
		});
		if (ok) editing = null;
	}

	async function onQuickAssign(s: Spot, e: Event) {
		const sel = e.currentTarget as HTMLSelectElement;
		const val = sel.value;
		if (!val) return;
		if (val === EXTERN) {
			if (!(await modalConfirm(i18n.t('admin.confirm.reserve', s.label)))) { sel.value = ''; return; }
			await run(() => patchSpot(s.id, { reserved: true }));
		} else if (!(await run(() => assignSpot(s.id, val)))) {
			sel.value = '';
		}
	}

	async function unassign(s: Spot) {
		if (!(await modalConfirm(i18n.t('admin.confirm.unassign', s.label), { danger: true }))) return;
		await run(() => releaseSpot(s.id));
	}

	const selectClass = 'flex h-8 rounded-md border border-input bg-transparent px-2 py-1 text-sm shadow-xs focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring';
	const iconBtn = 'h-7 w-7 p-0';
</script>

<Card.Root id="spot-list">
	<Card.Content class="p-0">
		<div class="overflow-x-auto">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>{i18n.t('admin.spots.col.spot')}</Table.Head>
						<Table.Head>{i18n.t('admin.spots.col.owned')}</Table.Head>
						<Table.Head>{i18n.t('admin.spots.col.state')}</Table.Head>
						<Table.Head>{i18n.t('admin.spots.col.user')}</Table.Head>
						<Table.Head>{i18n.t('admin.spots.col.plate')}</Table.Head>
						<Table.Head>{i18n.t('admin.spots.col.rent')}</Table.Head>
						<Table.Head>{i18n.t('admin.spots.col.actions')}</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each sortedSpots as s (s.id)}
						{const renter = $derived(renterFor(s))}
						{const isEditing = $derived(editing === s.id)}
						<Table.Row data-spot={s.id}>
							<Table.Cell class="font-bold">{s.label}</Table.Cell>
							<Table.Cell class="text-center">
								<button
									class="rounded px-1.5 py-0.5 text-base leading-none {s.owned ? 'text-green-500' : 'text-muted-foreground'}"
									title={i18n.t(s.owned ? 'admin.btn.unmine' : 'admin.btn.mine')}
									disabled={!canEdit}
									onclick={() => run(() => patchSpot(s.id, { owned: !s.owned }))}
								>{s.owned ? '★' : '☆'}</button>
							</Table.Cell>
							<Table.Cell>
								{#if !isEditing}<Chip label={chipLabel(s)} variant={chipVariant(s)} />{/if}
							</Table.Cell>
							<Table.Cell class="text-sm">
								{#if isEditing}
									<select class={selectClass} id="edit-assign-{s.id}" bind:value={editAssign}>
										<option value="">— none —</option>
										{#each activeRenters as u (u.id)}
											<option value={u.id}>{u.licensePlate ?? u.username}</option>
										{/each}
										<option value={EXTERN}>Extern</option>
									</select>
								{:else}
									{renter ? `${renter.name ?? ''} ${renter.lastName ?? ''}`.trim() || renter.username : '—'}
								{/if}
							</Table.Cell>
							<Table.Cell class="font-mono text-xs">{renter ? (renter.licensePlate ?? renter.username) : '—'}</Table.Cell>
							<Table.Cell>
								{#if isEditing}
									<input
										type="number" min="0" step="0.01" id="edit-rent-{s.id}"
										class="h-8 w-[70px] rounded-md border border-input bg-transparent px-2 text-sm"
										bind:value={editRent}
									/>
								{:else}
									{s.reserved ? '—' : `€${rentOf(s).toFixed(2)}`}
								{/if}
							</Table.Cell>
							<Table.Cell>
								{#if canEdit}
									<div class="flex flex-wrap items-center gap-1">
										{#if isEditing}
											<Button size="sm" class={iconBtn} title={i18n.t('admin.btn.save')} onclick={() => saveEdit(s)}><Save size={14} /></Button>
											<Button size="sm" variant="outline" class={iconBtn} title={i18n.t('admin.btn.cancel')} onclick={() => (editing = null)}><X size={14} /></Button>
										{:else}
											<Button size="sm" variant="outline" class={iconBtn} title={i18n.t('admin.btn.edit')} onclick={() => startEdit(s)}><Pencil size={14} /></Button>
											{#if s.reserved}
												<Button size="sm" class={iconBtn} title={i18n.t('admin.btn.unreserve')} onclick={() => run(() => patchSpot(s.id, { reserved: false }))}><Play size={14} /></Button>
											{:else if !s.assignedUserId}
												<select class={selectClass} onchange={(e) => onQuickAssign(s, e)}>
													<option value="">{i18n.t('admin.spots.assign.default')}</option>
													<option value={EXTERN}>{i18n.t('admin.spots.chip.reserved')}</option>
													{#each activeRenters as u (u.id)}
														<option value={u.id}>{`${u.name ?? ''} (${u.licensePlate ?? u.username})`.trim()}</option>
													{/each}
												</select>
											{:else}
												<Button size="sm" variant="outline" class={iconBtn} title={i18n.t('admin.btn.unassign')} onclick={() => unassign(s)}><UserMinus size={14} /></Button>
											{/if}
										{/if}
									</div>
								{/if}
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
	</Card.Content>
</Card.Root>
