export default defineAppConfig({
	app: {
		name: "MixVault",
		description: "DJ Audio Import Automation",
		version: "0.1.0"
	},
	pageCategories: {
		main: {
			label: "Main",
			icon: "lucide:home"
		},
		workflow: {
			label: "Workflow",
			icon: "lucide:git-branch"
		},
		settings: {
			label: "Settings",
			icon: "lucide:settings"
		}
	},
	ui: {
		colors: {
			primary: "indigo",
			neutral: "slate"
		},
		button: {
			slots: {
				base: "cursor-pointer"
			}
		},
		formField: {
			slots: {
				root: "w-full"
			}
		},
		input: {
			slots: {
				root: "w-full"
			}
		},
		textarea: {
			slots: {
				root: "w-full",
				base: "resize-none"
			}
		},
		accordion: {
			slots: {
				trigger: "cursor-pointer",
				item: "md:py-2"
			}
		},
		navigationMenu: {
			slots: {
				link: "cursor-pointer"
			}
		}
	}
});
