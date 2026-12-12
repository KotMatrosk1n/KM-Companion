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
	register("check", (sender, request) => operation(sender, request, async (source, progress) => {
		const destinations = request?.destinations;
		if (!Array.isArray(destinations) || !destinations.length || destinations.length > KINDS.length ||
			destinations.some(destination => !KINDS.includes(destination?.kind))) {
			throw new Error("Choose a Royal Sword folder.");
		}
		const catalog = await source.latest();
		progress({phase: "scan"});
		const results = [];
		const checked = new Map();
		for (const destination of destinations) {
			let result;
			try {
				const root = install.destinationPath(destination);
				const key = process.platform === "win32" ? root.toLowerCase() : root;
				if (!checked.has(key)) checked.set(key, await install.checkInstall(root, catalog));
				result = checked.get(key);
			} catch (error) {
				result = {error: install.printError(error)};
			}
			results.push({kind: destination.kind, ...result});
		}
		return {results};
	}));
	register("download", (sender, request) => operation(sender, request, async (source, progress) => {
		const destination = request?.destination;
		if (!KINDS.includes(destination?.kind)) throw new Error("Choose a Royal Sword folder.");
		const root = install.destinationPath(destination);
		return install.applyInstall(source, root, progress);
	}));
}

module.exports = {registerRoyalSwordManager};
