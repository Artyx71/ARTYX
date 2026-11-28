const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

export default {
	basePath,
	devIndicators: false,
	agentRules: false,
	...(process.env.ARTYX_EXPORT === "1" && {
		output: "export",
		trailingSlash: true,
		generateBuildId: async () => process.env.GITHUB_SHA || null,
	}),
};
