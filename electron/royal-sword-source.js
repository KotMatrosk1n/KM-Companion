const crypto = require("node:crypto");
const Readable = require("node:stream").Readable;
const delay = require("node:timers/promises").setTimeout;

const REPO = "KotMatrosk1n/Royal-Sword";
const VERSION_FILE = "royal-sword-version.json";
const CHUNK_DIRECTORY = "royal-sword-payload/";
const API = "https://api.github.com/repos/" + REPO;
const RAW = "https://raw.githubusercontent.com/" + REPO;
const MASTER_COMMIT = "/commits/master";
const HASH = /^[a-f0-9]{40}$/;
const VERSION = /^[a-zA-Z0-9][a-zA-Z0-9.+-]{0,63}$/;
const PAYLOAD = /^(romfs|exefs)\//;
const DEVICE_NAME = /^(CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|COM[0-9¹²³]|LPT[0-9¹²³])$/i;
const VERSION_LIMIT = 1024 * 1024;
const TREE_LIMIT = 16 * 1024 * 1024;
const BLOB_LIMIT = 100 * 1024 * 1024;
const FILE_LIMIT = 8 * 1024 * 1024 * 1024;
const IDLE_TIMEOUT = 60000;

function validPayloadPath(name) {
	return typeof name === "string" && name.length <= 2048 && PAYLOAD.test(name) && name.split("/").every(part =>
		part.length > 0 && part.length <= 255 && !/[<>:"\\|?*\x00-\x1f]/.test(part) &&
		!/[. ]$/.test(part) && !DEVICE_NAME.test(part.split(".")[0].trimEnd()));
}

function validFile(file) {
	return file && validPayloadPath(file.path) && typeof file.sha === "string" && HASH.test(file.sha) &&
		Number.isSafeInteger(file.size) && file.size >= 0 && file.size <= FILE_LIMIT;
}

function validateFiles(files) {
	const paths = new Map();
	if (!Array.isArray(files) || !files.length) throw new Error("The Royal Sword file list is empty.");
	for (const file of files) {
		if (!validFile(file)) throw new Error("The Royal Sword file list contains an unsupported file.");
		const parts = file.path.split("/");
		for (let i = 1; i <= parts.length; i++) {
			const name = parts.slice(0, i).join("/");
			const folded = name.toLowerCase();
			const directory = i < parts.length;
			const previous = paths.get(folded);
			if (previous && (!directory || !previous.directory || previous.name !== name)) {
				throw new Error("The Royal Sword file list contains conflicting paths.");
			}
			paths.set(folded, {name, directory});
		}
	}
}

function gitBlobHash(size) {
	return crypto.createHash("sha1").update("blob " + size + "\0");
}

function regularBlob(file) {
	return file?.type === "blob" && /^100(644|755)$/.test(file.mode) &&
		typeof file.sha === "string" && HASH.test(file.sha) &&
		Number.isSafeInteger(file.size) && file.size >= 0 && file.size <= BLOB_LIMIT;
}

function resolveChunks(entries, rows) {
	if (entries === undefined) return [];
	if (!Array.isArray(entries)) throw new Error("The Royal Sword version file has an invalid list of large files.");
	const blobs = new Map(rows.filter(row => row.path.startsWith(CHUNK_DIRECTORY)).map(row => [row.path, row]));
	return entries.map(file => {
		if (!validFile(file) || !Array.isArray(file.parts) || !file.parts.length || file.parts.length > 256) {
			throw new Error("The Royal Sword version file lists an invalid large file.");
		}
		const parts = file.parts.map(sha => {
			if (typeof sha !== "string" || !HASH.test(sha)) throw new Error("Royal Sword lists an invalid file chunk.");
			const path = CHUNK_DIRECTORY + sha + ".part";
			const blob = blobs.get(path);
			if (!regularBlob(blob) || blob.sha !== sha || blob.size === 0) {
				throw new Error("Royal Sword is missing a file chunk for " + file.path + ".");
			}
			return {path, sha, size: blob.size};
		});
		if (parts.reduce((bytes, part) => bytes + part.size, 0) !== file.size) {
			throw new Error("The file chunks have the wrong size for " + file.path + ".");
		}
		return {path: file.path, sha: file.sha, size: file.size, parts};
	});
}

// Electron can report a dropped connection on the body stream after fetch succeeded.
// Keep network diagnostics separate from filesystem errors and never expose request headers.
function interrupted(cause) {
	const code = /\bnet::(ERR_[A-Z0-9_]+)/.exec(cause?.message)?.[1] ||
		cause?.cause?.code || cause?.code;
	const reason = typeof code === "string" && /^[A-Z0-9_]{2,64}$/.test(code) ? " (" + code + ")" : "";
	const error = new Error("Connection to GitHub interrupted" + reason + ".", {cause});
	error.downloadRetryDelay = 1000;
	return error;
}

async function retryDownload(action, onRetry) {
	for (let attempt = 0; ; attempt++) {
		try {
			return await action();
		} catch (error) {
			if (!error.downloadRetryDelay || attempt >= 3) throw error;
			if (onRetry) await onRetry();
			await delay(Math.min(30000, error.downloadRetryDelay * 2 ** attempt));
		}
	}
}

async function* responseStream(response) {
	if (!response.body) throw interrupted();
	// Slow connections can take a long time to deliver a large file. Only time
	// out a transfer when it stops delivering data.
	const stream = Readable.fromWeb(response.body);
	const idle = setTimeout(() => stream.destroy(interrupted()), IDLE_TIMEOUT);
	try {
		for await (const chunk of stream) {
			idle.refresh();
			yield chunk;
		}
	} catch (cause) {
		throw interrupted(cause);
	} finally {
		clearTimeout(idle);
	}
}

async function readBounded(response, limit) {
	const chunks = [];
	let size = 0;
	for await (const chunk of responseStream(response)) {
		size += chunk.length;
		if (size > limit) throw new Error("GitHub returned more data than expected.");
		chunks.push(chunk);
	}
	return Buffer.concat(chunks, size);
}

function createSource(fetch, token) {
	if (typeof token !== "string" || (token && !/^[a-zA-Z0-9_]{1,255}$/.test(token))) {
		throw new Error("Enter a valid GitHub access token.");
	}

	async function request(url, accept, missingStatuses = []) {
		const headers = {Accept: accept, "User-Agent": "KM-Companion"};
		if (url.startsWith(API + "/") || url === API) {
			headers["X-GitHub-Api-Version"] = "2022-11-28";
		}
		if (token && (url.startsWith(API + "/") || url === API || url.startsWith(RAW + "/"))) {
			headers.Authorization = "Bearer " + token;
		}
		let response;
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), IDLE_TIMEOUT);
		try {
			response = await fetch(url, {headers, redirect: "error", cache: "no-store", signal: controller.signal});
		} catch (cause) {
			throw interrupted(cause);
		} finally {
			clearTimeout(timer);
		}
		if (response.ok) return response;
		await response.body?.cancel().catch(() => {});
		if (missingStatuses.includes(response.status)) return null;
		const retryAfter = response.headers.get("retry-after");
		if (response.status === 429 || response.headers.get("x-ratelimit-remaining") === "0" ||
			(response.status === 403 && retryAfter)) {
			const error = new Error("GitHub has limited these requests. Try again later.");
			const wait = Number(retryAfter || 2);
			error.rateLimited = true;
			if (response.status === 429 && Number.isFinite(wait) && wait <= 30) error.downloadRetryDelay = Math.max(1000, wait * 1000);
			throw error;
		}
		if (url === API + MASTER_COMMIT && [401, 403, 404].includes(response.status)) {
			const error = new Error("GitHub could not open Royal Sword. If the repository is private, enter a token with read access and try again.");
			error.accessRequired = true;
			throw error;
		}
		const error = new Error("GitHub could not provide the Royal Sword files (" + response.status + ").");
		if (response.status === 408 || response.status >= 500) error.downloadRetryDelay = 1000;
		throw error;
	}

	async function json(suffix) {
		return retryDownload(async () => {
			const response = await request(API + suffix, "application/vnd.github+json");
			return JSON.parse((await readBounded(response, TREE_LIMIT)).toString("utf8"));
		});
	}

	async function downloadBlob(commit, file) {
		const url = RAW + "/" + commit + "/" + file.path.split("/").map(encodeURIComponent).join("/");
		let response = await request(url, "application/octet-stream", token ? [401, 403, 404] : []);
		if (!response) {
			response = await request(API + "/git/blobs/" + file.sha, "application/vnd.github.raw+json");
		}
		return response;
	}

	async function latest(installedCommit) {
		const head = await json(MASTER_COMMIT);
		const commit = head?.sha;
		const tree = head?.commit?.tree?.sha;
		if (typeof commit !== "string" || !HASH.test(commit) || typeof tree !== "string" || !HASH.test(tree)) {
			throw new Error("GitHub did not return a valid Royal Sword commit.");
		}
		if (commit === installedCommit) return null;
		const snapshot = await json("/git/trees/" + tree + "?recursive=1");
		let rows = snapshot?.tree;
		if (!Array.isArray(rows)) throw new Error("GitHub did not return a Royal Sword file list.");
		if (snapshot.truncated) {
			rows = [];
			const walk = async (sha, prefix) => {
				if (prefix.length > 2048 || typeof sha !== "string" || !HASH.test(sha)) throw new Error("Invalid Royal Sword tree.");
				const branch = await json("/git/trees/" + sha);
				if (!Array.isArray(branch?.tree) || branch.truncated) throw new Error("GitHub returned an incomplete Royal Sword tree.");
				for (const row of branch.tree) {
					const name = prefix + row.path;
					if (name !== VERSION_FILE && name !== "romfs" && name !== "exefs" && !PAYLOAD.test(name) &&
						name + "/" !== CHUNK_DIRECTORY && !name.startsWith(CHUNK_DIRECTORY)) continue;
					rows.push({...row, path: name});
					if (row.type === "tree") await walk(row.sha, name + "/");
				}
			};
			await walk(tree, "");
		}
		const versionRow = rows.find(row => row.path === VERSION_FILE);
		if (!versionRow) throw new Error("A downloadable Royal Sword version has not been published.");
		const payload = rows.filter(row => typeof row.path === "string" && PAYLOAD.test(row.path) && row.type !== "tree");
		if (!payload.every(regularBlob) || !regularBlob(versionRow) || versionRow.size < 1 || versionRow.size > VERSION_LIMIT) {
			throw new Error("Royal Sword contains unsupported files or version information.");
		}
		const content = await retryDownload(async () => {
			const data = await readBounded(await downloadBlob(commit, versionRow), versionRow.size);
			if (data.length !== versionRow.size) throw interrupted();
			return data;
		});
		if (gitBlobHash(content.length).update(content).digest("hex") !== versionRow.sha) {
			throw new Error("The Royal Sword version file could not be verified.");
		}
		let metadata;
		try {
			metadata = JSON.parse(content.toString("utf8"));
		} catch {
			throw new Error("The Royal Sword version file is invalid.");
		}
		const version = metadata?.version;
		if (typeof version !== "string" || !VERSION.test(version)) throw new Error("The Royal Sword version file is invalid.");
		const files = payload.map(row => ({path: row.path, sha: row.sha, size: row.size}));
		files.push(...resolveChunks(metadata.chunkedFiles, rows));
		validateFiles(files);
		if (!["romfs/", "exefs/"].every(folder => files.some(file => file.path.startsWith(folder)))) {
			throw new Error("The published Royal Sword version is missing its romfs or exefs files.");
		}
		return {version, commit, files};
	}

	return {latest, download: downloadBlob};
}

module.exports = {createSource, validPayloadPath, validFile, validateFiles, gitBlobHash, VERSION_FILE, VERSION, HASH,
	responseStream, interrupted, retryDownload};
