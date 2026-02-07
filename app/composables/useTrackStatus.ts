import type { TrackStatus } from "~/types/track";

export interface StatusConfig {
	icon: string
	color: string
	badgeColor: "neutral" | "warning" | "info" | "success" | "primary"
	label: string
}

const statusConfigs: Record<TrackStatus, StatusConfig> = {
	existing: {
		icon: "lucide:check-circle",
		color: "text-neutral-500",
		badgeColor: "neutral",
		label: "Existing"
	},
	new: {
		icon: "lucide:sparkles",
		color: "text-warning-500",
		badgeColor: "warning",
		label: "New"
	},
	matched: {
		icon: "lucide:link",
		color: "text-info-500",
		badgeColor: "info",
		label: "Matched"
	},
	downloaded: {
		icon: "lucide:download",
		color: "text-success-500",
		badgeColor: "success",
		label: "Downloaded"
	},
	imported: {
		icon: "lucide:check-circle-2",
		color: "text-primary-500",
		badgeColor: "primary",
		label: "Imported"
	},
	deleted_from_rekordbox: {
		icon: "lucide:trash-2",
		color: "text-error-500",
		badgeColor: "warning",
		label: "Removed from RB"
	}
};

const defaultConfig: StatusConfig = {
	icon: "lucide:circle",
	color: "text-neutral-400",
	badgeColor: "neutral",
	label: "Unknown"
};

export function useTrackStatus() {
	function getStatusConfig(status: TrackStatus): StatusConfig {
		return statusConfigs[status] ?? defaultConfig;
	}

	function getStatusIcon(status: TrackStatus): string {
		return getStatusConfig(status).icon;
	}

	function getStatusColor(status: TrackStatus): string {
		return getStatusConfig(status).color;
	}

	function getStatusBadgeColor(status: TrackStatus): "neutral" | "warning" | "info" | "success" | "primary" {
		return getStatusConfig(status).badgeColor;
	}

	function getStatusLabel(status: TrackStatus): string {
		return getStatusConfig(status).label;
	}

	return {
		getStatusConfig,
		getStatusIcon,
		getStatusColor,
		getStatusBadgeColor,
		getStatusLabel,
		statusConfigs
	};
}
