import Phaser from "phaser";
import { BIOME_ART } from "../art/environment";
import { actorAt, captionAt, curtainAt, CUTSCENE, CUTSCENES, CutscenePlayer, depthOf, walkedAt, type CutActor, type CutsceneDef } from "../data/cutscenes";
import { next } from "../flow/flow";
import { clampDelta } from "../game/time";
import { DEPTH } from "../render/depth";
import { FRAME } from "../render/levelLayers";
import { ANGLE_STEPS, angleToStep, bakedSize, poseCount, walkPose } from "../stack/math";
import { MODELS } from "../stack/models";
import type { App } from "../types/app";
import type { Screen } from "../types/flow";
import type { BiomeArt } from "../types/level";
import { addBackdrop, type ParallaxLayer } from "./MenuScene";

/** Keys that skip a scene. */
const SKIP_KEYS = new Set(["Escape", "Enter", "Space"]);

/** Plays one cutscene from `data/cutscenes.ts`, then moves on to the screen after it. */
export class CutsceneScene extends Phaser.Scene {
  private screen: Screen = { kind: "title" };
  private player: CutscenePlayer | null = null;
  private layers: ParallaxLayer[] = [];
  private actors: Phaser.GameObjects.Image[] = [];
  private planks: Phaser.GameObjects.Image[] = [];
  private curtain: Phaser.GameObjects.Rectangle | null = null;
  private caption: HTMLElement | null = null;
  private skipButton: HTMLButtonElement | null = null;
  private shownCaption = "";
  private reduced = false;

  constructor(private readonly app: App) {
    super("cutscene");
  }

  init(data: { screen: Screen }): void {
    this.screen = data.screen;
  }

  create(): void {
    if (this.screen.kind !== "cutscene") {
      this.app.go(next(this.screen, { type: "done" }, this.app.save));
      return;
    }
    // The scene instance is reused: everything, including the done-once guard, starts over here.
    const def = CUTSCENES[this.screen.id];
    this.reduced = this.app.save.settings.reducedMotion;
    this.shownCaption = "";
    this.player = new CutscenePlayer(def, () => this.finish());
    this.layers = addBackdrop(this, def.biome);
    const art = BIOME_ART[def.biome];
    this.buildGround(def, art);
    this.actors = def.actors.map((actor) =>
      this.add
        .image(0, 0, `${actor.model}-stack`, 0)
        .setOrigin(0.5, bakedSize(MODELS[actor.model]).originY)
        .setVisible(false)
        .setTint(actor.tint ?? 0xffffff),
    );
    // Over every actor; the caption and Skip are HTML, so they stay readable in the dark.
    this.curtain = this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0).setOrigin(0, 0).setDepth(Number.MAX_SAFE_INTEGER).setAlpha(0);
    this.buildOverlay();
    if (!this.reduced) this.cameras.main.fadeIn(CUTSCENE.fadeInMs);
    this.events.once("shutdown", () => this.teardown());
  }

  override update(_time: number, delta: number): void {
    const player = this.player;
    if (!player || player.finished) return;
    player.update(clampDelta(delta));
    // update() may have ended the scene, and the router has already swapped it out.
    if (player.finished) return;
    const t = player.timeMs;
    const { def } = player;
    // The camera follows the action: the backdrop slides, the actors do not.
    const drift = this.reduced ? 0 : (def.pan * t) / def.durationMs;
    for (const { sprite, factor } of this.layers) sprite.tilePositionX = drift * factor;
    def.actors.forEach((actor, i) => this.place(this.actors[i]!, actor, t));
    def.gorge?.planks.forEach((plank, i) => {
      const at = actorAt(plank, t)!;
      this.planks[i]!.setPosition(Math.round(at.x), Math.round(at.y - at.z)).setAlpha(at.a);
    });
    const { color, alpha } = curtainAt(def, t, this.app.save.settings);
    this.curtain?.setFillStyle(color).setAlpha(alpha);
    if (this.skipButton && t >= CUTSCENE.skipGraceMs) this.skipButton.removeAttribute("aria-disabled");
    const text = captionAt(def, t);
    if (text !== this.shownCaption && this.caption) this.caption.textContent = this.shownCaption = text;
  }

  /** The ground strip and, in a scene that has one, the gorge cut into it and the planks over it. */
  private buildGround({ gorge }: CutsceneDef, art: BiomeArt): void {
    const { width, height } = this.scale;
    const { groundY } = CUTSCENE;
    const deep = height - groundY;
    const strip = (key: string, x: number, w: number, h: number): void => {
      this.add.tileSprite(x, groundY, w, h, key, 0).setOrigin(0, 0).setDepth(DEPTH.GROUND);
    };
    const fill = (x: number, w: number, color: number): void => {
      this.add.rectangle(x, groundY, w, deep, color).setOrigin(0, 0).setDepth(DEPTH.GROUND);
    };
    this.planks = [];
    if (!gorge) {
      strip(art.ground, 0, width, deep);
      return;
    }
    const end = gorge.x + gorge.w;
    strip(art.ground, 0, gorge.x, deep);
    strip(art.ground, end, width - end, deep);
    // The dark below, the far wall at its top and an earth edge down each side.
    fill(gorge.x, gorge.w, CUTSCENE.gorgeDark);
    strip(art.cliff, gorge.x, gorge.w, CUTSCENE.plankPx);
    fill(gorge.x, CUTSCENE.gorgeEdgePx, CUTSCENE.gorgeEdge);
    fill(end - CUTSCENE.gorgeEdgePx, CUTSCENE.gorgeEdgePx, CUTSCENE.gorgeEdge);
    this.planks = gorge.planks.map(() => this.add.image(0, 0, art.ground, FRAME.bridge).setDepth(groundY));
  }

  private place(image: Phaser.GameObjects.Image, actor: CutActor, t: number): void {
    const at = actorAt(actor, t);
    image.setVisible(at !== null && at.a > 0);
    if (!at) return;
    const model = MODELS[actor.model];
    const moving = walkedAt(actor, t) - walkedAt(actor, t - CUTSCENE.moveWindowMs) > CUTSCENE.moveEpsilonPx;
    const pose = poseCount(model) > 1 && moving ? walkPose(walkedAt(actor, t), CUTSCENE.posePx) : 0;
    image
      .setPosition(Math.round(at.x), Math.round(at.y - at.z))
      .setFrame(pose * ANGLE_STEPS + angleToStep(at.facing))
      .setDepth(depthOf(actor, at))
      .setAlpha(at.a);
  }

  /** The caption line and the Skip button, over the canvas. */
  private buildOverlay(): void {
    const root = document.getElementById("screen");
    if (!root) return;
    const box = root.ownerDocument.createElement("div");
    box.className = "cutscene";
    const caption = box.appendChild(root.ownerDocument.createElement("p"));
    caption.className = "caption";
    // Read out as it changes, for players who cannot see the scene.
    caption.setAttribute("aria-live", "polite");
    const skip = box.appendChild(root.ownerDocument.createElement("button"));
    skip.type = "button";
    skip.className = "skip";
    skip.textContent = "Skip";
    // Shows as dimmed until Skip works; it stays focusable.
    skip.setAttribute("aria-disabled", "true");
    skip.addEventListener("click", () => this.player?.skip());
    this.skipButton = skip;
    root.appendChild(box);
    skip.focus({ preventScroll: true });
    this.caption = caption;
    window.addEventListener("keydown", this.onKey, { capture: true });
    this.events.once("shutdown", () => box.remove());
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    // Paused under a panel: the keys are the panel's.
    if (!this.sys.isActive()) return;
    if (!SKIP_KEYS.has(e.code === "Space" ? "Space" : e.key)) return;
    // A held key repeats: only a fresh press skips, so it cannot run on into the next screen.
    // Nothing after this sees the key, so the controls cannot press it again after finish() reset them.
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) this.player?.skip();
  };

  private finish(): void {
    // The skip key must not reach the level as an attack or a pause.
    this.app.controls.reset();
    this.app.go(next(this.screen, { type: "done" }, this.app.save));
  }

  private teardown(): void {
    window.removeEventListener("keydown", this.onKey, { capture: true });
    this.curtain = null;
    this.caption = null;
    this.skipButton = null;
    this.player = null;
  }
}
