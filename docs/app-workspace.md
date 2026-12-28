# App workspace

The app provides Calculator, Dex, Encounters, Trainers, Route Items, and Mega Stones. The desktop app also includes Royal Sword Manager. Settings opens its own page from the header. Team & Boxes opens from the bottom of the Calculator page. The live calculator stays mounted when switching sections, preserving the matchup and each section's position.

During startup, the original calculator markup stays invisible until the workspace, profile, and initial tab are assembled. The desktop window waits for both page load and first paint before appearing. If workspace initialization fails, the startup surface displays an error instead of exposing the unfinished layout.

The Theme dropdown offers four identities based on [KM Editor's palettes](https://github.com/KotMatrosk1n/KM-Editor/blob/master/apps/desktop/src/styles.css): Classic (navy and indigo), Renegade (charcoal and crimson), Royal (ivory and gold), and Sovereign (obsidian and amber). Classic is the default. A selection applies immediately and is restored before startup content appears. Tabs, selected rows, fields, menus, notes, and dialogs share the theme, with separate keyboard focus indicators. Speed borders and damage colors retain their battle meanings.

## Calculator

Player and Trainer editors sit beside a damage comparison. The desktop layout fits both populated teams, doubles slot cards, and all four moves without nested scrolling. It uses the available CSS viewport, including Windows display scaling and window chrome, and scales through 4K. Smaller than desktop widths stack the results below the editors.

Trainer navigation sits above the Trainer card in the calculator toolbar. The Player, Trainer, and Damage results cards share aligned top borders and matching outer spacing, keeping both team strips and their common editor rows aligned.

Damage percentages use the target's remaining HP. For example, a hit that deals 30 damage shows 50% at 60 HP and 150% at 20 HP. Recovery and recoil percentages use the attacker's maximum HP.

In doubles, drag a team Pokemon into either slot on its own side. Player slots accept the current player team, including its cards in the Team drawer; Trainer slots accept the current trainer team. A new Pokemon replaces the target slot's occupant. Dragging an already assigned Pokemon from its team sprite or slot card to the other slot swaps the assignments. Valid targets highlight without changing the layout, and swaps preserve the currently edited Pokemon's values.

Right click an occupied doubles card and choose **Clear Slot** to empty that position. The other Pokemon keeps its slot number. If an attack targets the empty slot, choose a different target to calculate damage.

In Royal Sword, eligible Player Pokemon show their Mega forms beside Dynamax. Choose a Mega form to load its stats, types, and ability while keeping the Pokemon's nature and moves. Select the same button again to return to the base form. Trainer Pokemon already entered as Megas show a locked Mega indicator.

When Eelevate earns a knockout, use **Eelevate KO** in the calculator to raise the highest stat one stage. Battle Script applies the boost after a confirmed knockout from a damaging move.

Open the trainer name field and type to search by trainer or location. Group headings show the location or battle name. Results use pages sized to the visible window, with Previous/Next result controls and Page Up/Page Down keys instead of a scrolling list. Selecting a trainer retains the existing team loading behavior; Escape cancels the search.

Stats & details stays visible inside each Pokemon editor at every window size, including while Team & Boxes is open. At larger usable sizes, all four doubles damage tables are visible; compact windows use Slot 1 / Slot 2 to switch result tables. Choosing a slot or damage result also selects its detailed result. Forms, stat stages, and input values survive resizing.

Stats & details keeps Type and Gender together when space allows, followed by optional form and generation controls. Hidden form controls take no space. Aligned numeric columns, consistent field sizes, compact spacing, and subtle row separators keep the table readable; narrower windows wrap complete control groups.

Damage results place the selected move's description and primary damage rolls above the move choices. Additional hit combinations expand through More damage rolls. Each move list is headed by its Pokemon's name, with slot numbers retained in doubles. Selected team sprites keep the same border and fill as their hover highlight, and the highlight follows the Pokemon currently being edited when switching slots.

Battlefield expands upward beside Team & Boxes, with Player and Trainer effects aligned beneath their calculator columns and shared weather, terrain, and field effects alongside them. Each side retains its own hazards, screens, support effects, and Spikes controls. An Active indicator identifies selected effects. Reset Battlefield clears manual effects and reapplies starting weather and terrain from the current matchup's abilities while preserving the selected Pokemon, battle format, and level preference. Preferences opens separately. Notes remain available, with Clear Notes in the notes window.

Team & Boxes expands upward from the bottom of the Calculator page. The drawer reserves space beneath the matchup, and the calculator adapts to the remaining height. Both stay interactive: rearranging Pokemon, assigning slots, and changing color coding use the same live controls and update the current matchup. Team shows animated sprites. Box, Box 2, Compost, and Trash use small static pixel sprites. A disabled or unavailable sprite shows a compact Pokemon name instead. Full names and details remain available on hover and through accessible labels. Moving a Pokemon between Team and storage automatically switches its presentation. Drag and drop, assignment menus, speed borders, and damage colors remain available.

Player and trainer selection buttons and battle script team buttons also show names when their Pokemon sprites are unavailable. Trainer reference cards reclaim the empty portrait space for their facts. The usual sprite presentation returns when pictures become available; saved selections, team order, and run data are preserved.

Team holds up to six Pokemon in one row. Its cards and animated sprites resize together to fill the available width. Box, Box 2, Compost, and Trash adapt their rows, columns, and sprite sizes to the available space after display scaling and open drawer tools. Royal Sword displays at least 30 Pokemon per storage page, with more on larger usable layouts. Generations 1 and 2 retain a minimum of 20. Resizing keeps the first Pokemon from the previous page in view when capacity changes. Color updates retain the current page, while changed search matches reset it.

Pokemon context menus open below or above the pointer according to available space and shift inward at the window edges. Their fixed position accounts for workspace scaling without extending the page. Short windows use additional menu columns instead of scrollbars.

Search & sort, Color coding, Manage boxes, and Import / Export open beside the boxes inside the drawer. These panels do not block the calculator. Selecting the same tool again closes its panel. Team & Boxes collapses the drawer; Escape also closes it when focus is inside, returning focus to the toggle. The drawer is hidden on reference pages and retains its state when returning to Calculator.

Finder and color code help open as native modal dialogs, with topic buttons instead of a scrolling body. Closing help returns focus to its opener. Notes has a larger resizable editor, consistent line number sizing, and a footer that stays outside the editing area; its position and resize behavior account for workspace scaling. About closes when the user clicks outside its popup. About, help, Notes, and Settings use the selected theme.

Import / Export in Team & Boxes opens the import tools without leaving the matchup. **Remove Imported Data** lets you clear the current profile's imported Pokemon and bag items, all imported trainer packs, or both.

See [Save imports](save-imports.md) for recognized game families, standalone Pokemon files, and profile compatibility limits.

Catch logs show eight records per page, keep newly added catches visible, and retain keyboard focus after removing a record. Update release notes use measured pages that preserve all source text. Long editable notes, imported team text, and searchable dropdowns retain normal scrolling.

The profile chooser displays the Royal Sword logo and Creator: Matroskin. The active profile is labelled Currently selected without the filled toggle appearance used by other controls. Attribution and licensing records remain available in the app's documentation.

The layout follows [Windows responsive design guidance](https://learn.microsoft.com/en-us/windows/apps/design/layout/responsive-design): adapt to effective window dimensions, reflow controls, and show secondary details when space allows. Controls use consistent heights and spacing within each task.

The shared app shell does not choose mechanics or input policies. Registered profile layouts still run their reversible lifecycle, and the active profile determines generation, EV policy, trainer data, save context, and optional features.

## Mega Stones

The Royal Sword guide groups Mega Stones by when you can first reach their locations. Search by stone, Pokemon, or location to see its icon, pickup directions, and any access requirement. Stones without a confirmed source appear at the end. Check a stone when you find it to update the total found. The checks are saved with the run and included in run backups.

## Royal Sword Manager

When KM Companion starts, it checks saved Royal Sword installations against GitHub in the background. A yellow **!** on **Royal Sword Manager** means an update is available. Open the tab to see the version and which folders need it. The badge stays until all affected installations are current. Startup reads the installation records and leaves your game files alone.

Use **Find Eden Mod Folder** or **Find Ryujinx Mod Folder** to locate the standard Windows mod folder for Pokemon Sword. For a portable or custom installation, paste the path or use **Browse**. The emulator fields accept the Pokemon Sword mod directory or the specific Royal Sword folder inside it. Use **Local download** to put the mod files directly in any selected folder.

**Check for Updates** checks every configured folder. When an update is available, the version and folder names appear beside the buttons. **Download** asks which folder to use when more than one is set. Both actions show the current folder, filename, and number of files checked. Downloads replace only changed, missing, or damaged files in an existing installation. Close the emulator before writing to its folders. If GitHub denies access to the repository, the manager shows **Private repository access**, where you can enter a token with read permission for Royal Sword.

The manager reads the `master` branch. Publish Royal Sword updates directly to that branch. A playable commit needs `royal-sword-version.json` at its root, for example `{"version":"v0.0.9"}`, and the playable `exefs/` and `romfs/` files. Files above GitHub's 100 MiB limit can be split into ordinary Git blobs named `royal-sword-payload/<blob hash>.part`. List each split file in the version file's `chunkedFiles` array with its original `path`, byte `size`, Git blob hash as `sha`, and an ordered `parts` array of Git blob hashes. The manager verifies the chunks and writes the original file. Publish the version metadata when the referenced payload is complete.

The download bar tracks bytes received across all active files. Speed is a rolling average in MB/s. The file count advances after each file passes verification, so a large file can move the bar while the count stays the same. Hover over the filename to see all active paths. **Applying changes** shows how many files have been installed or removed.

If a connection drops, the manager automatically retries the affected file or part up to three times. If it says completed files were saved, select **Download** again for the same folder. The manager rechecks those files against the latest version and downloads anything still missing or damaged. An unfinished file starts over on a manual retry. Your installed files stay in place until the download passes verification.

The manager compares Git file hashes from the selected commit with the installed files to determine what needs downloading. Each successful install records its version and file inventory beside `exefs/` and `romfs/`. Later updates can remove obsolete files that still match that inventory.

## Settings and run backups

Settings has Updates, Backup, and Artwork tabs, remembers its selected tab, and provides a button to return to the previous app section. Arrow keys, Home, and End navigate the Settings tabs. Updates retains version information, manual checks, paginated release notes, download progress, retry actions, and installation confirmation. Navigating away keeps the current calculator and update state available.

Artwork manages the optional Pokemon illustrations and static and animated sprites. The first launch prompt offers the complete collection or No thanks; declining keeps pictures off and does not prompt again. Download artwork adds missing files, Check artwork verifies the collection for the installed app version, and Pause download keeps completed files. Show Pokemon artwork changes visibility without removing downloads. The collection remains in app data across updates, repairs, and installation over an existing copy. Uninstall removes the current Windows account's downloaded artwork and keeps saved teams, progress, notes, and settings. Run backups and run resets do not include or delete artwork. See [Dex artwork](pokedex.md#official-artwork).

Back Up Run saves a JSON file for the selected profile. It includes custom sets, team and box order, color settings, imported inventory, global and trainer notes, all encounter modes, trainer progress, item pickups, and associated imported trainer packs. Pending notes are saved before the backup is created.

Restore Run validates the file and compatible profile, asks before replacing the run, and saves a recovery copy for Undo Last Restore. Other profiles and global preferences are kept. Restoring a backup made before item pickup tracking clears pickup checks for that restored profile. Desktop uses native file dialogs; browser use downloads and reads the same backup format.

Report a Problem appears after About in the header. It opens a GitHub draft containing the calculator version, current profile, and generation, with space for reproduction steps and expected and actual behavior. The user reviews and submits the report; run data and attachments are not submitted automatically.

## Dex

The [Dex](pokedex.md) follows all 1,025 National numbers and searches Pokemon by name, form, or number. Details use the selected ROM hack's personal data, move compatibility, evolution rules, and encounter guide. Form controls, stat bars and totals, three labeled ability slots, and official illustration artwork share the main detail view. Further sections cover breeding, training, type defenses, move details, and locations. Missing profile records and unavailable artwork are identified explicitly. Mega buttons switch between Base and supported Mega forms, including separate X and Y variants, within one National entry.

Artwork comes from the public PokeAPI image repository. On desktop, pictures download on first use and are checked and cached for later use. Cards size to their contents, labels align with values, and stats and abilities remain beside a bounded picture. The directory measures its actual remaining viewport for page sizing. The overview reflows with window size and display scaling. Search and form choices remain separate for each profile during the session.

Within Moves, separate Level up, TM, TR, Tutor, and Egg subtabs keep learnsets apart. Move search and page controls apply to the active subtab. In Royal Sword, the Level up tab can show moves for the selected form through a story level cap. Open Evolution item locations beneath the evolution family for verified shops and pickups.

## Profile reference sections

Each reference section has search, filters, a selectable location or trainer list, and a detail view. Arrow keys, Home, and End navigate the section tabs. A profile without bundled reference data displays an empty state instead of another profile's tables.

Reset Run appears beside Encounter rules and in the Trainers and Route Items headers. Each button resets encounter records across Normal, Royalocke, and Nuzlocke, excluded families, used or closed locations, pickup checks in Route Items and Mega Stones, and trainer Beaten checks for the current profile. A warning explains the scope and requires Accept or Decline. Accept permanently clears that progress without creating an undo copy. Teams, boxes, imported inventory, notes, settings, and other profiles remain intact. The desktop app saves the reset in one operation before refreshing the affected sections.

Reference lists use rows sized to their content with separate name and metadata lines. Names wrap inside their selection target. Previous/Next controls and a page selector replace the nested scrolling lists, with page sizes calculated from the available window space. The selected entry and catch controls retain keyboard focus after updates.

Trainer and Route Items details use the same paging pattern with aligned card columns. Trainer stats appear directly beneath the moves in six aligned columns. Source evidence and location notes open in dialogs. This follows [Carbon's guidance on readable sizing, spacious data placement and pagination](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines).

Encounters keeps its mode tabs and catch actions in the heading, with a compact filter bar and location count in the sidebar. The selected area's name, catch progress, shared area, and closure control sit together above the tables. Encounter rules opens the current mode's explanation and weather guidance. Tables show a common level range once beside the method name; mixed or unlisted levels remain in individual rows.

Each location keeps Land, its other encounter methods, and any named subareas on one page. Static spawns lists each Pokemon once with all its placement numbers, levels, and required badges. The section also opens when a matching search or encounter method filter is active. Tables use multiple columns when space permits, and long results stay accessible by scrolling. The Dex lists locations for Pokemon found in regular visible pools.

In the mainland Wild Area, All weather shows seven shared land slots once and three slots under each weather condition. Choose a condition in Weather, including Normal, to see its complete ten slot table. Encounter method switches between Land, Visible encounters, Fishing, and Berry trees where available. Visible encounters includes surfing and keeps each pool's own levels and subarea. Fishing and berry tree pools stay available across weather conditions. The Chance column uses the selected pool and updates when encounter availability changes. Fixed placements and roamers share the location's catch rules. The Isle of Armor and Crown Tundra encounter locations are labeled After Leon.

Route Items follows the location order in Encounters, placing additional item locations beside the relevant routes. Items available only after becoming Champion appear together in Post Game at the end of the location list, with their original locations and source links retained on their cards. Search and acquisition filters preserve that order. Pickup checkboxes save separately for each profile and cross out checked titles. Cards with the same item name remain independent, and a card listing several items has one checkbox for that group. When all tracked items in a location are checked, its name is crossed out in the location list and detail heading. Completion counts tracked items hidden by filters. Royal Sword evolution item shop cards show repeatable stock and prices. Pickup progress is included in run backups.

The Royal Sword reference includes:

- Encounters grouped by location, method, and weather, with Normal, Royalocke, and Nuzlocke tabs. Each mode has its own saved progress and reset. Normal allows unlimited catches, including repeats of the same species or evolution family. Its checkboxes record catches, show quantities, and remove one record at a time; the catch log adds further copies. Normal never closes a location or adjusts its base odds.
- Open Royal Gift in Encounters to browse the roll chances by badge count. Check the Pokemon you received to record the run's single Royal Gift. Every other Royal Gift becomes unavailable. Uncheck the gift or remove it from the catch log to correct the record.
- Royalocke allows six catches across each of eight Wild Area pairs, and six in Lake of Outrage. Motostoke and Hulbury each allow one fishing encounter and one NPC trade. Turffield allows one static encounter and one NPC trade. A town that lists only a trade has one trade slot. Route 5 allows one encounter plus the Togepi gift from the Nursery. Route 2 fixed spawns, Route 6 fossil restorations, and Galar Mine No. 2's fixed spawns share their location's single allowance with its other encounters. Other locations allow one catch. Closing either paired area early closes both, and reopening either clears both manual overrides.
- Nuzlocke allows exactly one encounter per individual location. Gifts, trades, statics, and starters consume that location's same allowance. There are no shared Wild Area allowances or extra city trades, and manual catches require a location.
- The mainland NPC trades list when each exchange first becomes available. Royal Sword opens the expansion areas after Leon. To record an NPC trade, select the catch you are giving up and confirm any required evolution. The original catch still counts at its location. Both families stay excluded in Royalocke and Nuzlocke. Remove the trade from the catch log to make the original catch available again.
- In Royalocke and Nuzlocke, caught evolution families are crossed out and disabled everywhere else, including manual catch log submissions. Missed or used locations do not exclude a family. Exhausted allowances prevent further catches while recorded catches remain removable. A family stays excluded until its last saved catch is removed. Chance uses the full encounter pool after family exclusions, even when search hides entries. Exhausted allowances, manually closed locations, and special encounters have no available random rate.
- Trainer cards include a sprite when artwork is enabled, levels, held items, abilities, natures, moves, and all six recorded stats inline. Sprites prefer saved animations, with matching static forms when an animation is unavailable. Display names and regional/form variants have explicit sprite mappings. A persistent Beaten checkbox beside the battle format strikes out the trainer in the left list; unchecking restores it. Battle notes remain visible separately from the name. Browsing these tables does not replace the active calculator team or trainer packs.
- Trainer rewards show base prize money and items awarded for winning. **Cafe prize odds** lists the possible items for each Cafe Master and their chances. A trainer can supply a `rewards` record with a money amount and an item list. A money value of zero or an empty item list indicates that the battle awards none. Missing fields appear as Not recorded.
- A base Sword and Shield item guide with Royal Sword evolution item stock, prices, and verified pickups. Legacy entries keep their edition limits, match status, and source links.

Bundled reference assets are keyed by the exact profile ID in `window.KMCalculatorReferenceData`. Their fields are rendered as text, not HTML. New datasets must include reviewed provenance and redistribution permission; importing a trainer pack does not implicitly grant it reference tables or executable UI code.

Encounter progress is saved separately for each exact profile ID and mode through the app's storage bridge. Existing runs load into Royalocke only; the other modes start independently. The last selected mode is remembered per profile. Bundled data contains no personal run progress. Royal Sword supplies its own evolution family registry, including branched evolutions and regional forms, plus explicit aliases for differing encounter spellings. Species absent from the registry use exact species matching. Royalocke catch log locations can be left unassigned for a record for an evolution family; Normal permits unassigned records, and Nuzlocke requires a location.

Royalocke allowances are declared in each profile's reference data. Existing saved catches are retained, including those above a newly applied limit. Older records are matched to their allowance from their species and encounter method; unmatched records remain in the catch log with a review message and still exclude their family. Profiles without explicit Royalocke allowance rules use one catch per location and do not inherit Royal Sword's paired areas. Trainer Beaten progress is saved separately per profile and is independent of encounter modes.
