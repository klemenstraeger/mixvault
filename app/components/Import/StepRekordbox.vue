<template>
	<div>
		<!-- Importing -->
		<div v-if="isImporting" class="flex flex-col items-center justify-center py-12">
			<UIcon name="lucide:disc-3" class="size-12 mb-4 text-primary animate-spin" />
			<h3 class="text-lg font-semibold mb-2">Importing to Rekordbox</h3>
			<p class="text-muted mb-4">
				Adding {{ tracksCount }} tracks to Rekordbox database...
			</p>
			<UProgress :value="100" class="w-64" indeterminate />
		</div>

		<!-- Pre-import view -->
		<div v-else-if="!isComplete" class="space-y-6">
			<div class="flex items-center justify-between">
				<h3 class="text-lg font-semibold">Import to Rekordbox</h3>
				<UButton
					variant="ghost"
					size="sm"
					icon="lucide:refresh-cw"
					:loading="isCheckingStatus"
					@click="$emit('refreshStatus')"
				>
					Refresh Status
				</UButton>
			</div>

			<!-- Rekordbox Status -->
			<div class="space-y-4">
				<div class="flex items-center justify-between p-4 rounded-lg border border-muted">
					<div class="flex items-center gap-3">
						<UIcon name="lucide:disc-3" class="size-6" />
						<div>
							<div class="font-medium">Rekordbox Status</div>
							<div class="text-sm text-muted">
								{{ status?.rekordbox_running ? 'Currently running - please close it' : 'Not running - ready to import' }}
							</div>
						</div>
					</div>
					<UBadge
						:color="status?.rekordbox_running ? 'warning' : 'success'"
						variant="subtle"
					>
						{{ status?.rekordbox_running ? 'Running' : 'Closed' }}
					</UBadge>
				</div>

				<div class="flex items-center justify-between p-4 rounded-lg border border-muted">
					<div class="flex items-center gap-3">
						<UIcon name="lucide:database" class="size-6" />
						<div>
							<div class="font-medium">Database Access</div>
							<div class="text-sm text-muted">
								{{ status?.database_accessible
									? `${status?.track_count || 0} tracks in Rekordbox`
									: status?.error || 'Cannot access database'
								}}
							</div>
						</div>
					</div>
					<UBadge
						:color="status?.database_accessible ? 'success' : 'error'"
						variant="subtle"
					>
						{{ status?.database_accessible ? 'Connected' : 'Unavailable' }}
					</UBadge>
				</div>
			</div>

			<!-- Warning if Rekordbox is running -->
			<UAlert
				v-if="status?.rekordbox_running"
				color="warning"
				icon="lucide:alert-triangle"
				title="Close Rekordbox First"
				description="Rekordbox must be closed before importing tracks. Please quit Rekordbox and click 'Refresh Status'."
			/>

			<!-- Error Alert -->
			<UAlert
				v-if="error"
				color="error"
				icon="lucide:alert-circle"
				title="Import Error"
				:description="error"
			/>

			<!-- Import Summary -->
			<div class="p-4 rounded-lg bg-muted/30">
				<h4 class="font-medium mb-2">Ready to Import</h4>
				<p class="text-sm text-muted">
					{{ tracksCount }} tracks will be added to your Rekordbox library.
					After import, open Rekordbox to see your new tracks.
				</p>
			</div>
		</div>

		<!-- Import complete -->
		<div v-else class="text-center py-8">
			<UIcon name="lucide:party-popper" class="size-16 text-success mx-auto mb-4" />
			<h3 class="text-xl font-semibold mb-2">Import Complete!</h3>
			<p class="text-muted mb-2">
				{{ completedCount }} tracks have been added to Rekordbox.
			</p>
			<p class="text-sm text-muted mb-6">
				Open Rekordbox to see your new tracks in the Collection.
			</p>
			<div class="flex gap-4 justify-center">
				<UButton to="/library" icon="lucide:library">
					View Library
				</UButton>
				<UButton variant="outline" @click="$emit('reset')">
					Import More
				</UButton>
			</div>
		</div>
	</div>
</template>

<script lang="ts" setup>
interface RekordboxStatus {
	rekordbox_running: boolean
	database_accessible: boolean
	track_count: number
	error: string | null
}

defineProps<{
	isImporting: boolean
	isCheckingStatus: boolean
	isComplete: boolean
	status: RekordboxStatus | null
	error: string | null
	tracksCount: number
	completedCount: number
}>()

defineEmits<{
	refreshStatus: []
	reset: []
}>()
</script>
