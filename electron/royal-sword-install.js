const fs = require("node:fs/promises");
const fsSync = require("node:fs");
const path = require("node:path");
const performance = require("node:perf_hooks").performance;
const sourceFiles = require("./royal-sword-source");
const VERSION_FILE = sourceFiles.VERSION_FILE;

const TITLE_ID = "0100ABF008968000";
const WORK_DIRECTORY = ".km-royal-sword-work";
const DOWNLOAD_DIRECTORY = ".km-royal-sword-download";
const WORK_FORMAT = "km-royal-sword-work-v1";
const RECEIPT_LIMIT = 32 * 1024 * 1024;
const EMULATORS = {
	eden: ["eden", "load"],
	ryujinx: ["Ryujinx", "mods", "contents"]
};

function destinationPath(destination) {
	const selected = typeof destination?.folder === "string" ? destination.folder.trim().replace(/^"(.*)"$/, "$1") : "";
	if (selected.length > 2048 || !path.isAbsolute(selected) || selected.includes("\0") ||
		(process.platform === "win32" && (!/^(?:[a-z]:[\\/]|\\\\[^.?\\/][^\\/]*[\\/])/i.test(selected) ||
			selected.slice(2).includes(":") || path.resolve(selected).slice(path.parse(selected).root.length)
			.split(path.sep).some(part => /[. ]$/.test(part))))) {
		throw new Error("Choose a folder with a complete path.");
	}
	const folder = path.resolve(selected);
	if (folder === path.parse(folder).root) throw new Error("Choose a folder inside the drive.");
	if (Object.hasOwn(EMULATORS, destination.kind) && path.basename(folder).toUpperCase() === TITLE_ID) {
		return path.join(folder, "Royal Sword");
	}
	return folder;
}

async function safeInfo(file) {
	let info;
	try {
		info = await fs.lstat(file);
	} catch (error) {
		if (error.code === "ENOENT") return null;
		throw error;
	}
	if (info.isSymbolicLink()) throw new Error("Royal Sword cannot use a folder or file linked to another location.");
	return info;
}

async function directory(folder, create = false, base = path.parse(folder).root) {
	let current = base;
	const parts = path.relative(base, folder).split(path.sep).filter(Boolean);
	for (const part of parts) {
		current = path.join(current, part);
		let info = await safeInfo(current);
		if (!info && create) {
			await fs.mkdir(current).catch(error => {
				if (error.code !== "EEXIST") throw error;
			});
			info = await safeInfo(current);
		}
		if (!info) return false;
		if (!info.isDirectory()) throw new Error("A file is blocking a Royal Sword folder.");
	}
	return true;
}

async function findEmulator(appData, kind) {
	if (!Object.hasOwn(EMULATORS, kind)) return null;
	const parts = EMULATORS[kind];
	if (!await directory(path.join(appData, parts[0]))) return null;
	return path.join(appData, ...parts, TITLE_ID, "Royal Sword");
}

async function fileInfo(root, name) {
	const file = path.join(root, name);
	if (!await directory(path.dirname(file), false, root)) return null;
	const info = await safeInfo(file);
	if (info && !info.isFile()) throw new Error("A folder is blocking a Royal Sword file (" + name + ").");
	return info;
}

async function matches(root, expected, info) {
	if (!info || info.size !== expected.size) return false;
	const hash = sourceFiles.gitBlobHash(info.size);
	let bytes = 0;
	for await (const chunk of fsSync.createReadStream(path.join(root, expected.path))) {
		bytes += chunk.length;
		if (bytes > expected.size) return false;
		hash.update(chunk);
	}
	return bytes === expected.size && hash.digest("hex") === expected.sha;
}

async function loadJson(root, name) {
	const info = await fileInfo(root, name);
	if (!info) return null;
	if (info.size > RECEIPT_LIMIT) throw new Error("Royal Sword installation information is too large.");
	return JSON.parse(await fs.readFile(path.join(root, name), "utf8"));
}

async function installedReceipt(root) {
	let receipt;
	try {
		receipt = await loadJson(root, VERSION_FILE);
	} catch (error) {
		if (error instanceof SyntaxError) return null;
		throw error;
	}
	if (receipt?.format !== 1 || typeof receipt.version !== "string" || !sourceFiles.VERSION.test(receipt.version) ||
		typeof receipt.commit !== "string" || !sourceFiles.HASH.test(receipt.commit)) return null;
	try {
		sourceFiles.validateFiles(receipt.files);
	} catch {
		return null;
	}
	return receipt;
}

async function readInstalledVersion(root) {
	if (!await directory(root) || await safeInfo(workPath(root))) return null;
	return installedReceipt(root);
}

function compareRelease(receipt, catalog) {
	const previous = new Map((receipt?.files || []).map(file => [file.path.toLowerCase(), file]));
	let versionChanged = !!receipt && receipt.version !== catalog.version;
	for (const file of catalog.files) {
		const key = file.path.toLowerCase();
		const prior = previous.get(key);
		previous.delete(key);
		if (receipt && prior?.sha !== file.sha) versionChanged = true;
	}
	return {versionChanged: versionChanged || previous.size > 0, previous};
}

async function planInstall(root, catalog, progress = () => {}, resume) {
	await directory(root);
	const receipt = await installedReceipt(root);
	const release = compareRelease(receipt, catalog);
	const previous = release.previous;
	const changes = [];
	let existing = 0;
	let obsolete = 0;
	let kept = 0;

	// Paths left in the receipt also need checking before they can be removed.
	const total = catalog.files.length + previous.size;
	let completed = 0;
	let lastUpdate = -Infinity;
	function checking(file) {
		const now = performance.now();
		if (now - lastUpdate < 150) return;
		progress({phase: "scan", completed, total, path: file.path});
		lastUpdate = now;
	}
	for (const file of catalog.files) {
		checking(file);
		const info = await fileInfo(root, file.path);
		if (info) existing++;
		if (!await matches(root, file, info)) {
			const staged = resume && await resume(file, changes.length);
			changes.push({path: file.path, snapshot: info, file, staged});
		}
		completed++;
	}
	for (const file of previous.values()) {
		checking(file);
		const info = await fileInfo(root, file.path);
		if (info && await matches(root, file, info)) {
			changes.push({path: file.path, snapshot: info, file: null});
			obsolete++;
		} else if (info) {
			kept++;
		}
		completed++;
	}
	progress({phase: "scan", completed, total});
	const files = changes.length - obsolete;
	let status = "current";
	if (release.versionChanged) status = "update";
	else if (files) status = receipt || existing ? "repair" : "available";
	return {status, version: catalog.version, installedVersion: receipt?.version || "", files, obsolete, kept,
		changes, writeReceipt: !receipt || release.versionChanged};
}

function summary(plan) {
	return {status: plan.status, version: plan.version, installedVersion: plan.installedVersion,
		files: plan.files, obsolete: plan.obsolete, kept: plan.kept};
}

async function writeDurable(file, data) {
	const handle = await fs.open(file, "wx", 0o600);
	try {
		await handle.writeFile(data);
		await handle.sync();
	} finally {
		await handle.close();
	}
}

function workPath(root) {
	return path.join(root, WORK_DIRECTORY);
}

function printError(error) {
	if (error.code) return "Could not access a Royal Sword file or folder (" + error.code + ").";
	return error.message || "Royal Sword Manager could not finish.";
}

function validJournal(entries) {
	if (!Array.isArray(entries) || !entries.length) return false;
	const seen = new Set();
	return entries.every(entry => {
		if (!entry || typeof entry.path !== "string" || typeof entry.hadFile !== "boolean") return false;
		if (entry.path === VERSION_FILE) {
			if (typeof entry.file?.sha !== "string" || !sourceFiles.HASH.test(entry.file.sha) || entry.file.path !== VERSION_FILE ||
				!Number.isSafeInteger(entry.file.size) || entry.file.size < 1 || entry.file.size > RECEIPT_LIMIT) return false;
		} else if (!sourceFiles.validPayloadPath(entry.path) ||
			(entry.file && (!sourceFiles.validFile(entry.file) || entry.path !== entry.file.path)) ||
			(!entry.file && !entry.hadFile)) return false;
		const folded = entry.path.toLowerCase();
		if (seen.has(folded)) return false;
		seen.add(folded);
		return true;
	});
}

async function removeWork(work) {
	// Keep the journal and completion marker until both sets of files are gone.
	for (const name of ["old", "new"]) {
		const folder = path.join(work, name);
		if (!await directory(folder, false, work)) continue;
		for (const entry of await fs.readdir(folder)) {
			if (!/^\d+$/.test(entry) || !await fileInfo(folder, entry)) throw new Error("Unexpected data in the Royal Sword work folder.");
			await fs.unlink(path.join(folder, entry));
		}
		await fs.rmdir(folder);
	}
	for (const name of ["journal.tmp", "journal.json", "committed", "downloads.json", "owner.json"]) await fs.rm(path.join(work, name), {force: true});
	await fs.rmdir(work);
}

async function rollback(root) {
	if (!await directory(root)) throw new Error("The Royal Sword folder could not be found during recovery.");
	const work = workPath(root);
	if (!await fileInfo(work, "committed")) {
		const entries = await loadJson(work, "journal.json");
		if (entries && !validJournal(entries)) throw new Error("Royal Sword recovery information is invalid.");
		for (let i = (entries || []).length - 1; i >= 0; i--) {
			const entry = entries[i];
			const target = path.join(root, entry.path);
			const backup = "old/" + i;
			const restore = await fileInfo(work, backup);
			if (restore || (!entry.hadFile && !await fileInfo(work, "new/" + i))) {
				const info = await fileInfo(root, entry.path);
				if (info) {
					if (!entry.file || !await matches(root, entry.file, info)) {
						throw new Error("A Royal Sword file changed during recovery. Move the changed file out of the mod folder and retry.");
					}
					await fs.unlink(target);
				}
				if (restore) await fs.rename(path.join(work, backup), target);
			}
		}
	}
	await removeWork(work);
}

function processExists(pid) {
	if (!Number.isSafeInteger(pid) || pid < 1) return false;
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return error.code !== "ESRCH";
	}
}

async function recoverPrevious(root) {
	const work = workPath(root);
	const info = await safeInfo(work);
	if (!info) return;
	if (!info.isDirectory()) throw new Error("A file is blocking the Royal Sword work folder.");
	const owner = await loadJson(work, "owner.json");
	if (processExists(owner?.pid) || (!owner && Date.now() - info.mtimeMs < 30000)) {
		throw new Error("Another Royal Sword operation is using this folder. Try again after it finishes.");
	}
	if (!owner && !(await fs.readdir(work)).length) {
		await fs.rmdir(work);
		return;
	}
	if (owner?.format !== WORK_FORMAT) throw new Error("The Royal Sword work folder has invalid recovery information.");
	await rollback(root);
}

function rejectPointer(data) {
	if (data.toString("utf8").startsWith("version https://git-lfs.github.com/spec/v1\n")) {
		throw new Error("The Royal Sword branch contains a Git LFS pointer where a mod file was expected.");
	}
}

// A paused download contains only staging files. Never trust a cached filename
// or move anything into the live mod until the normal transaction commits it.
async function planDownload(root, catalog, work, progress) {
	const cache = path.join(root, DOWNLOAD_DIRECTORY);
	if (!await directory(cache, false, root)) return planInstall(root, catalog, progress);
	const owner = await loadJson(cache, "owner.json");
	const saved = await loadJson(cache, "downloads.json");
	if (owner?.format !== WORK_FORMAT || saved?.format !== WORK_FORMAT || !Array.isArray(saved.hashes) ||
		!saved.hashes.every(sha => sha === null || (typeof sha === "string" && sourceFiles.HASH.test(sha))) ||
		(await fs.readdir(cache)).some(name => !["owner.json", "downloads.json", "new"].includes(name))) {
		throw new Error("An unexpected folder is blocking Royal Sword download recovery.");
	}
	const indexes = new Map();
	saved.hashes.forEach((sha, index) => {
		if (!sha) return;
		if (!indexes.has(sha)) indexes.set(sha, []);
		indexes.get(sha).push(index);
	});
	const plan = await planInstall(root, catalog, progress, async (file, index) => {
		const previous = indexes.get(file.sha)?.pop();
		if (previous === undefined) return false;
		const name = "new/" + previous;
		const info = await fileInfo(cache, name);
		if (info?.nlink !== 1 || !await matches(cache, {...file, path: name}, info)) return false;
		const from = path.join(cache, name);
		if (file.size <= 1024) rejectPointer(await fs.readFile(from));
		if (!sameSnapshot(info, await fileInfo(cache, name))) return false;
		await fs.rename(from, path.join(work, "new", String(index)));
		return true;
	});
	await removeWork(cache);
	return plan;
}

async function stageFile(source, catalog, file, destination, progress) {
	const handle = await fs.open(destination, "wx+", 0o600);
	let offset = 0;
	let whole = file.parts ? sourceFiles.gitBlobHash(file.size) : null;
	try {
		for (const part of file.parts || [file]) {
			// A retry overwrites only this part. Previous parts have already passed verification.
			await sourceFiles.retryDownload(async () => {
				progress.start(offset);
				const response = await source.download(catalog.commit, part);
				const hash = sourceFiles.gitBlobHash(part.size);
				const combined = whole?.copy();
				let bytes = 0;
				for await (const chunk of sourceFiles.responseStream(response)) {
					if (bytes + chunk.length > part.size) throw new Error("GitHub sent an unexpected file size for " + file.path + ".");
					hash.update(chunk);
					combined?.update(chunk);
					progress.receive(chunk.length);
					for (let pos = 0; pos < chunk.length;) {
						const bytesWritten = (await handle.write(chunk, pos, chunk.length - pos, offset + bytes + pos)).bytesWritten;
						if (!bytesWritten) throw new Error("Could not write " + file.path + ".");
						pos += bytesWritten;
					}
					bytes += chunk.length;
				}
				if (bytes !== part.size) throw sourceFiles.interrupted();
				if (hash.digest("hex") !== part.sha) {
					throw new Error("Could not verify " + (file.parts ? "a file chunk for " : "") + file.path + ".");
				}
				whole = combined;
				offset += bytes;
			}, () => progress.retry(offset));
		}
		if (offset !== file.size || (whole && whole.digest("hex") !== file.sha)) {
			throw new Error("Could not verify " + file.path + ".");
		}
		if (file.size <= 1024) rejectPointer(await handle.readFile());
		await handle.sync();
	} finally {
		await handle.close();
	}
}

async function stageFiles(source, catalog, work, changes, progress) {
	const tasks = changes.map((entry, index) => ({entry, index})).filter(task => task.entry.file && !task.entry.staged);
	if (!tasks.length) return;
	// Start the large sound bank early so its last parts do not run alone at the end.
	tasks.sort((a, b) => b.entry.file.size - a.entry.file.size);
	const totalBytes = tasks.reduce((sum, task) => sum + task.entry.file.size, 0);
	const active = new Map();
	const samples = [];
	let next = 0;
	let end = tasks.length;
	let slowDown = false;
	let completed = 0;
	let verifiedBytes = 0;
	let transferred = 0;
	let failure;

	function report() {
		if (failure) return;
		const now = performance.now();
		samples.push({time: now, bytes: transferred});
		while (samples.length > 1 && samples[1].time <= now - 3000) samples.shift();
		const elapsed = now - samples[0].time;
		let bytes = verifiedBytes;
		for (const partial of active.values()) bytes += partial;
		try {
			progress({
				phase: "download", completed, total: tasks.length, bytes, totalBytes,
				bytesPerSecond: elapsed > 0 ? (transferred - samples[0].bytes) * 1000 / elapsed : 0,
				activeFiles: [...active.keys()]
			});
		} catch (error) {
			// Let in-flight writes settle before cleaning up if the renderer disconnects.
			failure = error;
		}
	}

	async function stage(task) {
		const destination = path.join(work, "new", String(task.index));
		const file = task.entry.file;
		active.set(file.path, 0);
		try {
			await stageFile(source, catalog, file, destination, {
				start: offset => active.set(file.path, offset),
				receive(size) {
					transferred += size;
					active.set(file.path, active.get(file.path) + size);
				},
				retry(offset) {
					if (failure) throw failure;
					slowDown = true;
					if (offset) active.set(file.path, offset);
					else active.delete(file.path);
				}
			});
			task.entry.staged = true;
			verifiedBytes += file.size;
			completed++;
		} catch (error) {
			if (error.downloadRetryDelay || error.rateLimited) {
				await fs.rm(destination, {force: true});
				if (error !== failure) error.message = "Could not download " + file.path.split("/").pop() + ". " + error.message;
			}
			throw error;
		} finally {
			active.delete(file.path);
		}
	}

	async function worker(smallOnly) {
		while (!failure && next < end) {
			if (smallOnly && (slowDown || tasks[end - 1].entry.file.size > 65536)) return;
			const task = smallOnly ? tasks[--end] : tasks[next++];
			try {
				await stage(task);
			} catch (error) {
				failure ||= error;
			}
		}
	}
	// Overlap request latency for small files on bulk downloads. Retire the extra
	// workers on the first retry, without interrupting files already in flight.
	const workers = Array.from({length: Math.min(8, tasks.length)}, () => worker(false));
	if (tasks.length >= 128) {
		for (let i = 0; i < 8; i++) workers.push(worker(true));
	}
	report();
	const timer = setInterval(report, 200);
	try {
		await Promise.all(workers);
	} finally {
		clearInterval(timer);
	}
	report();
	if (failure) throw failure;
}

function sameSnapshot(before, after) {
	if (!before || !after) return before === after;
	return before.dev === after.dev && before.ino === after.ino && before.size === after.size &&
		before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs;
}

async function applyInstall(source, root, progress) {
	await directory(root);
	await recoverPrevious(root);
	const catalog = await source.latest();
	await directory(root, true);
	const work = workPath(root);
	await fs.mkdir(work, {mode: 0o700});
	let journalReady = false;
	let paused = false;
	let result;
	try {
		await writeDurable(path.join(work, "owner.json"), JSON.stringify({format: WORK_FORMAT, pid: process.pid}));
		await fs.mkdir(path.join(work, "new"));
		const plan = await planDownload(root, catalog, work, progress);
		if (!plan.changes.length && !plan.writeReceipt) {
			await removeWork(work);
			return summary(plan);
		}
		const changes = plan.changes;
		const receiptInfo = await fileInfo(root, VERSION_FILE);
		try {
			await stageFiles(source, catalog, work, changes, progress);
		} catch (error) {
			if ((error.downloadRetryDelay || error.rateLimited) && changes.some(entry => entry.staged)) {
				const hashes = changes.map(entry => entry.staged ? entry.file.sha : null);
				await writeDurable(path.join(work, "downloads.json"), JSON.stringify({format: WORK_FORMAT, hashes}));
				await fs.rename(work, path.join(root, DOWNLOAD_DIRECTORY));
				paused = true;
				error.message += " Select Download again to resume. Completed files were saved.";
			}
			throw error;
		}
		await fs.mkdir(path.join(work, "old"));
		const data = Buffer.from(JSON.stringify({format: 1, ...catalog}) + "\n");
		const file = {path: VERSION_FILE, size: data.length, sha: sourceFiles.gitBlobHash(data.length).update(data).digest("hex")};
		await writeDurable(path.join(work, "new", String(changes.length)), data);
		changes.push({path: VERSION_FILE, snapshot: receiptInfo, file});
		const journal = changes.map(entry => ({path: entry.path, hadFile: !!entry.snapshot, file: entry.file}));
		await writeDurable(path.join(work, "journal.tmp"), JSON.stringify(journal));
		await fs.rename(path.join(work, "journal.tmp"), path.join(work, "journal.json"));
		journalReady = true;
		const total = plan.files + plan.obsolete;
		progress({phase: "apply", completed: 0, total});
		if (!await directory(root)) throw new Error("The Royal Sword folder moved during download.");
		for (const entry of changes) {
			if (!sameSnapshot(entry.snapshot, await fileInfo(root, entry.path))) throw new Error("A Royal Sword file changed during download. Try again.");
		}
		let lastUpdate = 0;
		for (let index = 0; index < changes.length; index++) {
			const entry = changes[index];
			const now = performance.now();
			if (index < total && (!index || now - lastUpdate >= 200)) {
				progress({phase: "apply", completed: index, total, path: entry.path});
				lastUpdate = now;
			}
			const target = path.join(root, entry.path);
			if (!sameSnapshot(entry.snapshot, await fileInfo(root, entry.path))) throw new Error("A Royal Sword file changed during download. Try again.");
			if (entry.snapshot) await fs.rename(target, path.join(work, "old", String(index)));
			if (entry.file) {
				await directory(path.dirname(target), true, root);
				await fs.rename(path.join(work, "new", String(index)), target);
			}
		}
		if (total) progress({phase: "apply", completed: total, total});
		await writeDurable(path.join(work, "committed"), "");
		result = {...summary(plan), status: "done"};
	} catch (error) {
		if (paused) throw error;
		try {
			if (journalReady) await rollback(root);
			else await removeWork(work);
		} catch {
			throw new Error(printError(error) + " Royal Sword could not restore its previous files. Close the emulator and restart KM Companion, then try Download again.");
		}
		throw error;
	}
	await removeWork(work);
	return result;
}

async function checkInstall(root, catalog, progress) {
	await directory(root);
	if (await safeInfo(workPath(root))) return {status: "pending", version: catalog.version};
	return summary(await planInstall(root, catalog, progress));
}

module.exports = {destinationPath, findEmulator, readInstalledVersion, compareRelease, checkInstall, applyInstall, printError};
