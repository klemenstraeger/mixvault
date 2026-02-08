<template>
	<div>
		<SiteNavbar />

		<UContainer>
			<slot />
		</UContainer>

		<CommandPalette />
	</div>
</template>

<script lang="ts" setup>
	const { init } = useKeyboardShortcuts();
	init();
</script>
