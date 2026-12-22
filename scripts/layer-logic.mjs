/**
 * Layers of a map: groups of pins and areas that each user shows or hides on that scene. A scene may name its layers
 * in its flags (`layers: [{id, name, categories, on, gm, icon, color}]`); a pin or area belongs to the layer named in
 * its own flag `layer`, else to every layer that holds its category. Without named layers each category of the scene
 * is a layer of its own. Pure functions, no Foundry.
 */

/** At most this many layers per scene. */
export const MAX_LAYERS = 40;

/**
 * Clean the layers a scene names.
 * @param {*} list
 * @returns {{id: string, name: string, categories: string[], on: boolean, gm: boolean, icon: string, color: string}[]}
 */
export function cleanLayers(list) {
  const result = [];
  const seen = new Set();
  for ( const item of Array.isArray(list) ? list : [] ) {
    const id = String(item?.id ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32);
    const name = String(item?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 48);
    if ( !id || !name || seen.has(id) ) continue;
    seen.add(id);
    const categories = (Array.isArray(item.categories) ? item.categories : [])
      .map(c => String(c ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24)).filter(Boolean);
    const color = /^#[0-9a-f]{6}$/i.test(String(item?.color ?? "")) ? String(item.color).toLowerCase() : "";
    result.push({id, name, categories, on: item.on !== false, gm: item.gm === true,
      icon: String(item?.icon ?? "").trim().slice(0, 500), color});
    if ( result.length >= MAX_LAYERS ) break;
  }
  return result;
}

/**
 * The layers a pin or area belongs to.
 * @param {object} flags      The module's flags of the pin or area
 * @param {object[]} layers   Cleaned layers
 * @returns {string[]}
 */
export function layersOf(flags, layers) {
  const own = typeof flags?.layer === "string" ? flags.layer : "";
  if ( own ) return layers.some(l => l.id === own) ? [own] : [];
  const category = flags?.category;
  if ( !category ) return [];
  return layers.filter(l => l.categories.includes(category)).map(l => l.id);
}

/**
 * Is a pin or area hidden by the layers? Only when it belongs to at least one layer and all of them are off.
 * @param {object} flags
 * @param {object[]} layers
 * @param {Set<string>} off   The ids of the layers that are off
 * @returns {boolean}
 */
export function offByLayers(flags, layers, off) {
  if ( !layers.length || !off.size ) return false;
  const mine = layersOf(flags, layers);
  return (mine.length > 0) && mine.every(id => off.has(id));
}

/**
 * Is a pin or area kept for the GM: does it belong only to layers for the GM?
 * @param {object} flags
 * @param {object[]} layers
 * @returns {boolean}
 */
export function gmOnly(flags, layers) {
  if ( !layers.length ) return false;
  const mine = layersOf(flags, layers);
  return (mine.length > 0) && mine.every(id => layers.find(l => l.id === id)?.gm);
}

/**
 * The layers that are off for a user: the user's own choice on this scene, else the scene's start setting.
 * Layers for the GM only are always off for players.
 * @param {object[]} layers
 * @param {string[]|null|undefined} chosen   The ids the user switched off on this scene, or nothing yet
 * @param {boolean} isGM
 * @returns {Set<string>}
 */
export function offLayers(layers, chosen, isGM) {
  const ids = new Set(layers.map(l => l.id));
  const off = Array.isArray(chosen) ? new Set(chosen.filter(id => ids.has(id)))
    : new Set(layers.filter(l => !l.on).map(l => l.id));
  if ( !isGM ) for ( const l of layers ) if ( l.gm ) off.add(l.id);
  return off;
}

/**
 * How many pins and areas each layer holds.
 * @param {object[]} flagList   The module's flags of every pin and area the user may see
 * @param {object[]} layers
 * @returns {Map<string, number>}
 */
export function countLayers(flagList, layers) {
  const counts = new Map(layers.map(l => [l.id, 0]));
  for ( const flags of flagList ) for ( const id of layersOf(flags, layers) ) counts.set(id, counts.get(id) + 1);
  return counts;
}

/**
 * The layers of a scene without named layers: one per category that has pins or areas there, in the world's order.
 * @param {{id: string, name: string, icon: string, color: string}[]} categories   The world's categories
 * @param {Set<string>} present   The category ids used on the scene
 * @returns {object[]}
 */
export function categoryLayers(categories, present) {
  return categories.filter(c => present.has(c.id)).map(c => ({id: c.id, name: c.name, categories: [c.id], on: true,
    gm: false, icon: c.icon, color: c.color}));
}
