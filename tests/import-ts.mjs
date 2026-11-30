import { registerHooks } from "node:module";

export async function importTs(path, importer) {
	const hook = registerHooks({
		resolve(specifier, context, next) {
			try {
				return next(specifier, context);
			} catch (error) {
				if (error.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || /\.[a-z]+$/iu.test(specifier)) {
					throw error;
				}
				return next(specifier + ".ts", context);
			}
		},
	});
	try {
		return await import(new URL(path, importer).href);
	} finally {
		hook.deregister();
	}
}
