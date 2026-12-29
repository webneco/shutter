import * as THREE from "three";

/**
 * What everything is made of. The light on her is worked out live; the shop around her is a set of
 * pictures rendered ahead of time and projected back onto simple shapes, so a small phone can show it.
 */

type Patch = {
  /** Light that seeps round the edge of a shadow, by colour. Skin lets red through. */
  wrap?: [number, number, number];
  /** A soft glow at the rim, for cloth. */
  rim?: number;
  /** Hair: strands thin out at the hairline instead of ending in a line. */
  strands?: boolean;
};

/** Uses the shade baked into the corners, and softens the light the way skin and cloth do. */
function patch(material: THREE.MeshStandardMaterial, { wrap = [0, 0, 0], rim = 0, strands = false }: Patch) {
  material.vertexColors = true;
  material.onBeforeCompile = (shader) => {
    const w = wrap.map((x) => x.toFixed(3)).join(", ");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <color_fragment>",
        strands
          ? `float strand = texture2D(map, vMapUv * vec2(3.0, 1.0)).g * 5.0; if (vColor.a < 0.98 && vColor.a < 0.25 + strand * 0.75) discard;`
          : "",
      )
      .replace(
        "#include <lights_physical_pars_fragment>",
        THREE.ShaderChunk.lights_physical_pars_fragment.replace(
          "reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );",
          `vec3 seep = vec3(${w}); vec3 soft = saturate((vec3(dot(geometryNormal, directLight.direction)) + seep) / ((1.0 + seep) * (1.0 + seep)));
           reflectedLight.directDiffuse += soft * directLight.color * BRDF_Lambert( material.diffuseColor );`,
        ),
      )
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        float shade = vColor.r;
        vec3 open = pow(vec3(clamp(shade * 1.8 + 0.08, 0.0, 1.0)), vec3(0.8) - 0.6 * vec3(${w}));
        reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open.g * open.g;
        reflectedLight.directDiffuse *= mix(vec3(0.45), vec3(1.0), smoothstep(0.0, 0.5, open)); reflectedLight.directSpecular *= smoothstep(0.1, 0.7, open.g);
        ${rim ? `float edge = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 3.0); reflectedLight.indirectDiffuse += material.diffuseColor * edge * ${rim.toFixed(2)} * open;` : ""}`,
      );
  };
  material.customProgramCacheKey = () => JSON.stringify([wrap, rim, strands]);
  return material;
}

/** The skin was painted a shade deep; this brings it to daylight. */
const SKIN_LIFT = new THREE.Color(1.16, 1.12, 1.1);

export type Pictures = Record<
  "skin" | "skin-normal" | "skin-rough" | "sari" | "sari-metal" | "hair" | "hair-normal" | "eye",
  THREE.Texture
>;

export function auntyLooks(pictures: Pictures): Record<string, THREE.Material> {
  const colour = (name: keyof Pictures) => {
    const t = pictures[name];
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  for (const t of Object.values(pictures)) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.flipY = false;
    t.needsUpdate = true;
  }
  pictures.sari.wrapT = pictures["sari-metal"].wrapT = THREE.RepeatWrapping;
  const skin: [number, number, number] = [0.42, 0.16, 0.09];
  const standard = (options: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(options);
  return {
    skin: patch(
      standard({
        map: colour("skin"),
        normalMap: pictures["skin-normal"],
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: pictures["skin-rough"],
        roughness: 1,
        color: SKIN_LIFT,
      }),
      { wrap: skin },
    ),
    body: patch(standard({ color: new THREE.Color("#b67a55").multiply(SKIN_LIFT), roughness: 0.55 }), { wrap: skin }),
    mouth: patch(standard({ color: "#5a1c18", roughness: 0.4 }), { wrap: [0.3, 0, 0] }),
    teeth: patch(standard({ color: "#e8ddca", roughness: 0.25 }), {}),
    tongue: patch(standard({ color: "#a4443f", roughness: 0.4 }), { wrap: [0.3, 0, 0] }),
    lash: new THREE.MeshBasicMaterial({ color: "#0c0706", side: THREE.DoubleSide }),
    eye: new THREE.MeshPhysicalMaterial({ map: colour("eye"), roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.05, envMapIntensity: 0.45 }),
    hair: patch(
      standard({ map: colour("hair"), normalMap: pictures["hair-normal"], normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.54, envMapIntensity: 0.8, color: "#c4b3aa" }),
      { strands: true },
    ),
    jasmine: patch(standard({ color: "#fbf4df", roughness: 0.7 }), { wrap: [0.3, 0.3, 0.2] }),
    bindi: patch(standard({ color: "#a30a18", roughness: 0.4 }), {}),
    gold: patch(standard({ color: "#f0b04a", roughness: 0.24, metalness: 1, envMapIntensity: 1.5 }), {}),
    bangle: patch(standard({ color: "#b5101f", roughness: 0.22, envMapIntensity: 1.3 }), {}),
    sari: patch(
      standard({ map: colour("sari"), roughnessMap: pictures["sari-metal"], metalnessMap: pictures["sari-metal"], roughness: 1, metalness: 1, side: THREE.DoubleSide }),
      { wrap: [0.25, 0.12, 0.16], rim: 0.9 },
    ),
    blouse: patch(standard({ color: "#7d1c4a", roughness: 0.62, side: THREE.DoubleSide }), { wrap: [0.2, 0.1, 0.14], rim: 0.7 }),
  };
}

/** Which part of the view a picture covers, as slopes from the camera that made it. */
export type Plate = { from: [number, number, number]; half: number; up: number; down: number };

const PROJECT = /* glsl */ `
  varying vec3 at;
  void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
`;

/** A rendered picture is shown as it is: its light is already in it. */
export function plain(map: THREE.Texture): THREE.Texture {
  map.colorSpace = THREE.NoColorSpace;
  map.flipY = false;
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;
  return map;
}

/**
 * A picture on its way to becoming another one, when the goods in the shop change. `turned` runs from
 * 0 to 1, and the pictures that change together share it.
 */
export type Turning = { map: { value: THREE.Texture }; next: { value: THREE.Texture }; turned: { value: number } };
export const turning = (map: THREE.Texture, turned = { value: 0 }): Turning => ({ map: { value: map }, next: { value: map }, turned });

/** Throws a rendered picture back onto a shape from where the camera stood. */
export function plateLook(picture: THREE.Texture | Turning, plate: Plate, light: { value: THREE.Color }, solid = false, stretch = false) {
  const { map, next, turned } = picture instanceof THREE.Texture ? turning(plain(picture)) : picture;
  return new THREE.ShaderMaterial({
    uniforms: { map, next, turned, from: { value: new THREE.Vector3(...plate.from) }, box: { value: new THREE.Vector3(plate.half, plate.up, plate.down) }, light },
    vertexShader: PROJECT,
    fragmentShader: /* glsl */ `
      uniform sampler2D map, next; uniform vec3 from, box, light; uniform float turned; varying vec3 at;
      void main() {
        vec3 d = at - from; vec2 slope = d.xy / -d.z;
        vec2 uv = vec2(slope.x / box.x * 0.5 + 0.5, (box.y - slope.y) / (box.y + box.z));
        ${stretch ? "" : "if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;"}
        vec4 c = texture2D(map, uv);
        if (turned > 0.0) {
          vec4 n = texture2D(next, uv); vec4 both = mix(vec4(c.rgb * c.a, c.a), vec4(n.rgb * n.a, n.a), turned);
          c = vec4(both.rgb / max(both.a, 0.004), both.a);
        }
        if (c.a < 0.004) discard;
        gl_FragColor = vec4(c.rgb * light, c.a);
      }`,
    transparent: !solid,
    depthWrite: solid,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

/** The street across the road: a still picture whose leaves and cloths move in the wind. */
export function streetLook(map: THREE.Texture, soft: THREE.Texture, plate: Plate, light: { value: THREE.Color }) {
  const look = plateLook(map, plate, light, true);
  soft.colorSpace = THREE.NoColorSpace;
  soft.flipY = false;
  soft.needsUpdate = true;
  Object.assign(look.uniforms, { soft: { value: soft }, time: { value: 0 }, blur: { value: 0 } });
  look.fragmentShader = /* glsl */ `
    uniform sampler2D map, soft; uniform vec3 from, box, light; uniform float time, blur; varying vec3 at;
    float near(vec2 uv, vec2 c, vec2 r) { vec2 d = (uv - c) / r; return smoothstep(1.0, 0.35, dot(d, d)); }
    void main() {
      vec3 d = at - from; vec2 slope = d.xy / -d.z;
      vec2 uv = vec2(slope.x / box.x * 0.5 + 0.5, (box.y - slope.y) / (box.y + box.z));
      float gust = 0.65 + 0.35 * sin(time * 0.43);
      // The neem tree: each patch of leaves on its own beat.
      float tree = max(near(uv, vec2(0.24, 0.17), vec2(0.27, 0.17)), near(uv, vec2(0.5, 0.12), vec2(0.14, 0.13)));
      uv += tree * gust * 0.0016 * vec2(sin(time * 1.7 + uv.y * 31.0 + uv.x * 13.0) + 0.5 * sin(time * 3.9 + uv.x * 67.0), 0.7 * sin(time * 2.1 + uv.x * 37.0) + 0.4 * sin(time * 4.7 + uv.y * 71.0));
      // Awnings and washing.
      float cloth = max(near(uv, vec2(0.1, 0.362), vec2(0.13, 0.04)), max(near(uv, vec2(0.815, 0.352), vec2(0.14, 0.045)), near(uv, vec2(0.6, 0.205), vec2(0.035, 0.03))));
      uv.y += cloth * gust * 0.0022 * sin(time * 2.3 - uv.x * 46.0);
      uv = clamp(uv, 0.0, 1.0);
      vec3 c = mix(texture2D(map, uv).rgb, texture2D(soft, uv).rgb, blur);
      c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.12) * vec3(1.12, 1.07, 1.0);
      gl_FragColor = vec4(c * light, 1.0);
    }`;
  return look;
}

/** A colour the way the pictures hold it. */
export const paint = (colour: string) => new THREE.Color(colour).convertLinearToSRGB();

/** One flat colour in the shop's own light. */
export function paintLook(colour: { value: THREE.Color }, light: { value: THREE.Color }) {
  return new THREE.ShaderMaterial({
    uniforms: { colour, light },
    vertexShader: `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 colour, light; void main() { gl_FragColor = vec4(colour * light, 1.0); }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

/** A plain picture on a card, like the passing rickshaw. */
export function cardLook(map: THREE.Texture, light: { value: THREE.Color }, options: { top?: number } = {}) {
  map.colorSpace = THREE.NoColorSpace;
  map.flipY = false;
  map.needsUpdate = true;
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, light, top: { value: options.top ?? 100 } },
    vertexShader: `varying vec3 at; varying vec2 vUv; void main() { vUv = vec2(uv.x, 1.0 - uv.y); vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 light; uniform float top; varying vec3 at; varying vec2 vUv;
      void main() { if (at.y > top) discard; vec4 c = texture2D(map, vUv); if (c.a < 0.01) discard; gl_FragColor = vec4(c.rgb * light, c.a); }`,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
}

/** The string of fairy lights round the opening. Each bulb shows what the voice did a moment ago. */
export function bulbLook() {
  return new THREE.ShaderMaterial({
    uniforms: { level: { value: new Float32Array(32) }, time: { value: 0 }, size: { value: 60 }, rest: { value: 0.5 } },
    vertexShader: /* glsl */ `
      attribute float order; attribute vec3 tint; uniform float level[32]; uniform float time, size, rest; varying vec3 vTint; varying float glow;
      void main() {
        float place = order * 30.0; int k = int(place); float heard = mix(level[k], level[k + 1], fract(place));
        float twinkle = 0.75 + 0.25 * sin(time * 2.2 + order * 90.0);
        glow = rest * twinkle + heard * 1.9; vTint = tint;
        vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = size * (0.55 + 0.6 * min(glow, 1.5)) / -v.z;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vTint; varying float glow;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
        float core = smoothstep(0.24, 0.1, d); float halo = pow(1.0 - d, 2.6);
        gl_FragColor = vec4(vTint * halo * 0.75 * glow + mix(vTint, vec3(1.0), 0.65) * core * min(1.0, 0.35 + glow), 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

/** Daylight falling in under the shutter as it goes up. */
export function rayLook() {
  return new THREE.ShaderMaterial({
    uniforms: { power: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float power; varying vec2 vUv; void main() { float side = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x); float b = 0.75 + 0.25 * sin(vUv.x * 41.0) * sin(vUv.x * 17.0 + 1.0); gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * power * side * b * pow(vUv.y, 1.5), 1.0); }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

/** The glow round the bare bulb. */
export function haloLook() {
  return new THREE.ShaderMaterial({
    uniforms: { power: { value: 0.5 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float power; varying vec2 vUv; void main() { float d = max(0.0, 1.0 - length(vUv - 0.5) * 2.0); gl_FragColor = vec4(vec3(1.0, 0.8, 0.52) * power * (0.7 * d * d * d + 0.35 * pow(d, 9.0)), 1.0); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}
