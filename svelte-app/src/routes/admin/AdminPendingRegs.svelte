<script lang="ts">
	import { i18n } from '$lib/stores/i18n.svelte';
	import { toast } from '$lib/stores/toast.svelte';
	import { modalConfirm } from '$lib/stores/modal.svelte';
	import { approvePending, rejectPending } from '$lib/api/endpoints';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Table from '$lib/components/ui/table';
	import { Badge } from '$lib/components/ui/badge';
	import type { Spot, PendingRegistration } from '$lib/types';

	interface Props {
		spots: Spot[];
		pendingRegs: PendingRegistration[];
		onRefresh: () => Promise<void>;
	}
	let { spots, pendingRegs, onRefresh }: Props = $props();

	function spotLabelFor(spotId: string) {
		const s = spots.find((sp) => sp.id === spotId);
		return s ? `Spot ${s.label}` : spotId;
	}

	async function doApprovePending(pr: PendingRegistration) {
		try {
			await approvePending(pr.id);
			toast(i18n.t('admin.pr.approve') + ' ✓', 'success');
			await onRefresh();
		} catch (err) { toast(err instanceof Error ? err.message : 'Error', 'error'); }
	}

	async function doRejectPending(pr: PendingRegistration) {
		const ok = await modalConfirm(i18n.t('admin.pr.confirm.reject'), { danger: true });
		if (!ok) return;
		try {
			await rejectPending(pr.id);
			await onRefresh();
		} catch (err) { toast(err instanceof Error ? err.message : 'Error', 'error'); }
	}
</script>

<!-- Pending registrations -->
{#if pendingRegs.length > 0}
<Card.Root id="pending-reg-list" class="mb-4">
	<Card.Header class="flex-row items-center justify-between space-y-0 pb-3">
		<Card.Title>{i18n.t('admin.pr.title')}</Card.Title>
		<Badge variant="destructive">{pendingRegs.length}</Badge>
	</Card.Header>
	<Card.Content class="p-0">
		<div class="overflow-x-auto">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>{i18n.t('admin.pr.col.submitted')}</Table.Head>
						<Table.Head>{i18n.t('admin.pr.col.name')}</Table.Head>
						<Table.Head>{i18n.t('admin.pr.col.plate')}</Table.Head>
						<Table.Head>{i18n.t('admin.pr.col.spot')}</Table.Head>
						<Table.Head>{i18n.t('admin.pr.col.car')}</Table.Head>
						<Table.Head>{i18n.t('admin.pr.col.actions')}</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each pendingRegs as pr (pr.id)}
						<Table.Row>
							<Table.Cell class="text-xs">{new Date(pr.submittedAt).toLocaleString()}</Table.Cell>
							<Table.Cell>{`${pr.name ?? ''} ${pr.lastName ?? ''}`.trim() || '—'}</Table.Cell>
							<Table.Cell>{pr.licensePlate ?? '—'}</Table.Cell>
							<Table.Cell>{spotLabelFor(pr.spotId)}</Table.Cell>
							<Table.Cell class="text-xs">{pr.carModel ? `${pr.carModel} / ${pr.carColor ?? '?'}` : '—'}</Table.Cell>
							<Table.Cell>
								<div class="flex gap-1">
									<Button size="sm" class="h-7 px-2 text-xs" onclick={() => doApprovePending(pr)}>✓</Button>
									<Button size="sm" variant="outline" class="h-7 px-2 text-xs" onclick={() => doRejectPending(pr)}>✕</Button>
								</div>
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
	</Card.Content>
</Card.Root>
{/if}
