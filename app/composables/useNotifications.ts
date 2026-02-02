interface NotificationOptions {
	title?: string
	description?: string
	duration?: number
}

export function useNotifications() {
	const toast = useToast();

	function success(message: string, options: NotificationOptions = {}) {
		toast.add({
			title: options.title || "Success",
			description: message,
			color: "success",
			icon: "lucide:check-circle",
			duration: options.duration || 4000
		});
	}

	function error(message: string, options: NotificationOptions = {}) {
		toast.add({
			title: options.title || "Error",
			description: message,
			color: "error",
			icon: "lucide:alert-circle",
			duration: options.duration || 6000
		});
	}

	function warning(message: string, options: NotificationOptions = {}) {
		toast.add({
			title: options.title || "Warning",
			description: message,
			color: "warning",
			icon: "lucide:alert-triangle",
			duration: options.duration || 5000
		});
	}

	function info(message: string, options: NotificationOptions = {}) {
		toast.add({
			title: options.title || "Info",
			description: message,
			color: "info",
			icon: "lucide:info",
			duration: options.duration || 4000
		});
	}

	function notify(message: string, options: NotificationOptions & { color?: "success" | "error" | "warning" | "info" } = {}) {
		const icons = {
			success: "lucide:check-circle",
			error: "lucide:alert-circle",
			warning: "lucide:alert-triangle",
			info: "lucide:info"
		};
		const color = options.color || "info";

		toast.add({
			title: options.title,
			description: message,
			color,
			icon: icons[color],
			duration: options.duration || 4000
		});
	}

	return {
		success,
		error,
		warning,
		info,
		notify,
		toast
	};
}
