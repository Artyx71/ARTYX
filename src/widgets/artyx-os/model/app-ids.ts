export const appIds = [
	"github", "finder", "terminal", "editor", "research", "resume", "music", "contacts", "settings", "monitor",
] as const;

export type AppId = (typeof appIds)[number];
