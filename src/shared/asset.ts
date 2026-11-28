/** Путь к файлу или странице внутри каталога публикации. */
export function assetPath(path: string) {
	return (process.env.NEXT_PUBLIC_BASE_PATH || "") + path;
}
