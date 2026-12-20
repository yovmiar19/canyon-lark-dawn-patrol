// Canyon Lark — arcade flight model and pilot input. Bank to turn, throttle
// discipline to climb, a real stall if you get slow and greedy, fuel that
// turns the sortie into decisions, and a crosswind off the mesa tops.
'use strict';
window.CL = window.CL || {};

CL.STall_SPEED = 48;          // knots: below this the wings give up
CL.UNIT_PER_KNOT = 0.55;      // world units per second at 1 kt
CL.FEET_PER_UNIT = 6;         // HUD altitude scale

CL.newFlightState = function () {
  return {
    pos: new THREE.Vector3(CL.riverX(470), 96, 470),
    yaw: 0.06, pitch: 0.02, roll: 0,        // radians; yaw 0 = north (-Z)
    speed: 86, throttle: 0.72,              // knots, 0..1
    fuel: 100, hull: 100, vy: 0,
    stalled: false, grounded: false, dead: false,
    windX: 0, time: 0
  };
};

CL.headingDeg = function (st) {
  var d = st.yaw * 180 / Math.PI % 360;
  return (d + 360) % 360;
};
CL.forwardVector = function (st) {
  var cp = Math.cos(st.pitch);
  return new THREE.Vector3(Math.sin(st.yaw) * cp, Math.sin(st.pitch), -Math.cos(st.yaw) * cp);
};

// ---- input ------------------------------------------------------------------
CL.input = { keys: {}, mouseX: 0, mouseY: 0, mouseActive: false };
CL.bindInput = function (handlers) {
  window.addEventListener('keydown', function (e) {
    CL.input.keys[e.code] = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
    if (handlers.onKey) handlers.onKey(e.code);
  });
  window.addEventListener('keyup', function (e) { CL.input.keys[e.code] = false; });
  window.addEventListener('mousemove', function (e) {
    CL.input.mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
    CL.input.mouseY = (e.clientY / window.innerHeight - 0.5) * 2;
    CL.input.mouseActive = true;
  });
  window.addEventListener('mousedown', function () { if (handlers.onPointer) handlers.onPointer(); });
};

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
CL.clamp = clamp;

// One physics step. Returns an event object the mission layer reacts to:
// { ground: 'touchdown'|'scrape'|'crash'|null, descent, onRunway }
CL.stepFlight = function (st, dt) {
  var k = CL.input.keys, ev = { ground: null, descent: 0, onRunway: false };
  if (st.dead) return ev;
  st.time += dt;

  // throttle: Shift / Ctrl, or + / -, mouse wheel handled in main
  if (k.ShiftLeft || k.ShiftRight || k.Equal || k.NumpadAdd) st.throttle += dt * 0.55;
  if (k.ControlLeft || k.ControlRight || k.Minus || k.NumpadSubtract) st.throttle -= dt * 0.55;
  st.throttle = clamp(st.throttle, 0, 1);

  // pitch and bank from keys, blended with gentle mouse steering
  var pitchIn = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
  var rollIn = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
  if (CL.input.mouseActive && Math.abs(CL.input.mouseX) > 0.22)
    rollIn += clamp(CL.input.mouseX * 1.4, -1, 1) * 0.7;
  if (CL.input.mouseActive && Math.abs(CL.input.mouseY) > 0.3)
    pitchIn += clamp(-CL.input.mouseY * 1.2, -1, 1) * 0.55;

  var authority = clamp(st.speed / 80, 0.35, 1.15);   // controls answer at every speed, softer slow
  st.pitch += pitchIn * dt * 0.85 * authority;
  if (!pitchIn) st.pitch += (0.015 - st.pitch) * dt * 0.55;      // trim toward level
  st.pitch = clamp(st.pitch, -0.72, 0.62);

  var targetRoll = clamp(rollIn, -1, 1) * 0.92;                  // ~53 degrees of bank
  st.roll += (targetRoll - st.roll) * Math.min(1, dt * (rollIn ? 3.4 : 2.1));

  // bank-to-turn: yaw rate from bank angle and airspeed
  var speedMs = Math.max(14, st.speed * 0.514);
  st.yaw += Math.tan(st.roll) * 9.81 / speedMs * dt * 0.95;

  // energy: thrust vs drag vs gravity along the flight path
  var thrust = st.fuel > 0 ? st.throttle * 38 : 0;
  var drag = 0.0038 * st.speed * st.speed + Math.abs(st.roll) * 4.5;
  st.speed += (thrust - drag - Math.sin(st.pitch) * 28) * dt;
  st.speed = clamp(st.speed, 18, 168);

  // stall: nose drops, sink builds, controls go mushy until speed returns
  st.stalled = st.speed < CL.STall_SPEED && !st.grounded;
  var sink = st.speed < 72 ? (72 - st.speed) * 0.15 : 0;  // slow flight settles onto the strip
  if (st.stalled) {
    st.pitch += (-0.42 - st.pitch) * dt * 1.6;
    sink = (CL.STall_SPEED - st.speed) * 0.32;
    st.roll += Math.sin(st.time * 9) * dt * 0.35;                // wing rock
  }

  // crosswind gusts spilling off the mesas, stronger up high
  st.windX = Math.sin(st.time * 0.23) * 3.4 + Math.sin(st.time * 0.71 + 1.3) * 1.8;

  var fwd = CL.forwardVector(st);
  var v = st.speed * CL.UNIT_PER_KNOT;
  var prevY = st.pos.y;
  st.pos.addScaledVector(fwd, v * dt);
  st.pos.x += st.windX * dt * clamp(st.pos.y / 90, 0.2, 1);
  st.pos.y -= sink * dt;
  st.vy = (st.pos.y - prevY) / Math.max(dt, 0.001);

  // fuel burn: full throttle drinks, gliding sips
  if (st.fuel > 0) st.fuel = Math.max(0, st.fuel - dt * (0.32 + st.throttle * st.throttle * 1.15));

  // keep the Lark inside the canyon country
  st.pos.x = clamp(st.pos.x, -980, 980);
  st.pos.z = clamp(st.pos.z, -1560, 820);
  st.pos.y = Math.min(st.pos.y, 420);

  // ground contact: wheels sit 4.2 units under the fuselage centre
  var groundY = CL.terrainHeight(st.pos.x, st.pos.z);
  var R = CL.RUNWAY;
  ev.onRunway = Math.abs(st.pos.x - R.x) < R.width / 2 + 2 &&
                Math.abs(st.pos.z - R.z) < R.length / 2 + 4;
  if (st.pos.y - 4.2 <= groundY) {
    ev.descent = -st.vy;
    st.pos.y = groundY + 4.2;
    var aligned = Math.abs(((CL.headingDeg(st) + 180) % 360) - 180) < 26 ||
                  Math.abs(CL.headingDeg(st) - 180) < 26;         // either direction on the strip
    if (ev.onRunway && aligned && ev.descent < 9 && st.speed < 92 && Math.abs(st.roll) < 0.42)
      ev.ground = 'touchdown';
    else if (ev.descent < 7 && st.speed < 78 && Math.abs(st.roll) < 0.5)
      ev.ground = 'scrape';                                      // survivable rough arrival
    else
      ev.ground = 'crash';
    st.grounded = true;
  } else {
    st.grounded = false;
  }
  return ev;
};

// Roll-out after touchdown: bleed speed, keep her straight, then stop.
CL.rollOut = function (st, dt) {
  st.speed = Math.max(0, st.speed - dt * 26);
  st.pitch += (0.01 - st.pitch) * dt * 3;
  st.roll += (0 - st.roll) * dt * 3;
  st.throttle = Math.max(0, st.throttle - dt * 1.4);
  var fwd = CL.forwardVector(st); fwd.y = 0; fwd.normalize();
  st.pos.addScaledVector(fwd, st.speed * CL.UNIT_PER_KNOT * dt);
  st.pos.y = CL.terrainHeight(st.pos.x, st.pos.z) + 4.2;
  st.vy = 0;
  return st.speed <= 1.5;
};
