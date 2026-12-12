(function () {
	"use strict";
	var storageKey = "km-royal-sword-folder-";
	var destinations = [
		{kind: "eden", label: "Eden", find: "Find Eden Mod Folder"},
		{kind: "ryujinx", label: "Ryujinx", find: "Find Ryujinx Mod Folder"},
		{kind: "local", label: "Local download"}
	];

	function megabytes(bytes) {
		return bytes > 0 && bytes < 10000 ? "<0.01" : (bytes / 1000000).toFixed(2);
	}

	function create(bridge, storage, onUpdate) {
		var panel = document.createElement("section");
		panel.className = "km-royal-sword-manager";
		panel.innerHTML =
			'<header class="km-page-heading"><div><h1>Royal Sword Manager</h1>' +
			'<p class="km-muted">Install, update, or repair Royal Sword in a folder you choose.</p></div></header>' +
			'<div class="km-royal-sword-folders"></div>' +
			'<details class="km-royal-sword-access" hidden><summary>Private repository access</summary>' +
			'<label>GitHub access token <input type="password" maxlength="255" autocomplete="off" spellcheck="false"></label>' +
			'<p class="km-muted">Use a token with read access to Royal Sword. The token is kept for this session only.</p></details>' +
			'<p class="km-muted">Close your emulator before downloading to its mod folder.</p>' +
			'<div class="km-heading-actions"><button type="button" class="km-royal-sword-download">Download</button>' +
			'<button type="button" class="km-royal-sword-check">Check for Updates</button>' +
			'<div class="km-royal-sword-update" aria-live="polite" aria-atomic="true" hidden>' +
			'<strong><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">' +
			'<path fill="currentColor" d="M6 1h4v6h3l-5 5-5-5h3zM2 13h12v2H2z"/></svg>Update available</strong> ' +
			'<span class="km-royal-sword-version"></span> <span class="km-royal-sword-targets"></span></div></div>' +
			'<p class="km-royal-sword-status" role="status" aria-atomic="true"></p>' +
			'<div class="km-royal-sword-progress km-update-progress-panel" hidden>' +
			'<div class="km-royal-sword-progress-row">' +
			'<strong class="km-royal-sword-phase" role="status"></strong>' +
			'<span class="km-royal-sword-metrics"><span class="km-royal-sword-speed"></span>' +
			'<strong class="km-royal-sword-percent"></strong></span></div>' +
			'<div class="km-update-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100">' +
			'<span class="km-update-progress-fill"></span></div>' +
			'<div class="km-royal-sword-progress-row km-muted">' +
			'<span class="km-royal-sword-filename"></span>' +
			'<span class="km-royal-sword-metrics"><span class="km-royal-sword-size"></span>' +
			'<span class="km-royal-sword-count"></span></span></div></div>' +
			'<dialog class="km-dialog km-royal-sword-destination" aria-labelledby="km-royal-sword-destination-title">' +
			'<div class="km-dialog-heading"><h2 id="km-royal-sword-destination-title">Download to which folder?</h2></div>' +
			'<div class="km-royal-sword-choices"></div><button type="button" class="km-royal-sword-cancel">Cancel</button></dialog>';

		var folders = panel.querySelector(".km-royal-sword-folders");
		var download = panel.querySelector(".km-royal-sword-download");
		var check = panel.querySelector(".km-royal-sword-check");
		var update = panel.querySelector(".km-royal-sword-update");
		var updateVersion = update.querySelector(".km-royal-sword-version");
		var updateTargets = update.querySelector(".km-royal-sword-targets");
		var status = panel.querySelector(".km-royal-sword-status");
		var transfer = panel.querySelector(".km-royal-sword-progress");
		var phase = transfer.querySelector(".km-royal-sword-phase");
		var track = transfer.querySelector(".km-update-progress-track");
		var fill = transfer.querySelector(".km-update-progress-fill");
		var percent = transfer.querySelector(".km-royal-sword-percent");
		var speed = transfer.querySelector(".km-royal-sword-speed");
		var size = transfer.querySelector(".km-royal-sword-size");
		var count = transfer.querySelector(".km-royal-sword-count");
		var filename = transfer.querySelector(".km-royal-sword-filename");
		var access = panel.querySelector(".km-royal-sword-access");
		var token = access.querySelector("input[type=password]");
		var picker = panel.querySelector("dialog");
		var choices = picker.querySelector(".km-royal-sword-choices");
		var busy = false;
		var fields = destinations.map(addFolder);
		var launchFolders = configured().map(destinationFor);

		function showProgress(progress) {
			var downloading = progress.phase === "download";
			var scanning = progress.phase === "scan";
			var destination = destinations.find(function (item) { return item.kind === progress.kind; });
			var label = "Checking Royal Sword on GitHub";
			if (scanning) label = "Checking files" + (destination ? " · " + destination.label : "");
			if (downloading) label = "Downloading Royal Sword";
			if (progress.phase === "apply") label = progress.total ? "Applying changes" : "Saving installation details";
			var changed = transfer.hidden || phase.textContent !== label;
			if (changed) {
				phase.textContent = label;
				track.setAttribute("aria-label", label);
			}
			track.setAttribute("data-indeterminate", !progress.total);
			if (progress.total) {
				var fraction = downloading && progress.totalBytes ?
					progress.bytes / progress.totalBytes : progress.completed / progress.total;
				// A file still being verified must not show a completed download.
				var value = progress.completed === progress.total ? 100 : Math.min(99.9, Math.floor(fraction * 1000) / 10);
				var files = progress.completed.toLocaleString("en-US") + " of " + progress.total.toLocaleString("en-US") +
					(progress.total === 1 ? " file" : " files");
				percent.textContent = value + "%";
				track.setAttribute("aria-valuenow", value);
				track.setAttribute("aria-valuetext", value + "%, " + files);
				fill.style.width = value + "%";
				count.textContent = files;
			} else {
				track.removeAttribute("aria-valuenow");
				track.removeAttribute("aria-valuetext");
				fill.style.width = percent.textContent = count.textContent = "";
			}
			var paths = downloading ? progress.activeFiles : [];
			var path = downloading ? paths[paths.length - 1] : progress.path;
			speed.textContent = downloading ? megabytes(progress.bytesPerSecond) + " MB/s" : "";
			size.textContent = downloading ? megabytes(progress.bytes) + " / " + megabytes(progress.totalBytes) + " MB" : "";
			filename.textContent = path ? path.split("/").pop() : "";
			filename.title = downloading ? paths.join("\n") : path || "";
			if (downloading && !path && progress.completed < progress.total) filename.textContent = "Waiting to retry";
			status.textContent = "";
			transfer.hidden = false;
			if (changed && transfer.scrollIntoView) transfer.scrollIntoView({block: "nearest"});
		}

		function addFolder(destination) {
			var row = document.createElement("div");
			row.className = "km-royal-sword-folder";
			var inputId = "km-royal-sword-" + destination.kind;
			var label = document.createElement("label");
			label.htmlFor = inputId;
			label.textContent = destination.label;
			var controls = document.createElement("div");
			controls.className = "km-royal-sword-folder-controls";
			var input = document.createElement("input");
			input.type = "text";
			input.id = inputId;
			input.spellcheck = false;
			input.maxLength = 2048;
			input.placeholder = destination.find ? "Royal Sword mod folder" : "Choose any folder";
			input.value = storage.getItem(storageKey + destination.kind) || "";
			controls.appendChild(input);
			var browse = document.createElement("button");
			browse.type = "button";
			browse.textContent = "Browse";
			browse.setAttribute("aria-label", "Browse " + destination.label + " folder");
			controls.appendChild(browse);
			var result = document.createElement("p");
			result.className = "km-royal-sword-result km-muted";
			result.setAttribute("aria-live", "polite");
			var find;
			if (destination.find) {
				find = document.createElement("button");
				find.type = "button";
				find.textContent = destination.find;
				controls.appendChild(find);
				find.addEventListener("click", function () {
					chooseFolder(function () { return bridge.find(destination.kind); },
						destination.label + " folder was not found. Paste its mod folder path or select Browse.");
				});
			}
			browse.addEventListener("click", function () { chooseFolder(function () { return bridge.browse(input.value.trim()); }); });
			var field = {destination: destination, input: input, result: result, buttons: find ? [browse, find] : [browse]};
			input.addEventListener("input", function () {
				setResult(field);
				status.textContent = "";
				updateButtons();
			});
			input.addEventListener("change", function () { storage.setItem(storageKey + destination.kind, input.value.trim()); });
			row.appendChild(label);
			row.appendChild(controls);
			row.appendChild(result);
			folders.appendChild(row);

			function chooseFolder(request, notFound) {
				run(function () {
					return request().then(function (response) {
						if (response.error) status.textContent = response.error;
						else if (response.folder) {
							input.value = response.folder;
							storage.setItem(storageKey + destination.kind, response.folder);
							setResult(field);
						} else if (notFound) status.textContent = notFound;
					});
				});
			}
			return field;
		}

		function setResult(field, result) {
			field.checkedFolder = result && result.checkedFolder;
			field.updateVersion = result && result.status === "update" ? result.version : "";
			field.result.textContent = result && !field.updateVersion ? describe(result) : "";
		}

		function configured() {
			return fields.filter(function (field) { return field.input.value.trim(); });
		}

		function updateButtons() {
			check.disabled = download.disabled = busy || !configured().length;
			var pending = fields.filter(function (field) { return field.updateVersion; });
			if (onUpdate) onUpdate(pending.length ? pending[0].updateVersion : "");
			var showUpdate = !busy && pending.length > 0;
			update.hidden = !showUpdate;
			updateVersion.textContent = updateVersion.title = showUpdate ? pending[0].updateVersion : "";
			updateTargets.textContent = showUpdate ? "for " +
				pending.map(function (field) { return field.destination.label; }).join(", ") : "";
			token.disabled = busy;
			fields.forEach(function (field) {
				field.input.disabled = busy;
				field.buttons.forEach(function (button) { button.disabled = busy; });
			});
		}

		function run(action) {
			if (busy) return;
			busy = true;
			status.textContent = "";
			updateButtons();
			window.Promise.resolve().then(action).catch(function () {
				status.textContent = "Royal Sword Manager could not finish. Try again.";
			}).then(function () {
				busy = false;
				transfer.hidden = true;
				updateButtons();
				if (!update.hidden && update.scrollIntoView) update.scrollIntoView({block: "nearest"});
			});
		}

		function destinationFor(field) {
			return {kind: field.destination.kind, folder: field.input.value.trim()};
		}

		function requestFor(field) {
			var destination = destinationFor(field);
			storage.setItem(storageKey + destination.kind, destination.folder);
			return destination;
		}

		function checkAtLaunch() {
			if (!launchFolders.length || !bridge.checkVersions) return;
			window.Promise.resolve().then(function () {
				return bridge.checkVersions({destinations: launchFolders});
			}).then(function (response) {
				if (response.error || !launchFolders.length) return;
				// A download may already have finished for this folder or one of its aliases.
				var installed = response.results.filter(function (result) {
					return launchFolders.some(function (item) { return item.kind === result.kind && item.installed; });
				});
				response.results.forEach(function (result) {
					if (installed.some(function (item) { return item.checkedFolder === result.checkedFolder; })) return;
					var saved = launchFolders.find(function (item) { return item.kind === result.kind; });
					var field = fields.find(function (item) { return item.destination.kind === result.kind; });
					if (saved && saved.folder === field.input.value.trim()) setResult(field, result);
				});
				launchFolders = [];
				updateButtons();
			}).catch(function () {
				// The manual check handles connection and access errors.
			});
		}

		function describe(result) {
			if (result.error) return result.error;
			var version = " (" + result.version + ").";
			var kept = result.kept ? " Modified files removed from the repository were left in this folder." : "";
			if (result.status === "done") return "Royal Sword is ready" + version + kept;
			if (result.status === "current") return "Up to date" + version + kept;
			if (result.status === "pending") return "An installation was interrupted. Select Download to recover and try again.";
			if (result.status === "available") return "Royal Sword is available" + version + " Select Download to install it.";
			return "Files need an update or repair" + version + " Select Download to restore them.";
		}

		function showAccessResult(result) {
			status.textContent = result.error || "";
			if (result.accessRequired) {
				access.hidden = false;
				access.open = true;
			} else if (!result.error && !token.value.trim()) {
				access.hidden = true;
				access.open = false;
			}
		}

		check.addEventListener("click", function () {
			run(function () {
				launchFolders = [];
				return bridge.check({destinations: configured().map(requestFor), token: token.value.trim()}).then(function (response) {
					showAccessResult(response);
					if (!response.error) {
						response.results.forEach(function (result) {
							setResult(fields.find(function (field) { return field.destination.kind === result.kind; }), result);
						});
					}
				});
			});
		});

		function startDownload(field) {
			run(function () {
				field.result.textContent = "";
				return bridge.download({destination: requestFor(field), token: token.value.trim()}).then(function (result) {
					showAccessResult(result);
					if (result.error) return;
					launchFolders.forEach(function (saved) {
						if (saved.kind === field.destination.kind && saved.folder === field.input.value.trim()) saved.installed = true;
					});
					var folder = field.checkedFolder;
					fields.forEach(function (item) {
						if (item === field || (folder && item.checkedFolder === folder)) setResult(item, result);
					});
				});
			});
		}

		download.addEventListener("click", function () {
			var available = configured();
			if (available.length === 1) {
				startDownload(available[0]);
				return;
			}
			if (!available.length) return;
			choices.textContent = "";
			available.forEach(function (field) {
				var button = document.createElement("button");
				button.type = "button";
				var folder = document.createElement("span");
				folder.className = "km-muted";
				folder.textContent = field.input.value.trim();
				button.appendChild(document.createTextNode(field.destination.label +
					(field.updateVersion ? " · Update available " + field.updateVersion : "")));
				button.appendChild(folder);
				button.addEventListener("click", function () {
					picker.close();
					startDownload(field);
				});
				choices.appendChild(button);
			});
			picker.showModal();
		});

		picker.querySelector(".km-royal-sword-cancel").addEventListener("click", function () { picker.close(); });
		bridge.subscribe(function (progress) {
			if (busy) showProgress(progress);
		});
		updateButtons();
		checkAtLaunch();
		return panel;
	}

	window.KMRoyalSwordManager = {create: create};
})();
