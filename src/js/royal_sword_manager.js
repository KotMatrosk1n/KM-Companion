(function () {
	"use strict";
	var storageKey = "km-royal-sword-folder-";
	var destinations = [
		{kind: "eden", label: "Eden", find: "Find Eden Mod Folder"},
		{kind: "ryujinx", label: "Ryujinx", find: "Find Ryujinx Mod Folder"},
		{kind: "local", label: "Local download"}
	];

	function create(bridge, storage) {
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
			'<button type="button" class="km-royal-sword-check">Check for Updates</button></div>' +
			'<p class="km-royal-sword-status" role="status" aria-atomic="true"></p>' +
			'<dialog class="km-dialog km-royal-sword-destination" aria-labelledby="km-royal-sword-destination-title">' +
			'<div class="km-dialog-heading"><h2 id="km-royal-sword-destination-title">Download to which folder?</h2></div>' +
			'<div class="km-royal-sword-choices"></div><button type="button" class="km-royal-sword-cancel">Cancel</button></dialog>';

		var folders = panel.querySelector(".km-royal-sword-folders");
		var download = panel.querySelector(".km-royal-sword-download");
		var check = panel.querySelector(".km-royal-sword-check");
		var status = panel.querySelector(".km-royal-sword-status");
		var access = panel.querySelector(".km-royal-sword-access");
		var token = access.querySelector("input[type=password]");
		var picker = panel.querySelector("dialog");
		var choices = picker.querySelector(".km-royal-sword-choices");
		var busy = false;
		var fields = destinations.map(addFolder);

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
			input.addEventListener("input", function () {
				result.textContent = "";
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
							result.textContent = "";
						} else if (notFound) status.textContent = notFound;
					});
				});
			}
			return {destination: destination, input: input, result: result, buttons: find ? [browse, find] : [browse]};
		}

		function configured() {
			return fields.filter(function (field) { return field.input.value.trim(); });
		}

		function updateButtons() {
			check.disabled = download.disabled = busy || !configured().length;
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
				updateButtons();
			});
		}

		function requestFor(field) {
			var folder = field.input.value.trim();
			storage.setItem(storageKey + field.destination.kind, folder);
			return {kind: field.destination.kind, folder: folder};
		}

		function describe(result) {
			if (result.error) return result.error;
			var version = " (" + result.version + ").";
			var kept = result.kept ? " Modified files removed from the repository were left in this folder." : "";
			if (result.status === "done") return "Royal Sword is ready" + version + kept;
			if (result.status === "current") return "Up to date" + version + kept;
			if (result.status === "pending") return "An installation was interrupted. Select Download to recover and try again.";
			if (result.status === "available") return "Royal Sword is available" + version + " Select Download to install it.";
			if (result.status === "update") return "Update available" + version + " Select Download to update.";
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
				fields.forEach(function (field) { field.result.textContent = ""; });
				return bridge.check({destinations: configured().map(requestFor), token: token.value.trim()}).then(function (response) {
					showAccessResult(response);
					if (!response.error) {
						response.results.forEach(function (result) {
							fields.find(function (field) { return field.destination.kind === result.kind; }).result.textContent = describe(result);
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
					field.result.textContent = result.error ? "" : describe(result);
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
				button.appendChild(document.createTextNode(field.destination.label));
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
			if (!busy) return;
			if (progress.phase === "source") status.textContent = "Checking GitHub for Royal Sword…";
			else if (progress.phase === "scan") status.textContent = "Checking the files in your folder…";
			else if (progress.phase === "apply") status.textContent = "Applying verified Royal Sword files…";
			else if (progress.phase === "download" && progress.total) {
				status.textContent = "Downloaded " + progress.completed + " of " + progress.total + " files…";
			}
		});
		updateButtons();
		return panel;
	}

	window.KMRoyalSwordManager = {create: create};
})();
