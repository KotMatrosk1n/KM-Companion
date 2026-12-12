const createSource = require("./royal-sword-source").createSource;
const install = require("./royal-sword-install");

const KINDS = ["eden", "ryujinx", "local"];
const CHANNEL = "km-royal-sword-";

function registerRoyalSwordManager(options) {
	let busy = false;

	function register(method, action) {
		options.ipcMain.handle(CHANNEL + method, async (event, request) => {
			if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame || !options.isAppUrl(event.senderFrame.url)) {
				throw new Error("Royal Sword Manager request rejected.");
			}
			try {
				return await action(event.sender, request);
			} catch (error) {
				return {error: install.printError(error), accessRequired: error.accessRequired === true};
			}
		});
	}

	async function operation(sender, request, action) {
		if (busy) throw new Error("Royal Sword Manager is already working.");
		busy = true;
		try {
			const progress = state => {
				if (!sender.isDestroyed() && options.isAppUrl(sender.getURL())) sender.send(CHANNEL + "progress", state);
			};
			progress({phase: "source"});
			const source = createSource(options.fetch, request?.token ?? "");
			return await action(source, progress);
		} finally {
			busy = false;
		}
	}

	register("find", async (_sender, kind) => ({folder: await install.findEmulator(options.app.getPath("appData"), kind)}));
	register("browse", async (sender, request) => {
		const parent = options.BrowserWindow.fromWebContents(sender);
		const settings = {title: "Choose a Royal Sword folder", properties: ["openDirectory", "createDirectory"]};
		if (typeof request === "string" && request.length <= 2048) settings.defaultPath = request;
		const result = await options.dialog.showOpenDialog(parent, settings);
		return {folder: result.canceled ? null : result.filePaths[0]};
	});
	function requestedFolders(request) {
		const destinations = request?.destinations;
		if (!Array.isArray(destinations) || !destinations.length || destinations.length > KINDS.length ||
			destinations.some(destination => !KINDS.includes(destination?.kind))) {
			throw new Error("Choose a Royal Sword folder.");
		}
		return destinations;
	}

	async function inspectFolders(destinations, inspect) {
		const results = [];
		const checked = new Map();
		for (const destination of destinations) {
			let result;
			try {
				const root = install.destinationPath(destination);
				const key = process.platform === "win32" ? root.toLowerCase() : root;
				if (!checked.has(key)) {
					const summary = await inspect(root, destination.kind);
					// The same folder can be selected under more than one destination.
					checked.set(key, {...summary, checkedFolder: destination.kind});
				}
				result = checked.get(key);
			} catch (error) {
				result = {error: install.printError(error)};
			}
			results.push({kind: destination.kind, ...result});
		}
		return results;
	}

	// Startup reads receipts only. Keep the interactive checker and downloader free for the user.
	register("check-versions", async (_sender, request) => {
		const folders = await inspectFolders(requestedFolders(request), async root => ({
			receipt: await install.readInstalledVersion(root)
		}));
		const installed = folders.filter(folder => folder.receipt);
		if (!installed.length) return {results: []};
		const commits = new Set(installed.map(folder => folder.receipt.commit));
		const source = createSource(options.fetch, "");
		const catalog = await source.latest(commits.size === 1 ? installed[0].receipt.commit : undefined);
		if (!catalog) return {results: []};
		const results = installed.filter(folder => install.compareRelease(folder.receipt, catalog).versionChanged)
			.map(folder => ({kind: folder.kind, checkedFolder: folder.checkedFolder, status: "update", version: catalog.version}));
		return {results};
	});

	register("check", (sender, request) => operation(sender, request, async (source, progress) => {
		const destinations = requestedFolders(request);
		const catalog = await source.latest();
		const results = await inspectFolders(destinations, (root, kind) =>
			install.checkInstall(root, catalog, state => progress({...state, kind})));
		return {results};
	}));
	register("download", (sender, request) => operation(sender, request, async (source, progress) => {
		const destination = request?.destination;
		if (!KINDS.includes(destination?.kind)) throw new Error("Choose a Royal Sword folder.");
		const root = install.destinationPath(destination);
		return install.applyInstall(source, root, state => progress({...state, kind: destination.kind}));
	}));
}

module.exports = {registerRoyalSwordManager};
