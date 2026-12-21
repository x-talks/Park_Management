<script lang="ts">
	import { i18n } from '#lib/stores/i18n.svelte';
	import { getRentForMonth, getPaymentFraction } from '#lib/utils/payments';
	import Chip from '#lib/components/Chip.svelte';
	import * as Card from '#lib/components/ui/card';
	import * as Table from '#lib/components/ui/table';
	import type { Spot, User, Payment } from '#lib/types';

	interface Props {
		meUser: User;
		spots: Spot[];
		payments: Payment[];
	}
	let { meUser, spots, payments }: Props = $props();

	const now = new Date();
	const currentYear = now.getFullYear();
	let paymentYear = $state(currentYear);
	const yearOptions = Array.from({ length: 5 }, (_, i) => currentYear - i);

	interface MonthRow { month: number; year: number; label: string; isFirst: boolean; isFuture: boolean; }

	function getMonthsForRenter(u: User, year: number): MonthRow[] {
		const regDate = u.registeredAt ? new Date(u.registeredAt) : null;
		const termDate = u.terminationDate ? new Date(u.terminationDate) : null;
		const rows: MonthRow[] = [];
		for (let m = 1; m <= 12; m++) {
			if (regDate) {
				const ry = regDate.getFullYear(), rm = regDate.getMonth() + 1;
				if (year < ry || (year === ry && m < rm)) continue;
			}
			if (termDate) {
				const ty = termDate.getFullYear(), tm = termDate.getMonth() + 1;
				if (year > ty || (year === ty && m > tm)) continue;
			}
			const isFuture = year > now.getFullYear() || (year === now.getFullYear() && m > now.getMonth() + 1);
			const isFirst = regDate ? (year === regDate.getFullYear() && m === regDate.getMonth() + 1) : false;
			const label = new Date(year, m - 1, 1).toLocaleString('default', { month: 'long' });
			rows.push({ month: m, year, label, isFirst, isFuture });
		}
		return rows;
	}
</script>

{#if meUser && (meUser.assignedSpots?.length ?? 0) > 0}
	<Card.Root id="my-payments-section" class="mt-2">
		<Card.Header class="flex-row items-center justify-between space-y-0 pb-3">
			<Card.Title>{i18n.t('pay.title')}</Card.Title>
			<select
				bind:value={paymentYear}
				class="h-8 rounded-md border border-input bg-transparent px-2 text-sm focus-visible:ring-[3px] focus-visible:ring-ring/50"
			>
				{#each yearOptions as y}
					<option value={y}>{y}</option>
				{/each}
			</select>
		</Card.Header>
		<Card.Content class="space-y-4">
			{#if meUser.terminationDate}
				<p class="text-sm rounded-md border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-amber-500">
					⏹ {i18n.t('pay.termination.notice', meUser.terminationDate)}
				</p>
			{/if}
			{#each (meUser.assignedSpots ?? []) as sid (sid)}
				{const spot = $derived(spots.find((s) => s.id === sid))}
				{#if spot}
					{const regDate = $derived(meUser.registeredAt)}
					{const commPaid = $derived(payments.find((p) => p.spotId === sid && p.type === 'commission'))}
					{const commRent = $derived(getRentForMonth(spot, regDate ? new Date(regDate).getFullYear() : paymentYear, regDate ? new Date(regDate).getMonth() + 1 : 1))}
					{const monthRows = $derived(getMonthsForRenter(meUser, paymentYear))}
					<p class="text-sm font-bold">Spot {spot.label}</p>
					<div class="rounded-md border border-border overflow-hidden">
						<Table.Root>
							<Table.Header>
								<Table.Row>
									<Table.Head>{i18n.t('pay.col.month')}</Table.Head>
									<Table.Head>{i18n.t('pay.col.amount')}</Table.Head>
									<Table.Head>{i18n.t('pay.col.status')}</Table.Head>
								</Table.Row>
							</Table.Header>
							<Table.Body>
								<Table.Row class="bg-primary/5">
									<Table.Cell>
										<strong>{i18n.t('pay.commission')}</strong>
										<span class="text-xs text-muted-foreground ml-1">{i18n.t('pay.commission.desc')}</span>
									</Table.Cell>
									<Table.Cell>€{commRent.toFixed(2)}</Table.Cell>
									<Table.Cell>
										<Chip
											label={commPaid ? i18n.t('pay.status.paid', commPaid.paidDate) : i18n.t('pay.status.pending')}
											variant={commPaid ? 'paid' : 'unpaid'}
										/>
									</Table.Cell>
								</Table.Row>
								{#each monthRows as row (row.month)}
									{const paid = $derived(payments.find((p) => p.spotId === sid && p.month === row.month && p.year === row.year && p.type === 'rent'))}
									{const monthRent = $derived(getRentForMonth(spot, row.year, row.month))}
									{const frac = $derived(row.isFirst && regDate ? getPaymentFraction(regDate) : { fraction: 1, key: 'full' as const })}
									{const amount = $derived((monthRent * frac.fraction).toFixed(2))}
									<Table.Row>
										<Table.Cell>
											{row.label}
											{#if row.isFirst && frac.fraction < 1}
												<span class="text-xs text-muted-foreground ml-1">({i18n.t(`pay.fraction.${frac.key}` as Parameters<typeof i18n.t>[0])})</span>
											{/if}
										</Table.Cell>
										<Table.Cell>€{amount}</Table.Cell>
										<Table.Cell>
											{#if row.isFuture}
												<Chip label={i18n.t('pay.status.future')} variant="neutral" />
											{:else if paid}
												<Chip label={i18n.t('pay.status.paid', paid.paidDate)} variant="paid" />
											{:else}
												<Chip label={i18n.t('pay.status.pending')} variant="unpaid" />
											{/if}
										</Table.Cell>
									</Table.Row>
								{/each}
							</Table.Body>
						</Table.Root>
					</div>
				{/if}
			{/each}
		</Card.Content>
	</Card.Root>
{/if}
