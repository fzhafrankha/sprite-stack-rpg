import Phaser from "phaser";
import { bindControls } from "./input/bindings";
import { InputState } from "./input/InputState";

new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: 480,
  height: 270,
  pixelArt: true,
  backgroundColor: "#1a1c2c",
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
});

const controls = document.getElementById("controls");
if (!controls) throw new Error("Missing #controls element");
bindControls(controls, new InputState(), () => "auto");
