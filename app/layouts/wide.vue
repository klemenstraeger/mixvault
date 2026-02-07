<template>
	<div>
		<SiteNavbar />
		<div class="px-6 lg:px-8">
			<slot />
		</div>
		<CommandPalette />
	</div>
</template>

<script lang="ts" setup>
	const { init } = useKeyboardShortcuts();
	init();
</script>
