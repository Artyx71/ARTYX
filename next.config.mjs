const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const staticExport = process.env.ARTYX_EXPORT === "1";

export default {
	basePath,
	devIndicators: false,
	agentRules: false,
	env: { NEXT_PUBLIC_SCENE_TEST: staticExport ? "0" : process.env.NEXT_PUBLIC_SCENE_TEST ?? "0" },
	...(staticExport && {
		output: "export",
		trailingSlash: true,
		generateBuildId: async () => process.env.GITHUB_SHA || null,
	}),
};
