import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Body } from "./actor";
import type { ShopKind } from "../shops";
import { auntyLooks, bulbLook, cardLook, haloLook, paint, paintLook, plain, plateLook, rayLook, streetLook, turning, type Pictures, type Plate, type Turning } from "./looks";
import { POSES } from "./poses";

/** Where the owner stands. Slopes say how much of the shop fits in the picture. */
export type Shot = { z: number; y: number; half: number; /** Share of the height that is above eye level. */ over: number };

/** The camera's places. It drifts from one to the next like a game's does. */
export const SHOTS = {
  /** Deep in the shop, looking at the closed shutter. */
  back: { z: 3.35, y: 1.6, half: 0.37, over: 0.51 },
  /** Before the talk, on a phone: the opening sits high, above the form. */
  home: { z: 2.75, y: 1.58, half: 0.33, over: 0.2 },
  /** Before the talk, on a laptop. */
  front: { z: 2.75, y: 1.58, half: 0.335, over: 0.45 },
  /** The whole opening, while she comes in from the street. */
  wide: { z: 2.3, y: 1.58, half: 0.335, over: 0.47 },
  /** Across the counter. */
  talk: { z: 1.74, y: 1.55, half: 0.235, over: 0.47 },
  /** A step back, while the owner answers. */
  hear: { z: 1.8, y: 1.55, half: 0.272, over: 0.47 },
} satisfies Record<string, Shot>;

export const mixShots = (a: Shot, b: Shot, t: number): Shot => ({
  z: a.z + (b.z - a.z) * t,
  y: a.y + (b.y - a.y) * t,
  half: a.half + (b.half - a.half) * t,
  over: a.over + (b.over - a.over) * t,
});

export type View = {
  width: number;
  height: number;
  shot: Shot;
  /** Moves the picture on the frame, as a share of its width and height. */
  shift?: [number, number];
  /** 0 is closed, 1 is up. */
  open: number;
  /** The owner's voice, 0 to 1. The fairy lights and the bulb follow it. */
  voice: number;
  time: number;
  /** Only her, with nothing behind, to stand in front of the owner's photo. */
  alone?: boolean;
  /** Nobody in the picture yet. */
  empty?: boolean;
  /** Where the owner's head is, in metres off the middle. Near things move more than far ones. */
  look?: [number, number];
};

export type Loader = {
  model: (name: string) => Promise<GLTF>;
  picture: (name: string) => Promise<THREE.Texture>;
};

const EYE: [number, number, number] = [0, 1.56, 1.72];
const PLATES: Record<"street" | "awning" | "frame" | "counter" | "inside", Plate> = {
  street: { from: EYE, half: 0.4, up: 0.32, down: 0.56 },
  awning: { from: EYE, half: 0.5, up: 0.72, down: -0.02 },
  frame: { from: EYE, half: 0.62, up: 0.82, down: 0.42 },
  counter: { from: EYE, half: 0.66, up: -0.14, down: 0.7175 },
  inside: { from: [0, 1.6, 3.4], half: 0.46, up: 0.69, down: 0.69 },
};
/** The pictures that change with the goods. The street, the shutter and she are the same in every shop. */
const GOODS = ["frame", "counter", "awning", "inside"] as const;
type Goods = Record<(typeof GOODS)[number], Turning>;
/** The wall above and beside the opening, in the colour its picture ends with. */
const WALLS: Record<ShopKind, string> = {
  general: "#1f7a68",
  clothes: "#c58a36",
  jewellery: "#7f1d2e",
  sweets: "#c28286",
  phones: "#2c6ea7",
  tea: "#557b41",
  bags: "#c86a32",
};
/** Seconds for one shop to become another. */
const TURN = 0.7;
/** What throws a shadow worth seeing. The rest only costs time. */
const CASTS = /^(face|hair|pallu|arms|blouse|gajra|gold|bangle|earring)/;
/** The top of the counter, in metres. */
const COUNTER = 1.02;
/** The road lies a few steps below the shop, and the houses stand across it. */
const ROAD = -1.05;
const ACROSS = -13;
const FEET = 0.819;

/** A flat rectangle from its corner points. */
function quad(a: number[], b: number[], c: number[], d: number[]) {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3));
  shape.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  return shape;
}
/** An upright rectangle facing the owner. */
const wall = (z: number, x: number, low: number, high: number) => quad([-x, low, z], [x, low, z], [x, high, z], [-x, high, z]);

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** The shop, the street and her. One of these draws both the page and the saved video. */
export class World {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera();
  private light = { value: new THREE.Color(1, 1, 1) };
  private indoor = { value: new THREE.Color(1, 1, 1) };
  private set = new THREE.Group();
  private aunty!: THREE.Object3D;
  private bones = new Map<string, THREE.Object3D>();
  private morphs: { on: number[]; names: Record<string, number> }[] = [];
  private eyes: THREE.Object3D[] = [];
  private earrings: THREE.Object3D[] = [];
  private pose = new Map<string, [THREE.Quaternion, THREE.Quaternion]>();
  private roller!: THREE.Mesh;
  private rays!: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private bulbs!: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private lamp!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private halo!: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private auto!: THREE.Mesh;
  private street!: THREE.ShaderMaterial;
  private shadows: THREE.Mesh[] = [];
  private key = new THREE.DirectionalLight("#fff0dc", 2.1);
  private sun = new THREE.DirectionalLight("#ffe2b0", 2.6);
  private glow = new THREE.PointLight("#ffb45a", 0, 3, 1.6);
  private goods!: Goods;
  private turned = { value: 0 };
  private wall = { value: paint(WALLS.general) };
  /** The shop on show, the one asked for last, and the one the scene is turning into. */
  private kind: ShopKind = "general";
  private wanted: ShopKind = "general";
  private coming: { kind: ShopKind; from: THREE.Color } | null = null;
  private through = 0;
  private heard: number[] = [];
  private heardAt = -1;
  private count = 0;

  private constructor(
    private renderer: THREE.WebGLRenderer,
    private load: Loader,
  ) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(0x000000, 0);
    renderer.info.autoReset = true;
  }

  static async build(renderer: THREE.WebGLRenderer, load: Loader): Promise<World> {
    const world = new World(renderer, load);
    const names = ["skin", "skin-normal", "skin-rough", "sari", "sari-metal", "hair", "hair-normal", "eye"] as const;
    const plates = ["street", "soft", "awning", "frame", "counter", "inside", "roller", "auto", "env"] as const;
    const [model, pictures, views] = await Promise.all([
      load.model("aunty"),
      Promise.all(names.map((n) => load.picture(n))),
      Promise.all(plates.map((n) => load.picture(n))),
    ]);
    world.dress(model, Object.fromEntries(names.map((n, i) => [n, pictures[i]])) as Pictures);
    world.furnish(Object.fromEntries(plates.map((n, i) => [n, views[i]])) as Record<(typeof plates)[number], THREE.Texture>);
    return world;
  }

  get canvas() {
    return this.renderer.domElement;
  }

  private dress(model: GLTF, pictures: Pictures) {
    const looks = auntyLooks(pictures);
    this.aunty = model.scene;
    this.aunty.traverse((thing) => {
      this.bones.set(thing.name, thing);
      if (!(thing instanceof THREE.Mesh)) return;
      thing.material = looks[(thing.material as THREE.Material).name] ?? thing.material;
      thing.frustumCulled = false;
      thing.castShadow = CASTS.test(thing.name);
      thing.receiveShadow = true;
      if (thing.morphTargetInfluences) this.morphs.push({ on: thing.morphTargetInfluences, names: thing.morphTargetDictionary ?? {} });
    });
    this.eyes = ["eyeL", "eyeR"].map((n) => this.bones.get(n)!);
    this.earrings = ["earringL", "earringR"].map((n) => this.bones.get(n)!);
    for (const pose of Object.values(POSES)) {
      for (const bone of Object.keys(pose)) if (!this.pose.has(bone)) this.pose.set(bone, [new THREE.Quaternion(), new THREE.Quaternion()]);
    }
    this.scene.add(this.aunty);

    this.key.position.set(0.75, 2.75, 2.5);
    this.key.target.position.set(0, 1.35, 0);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.radius = 5;
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.012;
    const s = this.key.shadow.camera;
    [s.left, s.right, s.top, s.bottom, s.near, s.far] = [-0.75, 0.75, 0.75, -0.75, 0.8, 5];
    this.sun.position.set(-2.2, 3, -2.4);
    this.sun.target.position.set(0, 1.2, 0);
    this.glow.position.set(0, 1.95, 0.55);
    this.scene.add(this.key, this.key.target, this.sun, this.sun.target, this.glow);
  }

  private furnish(views: Record<string, THREE.Texture>) {
    const { light, indoor } = this;
    const add = (shape: THREE.BufferGeometry, look: THREE.Material, order: number) => {
      const mesh = new THREE.Mesh(shape, look);
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      this.set.add(mesh);
      return mesh;
    };
    this.street = streetLook(views.street!, views.soft!, PLATES.street, light);
    add(wall(ACROSS, 9, ROAD, 8), this.street, -10);
    add(quad([-9, ROAD, ACROSS], [9, ROAD, ACROSS], [9, ROAD, -0.3], [-9, ROAD, -0.3]), this.street, -10);
    this.auto = add(new THREE.PlaneGeometry(3.2, 2), cardLook(views.auto!, light), 0);
    this.goods = Object.fromEntries(GOODS.map((n) => [n, turning(plain(views[n]!), this.turned)])) as Goods;
    add(wall(-0.95, 1.7, 1.4, 3), plateLook(this.goods.awning, PLATES.awning, light), 1);
    this.roller = add(new THREE.PlaneGeometry(1.5, 2.4375), cardLook(views.roller!, { value: new THREE.Color(1, 0.94, 0.86) }, { top: 2.4 }), 3);
    const frame = plateLook(this.goods.frame, PLATES.frame, indoor);
    // Plain wall all round, where the frame's own picture ends.
    const painted = paintLook(this.wall, indoor);
    for (const s of [-1, 1]) add(quad([s * 0.88, 0.5, 0.15], [s * 1.5, 0.5, 0.15], [s * 1.5, 3, 0.15], [s * 0.88, 3, 0.15]), painted, 3.5);
    add(wall(0.15, 1.5, 2.7, 3), painted, 3.5);
    add(wall(0.16, 1.1, 0.6, 2.95), frame, 4);

    const inside = plateLook(this.goods.inside, PLATES.inside, indoor, false, true);
    add(quad([-1.3, COUNTER, 0.98], [1.3, COUNTER, 0.98], [1.3, COUNTER, 0.295], [-1.3, COUNTER, 0.295]), inside, 5);
    const counter = plateLook(this.goods.counter, PLATES.counter, indoor);
    add(quad([-1.3, COUNTER, 0.98], [1.3, COUNTER, 0.98], [1.3, COUNTER, 0.295], [-1.3, COUNTER, 0.295]), counter, 6);
    add(wall(0.45, 1.3, COUNTER, 1.4), counter, 7);
    // Soft shade under her hands.
    const dark = new THREE.ShaderMaterial({
      uniforms: { power: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float power; varying vec2 vUv; void main() { float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(0.06, 0.02, 0.0, power * pow(max(0.0, 1.0 - d), 1.4)); }`,
      transparent: true,
      depthWrite: false,
    });
    for (let i = 0; i < 2; i++) {
      const shade = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24).rotateX(-Math.PI / 2), dark.clone());
      shade.position.y = COUNTER + 0.002;
      shade.renderOrder = 8;
      this.shadows.push(shade);
      this.set.add(shade);
    }

    for (const s of [-1, 1]) add(quad([s * 0.875, 0, 2.9], [s * 0.875, 0, 0.3], [s * 0.875, 2.88, 0.3], [s * 0.875, 2.88, 2.9]), inside, 9);
    add(quad([-1.1, 2.88, 0.3], [1.1, 2.88, 0.3], [1.1, 2.88, 2.9], [-1.1, 2.88, 2.9]), inside, 9);
    add(wall(0.97, 1.1, 0, COUNTER - 0.004), new THREE.MeshBasicMaterial({ color: "#1d0d06", toneMapped: false }), 8);
    add(wall(0.98, 1.1, 0, COUNTER), inside, 9);

    this.rays = add(quad([-0.72, 0.0, 1.9], [0.72, 0.0, 1.9], [0.72, 1.1, 0.22], [-0.72, 1.1, 0.22]), rayLook(), 10) as typeof this.rays;

    // Fairy lights: down both sides of the opening and across the top.
    const path = new THREE.CatmullRomCurve3(
      [[-0.7, 1.05], [-0.715, 1.5], [-0.7, 1.95], [-0.69, 2.27], [-0.45, 2.22], [-0.23, 2.27], [0, 2.215], [0.23, 2.27], [0.45, 2.22], [0.69, 2.27], [0.7, 1.95], [0.715, 1.5], [0.7, 1.05]].map(([x, y]) => new THREE.Vector3(x, y, 0.27)),
    );
    const count = 74;
    const points = path.getSpacedPoints(count - 1);
    const colours = ["#ffb52e", "#ff5a3c", "#ffd98a", "#ff8a1f", "#ff4f8b"].map((c) => new THREE.Color(c).convertLinearToSRGB());
    const shape = new THREE.BufferGeometry().setFromPoints(points);
    shape.setAttribute("order", new THREE.Float32BufferAttribute(points.map((_, i) => Math.abs(i / (count - 1) - 0.5) * 2), 1));
    shape.setAttribute("tint", new THREE.Float32BufferAttribute(points.flatMap((_, i) => colours[i % colours.length]!.toArray()), 3));
    this.bulbs = new THREE.Points(shape, bulbLook());
    this.bulbs.renderOrder = 11;
    this.bulbs.frustumCulled = false;
    this.set.add(this.bulbs);

    // The bare bulb over the counter.
    this.lamp = add(new THREE.SphereGeometry(0.034, 20, 14).scale(1, 1.25, 1), new THREE.MeshBasicMaterial({ color: "#fff0cf", toneMapped: false }), 12) as typeof this.lamp;
    this.lamp.position.set(0.33, 2.09, 0.95);
    const cord = add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.8).translate(0, 0.45, 0), new THREE.MeshBasicMaterial({ color: "#191512" }), 12);
    cord.position.copy(this.lamp.position);
    const cap = add(new THREE.CylinderGeometry(0.016, 0.02, 0.05).translate(0, 0.058, 0), new THREE.MeshBasicMaterial({ color: "#2a2320" }), 12);
    cap.position.copy(this.lamp.position);
    this.halo = add(new THREE.PlaneGeometry(1, 1), haloLook(), 13) as typeof this.halo;
    this.halo.position.copy(this.lamp.position);
    this.scene.add(this.set);

    // Her gold and her eyes mirror the same shop and street.
    const env = views.env!;
    env.mapping = THREE.EquirectangularReflectionMapping;
    env.colorSpace = THREE.SRGBColorSpace;
    env.needsUpdate = true;
    const maker = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = maker.fromEquirectangular(env).texture;
    this.scene.environmentRotation.y = 0;
    maker.dispose();
  }

  /** Puts another shop's goods on the shelves. Only the pictures of the shop in use are loaded and kept. */
  async stock(kind: ShopKind) {
    if (kind === this.wanted) return;
    this.wanted = kind;
    // The shop on show was asked for again before another one had come.
    if (kind === this.kind && !this.coming) return;
    const pictures: THREE.Texture[] = [];
    try {
      for (const picture of await Promise.all(GOODS.map((n) => this.load.picture(kind === "general" ? n : `${kind}-${n}`)))) pictures.push(plain(picture));
      for (const picture of pictures) {
        // One at a time, so the shop doesn't stutter while they go to the graphics chip.
        if (kind !== this.wanted) return pictures.forEach(drop);
        this.renderer.initTexture(picture);
        await new Promise((r) => setTimeout(r, 30));
      }
    } catch (error) {
      // No network: the shop stays as it is, and can be asked for again.
      pictures.forEach(drop);
      if (this.wanted === kind) this.wanted = this.coming?.kind ?? this.kind;
      throw error;
    }
    if (kind !== this.wanted) return pictures.forEach(drop);
    this.stocked();
    GOODS.forEach((n, i) => (this.goods[n].next.value = pictures[i]!));
    this.coming = { kind, from: this.wall.value.clone() };
    this.through = 0;
  }

  /** Ends the change from one shop to another at once, so a video never opens halfway through it. */
  stocked() {
    if (!this.coming) return;
    const { kind } = this.coming;
    for (const { map, next } of Object.values(this.goods)) {
      drop(map.value);
      map.value = next.value;
    }
    this.wall.value.copy(paint(WALLS[kind]));
    this.turned.value = 0;
    this.kind = kind;
    this.coming = null;
  }

  private turn(dt: number) {
    if (!this.coming) return;
    this.through = Math.min(1, this.through + dt / TURN);
    const eased = this.through * this.through * (3 - 2 * this.through);
    this.turned.value = Math.max(0.001, eased);
    this.wall.value.copy(this.coming.from).lerp(paint(WALLS[this.coming.kind]), eased);
    if (this.through === 1) this.stocked();
  }

  /** Puts her body the way the actor wants it. */
  private stand(body: Body, dt: number) {
    for (const { on, names } of this.morphs) for (const [name, value] of Object.entries(body.face)) if (names[name] !== undefined) on[names[name]!] = value;

    const goal = POSES[body.hands] as Record<string, THREE.QuaternionTuple>;
    const pull = dt > 0 ? 1 - Math.exp(-dt * body.handSpeed * 1.6) : 1;
    for (const [name, [first, second]] of this.pose) {
      // Two steps after each other, so a hand sets off gently and lands gently.
      q.fromArray(goal[name] ?? [0, 0, 0, 1]);
      first.slerp(q, pull);
      second.slerp(first, pull);
      this.bones.get(name)!.quaternion.copy(second);
    }
    const turn = (bone: string, axis: THREE.Vector3, angle: number) => this.bones.get(bone)!.quaternion.multiply(q.setFromAxisAngle(axis, angle));
    const lift = (bone: string, axis: THREE.Vector3, angle: number) => this.bones.get(bone)!.quaternion.premultiply(q.setFromAxisAngle(axis, angle));
    const { gait, stride, lean, breath, sway } = body;
    for (const bone of ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg"]) this.bones.get(bone)!.quaternion.identity();
    this.aunty.position.set(body.at[0] + sway * 0.012, FEET + body.at[1], body.at[2]);
    this.aunty.rotation.y = body.turn;
    turn("Hips", Z, sway * 0.02);
    turn("Spine", X, lean * 0.55);
    turn("Spine", Y, body.yaw * 0.12 - stride * gait * 0.07);
    turn("Spine1", X, lean * 0.45 + breath * 0.006);
    turn("Spine2", X, breath * 0.008);
    turn("Spine2", Z, -sway * 0.02);
    turn("Neck", Y, body.yaw * 0.4);
    turn("Neck", X, body.pitch * 0.45 - lean * 0.55);
    turn("Neck", Z, -body.roll * 0.45);
    turn("Head", Y, body.yaw * 0.6);
    turn("Head", X, body.pitch * 0.55 - lean * 0.35);
    turn("Head", Z, -body.roll * 0.55);
    // Leaning in, her hands stay on the counter.
    for (const side of ["Left", "Right"] as const) {
      const s = side === "Left" ? 1 : -1;
      lift(`${side}Arm`, X, -lean * 0.95 + breath * 0.006 - s * stride * gait * 0.42);
      if (body.hands !== "counter" || s < 0) lift(`${side}ForeArm`, X, -body.beat * (body.hands === "rest" || body.hands === "think" || body.hands === "namaste" ? 0 : 0.13));
      turn(`${side}UpLeg`, X, s * stride * gait * 0.42);
      turn(`${side}Leg`, X, Math.max(0, -s * stride) * gait * 0.5);
    }
    if (body.at[2] > -0.2) for (const side of ["Left", "Right"] as const) this.rest(side);
    for (const eye of this.eyes) eye.rotation.set(body.eyePitch, body.eyeYaw, 0, "YXZ");
    for (const ring of this.earrings) ring.rotation.set(body.jhumka[1] - body.pitch, 0, body.jhumka[0] + body.roll);
  }

  /** Keeps a hand on top of the counter instead of inside it. */
  private rest(side: "Left" | "Right") {
    const arm = this.bones.get(`${side}Arm`)!;
    const hand = this.bones.get(`${side}Hand`)!;
    const tip = this.bones.get(`${side}HandMiddle3`)!;
    for (let i = 0; i < 2; i++) {
      this.aunty.updateMatrixWorld(true);
      const from = arm.getWorldPosition(new THREE.Vector3());
      const wrist = hand.getWorldPosition(new THREE.Vector3());
      const end = tip.getWorldPosition(v);
      const into = COUNTER + 0.034 - Math.min(wrist.y - 0.012, end.y + 0.008);
      if (into <= 0 || end.z < 0.26) return;
      const angle = Math.min(0.5, into / Math.max(0.16, wrist.z - from.z));
      arm.quaternion.premultiply(q.setFromAxisAngle(X, -angle));
      hand.quaternion.premultiply(q.setFromAxisAngle(X, angle * 0.9));
    }
  }

  /** Draws one picture. The result stays on `canvas` until the next one. */
  draw(view: View, body: Body | null, dt: number): HTMLCanvasElement {
    const { width, height, shot, open, voice, time } = view;
    const [lookX, lookY] = view.look ?? [0, 0];
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== width || size.y !== height) this.renderer.setSize(width, height, false);

    this.turn(dt);
    if (body) this.stand(body, dt);
    this.aunty.visible = !!body && !view.empty;
    this.set.visible = !view.alone;
    this.remember(voice, time);

    // The shop is dim until the shutter lets the day in, and dims a little again while the owner talks.
    const day = open * open * (3 - 2 * open);
    const hush = 1 - Math.min(1, voice * 1.4) * 0.16;
    this.light.value.setScalar(hush);
    this.indoor.value.setRGB(0.5 + 0.5 * day, 0.42 + 0.58 * day, 0.34 + 0.66 * day).multiplyScalar(hush * (1 + voice * 0.12));
    this.key.intensity = 3.7 * (0.45 + 0.55 * day);
    this.sun.intensity = view.alone ? 2 : 2.8 * day;
    this.glow.intensity = view.alone ? 0 : 0.12 + voice * 1.5;
    this.scene.environmentIntensity = 0.95;

    if (!view.alone) {
      this.roller.visible = open < 1;
      this.roller.position.set(0, 1.21875 + open * 2.4, 0.12);
      this.rays.visible = open > 0 && open < 1;
      this.rays.material.uniforms.power!.value = Math.sin(Math.min(1, open * 1.5) * Math.PI) * 0.5;
      this.lamp.material.color.setRGB(1, 0.93 + voice * 0.07, 0.8 + voice * 0.2);
      this.halo.scale.setScalar(0.5 + voice * 0.5);
      this.halo.material.uniforms.power!.value = 0.5 + voice * 0.4;
      const round = (time + 1.5) % 17;
      this.auto.visible = open > 0.1 && round < 5;
      this.auto.position.set(-8.5 + round * 3.4, ROAD + 0.93 + Math.abs(Math.sin(time * 9)) * 0.012, -9.4);
      this.street.uniforms.time!.value = time;
      // Close up, the far side of the road goes a little soft, as through a lens.
      this.street.uniforms.blur!.value = Math.min(1, Math.max(0, (0.335 - shot.half) / 0.07)) * 0.75;
      const bulbs = this.bulbs.material.uniforms;
      for (let i = 0; i < 32; i++) (bulbs.level!.value as Float32Array)[i] = this.heard[this.heard.length - 1 - i] ?? 0;
      bulbs.time!.value = time;
      bulbs.size!.value = (width * 0.075) / (shot.half * 2);
      bulbs.rest!.value = 0.42;
      for (const [i, side] of (["Left", "Right"] as const).entries()) this.shade(this.shadows[i]!, side, !!body && !view.empty);
    }

    // The lens: how wide, and how much sits above the owner's eye level.
    const near = 0.05;
    const tall = (shot.half * 2 * height) / width;
    const [dx, dy] = view.shift ?? [0, 0];
    const left = (-shot.half - dx * shot.half * 2) * near;
    const top = (tall * shot.over + dy * tall) * near;
    this.camera.projectionMatrix.makePerspective(left, left + shot.half * 2 * near, top, top - tall * near, near, 40, this.camera.coordinateSystem);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    // A person never holds quite still.
    this.camera.position.set(lookX + Math.sin(time * 0.5) * 0.008, shot.y + lookY + Math.sin(time * 0.8 + 1) * 0.004, shot.z);
    this.camera.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement;
  }

  private shade(mesh: THREE.Mesh, side: "Left" | "Right", on: boolean) {
    const hand = this.bones.get(`${side}HandMiddle1`)!.getWorldPosition(v);
    mesh.position.x = hand.x;
    mesh.position.z = hand.z;
    const above = hand.y - COUNTER;
    (mesh.material as THREE.ShaderMaterial).uniforms.power!.value = on && hand.z > 0.24 ? Math.max(0, 0.75 - above * 5) : 0;
  }

  /** Keeps the last second of the voice, so it can run along the lights. */
  private remember(voice: number, time: number) {
    const now = Math.floor(time * 30);
    if (now < this.heardAt || now - this.heardAt > 30) this.heard = [];
    if (now === this.heardAt) return;
    this.heardAt = now;
    this.heard.push(voice);
    if (this.heard.length > 40) this.heard.shift();
  }

  /** Straight to a pose, for a still picture. */
  settle(body: Body) {
    this.stand(body, 0);
  }

  /** Gets every shader ready while the shutter is still closed, so nothing stutters when she walks in. */
  async warm() {
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  /** Shadows are the first thing a slow phone gives up: every second picture first, then for good. */
  set casting(how: "each" | "half" | "none") {
    this.key.castShadow = how !== "none";
    const { shadowMap } = this.renderer;
    shadowMap.autoUpdate = how === "each";
    if (how === "half") shadowMap.needsUpdate = this.count++ % 2 === 0;
  }

  dispose() {
    this.renderer.dispose();
  }
}

/** Frees a picture on the graphics chip and in memory. */
function drop(picture: THREE.Texture) {
  picture.dispose();
  (picture.image as Partial<ImageBitmap> | null)?.close?.();
}

const q = new THREE.Quaternion();
const v = new THREE.Vector3();
