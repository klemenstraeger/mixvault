export default defineNuxtPlugin(async () => {
	const { initialize } = usePipelineInit();
	await initialize();
});
