/*global window, document, Map, Set */
(function () {
	"use strict";
	var royalGiftArea = {id: "royal-gift", name: "Royal Gift"};
	var royalGiftGroup = {method: "Royal Gift"};
	function el(tag, className, text) {
		var node = document.createElement(tag);
		if (className) node.className = className;
		if (text !== undefined) node.textContent = text;
		return node;
	}
	function button(text, action) {
		var node = el("button", "", text);
		node.type = "button";
		node.addEventListener("click", action);
		return node;
	}
	// Rules belong to the profile. Shared areas spend one allowance together;
	// separate allowances (such as a trade and a water encounter) never substitute for each other.
	function createRules(reference, family, mode) {
		mode = mode || "royalocke";
		family = family || function (name) { return name; };
		var byArea = Object.create(null);
		(mode === "royalocke" ? reference.encounterRules || [] : []).forEach(function (rule) {
			rule.areas.forEach(function (id) { byArea[id] = rule; });
		});
		reference.areas.forEach(function (area) {
			if (!byArea[area.id]) byArea[area.id] = {areas: [area.id], allowances: [{id: "encounter", label: "Encounter", limit: mode === "normal" ? null : 1}]};
		});
		if (reference.royalGifts) byArea[royalGiftArea.id] = {areas: [royalGiftArea.id], allowances: [{id: royalGiftArea.id, label: royalGiftArea.name, limit: 1}]};
		function allowance(record) {
			var rule = byArea[record.area];
			if (!rule) return null;
			var isTrade = record.source === "Trade" || record.method === "Trade";
			var trade = rule.allowances.find(function (item) { return item.id === "trade"; });
			if (isTrade && trade) return trade;
			// Older runs counted the Nursery gift as a regular encounter.
			var special = rule.allowances.find(function (item) {
				return item.pokemon && item.pokemon.some(function (name) { return family(name) === family(record.pokemon); });
			});
			if (special) return special;
			if (record.allowance) {
				var saved = rule.allowances.filter(function (item) { return item.id === record.allowance; })[0];
				if (saved) return saved;
			}
			if (rule.allowances.length === 1 && !rule.allowances[0].methods) return rule.allowances[0];
			if (isTrade) return null;
			return rule.allowances.filter(function (item) {
				if (item.id === "trade" || item.pokemon) return false;
				if (!item.methods) return true;
				if (item.methods.indexOf(record.method || record.source) !== -1 || record.source === "Wild") return true;
				var area = reference.areas.filter(function (entry) { return entry.id === record.area; })[0];
				return area.groups.some(function (group) {
					return item.methods.indexOf(group.method) !== -1 && group.entries.some(function (entry) { return family(entry.pokemon) === family(record.pokemon); });
				});
			})[0] || null;
		}
		function describe(area, state) {
			var rule = byArea[area.id];
			var records = state.catches.filter(function (record) { return rule.areas.indexOf(record.area) !== -1; });
			var manual = mode !== "normal" && rule.areas.some(function (id) { return state.usedAreas.indexOf(id) !== -1; });
			var allowances = rule.allowances.map(function (item) {
				var count = records.filter(function (record) { var match = allowance(record); return match && match.id === item.id; }).length;
				return {id: item.id, label: item.label, limit: item.limit, count: count, remaining: item.limit === null ? Infinity : Math.max(0, item.limit - count)};
			});
			return {areas: rule.areas, allowances: allowances, manual: manual,
				closed: manual || allowances.every(function (item) { return item.remaining === 0; }),
				unmatched: records.filter(function (record) { return !allowance(record); }).length};
		}
		function reason(record, state) {
			if (record.area === royalGiftArea.id && reference.royalGifts) return describe(royalGiftArea, state).closed ? "Royal Gift already claimed." : "";
			if (mode === "normal") return "";
			if (mode === "nuzlocke" && !record.area) return "Choose a location. Nuzlocke allows one encounter per location.";
			if (!record.area) return "";
			var status = describe({id: record.area}, state);
			if (status.manual) return status.areas.length > 1 ? "These paired areas are manually closed." : "This location is manually closed.";
			var match = allowance(record);
			if (!match) return "Choose " + status.allowances.map(function (item) { return item.label.toLowerCase(); }).join(" or ") + " for this location, or use Unassigned for a record for the evolution family.";
			var progress = status.allowances.filter(function (item) { return item.id === match.id; })[0];
			return progress.remaining ? "" : match.label + " limit reached (" + progress.count + "/" + progress.limit + ").";
		}
		return {allowance: allowance, describe: describe, reason: reason};
	}
	function create(options) {
		var profileId, data, state, families, species, rules, pokemonForms, pokemonNames;
		var mode = "royalocke";
		var modes = [{id: "normal", name: "Normal"}, {id: "royalocke", name: "Royalocke"}, {id: "nuzlocke", name: "Nuzlocke"}];
		var storage = window.kmCalculatorStorage;
		var prefix = "km-calculator.encounters.v2.";
		var modeTabs = el("nav", "km-encounter-modes"); modeTabs.setAttribute("role", "tablist"); modeTabs.setAttribute("aria-label", "Encounter rules");
		var modePanel = el("div", "km-encounter-mode-panel"); modePanel.id = "km-encounter-mode-panel"; modePanel.setAttribute("role", "tabpanel");
		var encounterBrowser = el("div", "km-encounter-browser-panel");
		Array.prototype.slice.call(options.panel.children).forEach(function (child) { if (child !== options.heading) encounterBrowser.appendChild(child); });
		modePanel.appendChild(encounterBrowser);
		options.heading.appendChild(modeTabs); options.panel.appendChild(modePanel);
		var modeButtons = modes.map(function (item, index) {
			var tab = button(item.name, function () { changeMode(item.id); });
			tab.id = "km-encounter-mode-" + item.id; tab.setAttribute("role", "tab"); tab.setAttribute("aria-controls", modePanel.id);
			tab.addEventListener("keydown", function (event) {
				var target = event.key === "ArrowRight" ? (index + 1) % modes.length : event.key === "ArrowLeft" ? (index + modes.length - 1) % modes.length : event.key === "Home" ? 0 : event.key === "End" ? modes.length - 1 : -1;
				if (target === -1) return;
				event.preventDefault(); if (changeMode(modes[target].id)) modeButtons[target].focus();
			});
			modeTabs.appendChild(tab); return tab;
		});
		var summary = el("div", "km-catch-summary");
		var count = el("span", "km-muted");
		var logButton = button("Catch log", openLog);
		summary.appendChild(count); summary.appendChild(logButton);
		options.heading.appendChild(summary);
		var giftButton = button("Royal Gift", function () { showRoyalGifts(giftView.hidden); });
		giftButton.className = "km-royal-gift-button";
		giftButton.setAttribute("aria-controls", "km-royal-gift-view");
		giftButton.setAttribute("aria-expanded", "false");
		giftButton.hidden = true;
		summary.insertBefore(giftButton, logButton);
		var giftView = el("section", "km-royal-gift-view");
		giftView.id = "km-royal-gift-view";
		giftView.setAttribute("aria-labelledby", "km-royal-gift-title");
		giftView.hidden = true;
		var giftHeading = el("div", "km-royal-gift-heading");
		var giftTitle = el("h2", "", "Royal Gift");
		giftTitle.id = "km-royal-gift-title";
		giftTitle.tabIndex = -1;
		giftHeading.appendChild(giftTitle);
		giftHeading.appendChild(button("Back to encounters", function () { showRoyalGifts(false); }));
		var giftStatus = el("p", "km-royal-gift-status");
		giftStatus.setAttribute("role", "status");
		var giftGrid = el("div", "km-royal-gift-grid");
		giftView.appendChild(giftHeading); giftView.appendChild(giftStatus); giftView.appendChild(giftGrid);
		modePanel.appendChild(giftView);
		var dialog = el("dialog", "km-catch-dialog");
		dialog.setAttribute("aria-labelledby", "km-catch-title");
		var dialogHeading = el("div", "km-card-heading");
		var title = el("h2", "", "Catch log"); title.id = "km-catch-title";
		dialogHeading.appendChild(title);
		dialogHeading.appendChild(button("Close", function () { dialog.close(); }));
		dialog.appendChild(dialogHeading);
		var logDescription = el("p", "km-muted"); dialog.appendChild(logDescription);
		var form = el("form", "km-catch-form");
		function field(label, control) {
			var group = el("label", "km-filter"); group.appendChild(el("span", "", label)); group.appendChild(control); form.appendChild(group); return control;
		}
		var pokemonInput = field("Pokemon", el("input"));
		pokemonInput.setAttribute("list", "km-catch-species"); pokemonInput.required = true; pokemonInput.placeholder = "Search species or evolution"; pokemonInput.autocomplete = "off";
		var speciesList = el("datalist"); speciesList.id = "km-catch-species"; form.appendChild(speciesList);
		var sourceInput = field("Obtained by", el("select"));
		["Gift", "Fossil restoration", "Trade", "Starter", "Wild", "Static", "Other"].forEach(function (name) { sourceInput.appendChild(el("option", "", name)); });
		var areaInput = field("Location", el("select"));
		var submit = el("button", "", "Record catch"); submit.type = "submit"; form.appendChild(submit);
		var feedback = el("p", "km-catch-feedback"); feedback.setAttribute("role", "status");
		form.appendChild(feedback); dialog.appendChild(form);
		var log = el("div", "km-catch-log"); dialog.appendChild(log);
		var logPage = 0, pageSize = 8;
		var pagination = el("nav", "km-pagination"); pagination.setAttribute("aria-label", "Catch log pages");
		var pageStatus = el("span", "km-pagination-summary"); pageStatus.setAttribute("aria-live", "polite");
		var previous = button("Previous", function () { logPage--; renderLog(); });
		var nextPage = button("Next", function () { logPage++; renderLog(); });
		pagination.appendChild(pageStatus); pagination.appendChild(previous); pagination.appendChild(nextPage);
		dialog.appendChild(pagination);
		dialog.appendChild(button("Clear this mode…", function () {
			if (window.confirm("Clear all " + modeName() + " catches and used locations for this profile? Other modes will be kept. This cannot be undone.")) {
				commit({version: 2, catches: [], usedAreas: []});
			}
		}));
		options.panel.appendChild(dialog);
		var tradeDialog = el("dialog", "km-catch-dialog km-trade-dialog");
		tradeDialog.setAttribute("aria-labelledby", "km-trade-title");
		options.panel.appendChild(tradeDialog);
		pokemonInput.addEventListener("input", function () { pokemonInput.setCustomValidity(""); });
		form.addEventListener("submit", function (event) {
			event.preventDefault();
			var name = species.filter(function (s) { return s.toLowerCase() === pokemonInput.value.trim().toLowerCase(); })[0];
			if (!name) { pokemonInput.setCustomValidity("Choose a Pokemon from this profile's species list."); pokemonInput.reportValidity(); return; }
			if (mode !== "normal" && state.catches.some(function (c) { return c.pokemon === name && c.area === areaInput.value; })) {
				feedback.textContent = "That Pokemon is already recorded at this location."; return;
			}
			var next = copyState();
			var record = {pokemon: name, area: areaInput.value, source: sourceInput.value};
			var blocked = catchBlocked(record);
			if (blocked) { feedback.textContent = blocked; return; }
			var area = data.areas.find(function (candidate) { return candidate.id === record.area; });
			var trades = area ? area.groups.filter(function (group) { return group.firstAvailable && group.method === "Trade"; }) : [];
			if (record.source === "Trade" && trades.length) {
				var offer = trades.find(function (group) { return sameSpecies(group.entries[0].pokemon, name); });
				if (!offer) { feedback.textContent = "Choose the Pokemon this NPC gives you."; return; }
				if (matchingCatches(area, offer, offer.entries[0]).length) { feedback.textContent = "This NPC trade is already recorded."; return; }
				var donors = tradeDonors(offer.entries[0]);
				if (!donors.length) { feedback.textContent = tradeRequirement(offer.entries[0]); return; }
				openTrade(area, offer, offer.entries[0], donors);
				return;
			}
			var allowance = rules.allowance(record); if (allowance) record.allowance = allowance.id;
			next.catches.push(record);
			logPage = Math.floor((next.catches.length - 1) / pageSize);
			if (commit(next)) { pokemonInput.value = ""; feedback.textContent = name + " recorded."; pokemonInput.focus(); }
		});
		function family(name) { return families[name] || name; }
		function canonicalName(name) {
			var aliases = data.encounterAliases || {};
			return Object.prototype.hasOwnProperty.call(aliases, name) ? aliases[name] : name;
		}
		function sameSpecies(first, second) { return canonicalName(first) === canonicalName(second); }
		function familyCatch(name) { return mode === "normal" ? null : state.catches.filter(function (c) { return family(c.pokemon) === family(name); })[0]; }
		function catchBlocked(record) {
			var duplicate = familyCatch(record.pokemon);
			return duplicate ? "Duplicate family: " + duplicate.pokemon + " · " + areaName(duplicate.area) : rules.reason(record, state);
		}
		function matchingCatches(area, group, entry) {
			return state.catches.filter(function (record) {
				return record.area === area.id && sameSpecies(record.pokemon, entry.pokemon) &&
					(record.source === "Trade") === (group.method === "Trade");
			});
		}
		function outgoingTrade(record) {
			return record.catchId && state.catches.find(function (candidate) {
				return candidate.exchange && candidate.exchange.catchId === record.catchId;
			});
		}
		function canOffer(record, entry) {
			if (sameSpecies(record.pokemon, entry.requiredPokemon)) return true;
			var required = entry.requiredSpeciesId + ":" + entry.requiredForm;
			var start = pokemonNames.get(canonicalName(record.pokemon));
			var remaining = start ? [start] : [];
			var seen = new Set();
			while (remaining.length) {
				var key = remaining.pop();
				if (key === required) return true;
				if (seen.has(key)) continue;
				seen.add(key);
				var form = pokemonForms.get(key);
				if (!form) continue;
				form.evolutions.forEach(function (evolution) {
					remaining.push(evolution.number + ":" + (evolution.form < 0 ? form.form : evolution.form));
				});
			}
			return false;
		}
		function tradeDonors(entry) {
			return state.catches.filter(function (record) { return !outgoingTrade(record) && canOffer(record, entry); });
		}
		function tradeRequirement(entry) {
			return "Record a catch that can be traded as " + entry.requiredPokemon + ".";
		}
		function openTrade(area, group, entry, donors) {
			tradeDialog.textContent = "";
			var heading = el("div", "km-card-heading");
			var title = el("h2", "", group.label);
			title.id = "km-trade-title";
			heading.appendChild(title);
			heading.appendChild(button("Cancel", function () { tradeDialog.close(); }));
			tradeDialog.appendChild(heading);
			var label = el("label", "km-filter");
			label.appendChild(el("span", "", "Pokemon to give up"));
			var select = el("select");
			donors.forEach(function (donor, index) {
				var option = el("option", "", donor.pokemon + " · " + areaName(donor.area));
				option.value = index;
				select.appendChild(option);
			});
			label.appendChild(select);
			tradeDialog.appendChild(label);
			var detail = el("p", "km-muted");
			tradeDialog.appendChild(detail);
			function describeTrade() {
				var donor = donors[select.value];
				detail.textContent = sameSpecies(donor.pokemon, entry.requiredPokemon) ?
					"Give up " + entry.requiredPokemon + " to receive " + entry.pokemon + "." :
					"Confirm that your " + donor.pokemon + " has evolved into " + entry.requiredPokemon + " before trading it for " + entry.pokemon + ".";
			}
			select.addEventListener("change", describeTrade);
			describeTrade();
			tradeDialog.appendChild(button("Record trade", function () {
				var donor = donors[select.value];
				var donorIndex = state.catches.indexOf(donor);
				var record = entryRecord(area, group, entry);
				if (donorIndex === -1 || outgoingTrade(donor) || catchBlocked(record) || matchingCatches(area, group, entry).length) return;
				var next = copyState();
				var catchId = donor.catchId || next.catches.reduce(function (maximum, caught) {
					return Number.isSafeInteger(caught.catchId) ? Math.max(maximum, caught.catchId) : maximum;
				}, 0) + 1;
				next.catches[donorIndex].catchId = catchId;
				record.exchange = {catchId: catchId, pokemon: entry.requiredPokemon, speciesId: entry.requiredSpeciesId, form: entry.requiredForm};
				var allowance = rules.allowance(record);
				if (allowance) record.allowance = allowance.id;
				next.catches.push(record);
				if (commit(next)) {
					tradeDialog.close();
					if (dialog.open) {
						pokemonInput.value = "";
						logPage = Math.floor((state.catches.length - 1) / pageSize);
						renderLog();
						feedback.textContent = "Received " + entry.pokemon + " for " + entry.requiredPokemon + ".";
					}
				}
			}));
			tradeDialog.showModal();
			select.focus();
		}
		function used(area) { return rules.describe(area, state).closed; }
		function progressText(status) {
			return status.allowances.map(function (item) { return item.limit === null ? item.count + " recorded · Unlimited" : item.label + " " + item.count + "/" + item.limit; }).join(" · ");
		}
		function entryRecord(area, group, entry) {
			var source = group.method;
			if (source === "Fixed overworld" || source === "Roamer") source = "Static";
			else if (source === "Other") source = "Gift / trade / static";
			return {pokemon: entry.pokemon, area: area.id, method: group.method,
				source: area.name === "Starter" ? "Starter" : source};
		}
		function baseRate(group, entry) {
			if (entry.rate === null) return "N/A";
			if (data.encounterRates !== "weights") return entry.rate + "%";
			var weight = group.totalEntries.reduce(function (sum, row) { return sum + Number(row.rate); }, 0);
			return weight ? Number((entry.rate / weight * 100).toFixed(1)) + "%" : "N/A";
		}
		function copyState() { return JSON.parse(JSON.stringify(state)); }
		function areaName(id) {
			if (id === royalGiftArea.id) return royalGiftArea.name;
			var area = data.areas.filter(function (a) { return a.id === id; })[0];
			return area ? area.name : "Unassigned";
		}
		function refreshSummary() {
			var usedFamilies = {};
			state.catches.forEach(function (c) { usedFamilies[family(c.pokemon)] = true; });
			var familyCount = Object.keys(usedFamilies).length;
			count.textContent = mode === "normal" ? state.catches.length + " catches recorded" : state.catches.length + " caught · " + familyCount + (familyCount === 1 ? " family excluded" : " families excluded");
			if (!giftView.hidden) renderRoyalGifts();
		}
		function showRoyalGifts(open, moveFocus) {
			giftButton.setAttribute("aria-expanded", String(open));
			giftView.hidden = !open;
			encounterBrowser.hidden = open;
			if (open) {
				renderRoyalGifts();
				giftGrid.scrollTop = 0;
				giftTitle.focus({preventScroll: true});
			} else if (moveFocus !== false) {
				options.onChange();
				giftButton.focus({preventScroll: true});
			}
		}
		function renderRoyalGifts() {
			var claim = state.catches.find(function (record) { return record.area === royalGiftArea.id; });
			var claimName;
			var scrollTop = giftGrid.scrollTop;
			giftGrid.textContent = "";
			data.royalGifts.forEach(function (entries, badges) {
				var card = el("section", "km-reference-card");
				var heading = el("h3", "", badges + (badges === 1 ? " badge" : " badges"));
				heading.id = "km-royal-gift-badges-" + badges;
				card.appendChild(heading);
				var table = el("table", "km-data-table");
				table.setAttribute("aria-labelledby", heading.id);
				var header = table.createTHead().insertRow();
				["Received", "Pokemon", "Roll chance"].forEach(function (label) {
					var column = el("th", label === "Roll chance" ? "km-rate" : "", label);
					column.scope = "col";
					header.appendChild(column);
				});
				var body = table.createTBody();
				entries.forEach(function (gift) {
					var pokemon = gift[0], displayName = gift[2] || pokemon;
					var row = body.insertRow();
					tracker.renderEntry(row, royalGiftArea, royalGiftGroup, {pokemon: pokemon, displayName: displayName, slot: pokemon});
					row.appendChild(el("td", "km-pokemon-name", displayName));
					row.appendChild(el("td", "km-rate", gift[1] + "%"));
					if (claim && claim.pokemon === pokemon) claimName = displayName;
				});
				card.appendChild(table); giftGrid.appendChild(card);
			});
			giftGrid.scrollTop = scrollTop;
			giftStatus.textContent = claim ? "You claimed " + (claimName || claim.pokemon) + ". All other Royal Gifts are unavailable." :
				"You can claim one Pokemon across all badge groups. Check the Pokemon you received.";
		}
		function modeName() { return modes.filter(function (item) { return item.id === mode; })[0].name; }
		function storageKey() { return prefix + profileId + "." + mode; }
		function loadMode() {
			if (tradeDialog.open) tradeDialog.close();
			state = {version: 2, catches: [], usedAreas: []}; logPage = 0;
			rules = createRules(data, family, mode);
			try {
				var raw = storage.getItem(storageKey());
				// Existing encounter progress belongs to Royalocke. Never copy it into another mode.
				if (raw === null && mode === "royalocke") raw = storage.getItem("km-calculator.encounters.v1." + profileId);
				var saved = JSON.parse(raw);
				if (saved && (saved.version === 1 || saved.version === 2) && Array.isArray(saved.catches) && Array.isArray(saved.usedAreas)) {
					var retiredAreas = data.retiredEncounterAreas || [];
					state.catches = saved.catches.map(function (record) {
						return record && retiredAreas.indexOf(record.area) !== -1 ? Object.assign({}, record, {area: "", allowance: ""}) : record;
					}).filter(function (c) {
						return c && typeof c.pokemon === "string" && c.pokemon.trim() && typeof c.source === "string" &&
							(c.area === "" || (data.royalGifts && c.area === royalGiftArea.id && c.source === royalGiftGroup.method) ||
							data.areas.some(function (a) { return a.id === c.area; }));
					});
					state.usedAreas = saved.usedAreas.filter(function (id) { return data.areas.some(function (a) { return a.id === id; }); });
				}
			} catch (error) { /* A missing or unreadable save starts with an empty view. */ }
			modeButtons.forEach(function (tab, index) { var active = modes[index].id === mode; tab.setAttribute("aria-selected", String(active)); tab.tabIndex = active ? 0 : -1; });
			modePanel.setAttribute("aria-labelledby", "km-encounter-mode-" + mode);
			var description = mode === "normal" ? "Unlimited catches at every location. Records do not exclude species or evolution families. Use the catch log to record additional catches of the same Pokemon." : mode === "nuzlocke" ? "One encounter per location, including gifts and trades. No shared allowances. Caught evolution families are crossed out and unavailable everywhere; missed catches do not exclude a family." : "Shared Wild Area catch limits and separate city trades. Caught evolution families are crossed out and unavailable everywhere; missed catches do not exclude a family.";
			if (options.note) options.note.textContent = description;
			title.textContent = modeName() + " catch log"; logDescription.textContent = description;
			areaInput.required = mode === "nuzlocke";
			areaInput.options[0].textContent = mode === "nuzlocke" ? "Choose a location" : mode === "normal" ? "Unassigned" : "Unassigned (family only)";
			areaInput.options[0].disabled = mode === "nuzlocke";
			areaInput.value = ""; pokemonInput.value = ""; pokemonInput.setCustomValidity(""); feedback.textContent = "";
			refreshSummary();
		}
		function changeMode(nextMode) {
			if (!data || nextMode === mode) return true;
			var key = "km-calculator.encounter-mode." + profileId;
			try {
				storage.setItem(key, nextMode);
				if (storage.getItem(key) !== nextMode) throw new Error("Storage unavailable");
			} catch (error) { window.alert("The encounter mode could not be saved. Please try again."); return false; }
			if (dialog.open) dialog.close();
			mode = nextMode; loadMode(); options.onChange(); return true;
		}
		function commit(next) {
			var serialized = JSON.stringify(next);
			try {
				storage.setItem(storageKey(), serialized);
				if (storage.getItem(storageKey()) !== serialized) throw new Error("Storage unavailable");
			} catch (error) {
				window.alert("Your catch could not be saved. Please check available storage and try again.");
				options.onChange(); return false;
			}
			state = next; refreshSummary(); options.onChange();
			if (dialog.open) renderLog();
			return true;
		}
		function renderLog() {
			log.textContent = "";
			var pages = Math.max(1, Math.ceil(state.catches.length / pageSize));
			logPage = Math.max(0, Math.min(logPage, pages - 1));
			pagination.hidden = state.catches.length === 0;
			previous.disabled = logPage === 0; nextPage.disabled = logPage === pages - 1;
			pageStatus.textContent = state.catches.length + " catches · Page " + (logPage + 1) + " of " + pages;
			if (!state.catches.length) log.appendChild(el("p", "km-muted", "No catches yet. Check a Pokemon in an encounter table or record one above."));
			state.catches.forEach(function (record, index) {
				var row = el("div", "km-catch-record");
				row.hidden = Math.floor(index / pageSize) !== logPage;
				var copy = el("div"); copy.appendChild(el("strong", "", record.pokemon));
				var allowance = rules.allowance(record);
				copy.appendChild(el("small", "km-muted", record.area === royalGiftArea.id ? royalGiftArea.name : (allowance ? allowance.label : record.source) + " · " + areaName(record.area)));
				var outgoing = outgoingTrade(record);
				if (outgoing) copy.appendChild(el("small", "km-muted", "Traded for " + outgoing.pokemon + " · " + areaName(outgoing.area)));
				if (record.exchange) copy.appendChild(el("small", "km-muted", "Received for " + record.exchange.pokemon));
				if (record.area && !allowance) copy.appendChild(el("small", "km-muted", "Family excluded; location allowance needs review."));
				row.appendChild(copy);
				var remove = button("Remove", function () {
					var next = copyState(); next.catches.splice(index, 1);
					if (commit(next)) {
						feedback.textContent = record.pokemon + " removed.";
						var remaining = log.querySelectorAll(".km-catch-record:not([hidden]) button");
						if (remaining.length) remaining[Math.min(index % pageSize, remaining.length - 1)].focus();
						else pokemonInput.focus();
					}
				});
				remove.disabled = !!outgoing;
				if (outgoing) remove.title = "Remove the completed trade first.";
				remove.setAttribute("aria-label", "Remove " + record.pokemon + " from " + areaName(record.area));
				row.appendChild(remove); log.appendChild(row);
			});
		}
		function openLog() { feedback.textContent = ""; renderLog(); dialog.showModal(); pokemonInput.focus(); }
		var tracker = {
			starter: function () {
				if (!data) return null;
				var area = data.areas.find(function (entry) { return entry.name === "Starter"; });
				if (!area) return null;
				var choices = area.groups.flatMap(function (group) {
					return group.entries.filter(function (entry) { return matchingCatches(area, group, entry).length; });
				});
				// Unlimited mode can contain more than one starter. Avoid guessing a branch.
				return choices.length === 1 ? choices[0].pokemon : null;
			},
			locationComplete: function (area) {
				var status = rules.describe(area, state);
				return mode === "normal" ? status.allowances.some(function (item) { return item.count > 0; }) : status.closed;
			},
			setProfile: function (profile, reference) {
				if (dialog.open) dialog.close();
				if (tradeDialog.open) tradeDialog.close();
				giftButton.hidden = !(reference && reference.royalGifts);
				if (giftButton.hidden || profileId !== (profile && profile.id)) showRoyalGifts(false, false);
				profileId = profile && profile.id; data = reference; families = Object.create(null); species = [];
				logPage = 0;
				state = {version: 2, catches: [], usedAreas: []};
				summary.hidden = !data;
				modeTabs.hidden = !data;
				if (!data) { if (options.note) options.note.textContent = ""; return; }
				(data.encounterFamilies || []).forEach(function (f) { f.members.forEach(function (name) { families[name] = f.id; }); });
				var pack = (window.KMPokedexProfiles || {})[profileId];
				var forms = pack ? pack.entries.filter(function (entry) { return entry.present; }) : [];
				pokemonForms = new Map(forms.map(function (entry) { return [entry.key, entry]; }));
				pokemonNames = new Map(forms.map(function (entry) { return [entry.name, entry.key]; }));
				Object.keys(data.encounterAliases || {}).forEach(function (name) {
					var canonical = data.encounterAliases[name]; families[name] = families[canonical] || canonical;
				});
				var names = Object.keys(families);
				data.areas.forEach(function (a) { a.groups.forEach(function (g) { g.entries.forEach(function (e) { names.push(e.pokemon); }); }); });
				species = names.filter(function (name, i) { return names.indexOf(name) === i; }).sort();
				speciesList.textContent = "";
				species.forEach(function (name) { var option = el("option"); option.value = name; speciesList.appendChild(option); });
				areaInput.textContent = "";
				var unassigned = el("option", "", "Unassigned (family only)"); unassigned.value = ""; areaInput.appendChild(unassigned);
				data.areas.forEach(function (a) { var option = el("option", "", a.name); option.value = a.id; areaInput.appendChild(option); });
				mode = "royalocke";
				try { var savedMode = storage.getItem("km-calculator.encounter-mode." + profileId); if (modes.some(function (item) { return item.id === savedMode; })) mode = savedMode; } catch (error) { /* Keep Royalocke as the existing-run default. */ }
				loadMode();
			},
			renderArea: function (container, area) {
				var status = rules.describe(area, state);
				var bar = el("div", "km-area-state");
				bar.appendChild(el("span", "km-tag", progressText(status)));
				if (status.areas.length > 1) bar.appendChild(el("span", "km-area-shared", "Shared with " + status.areas.filter(function (id) { return id !== area.id; }).map(areaName).join(" + ")));
				bar.appendChild(el("span", "km-muted", status.manual ? "Manually closed" : status.closed ? "Complete" : "Available"));
				var label = el("label"); var check = el("input"); check.type = "checkbox";
				check.id = "km-area-used-" + encodeURIComponent(area.id);
				check.checked = status.manual;
				check.addEventListener("change", function () {
					var next = copyState(); next.usedAreas = next.usedAreas.filter(function (id) { return status.areas.indexOf(id) === -1; });
					if (check.checked) next.usedAreas = next.usedAreas.concat(status.areas);
					commit(next);
					var replacement = document.getElementById(check.id); if (replacement) replacement.focus({preventScroll: true});
				});
				label.appendChild(check); label.appendChild(document.createTextNode(status.areas.length > 1 ? " Close both areas early" : " Mark used / missed without a catch"));
				if (mode !== "normal") bar.appendChild(label);
				container.appendChild(bar);
				if (status.unmatched) container.appendChild(el("p", "km-reference-note", status.unmatched + " saved catch(es) do not match these allowances. Review them in the catch log."));
			},
			decorateLocation: function (node, area) {
				var status = rules.describe(area, state);
				if (status.closed) node.classList.add("km-location-used");
				node.appendChild(el("small", "km-location-status", progressText(status) + (status.manual ? " · Closed" : status.closed ? " · Complete" : status.areas.length > 1 ? " · Shared" : "")));
			},
			renderEntry: function (row, area, group, entry) {
				var matches = matchingCatches(area, group, entry);
				var isCaught = matches.length > 0; var duplicate = familyCatch(entry.pokemon);
				var record = entryRecord(area, group, entry), blocked = catchBlocked(record);
				var trade = group.method === "Trade" && group.firstAvailable;
				var gift = area === royalGiftArea;
				var donors = trade && !isCaught && !blocked ? tradeDonors(entry) : [];
				var tradeBlocked = trade && !isCaught && !blocked && !donors.length ? tradeRequirement(entry) : "";
				var removable = matches.slice().reverse().find(function (caught) { return !outgoingTrade(caught); });
				var caughtLabel = trade ? "Trade recorded" : gift ? "Royal Gift received" : "Caught here";
				var reason = isCaught ? removable ? caughtLabel : "Traded away. Remove the completed trade first." : blocked || tradeBlocked || "Available";
				row.className = isCaught ? "km-encounter-caught" : duplicate || blocked ? "km-encounter-excluded" : "";
				row.title = reason;
				var cell = el("td"); var check = el("input"); check.type = "checkbox"; check.checked = isCaught;
				check.disabled = isCaught ? !removable : !!(blocked || tradeBlocked);
				check.id = "km-caught-" + encodeURIComponent([area.id, group.id || group.method, entry.slot, entry.pokemon].join("|"));
				var location = group.label || group.method;
				if (entry.placements && entry.placements.size) {
					location += (entry.placements.size === 1 ? " · placement " : " · placements ") + Array.from(entry.placements.keys()).join(", ");
				} else if (entry.placement !== undefined) location += " · placement " + entry.placement;
				check.setAttribute("aria-label", gift ? "Received " + entry.displayName : (trade ? "Trade for " : "Caught ") + entry.pokemon + " in " + area.name + " (" + location + ")");
				check.addEventListener("change", function () {
					var next = copyState();
					if (check.checked) {
						if (catchBlocked(record)) { check.checked = isCaught; options.onChange(); return; }
						if (trade) {
							check.checked = false;
							openTrade(area, group, entry, donors);
							return;
						}
						var allowance = rules.allowance(record); if (allowance) record.allowance = allowance.id;
						next.catches.push(record);
					} else if (removable) next.catches.splice(state.catches.indexOf(removable), 1);
					if (!commit(next)) check.checked = isCaught;
					var replacement = document.getElementById(check.id); if (replacement) replacement.focus({preventScroll: true});
				});
				cell.appendChild(check); var status = el("span", "km-catch-state", reason); status.id = check.id + "-status";
				if (mode === "normal" && isCaught && !trade && !gift) {
					var total = matches.length;
					cell.appendChild(el("span", "km-catch-total", " ×" + total));
					if (removable) status.textContent = total + " recorded here. Uncheck to remove one. Use the catch log to add another.";
				}
				check.setAttribute("aria-describedby", status.id); cell.appendChild(status); row.appendChild(cell);
				return trade ? reason : "";
			},
			rate: function (area, group, entry) {
				if (mode === "normal") return baseRate(group, entry);
				if (entry.rate === null || used(area) || rules.reason(entryRecord(area, group, entry), state)) return "N/A";
				if (familyCatch(entry.pokemon)) return "0%";
				var total = group.totalEntries.reduce(function (sum, e) { return sum + (familyCatch(e.pokemon) ? 0 : Number(e.rate)); }, 0);
				return total ? Number((entry.rate / total * 100).toFixed(1)) + "%" : "N/A";
			}
		};
		return tracker;
	}
	window.KMEncounterTracker = {create: create, createRules: createRules};
})();
