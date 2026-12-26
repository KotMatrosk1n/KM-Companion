import type * as I from './interface';

import {Generations} from './index';
import {ABILITY_DATA, ITEM_DATA, MOVE_DATA, SPECIES_DATA} from './royal-sword-data';
import {toID} from '../util';

class RoyalSwordData<T extends {readonly id: I.ID}> {
  private readonly base: Iterable<T> & {get(id: I.ID): T | undefined};
  private readonly patches: ReadonlyMap<I.ID, T>;

  constructor(
    base: Iterable<T> & {get(id: I.ID): T | undefined},
    patches: readonly T[],
  ) {
    this.base = base;
    this.patches = new Map(patches.map(entry => [entry.id, Object.freeze(entry)]));
  }

  get(id: I.ID) {
    return this.patches.get(id) || this.base.get(id);
  }

  *[Symbol.iterator]() {
    for (const entry of this.base) yield this.patches.get(entry.id) || entry;
    for (const entry of this.patches.values()) {
      if (!this.base.get(entry.id)) yield entry;
    }
  }
}

function speciesData(base: I.Species): I.Specie[] {
  const forms = new Map<I.ID, I.SpeciesName[]>();
  for (const [name, parent] of SPECIES_DATA) {
    if (!parent) continue;
    const id = toID(parent);
    const list = forms.get(id) || [];
    list.push(name as I.SpeciesName);
    forms.set(id, list);
  }

  return SPECIES_DATA.map(([name, parent, stats, types, weightkg, abilities, gender, nfe]) => {
    const id = toID(name);
    const original = base.get(id);
    const otherFormes = [...new Set([...(original?.otherFormes || []), ...(forms.get(id) || [])])];
    const [hp, atk, def, spa, spd, spe] = stats;
    return {
      ...original,
      kind: 'Species',
      id,
      name: (original?.name || name) as I.SpeciesName,
      baseSpecies: (parent || original?.baseSpecies) as I.SpeciesName | undefined,
      types: [...types],
      baseStats: Object.freeze({hp, atk, def, spa, spd, spe}),
      weightkg,
      gender: gender || undefined,
      nfe,
      abilities: Object.freeze({
        0: (abilities[0] || '') as I.AbilityName | '',
        1: abilities[1] as I.AbilityName | undefined,
        H: abilities[2] as I.AbilityName | undefined,
      }),
      ...(otherFormes.length ? {otherFormes} : {}),
    };
  });
}

// Sword assigns Max power per move, including restored attacks with variable power.
const maxPower: Record<string, number> = {
  dynamaxcannon: 140, populationbomb: 150, tripledive: 130, ruination: 90,
  twinbeam: 130, comeuppance: 90, tachyoncutter: 130, hardpress: 90, nihillight: 150,
};
const restoredTargets: Record<number, I.MoveTarget> = {
  0: 'any', 3: 'adjacentFoe', 5: 'allAdjacentFoes', 6: 'allies',
  7: 'self', 9: 'randomNormal', 13: 'scripted',
};

function moveData(base: I.Moves): I.Move[] {
  const restored = Generations.get(9).moves;
  return MOVE_DATA.flatMap(row => {
    const [name, type, category, power, accuracy, pp, priority, usable, status, stat] = row;
    const native = row[10];
    const id = toID(name);
    // Reuse hit counts, recoil, drain and flags only for moves in this profile.
    const original = base.get(id) || (usable ? restored.get(id) : undefined);
    if (!original && !usable) return [];
    return [{
      ...original,
      kind: 'Move',
      id,
      name: (original?.name || name) as I.MoveName,
      flags: original?.flags || {},
      type,
      category,
      basePower: power,
      accuracy: accuracy > 100 ? true : accuracy,
      pp,
      priority,
      ...(usable && category === 'Status' && {maxMove: {basePower: 0}}),
      ...(maxPower[id] && {maxMove: {basePower: maxPower[id]}}),
      ...(native && {
        target: restoredTargets[native[2]],
        swsh: {id: native[0], effect: native[1], target: native[2], critStage: native[3]},
      }),
      ...(id === 'mightycleave' && {breaksProtect: true}),
      ...(status !== null && {statusChance: status}),
      ...(stat !== null && {statChance: stat}),
    }];
  });
}

// Additional held items and Fling power overrides from the Royal Sword item table.
const heldItemsByFlingPower: Record<number, string[]> = {
  0: ['Ability Capsule', 'Ability Patch'],
  10: [
    'Bright Powder', 'Soothe Bell', 'Big Root', 'Luck Incense', 'Pure Incense', 'Red Apricorn',
    'Blue Apricorn', 'Yellow Apricorn', 'Green Apricorn', 'Pink Apricorn', 'White Apricorn',
    'Black Apricorn', 'Sausages', 'Bread', 'Pasta', 'Mixed Mushrooms', 'Smoke-Poke Tail',
    'Pack of Potatoes', 'Pungent Root', 'Salad Mix', 'Fried Food', 'Lonely Mint', 'Adamant Mint',
    'Naughty Mint', 'Brave Mint', 'Bold Mint', 'Impish Mint', 'Lax Mint', 'Relaxed Mint',
    'Modest Mint', 'Mild Mint', 'Rash Mint', 'Quiet Mint', 'Calm Mint', 'Gentle Mint',
    'Careful Mint', 'Sassy Mint', 'Timid Mint', 'Hasty Mint', 'Jolly Mint', 'Naive Mint',
    'Serious Mint', 'Fruit Bunch', 'Fresh Cream', 'Packaged Curry', 'Coconut Milk',
    'Instant Noodles', 'Precooked Burger',
  ],
  20: [
    'Health Feather', 'Muscle Feather', 'Resist Feather', 'Genius Feather', 'Clever Feather',
    'Swift Feather', 'Large Leek', 'Fancy Apple', 'Boiled Egg', 'Moomoo Cheese',
  ],
  30: [
    'Potion', 'Antidote', 'Burn Heal', 'Ice Heal', 'Awakening', 'Paralyze Heal', 'Full Restore',
    'Max Potion', 'Hyper Potion', 'Super Potion', 'Full Heal', 'Revive', 'Max Revive',
    'Fresh Water', 'Soda Pop', 'Lemonade', 'Moomoo Milk', 'Energy Powder', 'Energy Root',
    'Heal Powder', 'Revival Herb', 'Ether', 'Max Ether', 'Elixir', 'Max Elixir', 'Lava Cookie',
    'HP Up', 'Protein', 'Iron', 'Carbos', 'Calcium', 'Rare Candy', 'PP Up', 'Zinc', 'PP Max',
    'Old Gateau', 'Guard Spec.', 'Dire Hit', 'X Attack', 'X Defense', 'X Speed', 'X Accuracy',
    'X Sp. Atk', 'X Sp. Def', 'Poke Doll', 'Super Repel', 'Max Repel', 'Repel', 'Tiny Mushroom',
    'Big Mushroom', 'Pearl', 'Big Pearl', 'Stardust', 'Star Piece', 'Nugget', 'Honey',
    'Sweet Heart', 'Amulet Coin', 'Cleanse Tag', 'Smoke Ball', 'Everstone', 'Lucky Egg',
    'Shell Bell', 'Metronome', 'Rage Candy Bar', 'Float Stone', 'Binding Band', 'Balm Mushroom',
    'Pearl String', 'Comet Shard', 'Casteliacone', 'Lumiose Galette', 'Shalour Sable',
    'Adrenaline Orb', 'Big Malasada', 'Protective Pads', 'Pewter Crunchies', 'Brittle Bones',
    'Exp. Candy XS', 'Exp. Candy S', 'Exp. Candy M', 'Exp. Candy L', 'Dynamax Candy', 'Max Honey',
    'Max Mushrooms', 'Galarica Twig', 'Galarica Cuff', 'Armorite Ore', 'Galarica Wreath',
    'Dynite Ore',
  ],
  50: [
    'Fighting Memory', 'Flying Memory', 'Poison Memory', 'Ground Memory', 'Rock Memory',
    'Bug Memory', 'Ghost Memory', 'Steel Memory', 'Fire Memory', 'Water Memory', 'Grass Memory',
    'Electric Memory', 'Psychic Memory', 'Ice Memory', 'Dragon Memory', 'Dark Memory',
    'Fairy Memory', 'Wishing Piece', 'Spice Mix', 'Gigantamix',
  ],
  60: ['Griseous Orb'],
  70: ['Douse Drive', 'Shock Drive', 'Burn Drive', 'Chill Drive'],
  80: [
    'Evolution Stone', 'Sticky Barb', 'Safety Goggles', 'Bob\'s Food Tin', 'Bach\'s Food Tin',
    'Tin of Beans',
  ],
  90: ['Grip Claw'],
  120: ['TR24', 'TR28', 'TR34', 'TR39', 'TR53', 'TR55', 'TR64', 'TR66', 'TR72', 'TR73'],
};

function itemData(base: I.Items): I.Item[] {
  const items = new Map<I.ID, I.Item>();
  for (const [name, megaStone] of ITEM_DATA) {
    const id = toID(name);
    items.set(id, {
      ...base.get(id),
      kind: 'Item',
      id,
      name: name as I.ItemName,
      ...(megaStone && {megaStone: Object.freeze(megaStone)}),
    });
  }
  for (const [power, names] of Object.entries(heldItemsByFlingPower)) {
    for (const name of names) {
      const id = toID(name);
      items.set(id, {
        ...(items.get(id) || base.get(id)),
        kind: 'Item', id, name: name as I.ItemName, flingPower: Number(power),
      });
    }
  }
  return Array.from(items.values());
}

class RoyalSwordGeneration implements I.Generation {
  readonly num = 8;
  readonly game = 'royal-sword';
  readonly abilities: I.Abilities;
  readonly items: I.Items;
  readonly moves: I.Moves;
  readonly species: I.Species;
  readonly types: I.Types;
  readonly natures: I.Natures;

  constructor(base: I.Generation) {
    this.abilities = new RoyalSwordData<I.Ability>(base.abilities, ABILITY_DATA.map(name => ({
      kind: 'Ability', id: toID(name), name: name as I.AbilityName,
    })));
    this.items = new RoyalSwordData<I.Item>(base.items, itemData(base.items));
    this.moves = new RoyalSwordData(base.moves, moveData(base.moves));
    this.species = new RoyalSwordData(base.species, speciesData(base.species));
    this.types = base.types;
    this.natures = base.natures;
  }
}

const royalSword = new RoyalSwordGeneration(Generations.get(8));

/** Battle data for the Royal Sword profile. */
export const RoyalSwordGenerations: I.Generations = Object.freeze({
  get(gen: I.GenerationNum) {
    return gen === 8 ? royalSword : Generations.get(gen);
  },
});
