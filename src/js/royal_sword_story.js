/*global window, Map, Set */
(function () {
	"use strict";
	// Guide IDs are stable across data refreshes. The order here is the player's
	// starter, not the species on Hop's or Leon's team.
	var starters = ["Turtwig", "Cyndaquil", "Popplio"];
	var starterFights = [
		["sword-4", "sword-5", "sword-6"], [4, 5, 6], [10, 11, 12], [40, 41, 42],
		[69, 70, 71], [85, 86, 87], [100, 101, 102], [134, 135, 136], [153, 154, 155],
		["sword-214", "sword-215", "sword-216"], ["sword-234", "sword-236", "sword-238"]
	];
	// Match gym positions, keeping the Wyndon rematch separate from the gym.
	var gymFights = [
		[72, "sword-65"], [73, "sword-67"], [74, "sword-66"], [75, "sword-78"],
		[95, "sword-83"], [96, "sword-84"], [97, "sword-85"], [98, "sword-86"], [99, "sword-136"],
		[150, "sword-212"]
	];
	var linked = new Map();
	starterFights.concat(gymFights).forEach(function (fight) {
		var ids = fight.map(guideId);
		ids.forEach(function (id) { linked.set(id, ids); });
	});
	function guideId(number) { return "trainer-" + number; }
	function linkedIds(id) { return linked.get(id) || [id]; }
	function splitKey(key) {
		if (key === "Bea" || key === "Allister") return "Bea/Allister";
		if (key === "Gordie" || key === "Melony") return "Gordie/Melony";
		return key === "OIeana" ? "Oleana" : key;
	}

	// Group each location once by its place in the run. This does not change
	// catch limits, individual badge requirements or when an item unlocks.
	var locations = {
		"Hop 1": ["Starter", "Postwick", "Route 1", "Wedgehurst", "Route 2", "Poke Mart"],
		"Hop 2": ["Meetup Spot", "Rolling Fields", "East Lake Axewell", "City of Motostoke", "Motostoke"],
		"Bede 1": ["Route 3", "Galar Mine"],
		Milo: ["Route 4", "Turffield"],
		"Hop 3": ["Dappled Grove", "Watchtower Ruins", "Route 5"],
		Nessa: ["Town of Hulbury", "Hulbury"],
		"Bede 2": ["West Lake Axewell", "North Lake Miloch", "Galar Mine No. 2"],
		"Marnie 1": ["Motostoke Outskirts"],
		Kabu: ["Motostoke Stadium"],
		"Hop 4": ["Motostoke Riverbank", "Bridge Field", "Hammerlocke", "Route 6"],
		"Bea/Allister": ["Stony Wilderness", "Giant's Mirror", "Stow-on-Side"],
		Opal: ["Glimwood Tangle", "Ballonlea"],
		"Hop 5": ["Dusty Bowl", "Hammerlocke Hills", "Route 7"],
		"Gordie/Melony": ["Route 8", "Circhester"],
		"Marnie 2": ["Giant's Cap", "Axew's Eye", "Route 9"],
		Piers: ["Spikemuth"],
		Raihan: ["South Lake Miloch", "Giant's Seat"],
		Wyndon: ["Lake of Outrage", "Route 10", "Wyndon"],
		Leon: ["Slumbering Weald", "Tower Summit"],
		"Post Game": ["Post Game"]
	};
	var byLocation = new Map();
	Object.keys(locations).forEach(function (split) {
		locations[split].forEach(function (name) { byLocation.set(name, split); });
	});
	function locationSplit(name) {
		return byLocation.get(name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")) || "Post Game";
	}

	// All three elevator battles share this calculator preset. Give each
	// starter a selectable third slot, retaining the existing ID for the first.
	function elevatorId(index) {
		return "hop-partner-elevator" + (index ? "-" + starters[index].toLowerCase() : "");
	}
	function elevatorTeam(team, index) { return [team[0], team[1], team[2 + index]]; }
	function calculatorEntries(entries) {
		return entries.flatMap(function (entry) {
			if (/^pokemon-royal-sword:trainer-5[789]$/.test(entry._kmId)) {
				return [Object.assign({}, entry, {trainer: entry.trainer + " (Partner team)"})];
			}
			if (entry._kmId !== "pokemon-royal-sword:hop-partner-elevator") return [entry];
			return starters.map(function (name, index) {
				var id = elevatorId(index);
				return Object.assign({}, entry, {id: id, _kmId: "pokemon-royal-sword:" + id,
					trainer: "Hop Partner Elevator Team (" + name + " starter)", pokemon: elevatorTeam(entry.pokemon, index)});
			});
		});
	}
	function create(reference, starter) {
		var choice = starters.indexOf(starter);
		var records = new Map(reference.trainers.map(function (t) { return [t.id, t]; }));
		var hidden = new Set();
		var redirects = new Map();
		function selectBranch(teams, selected) {
			if (!selected) return;
			teams.forEach(function (team) {
				if (team === selected) return;
				redirects.set("pokemon-royal-sword:" + team.calculatorTrainerId, "pokemon-royal-sword:" + selected.calculatorTrainerId);
			});
		}
		if (choice !== -1) starterFights.forEach(function (fight) {
			fight.forEach(function (id, index) { if (index !== choice) hidden.add(guideId(id)); });
			var teams = fight.map(function (id) { return records.get(guideId(id)); });
			selectBranch(teams, teams[choice]);
		});
		var partners = new Map();
		function hop(battle, ids) {
			var teams = starters.map(function (name, index) {
				var record = records.get(guideId(ids[index] || ids[0]));
				var partner = Object.assign({}, record, {name: "Hop", starter: name});
				if (record.calculatorTrainerId === "hop-partner-elevator") {
					partner.team = elevatorTeam(record.team, index);
					partner.calculatorTrainerId = elevatorId(index);
				}
				return partner;
			});
			selectBranch(teams, teams[choice]);
			partners.set(guideId(battle), choice === -1 ? teams : [teams[choice]]);
		}
		hop(9, ["sword-197", "sword-198", "sword-199"]);
		hop(52, ["sword-156", "sword-157", "sword-158"]);
		hop(141, [142]);
		hop(143, [144]);
		hop(145, [146]);
		hop("sword-224", ["sword-225", "sword-226", "sword-227"]);
		var stadium = reference.areas.find(function (area) { return area.name === "Motostoke Stadium"; });
		var trainers = reference.trainers.filter(function (t) {
			return !t.ally && !hidden.has(t.id);
		}).map(function (record) {
			var battle = Object.assign({}, record, {split: splitKey(record.split), partners: partners.get(record.id)});
			if (record.partnerIds) {
				// Story battles mix Hop's starter variants with allies shared by every run.
				var allies = record.partnerIds.map(function (id) { return records.get(id); });
				var variants = allies.filter(function (ally) { return ally.starter; });
				var selected = variants.find(function (ally) { return ally.starter === starter; });
				selectBranch(variants, selected);
				battle.partners = allies.filter(function (ally) { return !selected || !ally.starter || ally === selected; });
			}
			if (record.wildLead && stadium) {
				var wild = stadium.groups.flatMap(function (g) { return g.entries; }).find(function (entry) {
					return entry.pokemon === record.wildLead;
				});
				if (wild) {
					battle.partners = [Object.assign({}, record, {ally: true})];
					battle.name = record.wildLead + " " + record.name.slice(record.name.indexOf("[")).replace("[MIGHT ATTACK YOU]", "");
					battle.models = [];
					battle.team = [Object.assign({}, wild, {slot: 1})];
					battle.calculatorTrainerId = null;
				}
			}
			return battle;
		});
		return {starter: starter, trainers: trainers, redirects: redirects};
	}
	window.KMRoyalSwordStory = {create: create, linkedIds: linkedIds, locationSplit: locationSplit, calculatorEntries: calculatorEntries};
})();
