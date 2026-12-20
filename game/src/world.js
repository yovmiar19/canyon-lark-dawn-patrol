// Canyon Lark — the world: a turquoise river winding through layered red
// mesas at golden hour, with a village, a suspension bridge, striped
// balloons, a windmill, eight golden rings and a lamplit plateau runway.
'use strict';
window.CL = window.CL || {};

CL.RUNWAY = { x: 110, z: -1190, y: 62, length: 280, width: 36, heading: 0 }; // heading 0 = north (-Z)

CL.riverX = function (z) {
  return 95 * Math.sin(z * 0.0038) + 45 * Math.sin(z * 0.0011 + 1.7);
};

// deterministic hash noise so every visit builds the same canyon
CL.noise2 = function (x, z) {
  var s = Math.sin(x * 0.013 + z * 0.017) * 0.55
        + Math.sin(x * 0.041 - z * 0.029 + 2.1) * 0.28
        + Math.sin((x + z) * 0.007 + 0.6) * 0.45;
  return s; // roughly -1.3 .. 1.3
};

function smoothstep(a, b, v) {
  var t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
CL.smoothstep = smoothstep;

// Analytic ground height, shared by the terrain mesh and flight physics.
CL.terrainHeight = function (x, z) {
  var d = Math.abs(x - CL.riverX(z));
  // canyon walls: flat river floor, terraced strata, high scrub plateau
  var wall = smoothstep(55, 300, d);
  var h = wall * wall * 108;
  h += Math.floor(Math.max(0, h) / 16) * 3.2 * wall;          // strata steps
  h += CL.noise2(x, z) * 13 * wall;                            // rocky relief
  h += smoothstep(420, 900, Math.abs(x)) * 46;                 // far ranges
  h += smoothstep(560, 900, z) * 30 + smoothstep(-1420, -1750, z) * 40;
  // the plateau airstrip: a flat mesa top the river bends away from
  var rx = Math.abs(x - CL.RUNWAY.x), rz = Math.abs(z - CL.RUNWAY.z);
  var flat = (1 - smoothstep(120, 300, rx)) * (1 - smoothstep(210, 430, rz));
  h = h * (1 - flat) + CL.RUNWAY.y * flat;
  return h;
};

// ring course down the river: [z, height, sideways offset from the water]
CL.RING_COURSE = [
  [300, 80, 0], [120, 64, -26], [-60, 90, 24], [-240, 58, -18],
  [-420, 84, 20], [-600, 68, 0], [-780, 94, -24], [-950, 86, 14]
];
CL.ringPosition = function (i) {
  var c = CL.RING_COURSE[i];
  return new THREE.Vector3(CL.riverX(c[0]) + c[2], c[1], c[0]);
};

CL.obstacles = [];   // {x,y,z,r,label} spheres the Lark must not kiss
CL.animated = [];    // {obj, kind, phase} things that move each frame
CL.rings = [];

function mat(color, opts) {
  var m = new THREE.MeshLambertMaterial({ color: color });
  if (opts) for (var k in opts) m[k] = opts[k];
  return m;
}
function box(w, h, d, color, x, y, z, parent) {
  var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  (parent || CL.scene).add(m); return m;
}
function cyl(rt, rb, h, seg, color, x, y, z, parent) {
  var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  (parent || CL.scene).add(m); return m;
}

// ---- sky, sun, light -------------------------------------------------------
CL.buildSky = function () {
  var geo = new THREE.SphereGeometry(4200, 24, 16);
  var cols = [], pos = geo.attributes.position;
  var top = new THREE.Color(0x3d8fd1), mid = new THREE.Color(0x9fd4e8),
      low = new THREE.Color(0xffc98a), sun = new THREE.Color(0xffe9b0), c = new THREE.Color();
  for (var i = 0; i < pos.count; i++) {
    var y = pos.getY(i) / 4200, x = pos.getX(i) / 4200;
    if (y > 0.22) c.copy(mid).lerp(top, smoothstep(0.22, 0.85, y));
    else c.copy(low).lerp(mid, smoothstep(-0.08, 0.22, y));
    c.lerp(sun, Math.pow(Math.max(0, -x * 0.75 + y * 0.35 + 0.25), 3) * 0.75); // dawn glow, west
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  var sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false
  }));
  sky.position.z = -350; CL.scene.add(sky);

  // the low sun itself, a bright disc with a halo sprite
  var sunDisc = new THREE.Mesh(new THREE.CircleGeometry(150, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4, fog: false }));
  sunDisc.position.set(-2600, 620, -1900); sunDisc.lookAt(0, 120, -350); CL.scene.add(sunDisc);

  CL.scene.fog = new THREE.Fog(0xf2c184, 850, 3400);
  var hemi = new THREE.HemisphereLight(0xbfe3ff, 0xb06a35, 0.95); CL.scene.add(hemi);
  var sunLight = new THREE.DirectionalLight(0xffdfae, 1.9);
  sunLight.position.set(-700, 520, -420);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1536, 1536);
  sunLight.shadow.camera.left = -420; sunLight.shadow.camera.right = 420;
  sunLight.shadow.camera.top = 420; sunLight.shadow.camera.bottom = -420;
  sunLight.shadow.camera.far = 2600; sunLight.shadow.bias = -0.0006;
  CL.scene.add(sunLight); CL.scene.add(sunLight.target);
  CL.sunLight = sunLight;
};

// ---- terrain + river -------------------------------------------------------
CL.buildTerrain = function () {
  var W = 2100, D = 2600, SX = 168, SZ = 208;
  var geo = new THREE.PlaneGeometry(W, D, SX, SZ);
  geo.rotateX(-Math.PI / 2);
  var pos = geo.attributes.position, cols = [];
  var palette = [
    [2, new THREE.Color(0xe9c47e)], [14, new THREE.Color(0xdca45e)],
    [34, new THREE.Color(0xe08a48)], [58, new THREE.Color(0xd06a38)],
    [82, new THREE.Color(0xb5502f)], [104, new THREE.Color(0xc98a52)],
    [999, new THREE.Color(0x9c7a44)]
  ];
  var scrub = new THREE.Color(0x6f9a4e), c = new THREE.Color();
  for (var i = 0; i < pos.count; i++) {
    var x = pos.getX(i), z = pos.getZ(i) - 350;
    var h = CL.terrainHeight(x, z);
    pos.setY(i, h); pos.setZ(i, z);
    for (var p = 0; p < palette.length; p++) if (h <= palette[p][0]) { c.copy(palette[p][1]); break; }
    if (h > 88 && CL.noise2(x * 1.7, z * 1.7) > 0.25) c.lerp(scrub, 0.55); // green mesa tops
    var band = 0.92 + 0.08 * Math.sin(h * 0.55);                            // strata striping
    cols.push(c.r * band, c.g * band, c.b * band);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  var ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  ground.receiveShadow = true; CL.scene.add(ground);

  // river ribbons: pale bank, turquoise water, bright heart of the current
  function ribbon(width, y, color, opacity) {
    var pts = [], idx = [], n = 0;
    for (var z = 760; z >= -1120; z -= 24) {
      var cx = CL.riverX(z), dx = (CL.riverX(z - 12) - CL.riverX(z + 12)) / 24;
      var inv = 1 / Math.sqrt(1 + dx * dx);
      pts.push(cx - width / 2 * inv, y, z - width / 2 * dx * inv,
               cx + width / 2 * inv, y, z + width / 2 * dx * inv);
      if (n > 0) { var a = (n - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      n++;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setIndex(idx); g.computeVertexNormals();
    var m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({
      color: color, transparent: opacity < 1, opacity: opacity, emissive: color, emissiveIntensity: 0.16
    }));
    m.receiveShadow = true; CL.scene.add(m); return m;
  }
  ribbon(74, 1.1, 0xeed9a0, 1);
  CL.water = ribbon(50, 1.7, 0x17b8b0, 1);
  ribbon(20, 2.0, 0x7fe8dd, 0.85);
};

// ---- mesas, trees, cacti, clouds ------------------------------------------
CL.buildMesas = function () {
  var spots = [
    [-430, 380, 150, 128], [470, 300, 180, 142], [-520, 40, 200, 156], [540, -120, 170, 120],
    [-470, -330, 190, 148], [500, -470, 210, 160], [-560, -640, 220, 138], [560, -760, 190, 150],
    [-480, -940, 180, 126], [620, -1020, 230, 168], [-640, -1180, 240, 172], [330, 620, 150, 110],
    [-350, 660, 170, 118], [430, -1330, 200, 140]
  ];
  var layers = [0xb44e2c, 0xd97e3f, 0xc65a30, 0xe0a45c];
  spots.forEach(function (s, i) {
    var g = new THREE.Group(); g.position.set(s[0], 0, s[1]); CL.scene.add(g);
    var y = 0;
    for (var l = 0; l < 4; l++) {
      var lh = s[3] * (l === 3 ? 0.16 : 0.28), r = s[2] * (1 - l * 0.16);
      cyl(r * 0.86, r, lh, 8, layers[l], 0, y + lh / 2, 0, g).rotation.y = i * 0.7 + l * 0.22;
      y += lh;
    }
    cyl(s[2] * 0.5, s[2] * 0.55, 4, 8, 0x6f9a4e, 0, y + 2, 0, g); // scrub cap
    CL.obstacles.push({ x: s[0], y: s[3] * 0.55, z: s[1], r: s[2] * 0.82, label: 'a mesa wall' });
  });

  // cottonwood trees along the banks + saguaro cacti on the slopes
  var trunkM = mat(0x6b4423), leafM = mat(0x4e8f3e), leafM2 = mat(0x74b34c);
  for (var t = 0; t < 150; t++) {
    var z = 680 - t * 12.5 - (t % 7) * 3, side = t % 2 ? 1 : -1;
    var x = CL.riverX(z) + side * (44 + (t * 37) % 46);
    var gy = CL.terrainHeight(x, z); if (gy > 46) continue;
    var tree = new THREE.Group(); tree.position.set(x, gy, z); CL.scene.add(tree);
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 7, 6), trunkM);
    trunk.position.y = 3.5; trunk.castShadow = true; tree.add(trunk);
    var crown = new THREE.Mesh(new THREE.IcosahedronGeometry(5.2 + (t % 5), 0), t % 3 ? leafM : leafM2);
    crown.position.y = 10.5; crown.castShadow = true; tree.add(crown);
  }
  for (var k = 0; k < 46; k++) {
    var cz = 620 - k * 42, cx2 = CL.riverX(cz) + (k % 2 ? 1 : -1) * (120 + (k * 53) % 150);
    var cy = CL.terrainHeight(cx2, cz); if (cy < 18 || cy > 96) continue;
    var cactus = new THREE.Group(); cactus.position.set(cx2, cy, cz); CL.scene.add(cactus);
    cyl(1.1, 1.3, 11, 7, 0x3e7d46, 0, 5.5, 0, cactus);
    cyl(0.7, 0.7, 5, 6, 0x3e7d46, 2.6, 7.5, 0, cactus);
    cyl(0.7, 0.7, 4, 6, 0x3e7d46, -2.4, 6.2, 0, cactus);
  }

  // dawn clouds: flat-bottomed white clusters drifting slowly east
  for (var cl = 0; cl < 16; cl++) {
    var cloud = new THREE.Group();
    cloud.position.set(-900 + (cl * 263) % 1800, 330 + (cl * 47) % 150, 650 - cl * 135);
    for (var b = 0; b < 5; b++) {
      var puff = new THREE.Mesh(new THREE.SphereGeometry(34 - b * 4, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xfff8ec, transparent: true, opacity: 0.94 }));
      puff.position.set(b * 34 - 62, (b % 2) * 9, (b % 3) * 12 - 10);
      puff.scale.y = 0.42; cloud.add(puff);
    }
    CL.scene.add(cloud);
    CL.animated.push({ obj: cloud, kind: 'cloud', phase: cl * 1.7 });
  }
};

// ---- village, bridge, windmill --------------------------------------------
CL.buildVillage = function () {
  var vz = -430, vx = CL.riverX(vz) + 118;
  var wallCols = [0xf6e3c2, 0xf2c894, 0xe8a87c, 0xfaf0dc, 0xecc9a3];
  var roofCols = [0xb44e2c, 0x8f3a24, 0xc65a30, 0x7a4a2b];
  for (var i = 0; i < 16; i++) {
    var hx = vx + (i % 4) * 26 - 40 + (i * 13) % 9, hz = vz + Math.floor(i / 4) * 30 - 46;
    var hy = CL.terrainHeight(hx, hz), w = 13 + (i % 3) * 3, h = 8 + (i % 4) * 2;
    box(w, h, 12, wallCols[i % 5], hx, hy + h / 2, hz);
    var roof = cyl(0.1, w * 0.78, 6, 4, roofCols[i % 4], hx, hy + h + 3, hz);
    roof.rotation.y = Math.PI / 4; roof.scale.z = 0.82;
    box(2.4, 3.4, 0.4, 0xffd98a, hx - w / 4, hy + h * 0.55, hz + 6.1); // lamplit windows
    box(2.4, 3.4, 0.4, 0xffd98a, hx + w / 4, hy + h * 0.55, hz + 6.1);
  }
  // church with a bell tower — the village landmark from the air
  var chx = vx - 6, chy = CL.terrainHeight(chx, vz - 78);
  box(16, 13, 30, 0xfaf0dc, chx, chy + 6.5, vz - 78);
  var croof = cyl(0.1, 12.5, 8, 4, 0x8f3a24, chx, chy + 17, vz - 78);
  croof.rotation.y = Math.PI / 4; croof.scale.z = 1.9;
  box(8, 30, 8, 0xf6e3c2, chx, chy + 15, vz - 58);
  cyl(0.1, 6.4, 10, 4, 0x2e7f86, chx, chy + 35, vz - 58).rotation.y = Math.PI / 4;
  box(3.4, 5, 0.4, 0xffd98a, chx, chy + 24, vz - 53.8);
  CL.obstacles.push({ x: chx, y: chy + 20, z: vz - 58, r: 9, label: 'the bell tower' });

  // suspension bridge where ring six waits
  var bz = -600, bx = CL.riverX(bz);
  var deckY = 44;
  box(300, 3, 13, 0x8a5a33, bx, deckY, bz);
  box(300, 1.2, 15, 0xd9b078, bx, deckY + 2, bz);
  [-92, 92].forEach(function (off) {
    box(7, 86, 7, 0xc65a30, bx + off, 43, bz - 6);
    box(7, 86, 7, 0xc65a30, bx + off, 43, bz + 6);
    box(7, 5, 19, 0xa8442a, bx + off, 84, bz);
    CL.obstacles.push({ x: bx + off, y: 60, z: bz, r: 11, label: 'a bridge tower' });
  });
  var cableMat = new THREE.LineBasicMaterial({ color: 0x4a2c14 });
  [-7, 7].forEach(function (off) {
    var pts = [];
    for (var s = -150; s <= 150; s += 10) {
      var sag = 86 - 38 * Math.cos(s / 150 * Math.PI / 2) * (Math.abs(s) < 92 ? 1 : 0.25);
      pts.push(new THREE.Vector3(bx + s, Math.max(deckY + 4, sag), bz + off));
    }
    CL.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat));
  });

  // windmill on the west bank, blades turning in the dawn breeze
  var wz = -250, wx = CL.riverX(wz) - 108, wy = CL.terrainHeight(wx, wz);
  cyl(2.2, 4.6, 34, 8, 0xe8dcc4, wx, wy + 17, wz);
  cyl(0.1, 5.4, 8, 8, 0x8f3a24, wx, wy + 38, wz);
  var blades = new THREE.Group(); blades.position.set(wx + 5.4, wy + 32, wz); CL.scene.add(blades);
  for (var bl = 0; bl < 4; bl++) {
    var blade = box(1.2, 17, 4.6, 0xfaf0dc, 0, 9.5, 0, blades);
    var holder = new THREE.Group(); holder.rotation.x = bl * Math.PI / 2;
    blades.remove(blade); holder.add(blade); blades.add(holder);
  }
  CL.animated.push({ obj: blades, kind: 'windmill', phase: 0 });
  CL.obstacles.push({ x: wx, y: wy + 26, z: wz, r: 13, label: 'the windmill' });
};

// ---- balloons ---------------------------------------------------------------
function balloonTexture(c1, c2) {
  var cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
  var g = cv.getContext('2d');
  for (var i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c1 : c2; g.fillRect(i * 16, 0, 16, 64); }
  var tex = new THREE.CanvasTexture(cv); return tex;
}
CL.buildBalloons = function () {
  var defs = [
    [-150, 128, 190, '#e2483d', '#fff3d6'], [170, 150, -30, '#2e7f86', '#ffd23e'],
    [-190, 118, -350, '#7a4fa3', '#ffb7d5'], [210, 142, -700, '#ff8c2e', '#fff3d6'],
    [-160, 156, -880, '#2e6fd8', '#ffffff']
  ];
  defs.forEach(function (d, i) {
    var g = new THREE.Group(); g.position.set(d[0], d[1], d[2]); CL.scene.add(g);
    var env = new THREE.Mesh(new THREE.SphereGeometry(17, 18, 14),
      new THREE.MeshLambertMaterial({ map: balloonTexture(d[3], d[4]) }));
    env.scale.y = 1.18; env.castShadow = true; g.add(env);
    cyl(4.5, 2.2, 7, 8, d[3], 0, -21, 0, g);
    box(6.5, 5.5, 6.5, 0x8a5a33, 0, -27.5, 0, g);
    CL.animated.push({ obj: g, kind: 'balloon', phase: i * 2.3, baseY: d[1], baseX: d[0] });
    CL.obstacles.push({ x: d[0], y: d[1], z: d[2], r: 20, label: 'a balloon', balloon: g });
  });
};

// ---- rings ------------------------------------------------------------------
CL.buildRings = function () {
  for (var i = 0; i < CL.RING_COURSE.length; i++) {
    var p = CL.ringPosition(i);
    var ring = new THREE.Mesh(
      new THREE.TorusGeometry(17, 1.7, 12, 40),
      new THREE.MeshLambertMaterial({ color: 0xffc93e, emissive: 0xff9d00, emissiveIntensity: 0.85 })
    );
    ring.position.copy(p); ring.castShadow = true; CL.scene.add(ring);
    // chevron pennants under the hoop so the gate reads from far off
    for (var f = -1; f <= 1; f++) {
      var flag = new THREE.Mesh(new THREE.ConeGeometry(2.6, 7, 4), mat(f ? 0xe2483d : 0x2e7f86));
      flag.position.set(p.x + f * 9, p.y - 20, p.z); flag.rotation.x = Math.PI; CL.scene.add(flag);
    }
    CL.rings.push(ring);
  }
  // light pillar + glow on the next ring only
  CL.ringBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.2, 190, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd23e, transparent: true, opacity: 0.20, depthWrite: false, side: THREE.DoubleSide })
  );
  CL.scene.add(CL.ringBeacon);
  CL.ringLight = new THREE.PointLight(0xffb52e, 2.2, 150); CL.scene.add(CL.ringLight);
};
CL.markRing = function (i, state) { // 'next' | 'done' | 'waiting'
  var m = CL.rings[i].material;
  if (state === 'done') {
    m.color.set(0x53d769); m.emissive.set(0x1d9e4b); m.emissiveIntensity = 0.55;
    m.transparent = true; m.opacity = 0.34; CL.rings[i].scale.set(0.62, 0.62, 1);
  } else if (state === 'next') {
    m.color.set(0xffd23e); m.emissive.set(0xff9d00); m.emissiveIntensity = 1.15;
    m.transparent = false; m.opacity = 1; CL.rings[i].scale.set(1, 1, 1);
  } else {
    m.color.set(0xd8b25e); m.emissive.set(0x8a5a00); m.emissiveIntensity = 0.35;
    m.transparent = false; m.opacity = 1; CL.rings[i].scale.set(1, 1, 1);
  }
};

// ---- plateau runway ---------------------------------------------------------
CL.buildRunway = function () {
  var R = CL.RUNWAY, g = new THREE.Group(); CL.scene.add(g);
  // graded dirt apron, then the dark strip with painted thresholds
  var apron = new THREE.Mesh(new THREE.CircleGeometry(215, 36), mat(0xdca45e));
  apron.rotation.x = -Math.PI / 2; apron.position.set(R.x, R.y + 0.15, R.z);
  apron.receiveShadow = true; g.add(apron);
  var strip = box(R.width, 0.5, R.length, 0x4c4238, R.x, R.y + 0.3, R.z, g);
  strip.castShadow = false;
  for (var d = -5; d <= 5; d++) // centreline dashes
    box(1.6, 0.62, 13, 0xfff6e0, R.x, R.y + 0.34, R.z + d * 24, g).castShadow = false;
  [-1, 1].forEach(function (end) { // threshold bars
    for (var b = -2; b <= 2; b++)
      box(3.4, 0.62, 16, 0xfff6e0, R.x + b * 6.4, R.y + 0.34, R.z + end * (R.length / 2 - 12), g).castShadow = false;
    box(R.width - 2, 0.62, 2.2, 0xffd23e, R.x, R.y + 0.34, R.z + end * (R.length / 2 - 2), g).castShadow = false;
  });
  // edge lamps, lit for the dawn arrival, chasing toward the far end
  CL.runwayLamps = [];
  for (var l = 0; l <= 10; l++) [-1, 1].forEach(function (side) {
    var lamp = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd98a }));
    lamp.position.set(R.x + side * (R.width / 2 + 3), R.y + 1.6, R.z - R.length / 2 + l * (R.length / 10));
    g.add(lamp); CL.runwayLamps.push(lamp);
    cyl(0.28, 0.28, 1.6, 5, 0x3a2a1c, lamp.position.x, R.y + 0.8, lamp.position.z, g);
  });
  // approach lamps on the near (south) end, guiding the final
  for (var a = 1; a <= 4; a++) {
    var al = new THREE.Mesh(new THREE.SphereGeometry(1.7, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0x7ef0c9 }));
    al.position.set(R.x, R.y + 1.4 + a * 0.4, R.z + R.length / 2 + a * 22); g.add(al);
    CL.runwayLamps.push(al);
  }
  // windsock, hangar, fuel drums, a parked sister Lark
  var sockX = R.x + 42, sockZ = R.z + 96;
  cyl(0.35, 0.5, 17, 6, 0xfaf0dc, sockX, R.y + 8.5, sockZ, g);
  var sock = new THREE.Group(); sock.position.set(sockX, R.y + 16.4, sockZ); g.add(sock);
  var cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 11, 10), mat(0xff7a1e));
  cone.rotation.z = Math.PI / 2; cone.position.x = 5.5; cone.castShadow = true; sock.add(cone);
  var cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.8, 6, 10), mat(0xfff3d6));
  cone2.rotation.z = Math.PI / 2; cone2.position.x = 12.5; sock.add(cone2);
  CL.animated.push({ obj: sock, kind: 'windsock', phase: 0 });

  var hangar = new THREE.Group(); hangar.position.set(R.x - 74, R.y, R.z - 40); g.add(hangar);
  box(46, 15, 34, 0x2e7f86, 0, 7.5, 0, hangar);
  var hroof = cyl(17, 17, 46, 14, 0xc65a30, 0, 15, 0, hangar);
  hroof.rotation.z = Math.PI / 2; hroof.scale.set(1, 1, 0.55);
  box(34, 12, 1, 0x1d4a50, 0, 6, 17.2, hangar);
  box(34, 2.6, 1.2, 0xffd23e, 0, 13.4, 17.2, hangar);
  for (var dr = 0; dr < 6; dr++)
    cyl(2.1, 2.1, 5.4, 10, dr % 2 ? 0xe2483d : 0x2e6fd8, R.x - 44 + dr * 5.4, R.y + 2.7, R.z + 30, g);
  // scrub, rocks and a dirt track so the plateau reads as a worked airstrip
  for (var sb = 0; sb < 54; sb++) {
    var ang = sb * 2.39996, rad = 96 + (sb * 61) % 150;      // golden-angle scatter
    var sx = R.x + Math.cos(ang) * rad, sz = R.z + Math.sin(ang) * rad * 1.25;
    if (Math.abs(sx - R.x) < 34) continue;
    var sy = CL.terrainHeight(sx, sz);
    if (sb % 3 === 0) {
      var rock = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4 + (sb % 4), 0), mat(0xa86a44));
      rock.position.set(sx, sy + 1.2, sz); rock.castShadow = true; g.add(rock);
    } else {
      var bush = new THREE.Mesh(new THREE.IcosahedronGeometry(3.1 + (sb % 3), 0),
        mat(sb % 2 ? 0x5d8a42 : 0x74b34c));
      bush.position.set(sx, sy + 2.2, sz); bush.scale.y = 0.72; bush.castShadow = true; g.add(bush);
    }
  }
  var track = box(9, 0.34, 210, 0xc99a5e, R.x - 58, R.y + 0.22, R.z + 120, g);
  track.rotation.y = 0.32; track.castShadow = false;
  CL.obstacles.push({ x: R.x - 74, y: R.y + 12, z: R.z - 40, r: 30, label: 'the hangar' });
};

CL.buildWorld = function (scene) {
  CL.scene = scene;
  CL.buildSky(); CL.buildTerrain(); CL.buildMesas();
  CL.buildVillage(); CL.buildBalloons(); CL.buildRings(); CL.buildRunway();
  // a dawn flock circling the bridge
  CL.birds = new THREE.Group(); CL.scene.add(CL.birds);
  for (var i = 0; i < 7; i++) {
    var bird = new THREE.Group();
    var w1 = box(4.6, 0.25, 1.5, 0x3a2a3c, -2.4, 0, 0, bird);
    var w2 = box(4.6, 0.25, 1.5, 0x3a2a3c, 2.4, 0, 0, bird);
    w1.castShadow = w2.castShadow = false;
    bird.userData = { w1: w1, w2: w2, off: i * 0.9 };
    CL.birds.add(bird);
  }
};

CL.animateWorld = function (t, dt) {
  for (var i = 0; i < CL.animated.length; i++) {
    var a = CL.animated[i];
    if (a.kind === 'balloon') {
      a.obj.position.y = a.baseY + Math.sin(t * 0.35 + a.phase) * 5;
      a.obj.position.x = a.baseX + Math.sin(t * 0.11 + a.phase) * 9;
      a.obj.rotation.y = t * 0.05 + a.phase;
    } else if (a.kind === 'cloud') {
      a.obj.position.x += dt * 3.2;
      if (a.obj.position.x > 1150) a.obj.position.x = -1150;
    } else if (a.kind === 'windmill') {
      a.obj.rotation.x = t * 0.9;
    } else if (a.kind === 'windsock') {
      a.obj.rotation.y = -0.7 + Math.sin(t * 0.8) * 0.22;
      a.obj.rotation.z = Math.sin(t * 2.3) * 0.07;
    }
  }
  if (CL.water) CL.water.material.emissiveIntensity = 0.14 + Math.sin(t * 1.6) * 0.05;
  if (CL.runwayLamps) for (var l = 0; l < CL.runwayLamps.length; l++) {
    var on = Math.floor(t * 2.4 - l * 0.55) % 3 !== 0;
    CL.runwayLamps[l].material.color.set(on ? 0xffe9a8 : 0xb8862e);
  }
  if (CL.birds) {
    var bz = -600, bx = CL.riverX(bz);
    CL.birds.children.forEach(function (bird, i) {
      var ang = t * 0.16 + bird.userData.off;
      bird.position.set(bx + Math.cos(ang) * (95 + i * 7), 128 + Math.sin(t + i) * 5, bz + Math.sin(ang) * (95 + i * 7));
      bird.rotation.y = -ang;
      var flap = Math.sin(t * 7 + i * 1.3) * 0.55;
      bird.userData.w1.rotation.z = flap; bird.userData.w2.rotation.z = -flap;
    });
  }
};
