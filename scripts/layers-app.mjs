/**
 * The layers window: show or hide whole groups of pins and areas on the viewed scene with one click, like the layers
 * of a map. A scene that names its layers (flag `layers`) gets those, every other scene one layer per category. Each
 * user chooses for themselves, the GM can show the own choice to everybody. A scene with the flag `layersOpen` opens
 * the window by itself until the user closes it there.
 */

import {MODULE_ID, SOCKET, TEMPLATES, addSettingsGear, flagsOf, isShown, setting, t} from "./config.mjs";
import {categoryLayers, countLayers} from "./layer-logic.mjs";
import {pinVisible} from "./visibility.mjs";
import {visibleAreas} from "./areas.mjs";
import {categoryList, hiddenCategories, layersClosed, sceneLayerState, setLayersClosed, setLayersOff}
  from "./state.mjs";

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

/** The id of the window. */
const APP_ID = "smp-layers";

/** The id of the button on the map that opens the window. */
const BUTTON_ID = "smp-layers-open";

/**
 * A scene that names its layers keeps a button on the screen while the window is closed. It sits above the scene
 * navigation, which moves down for it, so it never lies over another element.
 * @param {boolean} [windowOpen]   Is the window shown right now?
 */
function syncLayerButton(windowOpen = isShown(foundry.applications.instances.get(APP_ID))) {
  const column = document.getElementById("ui-left-column-2");
  const wanted = !!column && !windowOpen && !!canvas?.ready && !!canvas.scene && sceneLayerState(canvas.scene).named;
  let button = document.getElementById(BUTTON_ID);
  if ( !wanted ) return button?.remove();
  if ( !button ) {
    button = document.createElement("button");
    button.type = "button";
    button.id = BUTTON_ID;
    button.addEventListener("click", () => openLayers());
    column.prepend(button);
  }
  button.innerHTML = `<i class="fa-solid fa-layer-group" inert></i><span></span>`;
  button.querySelector("span").textContent = t("SMP.Layers.title");
}

/**
 * The layers of the viewed scene as this user sees them.
 * @returns {{named: boolean, layers: object[], off: Set<string>, counts: Map<string, number>}}
 */
function currentLayers() {
  const scene = canvas?.ready ? canvas.scene : null;
  if ( !scene ) return {named: false, layers: [], off: new Set(), counts: new Map()};
  const flagList = [...scene.notes.contents.filter(doc => pinVisible(doc)), ...visibleAreas()].map(doc => flagsOf(doc));
  const state = sceneLayerState(scene);
  if ( state.named ) {
    const layers = state.layers.filter(l => game.user.isGM || !l.gm);
    return {named: true, layers, off: state.off, counts: countLayers(flagList, layers)};
  }
  const present = new Set(flagList.map(f => f.category).filter(Boolean));
  const layers = categoryLayers(categoryList(), present);
  const hidden = hiddenCategories();
  return {named: false, layers, off: new Set(layers.filter(l => hidden.has(l.id)).map(l => l.id)),
    counts: countLayers(flagList, layers)};
}

/**
 * Switch layers on or off for this user.
 * @param {(off: Set<string>, layers: object[]) => Set<string>} change   Returns the new set of layers that are off
 */
async function changeLayers(change) {
  const scene = canvas?.scene;
  if ( !scene ) return;
  const {named, layers, off} = currentLayers();
  const next = change(new Set(off), layers);
  if ( named ) {
    // the layers for the GM only stay off for players anyway, keep the stored choice clean
    await setLayersOff(scene.id, [...next].filter(id => layers.some(l => l.id === id)));
    return;
  }
  const hidden = new Set(hiddenCategories());
  for ( const layer of layers ) {
    if ( next.has(layer.id) ) hidden.add(layer.id);
    else hidden.delete(layer.id);
  }
  await game.settings.set(MODULE_ID, "hiddenCategories", [...hidden]);
}

export class LayersApp extends HandlebarsApplicationMixin(ApplicationV2) {
  /** @override */
  static DEFAULT_OPTIONS = {
    id: APP_ID,
    classes: ["smp-app", "smp-layers"],
    tag: "section",
    window: {title: "SMP.Layers.title", icon: "fa-solid fa-layer-group", resizable: false},
    position: {width: 300, height: "auto", left: 115, top: 70},
    actions: {
      toggle: LayersApp.#onToggle,
      solo: LayersApp.#onSolo,
      all: LayersApp.#onAll,
      none: LayersApp.#onNone,
      reset: LayersApp.#onReset,
      share: LayersApp.#onShare
    }
  };

  /** @override */
  static PARTS = {main: {template: `${TEMPLATES}/layers.hbs`, scrollable: [".smp-layer-list"]}};

  /** @override */
  get title() {
    return t("SMP.Layers.title");
  }

  /** @override */
  async _prepareContext() {
    const {named, layers, off, counts} = currentLayers();
    const categories = new Map(categoryList().map(c => [c.id, c]));
    return {
      layers: layers.map(l => {
        const first = categories.get(l.categories[0]);
        return {id: l.id, name: l.name, off: off.has(l.id), gm: l.gm, count: counts.get(l.id) ?? 0,
          icon: l.icon || first?.icon || "", color: l.color || first?.color || "#9c3b22"};
      }),
      empty: !layers.length,
      named,
      isGM: game.user.isGM,
      text: {
        empty: t("SMP.Layers.empty"),
        all: t("SMP.Layers.all"),
        none: t("SMP.Layers.none"),
        reset: t("SMP.Layers.reset"),
        resetHint: t("SMP.Layers.resetHint"),
        share: t("SMP.Layers.share"),
        shareHint: t("SMP.Layers.shareHint"),
        solo: t("SMP.Layers.solo"),
        gm: t("SMP.Layers.gm"),
        show: t("SMP.Layers.show"),
        hide: t("SMP.Layers.hide")
      }
    };
  }

  /** @override */
  async _renderFrame(options) {
    const frame = await super._renderFrame(options);
    addSettingsGear(frame);
    return frame;
  }

  /** @override */
  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    // beside the scene navigation, so the window covers neither the tools nor the scenes
    const column = document.getElementById("ui-left-column-2")?.getBoundingClientRect();
    if ( column?.width ) this.setPosition({left: Math.round(column.right) + 8, top: Math.round(column.top)});
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    this.element.dataset.smpTheme = setting("theme");
    syncLayerButton(true);
  }

  /** @override */
  _onClose(options) {
    super._onClose(options);
    syncLayerButton(false);
    const scene = canvas?.scene;
    // closed by hand on a scene that opens its layers by itself: stay closed there
    if ( scene?.getFlag(MODULE_ID, "layersOpen") && !options?.sceneChange ) {
      setLayersClosed(scene.id, true).catch(err => console.warn(`${MODULE_ID} | Could not store the layers`, err));
    }
  }

  static async #onToggle(event, target) {
    const id = target.dataset.id;
    await changeLayers(off => {
      if ( off.has(id) ) off.delete(id);
      else off.add(id);
      return off;
    });
  }

  static async #onSolo(event, target) {
    const id = target.dataset.id;
    await changeLayers((off, layers) => new Set(layers.filter(l => l.id !== id).map(l => l.id)));
  }

  static async #onAll() {
    await changeLayers(() => new Set());
  }

  static async #onNone() {
    await changeLayers((off, layers) => new Set(layers.map(l => l.id)));
  }

  static async #onReset() {
    const scene = canvas?.scene;
    if ( !scene ) return;
    await changeLayers((off, layers) => new Set(layers.filter(l => !l.on).map(l => l.id)));
  }

  static #onShare() {
    const scene = canvas?.scene;
    if ( !scene || !game.user.isGM ) return;
    const {named, layers, off} = currentLayers();
    game.socket.emit(SOCKET, {type: "layersShow", scene: scene.id, named, off: [...off],
      on: layers.filter(l => !off.has(l.id)).map(l => l.id)});
    ui.notifications.info(t("SMP.Layers.shared"));
  }
}

/**
 * Open the layers window (by hand: a scene that opens it by itself remembers that it is wanted again).
 * @returns {Promise<LayersApp>}
 */
export async function openLayers() {
  const scene = canvas?.scene;
  if ( scene ) await setLayersClosed(scene.id, false);
  autoOpened = false;
  const app = foundry.applications.instances.get(APP_ID) ?? new LayersApp();
  await app.render({force: true});
  return app;
}

let redrawTimer = 0;

/** Did the layers window open by itself for the scene (not by a click)? */
let autoOpened = false;

/** Does the window wait until First Table is done with a new player? */
let waiting = false;

/**
 * A new player who is greeted by First Table gets one thing at a time: the layers open once its card is gone.
 * @returns {boolean}   Whether the window has to wait
 */
function guided() {
  const tour = game.modules.get("sephrals-first-table");
  if ( !tour?.active || !tour.api?.isGuiding?.() ) return false;
  if ( !waiting ) {
    waiting = true;
    Hooks.once("sephrals-first-table.free", () => {
      waiting = false;
      sceneLayers();
    });
  }
  return true;
}

/** Redraw the layers window when it is open. */
export function refreshLayers() {
  clearTimeout(redrawTimer);
  redrawTimer = setTimeout(() => {
    const app = foundry.applications.instances.get(APP_ID);
    if ( isShown(app) ) app.render();
  }, 120);
}

/**
 * The canvas shows another scene: open the layers by themselves where the scene asks for it, close them where it
 * does not and the window was opened that way.
 */
export function sceneLayers() {
  const scene = canvas?.scene;
  const app = foundry.applications.instances.get(APP_ID);
  const wanted = !!scene?.getFlag(MODULE_ID, "layersOpen") && !layersClosed(scene.id) && !guided();
  if ( wanted ) {
    autoOpened = true;
    const open = app ?? new LayersApp();
    open.render({force: true}).catch(err => console.warn(`${MODULE_ID} | Could not open the layers`, err));
  } else if ( isShown(app) ) {
    // a window that opened by itself goes with its scene, one opened by hand stays
    if ( autoOpened ) app.close({sceneChange: true});
    else app.render();
    autoOpened = false;
  } else autoOpened = false;
  // a window that is about to open takes the button away when it renders
  syncLayerButton(wanted || isShown(foundry.applications.instances.get(APP_ID)));
}

/**
 * Players take the layers the GM shows them. Call once in "ready".
 */
export function registerLayerSocket() {
  game.socket.on(SOCKET, (message, senderId) => {
    if ( (message?.type !== "layersShow") || game.user.isGM || !game.users.get(senderId)?.isGM ) return;
    const sceneId = String(message.scene ?? "");
    if ( !game.scenes.get(sceneId) ) return;
    const ids = list => (Array.isArray(list) ? list : []).map(String).slice(0, 200);
    if ( message.named ) {
      setLayersOff(sceneId, ids(message.off)).catch(err => console.warn(`${MODULE_ID} | Could not store the layers`, err));
      return;
    }
    const hidden = new Set(hiddenCategories());
    for ( const id of ids(message.off) ) hidden.add(id);
    for ( const id of ids(message.on) ) hidden.delete(id);
    game.settings.set(MODULE_ID, "hiddenCategories", [...hidden])
      .catch(err => console.warn(`${MODULE_ID} | Could not store the categories`, err));
  });
}
