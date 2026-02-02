<template>
	<div class="min-h-screen flex items-center justify-center">
		<UCard class="w-full max-w-md">
			<div class="text-center">
				<div v-if="isProcessing" class="space-y-4">
					<UIcon name="lucide:loader-2" class="size-12 mx-auto animate-spin text-primary" />
					<h2 class="text-xl font-semibold">
						Connecting to Spotify...
					</h2>
					<p class="text-muted">
						Please wait while we complete the authentication.
					</p>
				</div>

				<div v-else-if="error" class="space-y-4">
					<UIcon name="lucide:x-circle" class="size-12 mx-auto text-error" />
					<h2 class="text-xl font-semibold">
						Authentication Failed
					</h2>
					<p class="text-muted">
						{{ error }}
					</p>
					<UButton to="/" variant="outline">
						Return to Dashboard
					</UButton>
				</div>

				<div v-else class="space-y-4">
					<UIcon name="lucide:check-circle" class="size-12 mx-auto text-success" />
					<h2 class="text-xl font-semibold">
						Successfully Connected!
					</h2>
					<p class="text-muted">
						Your Spotify account has been linked.
					</p>
					<UButton to="/">
						Go to Dashboard
					</UButton>
				</div>
			</div>
		</UCard>
	</div>
</template>

<script lang="ts" setup>
	const route = useRoute();
	const router = useRouter();
	const spotify = useSpotify();

	const isProcessing = ref(true);
	const error = ref<string | null>(null);

	definePageMeta({
		layout: "blank"
	});

	onMounted(async () => {
		const code = route.query.code as string;
		const state = route.query.state as string;
		const errorParam = route.query.error as string;

		if (errorParam) {
			error.value = errorParam === "access_denied"
				? "You denied access to your Spotify account."
				: `Spotify error: ${errorParam}`;
			isProcessing.value = false;
			return;
		}

		if (!code || !state) {
			error.value = "Missing authentication parameters.";
			isProcessing.value = false;
			return;
		}

		try {
			const success = await spotify.handleCallback(code, state);
			if (!success) {
				error.value = spotify.error.value || "Authentication failed.";
			} else {
				// Redirect after short delay
				setTimeout(() => {
					router.push("/");
				}, 2000);
			}
		} catch (e) {
			error.value = e instanceof Error ? e.message : "An unexpected error occurred.";
		} finally {
			isProcessing.value = false;
		}
	});
</script>
