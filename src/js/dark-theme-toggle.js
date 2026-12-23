/* Restore the app theme before the workspace can paint. */
(function () {
	"use strict";
	var key = "km-calculator.visual-theme.v1";
	var choices = {
		classic: {name: "Classic", description: "Navy with indigo accents"},
		renegade: {name: "Renegade", description: "Charcoal with crimson accents"},
		royal: {name: "Royal", description: "Ivory with bronze accents"},
		sovereign: {name: "Sovereign", description: "Black with gold accents"}
	};
	var storage;
	var theme;
	try {
		storage = window.getKMCalculatorStorage ? window.getKMCalculatorStorage() : window.localStorage;
		theme = storage.getItem(key);
	} catch (error) {
		// An unavailable preference store must not prevent the app from opening.
	}
	function apply(value) {
		theme = Object.hasOwn(choices, value) ? value : "classic";
		document.documentElement.setAttribute("data-km-theme", theme);
	}
	apply(theme);
	function bind() {
		var button = document.getElementById("dark-theme-toggle");
		var dialog = document.getElementById("km-theme-picker");
		if (!button || !dialog) return;
		var options = dialog.querySelector(".km-theme-options");
		var template = document.getElementById("km-theme-option");
		Object.keys(choices).forEach(function (id) {
			var option = template.content.cloneNode(true);
			var input = option.querySelector("input");
			input.value = id;
			input.checked = id === theme;
			option.querySelector(".km-theme-preview").setAttribute("data-km-theme", id);
			option.querySelector("strong").textContent = choices[id].name;
			option.querySelector(".km-theme-description").textContent = choices[id].description;
			options.appendChild(option);
		});
		button.addEventListener("click", function () {
			dialog.showModal();
			options.querySelector("input:checked").focus();
		});
		dialog.querySelector("button").addEventListener("click", function () { dialog.close(); });
		options.addEventListener("change", function (event) {
			apply(event.target.value);
			try {
				if (storage) storage.setItem(key, theme);
			} catch (error) {
				// Keep the selected theme usable for this session if saving fails.
			}
		});
	}
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
	else bind();
})();
