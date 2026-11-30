import { createHash } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const owner = "Artyx71";
const root = new URL("../../", import.meta.url);
const api = "https://api.github.com";
const headers = { Accept: "application/vnd.github+json", "User-Agent": "ARTYX-public-profile-snapshot" };
const featured = [
	{ slug: "ARTYX" },
	{ slug: "livestylesync", example: "packages/overlay/src/components/BreadcrumbNav.tsx" },
	{ slug: "DomVisDiff", example: "src/lib/treeToFlow.ts" },
	{ slug: "vim-odyssey" },
];

function require(condition, message) {
	if (!condition) throw new Error(message);
}

async function get(path) {
	const response = await fetch(api + path, { headers, signal: AbortSignal.timeout(15_000), redirect: "error" });
	require(response.ok, `GitHub API ${response.status} для ${path}`);
	return await response.json();
}

function text(value, field, limit) {
	require(typeof value === "string" && value.length <= limit, `Некорректное поле ${field}`);
	return value;
}

function publicUrl(value, name) {
	const url = new URL(value);
	require(url.origin === "https://github.com" && url.pathname.toLowerCase() === name.toLowerCase(),
		`Некорректный публичный URL ${name}`);
	return url.href;
}

function base64File(document, field, limit) {
	require(document.encoding === "base64" && typeof document.content === "string" &&
		Number.isInteger(document.size) && document.size > 0 && document.size <= limit,
		`Недоступно содержимое ${field}`);
	const bytes = Buffer.from(document.content, "base64");
	require(bytes.length === document.size, `Неполное содержимое ${field}`);
	return bytes.toString("utf8");
}

async function writeAtomic(path, bytes) {
	await mkdir(dirname(path), { recursive: true });
	const temporary = path + ".tmp";
	await writeFile(temporary, bytes);
	await rename(temporary, path);
}

async function fetchAvatar(source) {
	const url = new URL(source);
	require(url.origin === "https://avatars.githubusercontent.com", "Неизвестный источник аватара");
	url.searchParams.set("s", "256");
	const response = await fetch(url, { signal: AbortSignal.timeout(15_000), redirect: "error" });
	require(response.ok, `HTTP ${response.status} при загрузке аватара`);
	const kinds = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
	const ext = kinds[response.headers.get("content-type")];
	const bytes = Buffer.from(await response.arrayBuffer());
	require(ext && bytes.length > 0 && bytes.length < 500_000, "Некорректный файл аватара");
	const digest = createHash("sha256").update(bytes).digest("hex");
	return { bytes, source: url.href, sha256: digest, path: `/textures/weight-of-silence/github-avatar-${digest.slice(0, 12)}.${ext}` };
}

async function fetchRepository({ slug, example }) {
	const endpoint = `/repos/${owner}/${slug}`;
	const data = await get(endpoint);
	require(data.private === false && data.owner?.login === owner, `Репозиторий ${slug} недоступен публично`);
	const url = publicUrl(data.html_url, `/${owner}/${slug}`);
	const languageData = await get(endpoint + "/languages");
	require(languageData && typeof languageData === "object" && !Array.isArray(languageData), "Некорректный список языков");
	const languages = Object.entries(languageData).map(([name, bytes]) => {
		require(name.length > 0 && name.length < 80 && Number.isSafeInteger(bytes) && bytes > 0,
			`Некорректные данные о языке ${slug}`);
		return { name, bytes };
	}).sort((first, second) => second.bytes - first.bytes);
	require(typeof data.updated_at === "string" && Number.isFinite(Date.parse(data.updated_at)), "Некорректная дата репозитория");
	const summary = {
		name: text(data.name, "name", 100), url, source: api + endpoint,
		description: data.description === null ? "" : text(data.description, "description", 500),
		updatedAt: data.updated_at, languages,
		license: data.license?.spdx_id === "MIT" ? "MIT" : null,
	};
	if (!example) return { summary };

	const head = await get(endpoint + "/commits/" + encodeURIComponent(data.default_branch));
	require(/^[a-f0-9]{40}$/.test(head.sha) && summary.license === "MIT", `Не подтверждены права или commit ${slug}`);
	const ref = "?ref=" + head.sha;
	const [file, license] = await Promise.all([
		get(endpoint + "/contents/" + example.split("/").map(encodeURIComponent).join("/") + ref),
		get(endpoint + "/license" + ref),
	]);
	require(file.type === "file" && file.path === example && license.license?.spdx_id === "MIT", `Не подтверждён файл ${example}`);
	return {
		summary,
		example: {
			repository: data.name,
			path: example,
			commit: head.sha,
			url: `${url}/blob/${head.sha}/${example}`,
			code: base64File(file, example, 12_288),
			license: "MIT",
			licenseUrl: `${url}/blob/${head.sha}/${license.path}`,
			licenseText: base64File(license, license.path, 10_000),
		},
	};
}

const [profile, ...repos] = await Promise.all([get(`/users/${owner}`), ...featured.map(fetchRepository)]);
require(profile.login === owner, "Получен другой аккаунт");
const profileUrl = publicUrl(profile.html_url, `/${owner}`);
const avatar = await fetchAvatar(profile.avatar_url);
const snapshot = {
	version: 1,
	fetchedAt: new Date().toISOString(),
	profile: {
		login: owner, url: profileUrl,
		name: text(profile.name, "name", 100),
		bio: profile.bio === null ? "" : text(profile.bio, "bio", 200),
		avatar: avatar.path, avatarSource: avatar.source, avatarSha256: avatar.sha256,
		source: `${api}/users/${owner}`,
	},
	repositories: repos.map(item => item.summary),
	examples: repos.flatMap(item => item.example ? [item.example] : []),
};
const baseDirectory = fileURLToPath(root);
await writeAtomic(resolve(baseDirectory, "public", avatar.path.slice(1)), avatar.bytes);
await writeAtomic(resolve(baseDirectory, "src/widgets/artyx-os/data/github.json"), JSON.stringify(snapshot, null, 2) + "\n");
console.log(`Публичный снимок обновлён. Репозиториев ${snapshot.repositories.length}, примеров ${snapshot.examples.length}.`);
