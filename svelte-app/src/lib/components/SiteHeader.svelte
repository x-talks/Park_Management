<script lang="ts">
	import { page } from '$app/state';
	import { asset, resolve } from '$app/paths';
	import { session } from '$lib/stores/session.svelte';
	import { i18n, type Lang } from '$lib/stores/i18n.svelte';
	import { theme, type Theme } from '$lib/stores/theme.svelte';
	import { logout } from '$lib/api/auth';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import UserChip from './UserChip.svelte';
	import { Menu, LogOut, Check } from 'lucide-svelte';

	const LANGS: { code: Lang; flag: string; name: string }[] = [
		{ code: 'en', flag: '🇬🇧', name: 'English' },
		{ code: 'de', flag: '🇩🇪', name: 'Deutsch' },
		{ code: 'tr', flag: '🇹🇷', name: 'Türkçe' }
	];
	const THEMES: { value: Theme; label: string }[] = [
		{ value: 'light', label: 'Light' },
		{ value: 'dark-glass', label: 'Dark Glass' }
	];
	const SECTIONS = [
		['/parking', 'nav.map'],
		['/payments', 'nav.payments'],
		['/incident', 'nav.incidents'],
		['/profile', 'nav.profile'],
		['/admin', 'nav.admin']
	] as const;

	const sectionKey = $derived(
		SECTIONS.find(([path]) => page.url.pathname.startsWith(resolve(path)))?.[1] ?? null
	);

	let loggingOut = $state(false);
	function onLogout() {
		if (loggingOut) return;
		loggingOut = true;
		setTimeout(() => void logout(), 1000);
	}
</script>

<header class="site-header">
	<a href={resolve('/parking')} class="logo-link shrink-0">
		<img src={asset('/logo.png')} alt="" class="header-logo" />
	</a>
	{#if sectionKey}
		<span class="header-section-name" data-testid="header-section-name">{i18n.t(sectionKey)}</span>
	{/if}
	<div class="header-controls">
		{#if session.user}
			<UserChip name={session.user.name ?? session.user.username} role={session.user.role} />
		{/if}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger
				class="hamburger-btn"
				aria-label="Menu"
				title="Menu"
				data-testid="hamburger-btn"
			>
				<Menu size={18} />
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="w-52" data-testid="hamburger-menu">
				{#each LANGS as lang (lang.code)}
					<DropdownMenu.Item onSelect={() => i18n.setLang(lang.code)} data-lang={lang.code}>
						<span class="text-base">{lang.flag}</span>
						<span class="flex-1">{lang.name}</span>
						{#if i18n.lang === lang.code}<Check size={14} />{/if}
					</DropdownMenu.Item>
				{/each}
				<DropdownMenu.Separator />
				<div class="theme-pill" role="group" aria-label="Theme">
					{#each THEMES as t (t.value)}
						<button
							type="button"
							class="theme-pill-btn"
							class:active={theme.current === t.value}
							data-theme={t.value}
							onclick={() => theme.apply(t.value)}
						>
							{t.label}
						</button>
					{/each}
				</div>
				<DropdownMenu.Separator />
				<DropdownMenu.Item
					closeOnSelect={false}
					onSelect={onLogout}
					class="text-destructive"
					data-testid="logout-btn"
				>
					<LogOut size={14} />
					<span>{loggingOut ? '…' : i18n.t('nav.logout')}</span>
				</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</div>
</header>

<style>
	.header-logo {
		height: 28px;
		width: auto;
		filter: invert(1);
		opacity: 0.9;
	}
	.header-section-name {
		flex: 1;
		text-align: center;
		font-weight: 600;
		font-size: 0.95rem;
		color: var(--header-text);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.header-controls {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-shrink: 0;
	}
	:global(.hamburger-btn) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2rem;
		height: 2rem;
		border-radius: var(--radius);
		color: rgba(255, 255, 255, 0.8);
		background: transparent;
		border: none;
		cursor: pointer;
	}
	:global(.hamburger-btn:hover) {
		background: rgba(255, 255, 255, 0.1);
		color: #fff;
	}
	.theme-pill {
		display: flex;
		gap: 0.25rem;
		padding: 0.25rem;
		margin: 0.25rem;
		border-radius: 999px;
		background: var(--bg-card-hover);
	}
	.theme-pill-btn {
		flex: 1;
		padding: 0.3rem 0.5rem;
		border: none;
		border-radius: 999px;
		background: transparent;
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--text-secondary);
		cursor: pointer;
	}
	.theme-pill-btn.active {
		background: var(--bg-card);
		color: var(--text-primary);
		box-shadow: var(--shadow-sm);
	}
</style>
