import test from "node:test";
import assert from "node:assert/strict";
import { CbxAudioEngine, onStageReady } from "../src/audio-engine.js";

function frameQueue(t) {
  const pending = new Map();
  let id = 0;
  t.mock.method(globalThis, "setTimeout", () => 0);
  globalThis.requestAnimationFrame = fn => { pending.set(++id, fn); return id; };
  globalThis.cancelAnimationFrame = id => pending.delete(id);
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  return async () => {
    await new Promise(resolve => setImmediate(resolve));
    const callbacks = Array.from(pending.values());
    pending.clear();
    callbacks.forEach(fn => fn());
  };
}

test("el golpe espera a la imagen y al audio y arranca con la transición", async t => {
  const paint = frameQueue(t);
  const image = Promise.withResolvers(), sound = Promise.withResolvers();
  const anim = { playState: "running", pause() { this.playState = "paused"; }, play() { this.playState = "running"; } };
  const stage = {
    style: {},
    querySelectorAll: () => [{ decode: () => image.promise }],
    getAnimations: () => [anim],
  };
  const hits = [];
  onStageReady(stage, [sound.promise], () => hits.push([stage.style.visibility, anim.playState]));
  assert.equal(anim.playState, "paused");
  sound.resolve();
  await paint();
  assert.equal(stage.style.visibility, "hidden");
  assert.deepEqual(hits, []);
  image.resolve();
  await paint();
  assert.deepEqual(hits, [["", "running"]]);
});

test("al cambiar de viñeta o repintar no se arrastra un golpe de la vista anterior", async t => {
  const paint = frameQueue(t);
  const sound = Promise.withResolvers();
  const stage = { style: {}, querySelectorAll: () => [] };
  const hits = [];
  const bind = name => onStageReady(stage, [sound.promise], () => hits.push(name));
  const skip = bind("anterior");
  skip();
  const redraw = bind("primera vista");
  sound.resolve();
  await new Promise(resolve => setImmediate(resolve));
  redraw();
  bind("actual");
  await paint();
  await paint();
  assert.deepEqual(hits, ["actual"]);
});

test("la precarga de un efecto se comparte por pestaña y solo suena al reproducir", async t => {
  const engine = new CbxAudioEngine();
  const plays = [];
  let loads = 0;
  t.mock.method(globalThis, "fetch", async () => {
    ++loads;
    return new Response(new Uint8Array([0]), { headers: { "content-length": "1" } });
  });
  engine.ctx = {
    async decodeAudioData(bytes) { return bytes; },
    createBufferSource: () => ({ connect() {}, start() { plays.push(this.buffer); } }),
    createGain: () => ({ gain: {}, connect() {} }),
  };
  const pending = engine.prepareEffect("a", "golpe.mp3");
  assert.equal(pending, engine.prepareEffect("a", "golpe.mp3"));
  await Promise.all([pending, engine.prepareEffect("b", "golpe.mp3")]);
  assert.equal(loads, 2);
  assert.equal(plays.length, 0);
  engine.playSpotSfx("a", "golpe.mp3");
  engine.playSpotSfx("b", "golpe.mp3");
  assert.equal(plays.length, 2);
  assert.notEqual(plays[0], plays[1]);
  engine.stopTab("a");
  await engine.prepareEffect("a", "golpe.mp3");
  await engine.prepareEffect("b", "golpe.mp3");
  assert.equal(loads, 3);
});
