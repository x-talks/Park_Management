<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { session } from '#lib/stores/session.svelte';
	import { i18n } from '#lib/stores/i18n.svelte';

	// Same tabs as vanilla buildBottomNav(): admins get Admin instead of Payments
	const tabs = $derived.by(() => {
		const isAdmin = session.hasRole('admin');
		return [
			{ href: resolve('/parking'), icon: '🗺', key: 'nav.map' as const },
			isAdmin
				? { href: resolve('/admin'), icon: '⚙️', key: 'nav.admin' as const }
				: { href: resolve('/payments'), icon: '💳', key: 'nav.payments' as const },
			{ href: resolve('/incident'), icon: '⚠️', key: 'nav.incidents' as const },
			{ href: resolve('/profile'), icon: '👤', key: 'nav.profile' as const }
		];
	});

	function isActive(href: string) {
		return page.url.pathname.startsWith(href);
	}
</script>

<nav data-testid="bottom-nav" class="fixed bottom-0 left-0 right-0 z-50 flex h-[60px] items-stretch border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
	{#each tabs as tab (tab.href)}
		<a
			href={tab.href}
			class="flex flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors
				{isActive(tab.href)
					? 'text-primary'
					: 'text-muted-foreground hover:text-foreground'}"
		>
			<span class="text-lg leading-none">{tab.icon}</span>
			<span>{i18n.t(tab.key)}</span>
		</a>
	{/each}
</nav>
