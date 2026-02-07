import {
	Chart,
	CategoryScale,
	LinearScale,
	PointElement,
	LineElement,
	BarElement,
	ArcElement,
	RadialLinearScale,
	Title,
	Tooltip,
	Legend,
	Filler
} from "chart.js";

export default defineNuxtPlugin(() => {
	Chart.register(
		CategoryScale,
		LinearScale,
		PointElement,
		LineElement,
		BarElement,
		ArcElement,
		RadialLinearScale,
		Title,
		Tooltip,
		Legend,
		Filler
	);
});
