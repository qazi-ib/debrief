"use client";

// Type Slab Field, from Originkit, rewritten for Debrief's waiting screen.
//
// Kept from the original: a sheet of thick 3D letters lit by two spotlights,
// the letters sinking away from one moving point into a fog, each cell easing
// with a lag that grows with its distance, and the hand-written WebGL2 pieces
// (glyph tracing, ear clipping, extrusion with a chamfer).
//
// Changed: many debate words share the sheet at once, in heavy Inter 800
// capitals, one letter to a cell like the original, and every few seconds a
// wipe runs left to right and flips each letter, like a split-flap board, to
// a new mix. The sheet bulges towards us around the middle of the screen, so
// the letters are big there and small and faint at the edges. The letters are
// matte chalk, not shiny metal; they fade out into the page behind them
// instead of into black; Prop's light blue lights the left half and Opp's
// light red the right. Phones get fewer, simpler letters. It stops when the
// tab is hidden or the field is off screen, and draws one still picture when
// `still` is set (reduced motion, or the coach pressed Stop). Removed: the
// Framer controls and preset, the placeholder text and the fixed 1200 x 800
// size.
//
// Decoration only: the canvas is hidden from screen readers by its parent.

import { useEffect, useRef } from "react";

/* ---------------------------------------------------------------- constants */

const FOV = 30; // degrees
const NEAR = 1;
const FAR = 2000;
const DISTANCE = 40; // the camera's distance from the sheet

// Chalk: rough and barely metallic, so the side lights tint the walls softly.
const METALNESS = 0.08;
const ROUGHNESS = 0.62;
// The face of a letter keeps most of its own white; the walls keep less, so
// the coloured light reads on them.
const FACE_EMIT = 0.92;
const WALL_EMIT = 0.16;
const LIGHT_GAIN = 1.35;
// How strongly each side's light colours the chalk on its own half: Prop's
// blue on the left, Opp's red on the right, plain chalk in a narrow band down
// the middle. Strong enough to read as coloured light, not a tint.
const SIDE_TINT = 0.92;
const SATURATE = 2.4;

// Spotlights: cone half-angle 1 radian, cut off at 1000, aimed at the origin.
const CONE_COS = Math.cos(1);
const LIGHT_CUTOFF = 1000;

// Cells sink one unit of z per RAMP * reach of distance from the hit point,
// per 5 units of spacing. Their ease lasts d / 3 seconds, held to 0.5..1.5 s.
const NEAR_Z = -4;
const RAMP = 1.2;
const REACH = 2.45; // the source preset
const DEPTH_F = 0.2; // extrusion as a share of the cell spacing (source preset)
const SIZE_F = 0.6; // letter size as a share of the cell (the source's 60)
const REF_SPACING = 5;
const LAG_DIV = 3;
const LAG_MIN = 0.5;
const LAG_MAX = 1.5;
const LAG_K = 3;

// Fog, from the source: starts 32 out, closes 52 further on.
const FOG_NEAR = 32;
const FOG_SPAN = 52;
const COVER = Math.min((FOG_NEAR + FOG_SPAN) / DISTANCE, 1.6);

// The idle walk of the hit point (no mouse, or a phone), in shares of the
// frame's half-size: a small, slow drift round the middle, so the bulge
// stays centred and breathes rather than wanders.
const IDLE_REACH_X = 0.2;
const IDLE_REACH_Y = 0.14;
const IDLE_LIFT = 0.25; // centred in the part above the status strip
const IDLE_WX = 0.45 * 0.5; // per second
const IDLE_WY = 0.31 * 0.5;
const STILL_CLOCK = 1.7; // where the still picture stops the walk

// The mix: it holds, then a wipe flips every letter to the next mix.
const HOLD_S = 4.5;
const WIPE_S = 1.6;
const FLIP_BAND = 3; // cells the flip spreads over

const ALPHA_CUT = 127;

type Tier = {
  rasterEm: number;
  rasterBox: number;
  traceEps: number;
  bevelSegments: number;
  density: number; // cells down the frame
  maxCells: number;
  maxDpr: number;
  reach: number; // how slowly the sheet sinks away from the hit point
};

// Phones: fewer, simpler letters at a lower pixel count.
const LIGHT: Tier = {
  rasterEm: 96,
  rasterBox: 240,
  traceEps: 1.3,
  bevelSegments: 2,
  density: 14,
  maxCells: 560,
  maxDpr: 1.5,
  // A phone shows only a few columns, so the sheet falls away faster to
  // keep the bulge.
  reach: 1.8,
};
const FULL: Tier = {
  rasterEm: 160,
  rasterBox: 400,
  traceEps: 1.1,
  bevelSegments: 4,
  density: 17, // the source's
  maxCells: 1800,
  maxDpr: 2,
  reach: REACH,
};

/* ------------------------------------------------------------------ shaders */

// A JS number with no fraction would print without a point, and GLSL reads
// that as an int.
function glf(n: number): string {
  return Number.isInteger(n) ? n.toFixed(1) : String(n);
}

const VERT = `#version 300 es
precision highp float;

in vec3 aPos;
in vec3 aNormal;
in vec2 aCell;

uniform mat4 uView, uProj;
uniform vec2 uOrigin;
uniform float uSize, uDepth, uSpacing;
uniform sampler2D uCellZ;
uniform float uFront, uBand;
uniform int uLayer;

out vec3 vPos;
out vec3 vNormal;
out float vFogDepth;
out float vTurn; // 1 facing us, 0 edge-on

const float PI = 3.141592653589793;

void main() {
    vec2 cell = uOrigin + aCell * uSpacing;
    // How far the wipe has passed this cell: 0 not yet, 1 done. The old letter
    // turns away over the first half, the new one turns in over the second.
    float p = clamp((uFront - cell.x) / uBand, 0.0, 1.0);
    float ang;
    if (uLayer == 0) {
        if (p >= 0.5) { vPos = vec3(0.0); vNormal = vec3(0.0, 0.0, 1.0); vFogDepth = 0.0; vTurn = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        ang = p * PI;
    } else {
        if (p <= 0.5) { vPos = vec3(0.0); vNormal = vec3(0.0, 0.0, 1.0); vFogDepth = 0.0; vTurn = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        ang = (p - 1.0) * PI;
    }
    float c = cos(ang);
    float s = sin(ang);
    vTurn = abs(c);

    // aCell is the letter's cell (column, row). Read through a blend of the
    // two nearest columns, which for a whole column is just its own.
    int last = textureSize(uCellZ, 0).x - 1;
    float fx = clamp(aCell.x, 0.0, float(last));
    int c0 = int(floor(fx));
    int c1 = min(c0 + 1, last);
    float z = mix(
        texelFetch(uCellZ, ivec2(c0, int(aCell.y)), 0).r,
        texelFetch(uCellZ, ivec2(c1, int(aCell.y)), 0).r,
        fx - float(c0)
    );
    vec3 local = vec3(aPos.xy * uSize, (aPos.z - 0.5) * uDepth);
    vec3 turned = vec3(local.x * c + local.z * s, local.y, -local.x * s + local.z * c);
    vec3 world = vec3(turned.xy + cell, turned.z + z + 0.5 * uDepth);

    vec3 n = normalize(vec3(aNormal.xy, aNormal.z * uSize / uDepth));
    vNormal = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);

    vec4 mv = uView * vec4(world, 1.0);
    vPos = world;
    vFogDepth = -mv.z;
    gl_Position = uProj * mv;
}`;

const FRAG = `#version 300 es
precision highp float;

in vec3 vPos;
in vec3 vNormal;
in float vFogDepth;
in float vTurn;

uniform vec3 uEye;
uniform vec3 uAlbedo, uEmissive;
uniform vec3 uKeyPos, uKeyColor;
uniform vec3 uAccentPos, uAccentColor;
uniform float uFogNear, uFogFar;
uniform float uHalfW;

out vec4 outColor;

const float PI = 3.141592653589793;
const float METALNESS = ${glf(METALNESS)};
const float ROUGHNESS = ${glf(ROUGHNESS)};
const float CONE_COS = ${glf(CONE_COS)};
const float CUTOFF = ${glf(LIGHT_CUTOFF)};
const float FACE_EMIT = ${glf(FACE_EMIT)};
const float WALL_EMIT = ${glf(WALL_EMIT)};
const float LIGHT_GAIN = ${glf(LIGHT_GAIN)};
const float SIDE_TINT = ${glf(SIDE_TINT)};
const float SATURATE = ${glf(SATURATE)};
const float DISTANCE = ${glf(DISTANCE)};

vec3 fresnel(vec3 f0, float vDotH) {
    float f = exp2((-5.55473 * vDotH - 6.98316) * vDotH);
    return f0 * (1.0 - f) + f;
}

float ggx(float nDotH, float a2) {
    float d = nDotH * nDotH * (a2 - 1.0) + 1.0;
    return a2 / (PI * d * d);
}

float smithV(float nDotL, float nDotV, float a2) {
    float gv = nDotL * sqrt(nDotV * nDotV * (1.0 - a2) + a2);
    float gl = nDotV * sqrt(nDotL * nDotL * (1.0 - a2) + a2);
    return 0.5 / max(gv + gl, 1e-6);
}

vec3 spot(vec3 lightPos, vec3 color, vec3 n, vec3 v, vec3 diffuse, vec3 f0, float a2) {
    vec3 lv = lightPos - vPos;
    float dist = length(lv);
    vec3 l = lv / max(dist, 1e-6);
    vec3 sdir = normalize(lightPos);
    if (dot(l, sdir) <= CONE_COS) return vec3(0.0);
    float atten = clamp(1.0 - dist / CUTOFF, 0.0, 1.0);
    float nDotL = dot(n, l);
    if (nDotL <= 0.0) return vec3(0.0);
    float nDotV = max(dot(n, v), 1e-4);
    vec3 h = normalize(l + v);
    vec3 irradiance = color * atten * nDotL * PI * LIGHT_GAIN;
    vec3 dif = irradiance * diffuse / PI;
    vec3 spe = irradiance * fresnel(f0, max(dot(v, h), 0.0))
             * smithV(nDotL, nDotV, a2) * ggx(max(dot(n, h), 0.0), a2);
    return dif + spe;
}

void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(uEye - vPos);
    if (!gl_FrontFacing) n = -n;

    vec3 diffuse = uAlbedo * (1.0 - METALNESS);
    vec3 f0 = mix(vec3(0.04), uAlbedo, METALNESS);
    float a = ROUGHNESS * ROUGHNESS;
    float a2 = max(a * a, 1e-6);

    // Each light belongs to its own half of the screen: where the letter
    // lands on screen, from -1 at the left edge to 1 at the right.
    float side = vPos.x * DISTANCE / (max(vFogDepth, 1.0) * max(uHalfW, 1e-3));
    float wl = smoothstep(0.06, 0.42, -side);
    float wr = smoothstep(0.06, 0.42, side);
    // The team colours, pushed further from grey so they read as coloured
    // light on white chalk rather than as a wash.
    vec3 prop = clamp(mix(vec3(dot(uAccentColor, vec3(0.299, 0.587, 0.114))), uAccentColor, SATURATE), 0.0, 1.0);
    vec3 opp = clamp(mix(vec3(dot(uKeyColor, vec3(0.299, 0.587, 0.114))), uKeyColor, SATURATE), 0.0, 1.0);
    vec3 tint = mix(vec3(1.0), prop, SIDE_TINT * wl) * mix(vec3(1.0), opp, SIDE_TINT * wr);

    float face = max(n.z, 0.0);
    vec3 c = uEmissive * tint * mix(WALL_EMIT, FACE_EMIT, face * face);
    c += wr * spot(uKeyPos, opp, n, v, diffuse, f0, a2);
    c += wl * spot(uAccentPos, prop, n, v, diffuse, f0, a2);

    // Far letters fade out into whatever is behind the canvas (the board and
    // its side light), and a letter turning edge-on fades too, like chalk
    // wiped off, instead of showing its sides. Premultiplied alpha.
    float fog = max(smoothstep(uFogNear, uFogFar, vFogDepth), 1.0 - smoothstep(0.6, 0.97, vTurn));
    float alpha = 1.0 - fog;
    // Scaled down as a whole rather than clipped per channel, which would
    // turn Opp's red to yellow and Prop's blue to grey where the light is
    // brightest.
    c /= max(1.0, max(c.r, max(c.g, c.b)));
    outColor = vec4(c * alpha, alpha);
}`;

/* ------------------------------------------------------------- ear clipping */

// mapbox/earcut without its z-order hash: a traced glyph has a few hundred
// points at most. Input: flat [x, y, ...], outer ring first, holes starting at
// the indices in holeStarts. Output: triangle indices into that array.
interface ENode {
  i: number;
  x: number;
  y: number;
  prev: ENode;
  next: ENode;
  steiner: boolean;
}

function makeNode(i: number, x: number, y: number): ENode {
  const n = { i, x, y, steiner: false } as ENode;
  n.prev = n;
  n.next = n;
  return n;
}

function insertNode(i: number, x: number, y: number, last: ENode | null): ENode {
  const n = makeNode(i, x, y);
  if (!last) return n;
  n.next = last.next;
  n.prev = last;
  last.next.prev = n;
  last.next = n;
  return n;
}

function removeNode(n: ENode) {
  n.next.prev = n.prev;
  n.prev.next = n.next;
}

function area3(p: ENode, q: ENode, r: ENode): number {
  return (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
}

function sameXY(a: ENode, b: ENode): boolean {
  return a.x === b.x && a.y === b.y;
}

function ringArea(data: number[], start: number, end: number): number {
  let sum = 0;
  for (let i = start, j = end - 2; i < end; i += 2) {
    sum += (data[j] - data[i]) * (data[i + 1] + data[j + 1]);
    j = i;
  }
  return sum;
}

function ringToList(data: number[], start: number, end: number, clockwise: boolean): ENode | null {
  let last: ENode | null = null;
  if (clockwise === ringArea(data, start, end) > 0) {
    for (let i = start; i < end; i += 2) last = insertNode(i, data[i], data[i + 1], last);
  } else {
    for (let i = end - 2; i >= start; i -= 2) last = insertNode(i, data[i], data[i + 1], last);
  }
  if (last && sameXY(last, last.next)) {
    removeNode(last);
    last = last.next;
  }
  return last;
}

function filterPoints(start: ENode | null, end?: ENode): ENode | null {
  if (!start) return start;
  if (!end) end = start;
  let p = start;
  let again: boolean;
  do {
    again = false;
    if (!p.steiner && (sameXY(p, p.next) || area3(p.prev, p, p.next) === 0)) {
      removeNode(p);
      p = end = p.prev;
      if (p === p.next) break;
      again = true;
    } else {
      p = p.next;
    }
  } while (again || p !== end);
  return end;
}

function inTriangle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  px: number,
  py: number,
): boolean {
  return (
    (cx - px) * (ay - py) - (ax - px) * (cy - py) >= 0 &&
    (ax - px) * (by - py) - (bx - px) * (ay - py) >= 0 &&
    (bx - px) * (cy - py) - (cx - px) * (by - py) >= 0
  );
}

function isEar(ear: ENode): boolean {
  const a = ear.prev;
  const b = ear;
  const c = ear.next;
  if (area3(a, b, c) >= 0) return false;
  let p = c.next;
  while (p !== a) {
    if (inTriangle(a.x, a.y, b.x, b.y, c.x, c.y, p.x, p.y) && area3(p.prev, p, p.next) >= 0) {
      return false;
    }
    p = p.next;
  }
  return true;
}

function intersects(p1: ENode, q1: ENode, p2: ENode, q2: ENode): boolean {
  const o1 = Math.sign(area3(p1, q1, p2));
  const o2 = Math.sign(area3(p1, q1, q2));
  const o3 = Math.sign(area3(p2, q2, p1));
  const o4 = Math.sign(area3(p2, q2, q1));
  return o1 !== o2 && o3 !== o4;
}

function intersectsPolygon(a: ENode, b: ENode): boolean {
  let p = a;
  do {
    if (
      p.i !== a.i &&
      p.next.i !== a.i &&
      p.i !== b.i &&
      p.next.i !== b.i &&
      intersects(p, p.next, a, b)
    ) {
      return true;
    }
    p = p.next;
  } while (p !== a);
  return false;
}

function locallyInside(a: ENode, b: ENode): boolean {
  return area3(a.prev, a, a.next) < 0
    ? area3(a, b, a.next) >= 0 && area3(a, a.prev, b) >= 0
    : area3(a, b, a.prev) < 0 || area3(a, a.next, b) < 0;
}

function middleInside(a: ENode, b: ENode): boolean {
  let p = a;
  let inside = false;
  const px = (a.x + b.x) / 2;
  const py = (a.y + b.y) / 2;
  do {
    if (
      p.y > py !== p.next.y > py &&
      p.next.y !== p.y &&
      px < ((p.next.x - p.x) * (py - p.y)) / (p.next.y - p.y) + p.x
    ) {
      inside = !inside;
    }
    p = p.next;
  } while (p !== a);
  return inside;
}

function splitPolygon(a: ENode, b: ENode): ENode {
  const a2 = makeNode(a.i, a.x, a.y);
  const b2 = makeNode(b.i, b.x, b.y);
  const an = a.next;
  const bp = b.prev;
  a.next = b;
  b.prev = a;
  a2.next = an;
  an.prev = a2;
  b2.next = a2;
  a2.prev = b2;
  bp.next = b2;
  b2.prev = bp;
  return b2;
}

function findHoleBridge(hole: ENode, outer: ENode): ENode | null {
  let p = outer;
  let qx = -Infinity;
  let m: ENode | null = null;
  do {
    if (hole.y <= p.y && hole.y >= p.next.y && p.next.y !== p.y) {
      const x = p.x + ((hole.y - p.y) * (p.next.x - p.x)) / (p.next.y - p.y);
      if (x <= hole.x && x > qx) {
        qx = x;
        m = p.x < p.next.x ? p : p.next;
        if (x === hole.x) return m;
      }
    }
    p = p.next;
  } while (p !== outer);
  if (!m) return null;

  const stop = m;
  const mx = m.x;
  const my = m.y;
  let tanMin = Infinity;
  let best: ENode = m;
  p = m;
  do {
    if (
      hole.x >= p.x &&
      p.x >= mx &&
      hole.x !== p.x &&
      inTriangle(
        hole.y < my ? hole.x : qx,
        hole.y,
        mx,
        my,
        hole.y < my ? qx : hole.x,
        hole.y,
        p.x,
        p.y,
      )
    ) {
      const tan = Math.abs(hole.y - p.y) / (hole.x - p.x);
      if (
        locallyInside(p, hole) &&
        (tan < tanMin || (tan === tanMin && (p.x > best.x || (p.x === best.x && p.y > my))))
      ) {
        best = p;
        tanMin = tan;
      }
    }
    p = p.next;
  } while (p !== stop);
  return best;
}

function cureLocalIntersections(start: ENode, triangles: number[]): ENode {
  let p = start;
  do {
    const a = p.prev;
    const b = p.next.next;
    if (!sameXY(a, b) && intersects(a, p, p.next, b) && locallyInside(a, b) && locallyInside(b, a)) {
      triangles.push(a.i / 2, p.i / 2, b.i / 2);
      removeNode(p);
      removeNode(p.next);
      p = start = b;
    }
    p = p.next;
  } while (p !== start);
  return filterPoints(p) as ENode;
}

function splitEarcut(start: ENode, triangles: number[]) {
  let a = start;
  do {
    let b = a.next.next;
    while (b !== a.prev) {
      if (
        a.i !== b.i &&
        !intersectsPolygon(a, b) &&
        middleInside(a, b) &&
        locallyInside(a, b) &&
        locallyInside(b, a)
      ) {
        let c = splitPolygon(a, b);
        a = filterPoints(a, a.next) as ENode;
        c = filterPoints(c, c.next) as ENode;
        earcutLinked(a, triangles, 0);
        earcutLinked(c, triangles, 0);
        return;
      }
      b = b.next;
    }
    a = a.next;
  } while (a !== start);
}

function earcutLinked(start: ENode | null, triangles: number[], pass: number) {
  if (!start) return;
  let ear: ENode = start;
  let stop: ENode = start;
  while (ear.prev !== ear.next) {
    const prev: ENode = ear.prev;
    const next: ENode = ear.next;
    if (isEar(ear)) {
      triangles.push(prev.i / 2, ear.i / 2, next.i / 2);
      removeNode(ear);
      ear = next.next;
      stop = next.next;
      continue;
    }
    ear = next;
    if (ear === stop) {
      if (pass === 0) earcutLinked(filterPoints(ear), triangles, 1);
      else if (pass === 1) {
        const cured = cureLocalIntersections(filterPoints(ear) as ENode, triangles);
        earcutLinked(cured, triangles, 2);
      } else if (pass === 2) splitEarcut(ear, triangles);
      break;
    }
  }
}

function earcut(data: number[], holeStarts: number[]): number[] {
  const outerEnd = holeStarts.length ? holeStarts[0] * 2 : data.length;
  let outer = ringToList(data, 0, outerEnd, true);
  const triangles: number[] = [];
  if (!outer || outer.next === outer.prev) return triangles;

  const queue: ENode[] = [];
  for (let h = 0; h < holeStarts.length; h++) {
    const start = holeStarts[h] * 2;
    const end = h + 1 < holeStarts.length ? holeStarts[h + 1] * 2 : data.length;
    const list = ringToList(data, start, end, false);
    if (!list) continue;
    if (list === list.next) list.steiner = true;
    let leftmost = list;
    let p = list.next;
    do {
      if (p.x < leftmost.x || (p.x === leftmost.x && p.y < leftmost.y)) leftmost = p;
      p = p.next;
    } while (p !== list);
    queue.push(leftmost);
  }
  queue.sort((a, b) => a.x - b.x);
  for (const hole of queue) {
    if (!outer) break;
    const bridge = findHoleBridge(hole, outer);
    if (!bridge) continue;
    const rev = splitPolygon(bridge, hole);
    filterPoints(rev, rev.next);
    outer = filterPoints(bridge, bridge.next);
  }

  earcutLinked(outer, triangles, 0);
  return triangles;
}

/* ----------------------------------------------------------- glyph outlines */

type Ring = number[]; // flat x, y in em units, y up, em box centred

interface Glyph {
  rings: Ring[];
  holes: boolean[];
  bevel: number;
}

// Walks the edge between filled and empty pixels, filled on the left: one
// closed loop per outline and per hole.
function traceMask(mask: Uint8Array, w: number, h: number): number[][] {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : mask[y * w + x]);
  const seen = new Set<number>();
  const loops: number[][] = [];
  const dx = [1, 0, -1, 0];
  const dy = [0, 1, 0, -1];
  const valid = (x: number, y: number, d: number) => {
    if (d === 0) return at(x, y - 1) === 1 && at(x, y) === 0;
    if (d === 1) return at(x, y) === 1 && at(x - 1, y) === 0;
    if (d === 2) return at(x - 1, y) === 1 && at(x - 1, y - 1) === 0;
    return at(x - 1, y - 1) === 1 && at(x, y - 1) === 0;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (at(x, y) !== 1 || at(x, y - 1) !== 0) continue;
      if (seen.has((y * (w + 1) + x) * 4)) continue;
      let cx = x;
      let cy = y;
      let d = 0;
      const loop: number[] = [];
      for (let guard = 0; guard < w * h * 8; guard++) {
        const key = (cy * (w + 1) + cx) * 4 + d;
        if (seen.has(key)) break;
        seen.add(key);
        loop.push(cx, cy);
        cx += dx[d];
        cy += dy[d];
        let nd = -1;
        for (const t of [3, 0, 1, 2]) {
          const cand = (d + t) % 4;
          if (valid(cx, cy, cand)) {
            nd = cand;
            break;
          }
        }
        if (nd < 0) break;
        d = nd;
        if (cx === x && cy === y && d === 0) break;
      }
      if (loop.length >= 6) loops.push(loop);
    }
  }
  return loops;
}

// Ramer-Douglas-Peucker on an open chain, marking the points to keep.
function rdp(pts: number[], a: number, b: number, keep: Uint8Array, eps: number) {
  const stack: [number, number][] = [[a, b]];
  keep[a] = 1;
  keep[b] = 1;
  while (stack.length) {
    const [i0, i1] = stack.pop() as [number, number];
    if (i1 <= i0 + 1) continue;
    const ax = pts[i0 * 2];
    const ay = pts[i0 * 2 + 1];
    const ex = pts[i1 * 2] - ax;
    const ey = pts[i1 * 2 + 1] - ay;
    const el = Math.hypot(ex, ey) || 1;
    let worst = -1;
    let wi = -1;
    for (let i = i0 + 1; i < i1; i++) {
      const d = Math.abs((pts[i * 2] - ax) * ey - (pts[i * 2 + 1] - ay) * ex) / el;
      if (d > worst) {
        worst = d;
        wi = i;
      }
    }
    if (worst > eps) {
      keep[wi] = 1;
      stack.push([i0, wi], [wi, i1]);
    }
  }
}

// A closed loop is cut at its leftmost point and at the point farthest from
// it, and the two chains are simplified on their own.
function simplifyLoop(loop: number[], eps: number): number[] {
  const n = loop.length / 2;
  if (n < 5) return loop;
  let s = 0;
  for (let i = 1; i < n; i++) {
    if (loop[i * 2] < loop[s * 2] || (loop[i * 2] === loop[s * 2] && loop[i * 2 + 1] < loop[s * 2 + 1])) {
      s = i;
    }
  }
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    const k = (s + i) % n;
    pts.push(loop[k * 2], loop[k * 2 + 1]);
  }
  let far = 1;
  let fd = -1;
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(pts[i * 2] - pts[0], pts[i * 2 + 1] - pts[1]);
    if (d > fd) {
      fd = d;
      far = i;
    }
  }
  const keep = new Uint8Array(n);
  rdp(pts, 0, far, keep, eps);
  const tail: number[] = [];
  for (let i = far; i < n; i++) tail.push(pts[i * 2], pts[i * 2 + 1]);
  tail.push(pts[0], pts[1]);
  const tailKeep = new Uint8Array(tail.length / 2);
  rdp(tail, 0, tail.length / 2 - 1, tailKeep, eps);
  for (let i = 1; i < tailKeep.length - 1; i++) {
    if (tailKeep[i]) keep[far + i] = 1;
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    if (keep[i]) out.push(pts[i * 2], pts[i * 2 + 1]);
  }
  return out;
}

function loopArea(r: number[]): number {
  let a = 0;
  for (let i = 0, n = r.length / 2; i < n; i++) {
    const j = (i + 1) % n;
    a += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1];
  }
  return a / 2;
}

function pointInLoop(px: number, py: number, r: number[]): boolean {
  let inside = false;
  for (let i = 0, n = r.length / 2, j = n - 1; i < n; j = i++) {
    const xi = r[i * 2];
    const yi = r[i * 2 + 1];
    const xj = r[j * 2];
    const yj = r[j * 2 + 1];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Draws one character on the offscreen canvas, cuts the mask, traces and
// simplifies it, and returns rings in em units centred on the draw point.
function outlineGlyph(ctx: CanvasRenderingContext2D, ch: string, fontSpec: string, tier: Tier): Glyph | null {
  const box = tier.rasterBox;
  const em = tier.rasterEm;
  ctx.clearRect(0, 0, box, box);
  ctx.font = fontSpec;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  ctx.fillText(ch, box / 2, box / 2);

  const px = ctx.getImageData(0, 0, box, box).data;
  const mask = new Uint8Array(box * box);
  let filled = 0;
  for (let i = 0; i < mask.length; i++) {
    if (px[i * 4 + 3] > ALPHA_CUT) {
      mask[i] = 1;
      filled++;
    }
  }
  if (!filled) return null;

  const loops = traceMask(mask, box, box)
    .map((l) => simplifyLoop(l, tier.traceEps))
    .filter((l) => l.length >= 6 && Math.abs(loopArea(l)) > 4);
  if (!loops.length) return null;

  const rings: Ring[] = loops.map((l) => {
    const r: number[] = [];
    for (let i = 0; i < l.length; i += 2) {
      r.push((l[i] - box / 2) / em, (box / 2 - l[i + 1]) / em);
    }
    return r;
  });

  // A ring inside an odd number of others is a hole. Outers clockwise, holes
  // counter-clockwise, so one formula gives every wall its outward normal.
  const holes: boolean[] = rings.map((r, i) => {
    let depth = 0;
    for (let j = 0; j < rings.length; j++) {
      if (j !== i && pointInLoop(r[0], r[1], rings[j])) depth++;
    }
    return depth % 2 === 1;
  });
  for (let i = 0; i < rings.length; i++) {
    const a = loopArea(rings[i]);
    const wantNegative = !holes[i];
    if (wantNegative === a > 0) {
      const r = rings[i];
      const flipped: number[] = [];
      for (let k = r.length - 2; k >= 0; k -= 2) flipped.push(r[k], r[k + 1]);
      rings[i] = flipped;
    }
  }

  // The chamfer is held to 60% of the stroke's half-width (area over
  // perimeter), so Cormorant's thin strokes keep their face.
  const area = filled / (em * em);
  let perim = 0;
  for (const r of rings) {
    for (let i = 0, n = r.length / 2; i < n; i++) {
      const j = (i + 1) % n;
      perim += Math.hypot(r[j * 2] - r[i * 2], r[j * 2 + 1] - r[i * 2 + 1]);
    }
  }
  const halfWidth = perim > 0 ? area / perim : BEVEL_SIZE;
  const bevel = Math.max(0.15, Math.min(1, (0.6 * halfWidth) / BEVEL_SIZE));
  return { rings, holes, bevel };
}

/* ------------------------------------------------------------------ extruder */

interface Span {
  first: number;
  count: number;
}

// A chamfer on the front edge only: sizes are shares of the em, thicknesses
// shares of the extrusion. The back sits in the fog, so it stays flat.
const BEVEL_THICK = 0.2 / 13;
const BEVEL_SIZE = 0.1 / 3;
const BEVEL_OFFSET = -0.1 / 3;

// The offset that moves an outline point outward by one unit (three.js's
// getBevelVec, its length held at sqrt(2)).
function bevelVec(px: number, py: number, ax: number, ay: number, bx: number, by: number): [number, number] {
  const pvx = px - ax;
  const pvy = py - ay;
  const nvx = bx - px;
  const nvy = by - py;
  const pvLenSq = pvx * pvx + pvy * pvy;
  const collinear = pvx * nvy - pvy * nvx;
  let tx: number;
  let ty: number;
  let shrink: number;
  if (Math.abs(collinear) > Number.EPSILON) {
    const pvLen = Math.sqrt(pvLenSq);
    const nvLen = Math.sqrt(nvx * nvx + nvy * nvy);
    const psx = ax - pvy / pvLen;
    const psy = ay + pvx / pvLen;
    const nsx = bx - nvy / nvLen;
    const nsy = by + nvx / nvLen;
    const sf = ((nsx - psx) * nvy - (nsy - psy) * nvx) / collinear;
    tx = psx + pvx * sf - px;
    ty = psy + pvy * sf - py;
    const lenSq = tx * tx + ty * ty;
    if (lenSq <= 2) return [tx, ty];
    shrink = Math.sqrt(lenSq / 2);
  } else {
    let sameDir: boolean;
    if (pvx > Number.EPSILON) sameDir = nvx > Number.EPSILON;
    else if (pvx < -Number.EPSILON) sameDir = nvx < -Number.EPSILON;
    else sameDir = Math.sign(pvy) === Math.sign(nvy);
    if (sameDir) {
      tx = -pvy;
      ty = pvx;
      shrink = Math.sqrt(pvLenSq);
    } else {
      tx = pvx;
      ty = pvy;
      shrink = Math.sqrt(pvLenSq / 2);
    }
  }
  return [tx / shrink, ty / shrink];
}

function bevelProfile(scale: number, segments: number): [number, number][] {
  const size = BEVEL_SIZE * scale;
  const offset = BEVEL_OFFSET * scale;
  const prof: [number, number][] = [];
  prof.push([0, size + offset]);
  prof.push([1, size + offset]);
  for (let b = segments - 1; b >= 0; b--) {
    const t = (b / segments) * (Math.PI / 2);
    prof.push([1 + BEVEL_THICK * Math.cos(t), size * Math.sin(t) + offset]);
  }
  return prof;
}

// Every glyph extruded once into one buffer of [x, y, z, nx, ny, nz]: xy in
// ems, z from 0 (back) to 1 (front).
function buildGeometry(glyphs: Glyph[], segments: number): { data: Float32Array; spans: Span[] } {
  const out: number[] = [];
  const spans: Span[] = [];

  for (const glyph of glyphs) {
    const first = out.length / 6;
    const prof = bevelProfile(glyph.bevel, segments);
    const px: number[] = [];
    const py: number[] = [];
    const ringSpan: [number, number][] = [];
    for (const r of glyph.rings) {
      ringSpan.push([px.length, r.length / 2]);
      for (let i = 0; i < r.length; i += 2) {
        px.push(r[i]);
        py.push(r[i + 1]);
      }
    }

    const mx = new Array<number>(px.length).fill(0);
    const my = new Array<number>(px.length).fill(0);
    for (const [start, n] of ringSpan) {
      for (let i = 0; i < n; i++) {
        const c = start + i;
        const a = start + ((i - 1 + n) % n);
        const b = start + ((i + 1) % n);
        const v = bevelVec(px[c], py[c], px[a], py[a], px[b], py[b]);
        mx[c] = v[0];
        my[c] = v[1];
      }
    }

    // Caps: each outer ring with the holes it holds, ear-clipped once.
    const tris: number[] = [];
    for (let o = 0; o < glyph.rings.length; o++) {
      if (glyph.holes[o]) continue;
      const own: number[] = [];
      for (let k = 0; k < glyph.rings.length; k++) {
        if (!glyph.holes[k]) continue;
        const [hs] = ringSpan[k];
        let bestArea = Infinity;
        let best = -1;
        for (let j = 0; j < glyph.rings.length; j++) {
          if (glyph.holes[j]) continue;
          if (!pointInLoop(px[hs], py[hs], glyph.rings[j])) continue;
          const a = Math.abs(loopArea(glyph.rings[j]));
          if (a < bestArea) {
            bestArea = a;
            best = j;
          }
        }
        if (best === o) own.push(k);
      }
      const flat: number[] = [];
      const map: number[] = [];
      const holeStarts: number[] = [];
      const push = (ri: number) => {
        const [s, n] = ringSpan[ri];
        for (let i = 0; i < n; i++) {
          flat.push(px[s + i], py[s + i]);
          map.push(s + i);
        }
      };
      push(o);
      for (const k of own) {
        holeStarts.push(map.length);
        push(k);
      }
      for (const idx of earcut(flat, holeStarts)) tris.push(map[idx]);
    }

    const ringX = (k: number, bs: number) => px[k] + mx[k] * bs;
    const ringY = (k: number, bs: number) => py[k] + my[k] * bs;
    const capBack = prof[0];
    const capFront = prof[prof.length - 1];
    for (let i = 0; i < tris.length; i += 3) {
      const a = tris[i];
      let b = tris[i + 1];
      let c = tris[i + 2];
      const cross = (px[b] - px[a]) * (py[c] - py[a]) - (py[b] - py[a]) * (px[c] - px[a]);
      if (cross < 0) {
        const t = b;
        b = c;
        c = t;
      }
      for (const k of [a, b, c]) {
        out.push(ringX(k, capFront[1]), ringY(k, capFront[1]), capFront[0], 0, 0, 1);
      }
      for (const k of [a, c, b]) {
        out.push(ringX(k, capBack[1]), ringY(k, capBack[1]), capBack[0], 0, 0, -1);
      }
    }

    // Walls, one band per profile step, flat-shaded.
    for (const [start, n] of ringSpan) {
      for (let i = 0; i < n; i++) {
        const a = start + i;
        const b = start + ((i + 1) % n);
        for (let s = 0; s < prof.length - 1; s++) {
          const lo = prof[s];
          const hi = prof[s + 1];
          const quad: number[][] = [
            [ringX(a, lo[1]), ringY(a, lo[1]), lo[0]],
            [ringX(b, hi[1]), ringY(b, hi[1]), hi[0]],
            [ringX(b, lo[1]), ringY(b, lo[1]), lo[0]],
            [ringX(a, lo[1]), ringY(a, lo[1]), lo[0]],
            [ringX(a, hi[1]), ringY(a, hi[1]), hi[0]],
            [ringX(b, hi[1]), ringY(b, hi[1]), hi[0]],
          ];
          for (let t = 0; t < 6; t += 3) {
            const p0 = quad[t];
            const p1 = quad[t + 1];
            const p2 = quad[t + 2];
            const e1x = p1[0] - p0[0];
            const e1y = p1[1] - p0[1];
            const e1z = p1[2] - p0[2];
            const e2x = p2[0] - p0[0];
            const e2y = p2[1] - p0[1];
            const e2z = p2[2] - p0[2];
            let nx = e1y * e2z - e1z * e2y;
            let ny = e1z * e2x - e1x * e2z;
            let nz = e1x * e2y - e1y * e2x;
            const len = Math.hypot(nx, ny, nz) || 1;
            nx /= len;
            ny /= len;
            nz /= len;
            for (const q of [p0, p1, p2]) out.push(q[0], q[1], q[2], nx, ny, nz);
          }
        }
      }
    }

    spans.push({ first, count: out.length / 6 - first });
  }

  return { data: new Float32Array(out), spans };
}

/* ---------------------------------------------------------------- the mix */

// A small seeded random, so a mix is the same on every frame it is used.
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fills the sheet row by row with whole words from a shuffled deck, one letter
// to a cell and one empty cell between words, each row starting a few cells
// in. A word that doesn't fit in what's left of a row goes to the next one.
// Returns [column, row, glyph] per letter, row 0 at the bottom.
function makeMix(
  words: string[],
  cols: number,
  rows: number,
  seed: number,
  glyphOf: Map<string, number>,
): number[] {
  const rand = seeded(seed);
  const out: number[] = [];
  let deck: string[] = [];
  const draw = () => {
    if (!deck.length) {
      deck = words.slice();
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        const t = deck[i];
        deck[i] = deck[j];
        deck[j] = t;
      }
    }
    return deck.pop() as string;
  };
  let pending = "";
  for (let r = rows - 1; r >= 0; r--) {
    let x = Math.floor(rand() * 4);
    while (x < cols) {
      const word = pending || draw();
      pending = "";
      const letters = [...word];
      if (x + letters.length > cols && x > 0) {
        pending = word;
        break;
      }
      for (const ch of letters) {
        const g = glyphOf.get(ch);
        if (g !== undefined && x < cols) out.push(x, r, g);
        x++;
      }
      x++;
    }
  }
  return out;
}

/* --------------------------------------------------------------------- math */

function perspectiveInto(m: Float32Array, fovDeg: number, aspect: number, near: number, far: number) {
  const t = 1 / Math.tan((fovDeg * Math.PI) / 360);
  m.fill(0);
  m[0] = t / aspect;
  m[5] = t;
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
}

function hexToRgb(input: string, fallback: [number, number, number]): [number, number, number] {
  const h = input.trim().replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(h)) return fallback;
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ];
}

function compile(gl: WebGL2RenderingContext, src: string, type: number) {
  const sh = gl.createShader(type) as WebGLShader;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(sh));
  }
  return sh;
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/* ---------------------------------------------------------------- component */

const FONT_SPEC_FAMILY = `"Inter", system-ui, sans-serif`;

export default function TypeSlabField({
  words,
  still,
  onReady,
}: {
  words: string[];
  // A still picture: reduced motion, or the coach pressed Stop.
  still: boolean;
  // Called once the first picture is drawn, so the parent can fade it in.
  onReady?: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stillRef = useRef(still);
  const wakeRef = useRef<() => void>(() => {});
  const readyRef = useRef(onReady);
  const wordsKey = words.join("|");

  useEffect(() => {
    readyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    stillRef.current = still;
    wakeRef.current();
  }, [still]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const list = wordsKey
      .split("|")
      .filter((w) => w.trim() !== "")
      .map((w) => w.toUpperCase());
    if (!list.length) return;

    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const tier: Tier = coarse || window.innerWidth < 768 ? LIGHT : FULL;
    const fontSpec = `normal 800 ${tier.rasterEm}px ${FONT_SPEC_FAMILY}`;

    const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) return; // No WebGL2: the stage stays plain blackboard.

    // Colours from the tokens in globals.css (DESIGN.md).
    const css = getComputedStyle(document.documentElement);
    const token = (name: string, fallback: [number, number, number]) =>
      hexToRgb(css.getPropertyValue(name), fallback);
    const chalk = token("--lk-chalk", [0xf4 / 255, 0xf5 / 255, 0xf2 / 255]);
    const propLight = token("--lk-prop-light", [0x9d / 255, 0xbc / 255, 0xf2 / 255]);
    const oppLight = token("--lk-opp-light", [0xf2 / 255, 0xa3 / 255, 0x91 / 255]);

    let alive = true;
    let lost = false;

    /* -- program */
    const prog = gl.createProgram() as WebGLProgram;
    const vs = compile(gl, VERT, gl.VERTEX_SHADER);
    const fs = compile(gl, FRAG, gl.FRAGMENT_SHADER);
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(prog));
      return;
    }
    gl.useProgram(prog);
    const U = (n: string) => gl.getUniformLocation(prog, n);
    const u = {
      view: U("uView"),
      proj: U("uProj"),
      origin: U("uOrigin"),
      size: U("uSize"),
      depth: U("uDepth"),
      spacing: U("uSpacing"),
      cellZ: U("uCellZ"),
      front: U("uFront"),
      band: U("uBand"),
      layer: U("uLayer"),
      eye: U("uEye"),
      albedo: U("uAlbedo"),
      emissive: U("uEmissive"),
      keyPos: U("uKeyPos"),
      keyColor: U("uKeyColor"),
      accentPos: U("uAccentPos"),
      accentColor: U("uAccentColor"),
      fogNear: U("uFogNear"),
      fogFar: U("uFogFar"),
      halfW: U("uHalfW"),
    };
    const aPos = gl.getAttribLocation(prog, "aPos");
    const aNormal = gl.getAttribLocation(prog, "aNormal");
    const aCell = gl.getAttribLocation(prog, "aCell");

    /* -- glyphs: every character any word uses, traced once */
    const geomBuf = gl.createBuffer();
    let spans: Span[] = [];
    const charIndex = new Map<string, number>();
    // Two layers (the mix now, and the next one during a wipe), one VAO and
    // one buffer of cells per glyph in each.
    const vaos: WebGLVertexArrayObject[][] = [[], []];
    const instBufs: WebGLBuffer[][] = [[], []];
    const counts: number[][] = [[], []];

    function buildGlyphs() {
      const raster = document.createElement("canvas");
      raster.width = tier.rasterBox;
      raster.height = tier.rasterBox;
      const rctx = raster.getContext("2d", { willReadFrequently: true });
      if (!rctx || !gl) return;
      const chars: string[] = [];
      for (const w of list) for (const ch of w) if (ch.trim() && !chars.includes(ch)) chars.push(ch);
      const glyphs: Glyph[] = [];
      for (const ch of chars) {
        const g = outlineGlyph(rctx, ch, fontSpec, tier);
        if (!g) continue;
        charIndex.set(ch, glyphs.length);
        glyphs.push(g);
      }
      const built = buildGeometry(glyphs, tier.bevelSegments);
      spans = built.spans;
      gl.bindBuffer(gl.ARRAY_BUFFER, geomBuf);
      gl.bufferData(gl.ARRAY_BUFFER, built.data, gl.STATIC_DRAW);
      for (let layer = 0; layer < 2; layer++) {
        for (let i = 0; i < spans.length; i++) {
          const vao = gl.createVertexArray() as WebGLVertexArrayObject;
          gl.bindVertexArray(vao);
          gl.bindBuffer(gl.ARRAY_BUFFER, geomBuf);
          gl.enableVertexAttribArray(aPos);
          gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 24, 0);
          gl.enableVertexAttribArray(aNormal);
          gl.vertexAttribPointer(aNormal, 3, gl.FLOAT, false, 24, 12);
          const ib = gl.createBuffer() as WebGLBuffer;
          gl.bindBuffer(gl.ARRAY_BUFFER, ib);
          gl.enableVertexAttribArray(aCell);
          gl.vertexAttribPointer(aCell, 2, gl.FLOAT, false, 0, 0);
          gl.vertexAttribDivisor(aCell, 1);
          vaos[layer].push(vao);
          instBufs[layer].push(ib);
          counts[layer].push(0);
        }
      }
      gl.bindVertexArray(null);
      // For the test page: how heavy the field is.
      host?.setAttribute("data-vertices", String(built.data.length / 6));
    }

    /* -- the sheet */
    let cols = 0;
    let rows = 0;
    let cellZ = new Float32Array(0);
    let seeded0 = false;
    let mixSeed = 1;
    const zTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, zTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Hands a mix's cells to one layer's buffers.
    function fillLayer(layer: number, seed: number) {
      if (!gl) return;
      const mix = makeMix(list, cols, rows, seed, charIndex);
      const cells: number[][] = spans.map(() => []);
      for (let k = 0; k < mix.length; k += 3) cells[mix[k + 2]].push(mix[k], mix[k + 1]);
      for (let i = 0; i < cells.length; i++) {
        counts[layer][i] = cells[i].length / 2;
        gl.bindBuffer(gl.ARRAY_BUFFER, instBufs[layer][i]);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cells[i]), gl.STATIC_DRAW);
      }
    }

    function layout(c: number, r: number) {
      if (!gl) return;
      cols = c;
      rows = r;
      cellZ = new Float32Array(cols * rows);
      fillLayer(0, mixSeed);
      gl.bindTexture(gl.TEXTURE_2D, zTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, cols, rows, 0, gl.RED, gl.FLOAT, null);
      seeded0 = false;
      wipe = -1;
    }

    /* -- pointer: a mouse moves the hit point; touch never does */
    let ndcX = 0;
    let ndcY = 0;
    let mouse = false;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = host.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      ndcX = ((e.clientX - r.left) / r.width) * 2 - 1;
      ndcY = -((e.clientY - r.top) / r.height) * 2 + 1;
      mouse = true;
    };
    const onLeave = () => {
      mouse = false;
    };
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);

    /* -- size */
    let cw = 0;
    let ch = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, tier.maxDpr);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (w === cw && h === ch) return false;
      cw = w;
      ch = h;
      canvas.width = w;
      canvas.height = h;
      return true;
    };

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.clearColor(0, 0, 0, 0);

    const view = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -DISTANCE, 1]);
    const proj = new Float32Array(16);
    let clock = 0;
    let hitX = 0;
    let hitY = 0;
    // The wipe: -1 when holding, else 0..1 through it. holdLeft counts down.
    let wipe = -1;
    let holdLeft = HOLD_S;

    function render(dt: number, moving: boolean) {
      if (!gl || lost || !spans.length) return;
      resize();
      const aspect = cw / Math.max(1, ch);
      const halfH = Math.tan((FOV * Math.PI) / 360) * DISTANCE;
      const halfW = halfH * aspect;

      let s = (2 * halfH) / tier.density;
      let c = Math.ceil((2 * halfW * COVER) / s) + 2;
      let r = Math.ceil((2 * halfH * COVER) / s) + 2;
      if (c * r > tier.maxCells) {
        s *= Math.sqrt((c * r) / tier.maxCells);
        c = Math.ceil((2 * halfW * COVER) / s) + 2;
        r = Math.ceil((2 * halfH * COVER) / s) + 2;
      }
      if (c !== cols || r !== rows) layout(c, r);

      const em = s * SIZE_F;
      const depth = s * DEPTH_F;
      const originX = -((cols - 1) / 2) * s;
      const originY = -((rows - 1) / 2) * s;
      perspectiveInto(proj, FOV, aspect, NEAR, FAR);

      // The hit point: the mouse, or a slow walk that leans to the top.
      if (moving) clock += dt;
      const t = moving ? clock : STILL_CLOCK;
      if (mouse && moving) {
        hitX = ndcX * halfW;
        hitY = ndcY * halfH;
      } else {
        hitX = halfW * IDLE_REACH_X * Math.sin(t * IDLE_WX * Math.PI * 2);
        hitY = halfH * (IDLE_LIFT + IDLE_REACH_Y * Math.cos(t * IDLE_WY * Math.PI * 2));
      }

      // The mix holds, then a wipe flips the sheet to the next one.
      if (moving) {
        if (wipe < 0) {
          holdLeft -= dt;
          if (holdLeft <= 0) {
            mixSeed++;
            fillLayer(1, mixSeed);
            wipe = 0;
          }
        } else {
          wipe += dt / WIPE_S;
          if (wipe >= 1) {
            fillLayer(0, mixSeed);
            wipe = -1;
            holdLeft = HOLD_S;
          }
        }
      }

      const scale = s / REF_SPACING;
      const nearZ = NEAR_Z * scale;
      const ramp = Math.max(RAMP * scale * tier.reach, 1e-3);
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const cx = originX + col * s;
          const cy = originY + row * s;
          const d = Math.hypot(hitX - cx, hitY - cy);
          const target = nearZ - d / ramp;
          const i = row * cols + col;
          if (!seeded0 || !moving) {
            cellZ[i] = target;
          } else {
            const dur = Math.min(LAG_MAX, Math.max(LAG_MIN, d / (LAG_DIV * scale)));
            cellZ[i] += (target - cellZ[i]) * (1 - Math.exp((-LAG_K * dt) / dur));
          }
        }
      }
      seeded0 = true;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, zTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RED, gl.FLOAT, cellZ);

      // Lights: Prop's on the left, Opp's on the right, level and still.
      const lightX = halfW * 1.15 + halfH * 0.6;
      const lightZ = halfH * 0.45;

      gl.viewport(0, 0, cw, ch);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(prog);
      gl.uniformMatrix4fv(u.view, false, view);
      gl.uniformMatrix4fv(u.proj, false, proj);
      gl.uniform2f(u.origin, originX, originY);
      gl.uniform1f(u.size, em);
      gl.uniform1f(u.depth, depth);
      gl.uniform1f(u.spacing, s);
      gl.uniform1i(u.cellZ, 0);
      gl.uniform3f(u.eye, 0, 0, DISTANCE);
      gl.uniform3f(u.albedo, chalk[0], chalk[1], chalk[2]);
      gl.uniform3f(u.emissive, chalk[0], chalk[1], chalk[2]);
      gl.uniform3f(u.keyPos, lightX, 0, lightZ);
      gl.uniform3f(u.keyColor, oppLight[0], oppLight[1], oppLight[2]);
      gl.uniform3f(u.accentPos, -lightX, 0, lightZ);
      gl.uniform3f(u.accentColor, propLight[0], propLight[1], propLight[2]);
      gl.uniform1f(u.fogNear, FOG_NEAR);
      gl.uniform1f(u.fogFar, FOG_NEAR + FOG_SPAN);
      gl.uniform1f(u.halfW, halfW);

      const band = FLIP_BAND * s;
      const span = halfW * 1.2 + band;
      const front = wipe < 0 ? -1e6 : -span + ease(wipe) * (2 * span + band);
      gl.uniform1f(u.band, band);
      gl.uniform1f(u.front, front);
      for (let layer = 0; layer < (wipe < 0 ? 1 : 2); layer++) {
        gl.uniform1i(u.layer, layer);
        for (let i = 0; i < spans.length; i++) {
          if (!counts[layer][i]) continue;
          gl.bindVertexArray(vaos[layer][i]);
          gl.drawArraysInstanced(gl.TRIANGLES, spans[i].first, spans[i].count, counts[layer][i]);
        }
      }
      gl.bindVertexArray(null);
    }

    /* -- the loop: runs only while moving, the tab is shown and it's in view */
    let raf = 0;
    let last = -1;
    let inView = true;
    let started = false;

    const frame = (now: number) => {
      raf = 0;
      if (!alive) return;
      const dt = last < 0 ? 1 / 60 : Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      render(dt, true);
      wake();
    };

    function drawStill() {
      // A wipe caught halfway finishes at once, so the still picture is whole.
      if (wipe >= 0) {
        fillLayer(0, mixSeed);
        wipe = -1;
        holdLeft = HOLD_S;
      }
      render(0, false);
    }

    function wake() {
      if (!alive || !started || lost) return;
      const run = !stillRef.current && !document.hidden && inView;
      if (run) {
        if (!raf) raf = requestAnimationFrame(frame);
      } else {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        last = -1;
        if (stillRef.current) drawStill();
      }
    }
    wakeRef.current = wake;

    const onVisibility = () => wake();
    document.addEventListener("visibilitychange", onVisibility);
    const io = new IntersectionObserver((entries) => {
      inView = entries.some((e) => e.isIntersecting);
      wake();
    });
    io.observe(host);
    const ro = new ResizeObserver(() => {
      if (started && !raf && resize()) drawStill();
    });
    ro.observe(host);
    const onLost = (e: Event) => {
      e.preventDefault();
      lost = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };
    canvas.addEventListener("webglcontextlost", onLost);

    // Wait for Inter (at most 2 s), then trace the letters and draw.
    const fonts = document.fonts;
    const fontReady: Promise<unknown> = fonts
      ? Promise.race([fonts.load(fontSpec).catch(() => null), new Promise((r) => setTimeout(r, 2000))])
      : Promise.resolve();
    fontReady.then(() => {
      if (!alive) return;
      buildGlyphs();
      started = true;
      resize();
      drawStill();
      readyRef.current?.();
      wake();
    });

    return () => {
      alive = false;
      wakeRef.current = () => {};
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("webglcontextlost", onLost);
      // Free what this run made. No loseContext(): React's second mount in
      // development gets the same context back, and a lost one draws nothing.
      for (const layer of vaos) for (const v of layer) gl.deleteVertexArray(v);
      for (const layer of instBufs) for (const b of layer) gl.deleteBuffer(b);
      gl.deleteBuffer(geomBuf);
      gl.deleteTexture(zTex);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [wordsKey]);

  return (
    <div ref={hostRef} className="absolute inset-0 overflow-hidden">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
