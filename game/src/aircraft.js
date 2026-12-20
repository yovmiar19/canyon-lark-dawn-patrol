// Canyon Lark — the aeroplane: a red-and-cream biplane with twin wings,
// cabane struts, a spinning prop, spatted wheels and a scarfed pilot.
// Local axes: nose toward -Z, wings along X, up is +Y.
'use strict';
window.CL = window.CL || {};

function part(geo, color, x, y, z, parent, rough) {
  var m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: color }));
  m.position.set(x, y, z); m.castShadow = true;
  parent.add(m); return m;
}
function strut(x1, y1, z1, x2, y2, z2, r, color, parent) {
  var a = new THREE.Vector3(x1, y1, z1), b = new THREE.Vector3(x2, y2, z2);
  var len = a.distanceTo(b);
  var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6),
    new THREE.MeshLambertMaterial({ color: color }));
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  m.castShadow = true; parent.add(m); return m;
}

var RED = 0xc93a2e, CREAM = 0xfff1d4, TEAL = 0x2e7f86, DARK = 0x3a2a1c, GOLD = 0xffc93e;

function buildWing(span, chord, y, z, parent) {
  var wing = new THREE.Group(); wing.position.set(0, y, z); parent.add(wing);
  // cream centre section, red outer panels, gold tips — reads at a glance
  part(new THREE.BoxGeometry(span * 0.34, 0.42, chord), CREAM, 0, 0, 0, wing);
  [-1, 1].forEach(function (s) {
    part(new THREE.BoxGeometry(span * 0.33, 0.42, chord), RED, s * span * 0.335, 0, 0, wing);
    var tip = part(new THREE.SphereGeometry(chord * 0.52, 10, 8), GOLD, s * span * 0.5, 0, 0, wing);
    tip.scale.set(0.55, 0.16, 1);
    // aileron hint along the trailing edge
    part(new THREE.BoxGeometry(span * 0.3, 0.2, chord * 0.24), TEAL, s * span * 0.34, -0.05, chord * 0.6, wing);
  });
  return wing;
}

CL.buildBiplane = function () {
  var plane = new THREE.Group();
  var body = new THREE.Group(); plane.add(body); plane.userData.body = body;

  // fuselage: tapered cream tube with a red engine cowling and gold stripe
  var fus = part(new THREE.CylinderGeometry(1.55, 0.62, 13.5, 14), CREAM, 0, 0, 1.2, body);
  fus.rotation.x = Math.PI / 2;
  var cowl = part(new THREE.CylinderGeometry(1.85, 1.6, 3.4, 14), RED, 0, 0.1, -5.6, body);
  cowl.rotation.x = Math.PI / 2;
  var ring = part(new THREE.TorusGeometry(1.86, 0.22, 8, 20), GOLD, 0, 0.1, -7.25, body);
  var stripe = part(new THREE.CylinderGeometry(1.58, 1.1, 1.1, 14), TEAL, 0, 0.02, -3.2, body);
  stripe.rotation.x = Math.PI / 2;
  // exhaust stubs + intake scoop
  [-1, 1].forEach(function (s) {
    var ex = part(new THREE.CylinderGeometry(0.3, 0.36, 2.6, 7), DARK, s * 1.7, -0.7, -4.6, body);
    ex.rotation.x = Math.PI / 2.3;
  });
  part(new THREE.BoxGeometry(1.1, 0.7, 2.2), GOLD, 0, 1.95, -5.2, body);

  // propeller: two wooden blades + translucent blur disc + brass spinner
  var prop = new THREE.Group(); prop.position.set(0, 0.1, -7.9); body.add(prop);
  [-1, 1].forEach(function (s) {
    var blade = part(new THREE.BoxGeometry(0.85, 5.6, 0.22), 0x8a5a33, 0, s * 2.9, 0, prop);
    blade.rotation.y = 0.5;
    part(new THREE.BoxGeometry(0.9, 1.1, 0.26), GOLD, 0, s * 5.3, 0, prop);
  });
  var disc = new THREE.Mesh(new THREE.CircleGeometry(5.9, 28),
    new THREE.MeshBasicMaterial({ color: 0xffe9c4, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  prop.add(disc);
  var spinner = part(new THREE.ConeGeometry(0.85, 2.0, 12), GOLD, 0, 0, -0.8, prop);
  spinner.rotation.x = -Math.PI / 2;
  plane.userData.prop = prop; plane.userData.propDisc = disc;

  // twin wings with stagger, interplane + cabane struts, rigging wires
  buildWing(21, 3.6, 3.15, -2.6, body);   // upper
  buildWing(18.4, 3.3, -0.95, -1.7, body); // lower
  [-1, 1].forEach(function (s) {
    [3.4, 7.6].forEach(function (x) {
      strut(s * x, -0.8, -3.1, s * x, 3.0, -4.0, 0.17, DARK, body);
      strut(s * x, -0.8, -0.2, s * x, 3.0, -1.1, 0.17, DARK, body);
      strut(s * x, -0.8, -3.1, s * x, 3.0, -1.1, 0.05, 0x222222, body);
      strut(s * x, -0.8, -0.2, s * x, 3.0, -4.0, 0.05, 0x222222, body);
    });
    strut(s * 1.1, 1.5, -3.9, s * 2.4, 3.05, -4.1, 0.16, DARK, body);
    strut(s * 1.1, 1.5, -1.2, s * 2.4, 3.05, -1.0, 0.16, DARK, body);
  });
  // centre-section fuel tank + a tiny windscreen
  var tank = part(new THREE.CylinderGeometry(1.0, 1.0, 4.6, 12), RED, 0, 3.75, -2.6, body);
  tank.rotation.z = Math.PI / 2;
  var screen = part(new THREE.BoxGeometry(2.2, 1.5, 0.12), 0xbfeef2, 0, 2.5, -1.15, body);
  screen.material.transparent = true; screen.material.opacity = 0.55; screen.rotation.x = -0.35;

  // open cockpit: coaming, seat, pilot with helmet, goggles and scarf
  var coaming = part(new THREE.TorusGeometry(1.35, 0.34, 8, 18), 0x6b4423, 0, 1.72, 0.9, body);
  coaming.rotation.x = Math.PI / 2; coaming.scale.set(1, 1.45, 1);
  part(new THREE.SphereGeometry(1.05, 12, 10), 0x2e4a6b, 0, 1.95, 1.25, body);      // jacket
  var head = part(new THREE.SphereGeometry(0.82, 14, 12), 0xf2c094, 0, 3.05, 1.05, body);
  var helmet = part(new THREE.SphereGeometry(0.9, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x6b4423, 0, 3.18, 1.08, body);
  part(new THREE.TorusGeometry(0.8, 0.16, 6, 16), DARK, 0, 3.3, 1.02, body).rotation.x = Math.PI / 2.4;
  var scarf = part(new THREE.BoxGeometry(0.85, 0.16, 3.6), GOLD, 0.25, 2.75, 3.4, body);
  scarf.rotation.x = 0.28; plane.userData.scarf = scarf;
  // headrest fairing tapering to the tail
  var fairing = part(new THREE.ConeGeometry(0.95, 4.6, 10), RED, 0, 1.5, 3.9, body);
  fairing.rotation.x = Math.PI / 2.15;

  // tail: red fin with gold sun, cream stabiliser, teal rudder
  var fin = part(new THREE.BoxGeometry(0.34, 3.6, 3.4), RED, 0, 2.2, 7.3, body);
  fin.rotation.x = 0.18;
  var sun = part(new THREE.CircleGeometry(1.05, 18), GOLD, 0.2, 2.7, 7.5, body);
  sun.rotation.y = Math.PI / 2;
  var sun2 = sun.clone(); sun2.position.x = -0.2; sun2.rotation.y = -Math.PI / 2; body.add(sun2);
  part(new THREE.BoxGeometry(8.6, 0.34, 2.7), CREAM, 0, 0.85, 7.5, body);
  [-1, 1].forEach(function (s) {
    part(new THREE.BoxGeometry(2.2, 0.36, 2.7), RED, s * 3.4, 0.85, 7.5, body);
    strut(s * 0.5, -0.3, 6.4, s * 3.2, 0.75, 7.4, 0.1, DARK, body);
  });
  part(new THREE.BoxGeometry(0.3, 2.9, 1.7), TEAL, 0, 1.5, 9.15, body);

  // fixed gear: V-struts, axle, spatted wheels, tailskid
  [-1, 1].forEach(function (s) {
    strut(s * 1.2, -1.2, -3.6, s * 3.1, -3.6, -2.7, 0.24, DARK, body);
    strut(s * 1.2, -1.2, -0.9, s * 3.1, -3.6, -2.7, 0.24, DARK, body);
    var wheel = part(new THREE.CylinderGeometry(1.55, 1.55, 0.85, 16), 0x2b2b30, s * 3.35, -3.75, -2.7, body);
    wheel.rotation.z = Math.PI / 2;
    var hub = part(new THREE.CylinderGeometry(0.62, 0.62, 0.95, 12), GOLD, s * 3.35, -3.75, -2.7, body);
    hub.rotation.z = Math.PI / 2;
    var spat = part(new THREE.SphereGeometry(1.85, 12, 10), RED, s * 3.35, -3.35, -2.7, body);
    spat.scale.set(0.42, 0.72, 1.25);
  });
  strut(-3.1, -3.6, -2.7, 3.1, -3.6, -2.7, 0.2, DARK, body);
  strut(0, -0.5, 8.3, 0, -2.1, 9.3, 0.16, DARK, body);

  // navigation lamps: red port, green starboard, white tail — lit at dawn
  var lampL = part(new THREE.SphereGeometry(0.42, 8, 8), 0xff3b30, -10.5, 3.15, -2.6, body);
  var lampR = part(new THREE.SphereGeometry(0.42, 8, 8), 0x35e065, 10.5, 3.15, -2.6, body);
  lampL.material = new THREE.MeshBasicMaterial({ color: 0xff5147 });
  lampR.material = new THREE.MeshBasicMaterial({ color: 0x4dff7a });

  plane.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
  return plane;
};

// spin the prop and flutter the scarf; speed is knots, throttle 0..1
CL.animateBiplane = function (plane, t, throttle, speedKt) {
  var u = plane.userData;
  u.prop.rotation.z -= (6 + throttle * 46) * 0.016;
  u.propDisc.material.opacity = 0.05 + throttle * 0.17;
  u.scarf.rotation.x = 0.28 + Math.sin(t * 11) * 0.13 * (0.4 + speedKt / 120);
  u.scarf.rotation.y = Math.sin(t * 7.3) * 0.2;
  u.body.position.y = Math.sin(t * 23) * 0.03 * (0.3 + throttle); // engine shake
};
