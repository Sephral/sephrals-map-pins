/**
 * Cached reads of the module's settings, so styling hundreds of pins does not read the settings again and again.
 * The caches are dropped whenever a setting changes.
 */

import {MODULE_ID, setting} from "./config.mjs";
import {cleanCategories, worldDefaults} from "./pin-logic.mjs";
import {cleanLayers, offByLayers, offLayers} from "./layer-logic.mjs";

let world = null;
let categories = null;
let hidden = null;
let privateData = null;
const layerCache = new Map();

/** Drop all cached values. */
export function invalidate() {
  world = null;
  categories = null;
  hidden = null;
  privateData = null;
  layerCache.clear();
}

/**
 * The world defaults for the look of pins.
 * @returns {ReturnType<typeof worldDefaults>}
 */
export function worldStyle() {
  world ??= worldDefaults({
    labelMode: setting("labelMode"),
    noBackground: setting("noBackground"),
    constantSize: setting("constantSize"),
    constantScale: setting("constantScale"),
    minZoom: setting("minZoom"),
    preview: setting("preview"),
    numberFromName: setting("numberFromName")
  });
  return world;
}

/**
 * The world's categories.
 * @returns {{id: string, name: string, icon: string, color: string}[]}
 */
export function categoryList() {
  categories ??= cleanCategories(setting("categories"));
  return categories;
}

/**
 * One category by id.
 * @param {string} id
 * @returns {{id: string, name: string, icon: string, color: string}|null}
 */
export function categoryById(id) {
  return id ? (categoryList().find(c => c.id === id) ?? null) : null;
}

/**
 * The categories this user hid for themselves.
 * @returns {Set<string>}
 */
export function hiddenCategories() {
  hidden ??= new Set(setting("hiddenCategories") ?? []);
  return hidden;
}

/**
 * Hide or show a category for this user.
 * @param {string} id
 * @param {boolean} hide
 */
export async function setCategoryHidden(id, hide) {
  const next = new Set(hiddenCategories());
  if ( hide ) next.add(id);
  else next.delete(id);
  await game.settings.set(MODULE_ID, "hiddenCategories", [...next]);
}

/**
 * The layers the viewed scene names, and those this user switched off there. Cached per scene.
 * @param {Scene|null} [scene]
 * @returns {{named: boolean, layers: object[], off: Set<string>}}
 */
export function sceneLayerState(scene = globalThis.canvas?.scene ?? null) {
  if ( !scene ) return {named: false, layers: [], off: new Set()};
  if ( layerCache.has(scene.id) ) return layerCache.get(scene.id);
  const layers = cleanLayers(scene.getFlag?.(MODULE_ID, "layers") ?? scene.flags?.[MODULE_ID]?.layers);
  const chosen = setting("layerState")?.[scene.id]?.off;
  const state = {named: layers.length > 0, layers, off: offLayers(layers, chosen, game.user.isGM)};
  layerCache.set(scene.id, state);
  return state;
}

/**
 * Is a pin or area hidden on the viewed scene by its layers?
 * @param {object} flags   The module's flags
 * @returns {boolean}
 */
export function layerOff(flags) {
  const {layers, off} = sceneLayerState();
  return offByLayers(flags, layers, off);
}

/**
 * Store which layers of a scene this user switched off.
 * @param {string} sceneId
 * @param {Iterable<string>} off
 */
export async function setLayersOff(sceneId, off) {
  const all = foundry.utils.deepClone(setting("layerState") ?? {});
  all[sceneId] = {...(all[sceneId] ?? {}), off: [...off]};
  await game.settings.set(MODULE_ID, "layerState", all);
}

/**
 * Did this user close the layers of a scene that opens them by itself?
 * @param {string} sceneId
 * @returns {boolean}
 */
export function layersClosed(sceneId) {
  return setting("layerState")?.[sceneId]?.closed === true;
}

/**
 * Remember that the layers window of a scene was closed or opened by hand.
 * @param {string} sceneId
 * @param {boolean} closed
 */
export async function setLayersClosed(sceneId, closed) {
  const all = foundry.utils.deepClone(setting("layerState") ?? {});
  if ( (all[sceneId]?.closed === true) === closed ) return;
  all[sceneId] = {...(all[sceneId] ?? {}), closed};
  await game.settings.set(MODULE_ID, "layerState", all);
}

/**
 * The texts of this user's private pins in this world, by note id. They live in this browser only.
 * @returns {Record<string, {name: string, text: string}>}
 */
export function privatePins() {
  privateData ??= foundry.utils.deepClone(setting("privatePins")?.[game.world.id] ?? {});
  return privateData;
}

/**
 * Store the text of one private pin on this device, or remove it.
 * @param {string} noteId
 * @param {{name: string, text: string}|null} data
 */
export async function savePrivatePin(noteId, data) {
  const all = foundry.utils.deepClone(setting("privatePins") ?? {});
  const mine = all[game.world.id] ??= {};
  if ( data ) mine[noteId] = {name: String(data.name ?? ""), text: String(data.text ?? "")};
  else delete mine[noteId];
  if ( !Object.keys(mine).length ) delete all[game.world.id];
  await game.settings.set(MODULE_ID, "privatePins", all);
}

/**
 * The pins this client discovered a moment ago and reported to the GM. They show at once, before the GM's write
 * arrives. Cleared when the scene changes.
 * @type {Set<string>}
 */
export const localFound = new Set();
