// Canyon Lark — Dawn Patrol. Boot, cameras, mission logic: eight golden
// rings down the river, then a landing on the plateau strip. Chase and
// cockpit views, title briefing, win/crash debriefs, screenshot poses.
'use strict';
window.CL = window.CL || {};

var renderer, scene, camera, plane, st, mission;
var camPos = new THREE.Vector3(0, 120, 560);
var lastT = 0, worldT = 0, hitCooldown = 0, fuelWarned = false, stallHornAt = 0;
var shotMode = new URLSearchParams(location.search).get('shot');

function newMission() {
  return {
    phase: 'title', ringsDone: 0, score: 0, elapsed: 0,
    line: 'Fly the golden rings downriver', targetPos: CL.ringPosition(0),
    cockpit: false, paused: false, landed: false
  };
}

function resetFlight() {
  st = CL.newFlightState();
  mission = newMission();
  hitCooldown = 0; fuelWarned = false;
  for (var i = 0; i < CL.rings.length; i++)
    CL.markRing(i, i === 0 ? 'next' : 'waiting');
  placeRingBeacon();
  camPos.set(st.pos.x - 14, st.pos.y + 13, st.pos.z + 38);
}

function placeRingBeacon() {
  if (mission.ringsDone < CL.RING_COURSE.length) {
    var p = CL.ringPosition(mission.ringsDone);
    CL.ringBeacon.visible = true;
    CL.ringBeacon.position.set(p.x, p.y + 40, p.z);
    CL.ringLight.position.copy(p);
    mission.targetPos = p;
  } else {
    CL.ringBeacon.visible = false;
    CL.ringLight.position.set(CL.RUNWAY.x, CL.RUNWAY.y + 26, CL.RUNWAY.z + 60);
    mission.targetPos = new THREE.Vector3(CL.RUNWAY.x, CL.RUNWAY.y + 8, CL.RUNWAY.z + 40);
  }
}

function startMission() {
  resetFlight();
  mission.phase = 'flying';
  CL.el('title').classList.add('hidden');
  CL.el('endscreen').classList.add('hidden');
  CL.el('hud').classList.remove('hidden');
  CL.audio.start(); CL.audio.click();
  CL.banner('✈ RING 1 — follow the golden arrow', 2200);
}

function endMission(won, title, line) {
  mission.phase = 'ended';
  CL.el('end-title').textContent = title;
  CL.el('end-line').textContent = line;
  var grade = !won ? '—'
    : mission.score >= 6200 ? 'S · ACE OF THE CANYON'
    : mission.score >= 5200 ? 'A · DAWN PATROL STAR'
    : mission.score >= 4000 ? 'B · RIVER RUNNER' : 'C · HOME SAFE';
  CL.el('end-stats').innerHTML =
    '<div class="stat"><b>' + mission.score.toLocaleString('en-US') + '</b><span>SCORE</span></div>' +
    '<div class="stat"><b>' + mission.ringsDone + '/' + CL.RING_COURSE.length + '</b><span>RINGS</span></div>' +
    '<div class="stat"><b>' + CL.fmtTime(mission.elapsed) + '</b><span>TIME</span></div>' +
    '<div class="stat"><b>' + Math.max(0, Math.round(st.hull)) + '%</b><span>HULL</span></div>' +
    '<div class="stat"><b>' + grade + '</b><span>GRADE</span></div>';
  CL.el('endscreen').classList.remove('hidden');
  if (won) CL.audio.fanfare();
}

function collectRing() {
  var i = mission.ringsDone;
  CL.markRing(i, 'done');
  mission.ringsDone++;
  var bonus = 500 + Math.round(st.speed) + Math.round(st.fuel);
  mission.score += bonus;
  CL.audio.ringChime(i);
  if (mission.ringsDone < CL.RING_COURSE.length) {
    CL.markRing(mission.ringsDone, 'next');
    mission.line = 'Ring ' + (mission.ringsDone + 1) + ' of ' + CL.RING_COURSE.length + ' — downriver';
    CL.banner('◎ RING ' + mission.ringsDone + '  +' + bonus, 1500);
  } else {
    mission.line = 'All rings! Land on the plateau strip — slow, level, aligned';
    CL.banner('★ ALL RINGS — bring her home to the strip', 2600);
  }
  placeRingBeacon();
}

function damage(amount, label) {
  st.hull -= amount;
  hitCooldown = 1.4;
  CL.audio.thud(amount > 28);
  if (st.hull <= 0) {
    st.dead = true;
    endMission(false, 'The Lark is down',
      'She clipped ' + label + ' once too often. The river keeps the wreck; the dawn keeps the story.');
  } else {
    CL.banner('💥 Clipped ' + label + ' — hull ' + Math.round(st.hull) + '%', 1700);
  }
}

function stepMission(dt) {
  mission.elapsed += dt;
  var ev = CL.stepFlight(st, dt);
  hitCooldown = Math.max(0, hitCooldown - dt);

  // next ring: generous hoop, centre within the gold
  if (mission.ringsDone < CL.RING_COURSE.length) {
    var rp = CL.ringPosition(mission.ringsDone);
    if (st.pos.distanceTo(rp) < 16.5) collectRing();
  }

  // obstacles: mesas, balloons, bridge towers, the bell tower, hangar
  if (hitCooldown <= 0 && !st.dead) {
    for (var i = 0; i < CL.obstacles.length; i++) {
      var o = CL.obstacles[i];
      var ox = o.balloon ? o.balloon.position.x : o.x;
      var oy = o.balloon ? o.balloon.position.y : o.y;
      var dx = st.pos.x - ox, dy = st.pos.y - oy, dz = st.pos.z - o.z;
      var rr = o.r * 0.8;
      if (dx * dx + dy * dy + dz * dz < rr * rr) {
        var d = Math.max(1, Math.sqrt(dx * dx + dy * dy + dz * dz));
        st.pos.x += dx / d * (rr - d + 6); st.pos.y += Math.abs(dy) / d * 5 + 3;
        st.pos.z += dz / d * (rr - d + 6);
        st.speed *= 0.68; st.pitch = Math.max(st.pitch, 0.12);
        damage(o.balloon ? 16 : 32, o.label);
        break;
      }
    }
  }

  if (st.fuel <= 0 && !fuelWarned) {
    fuelWarned = true;
    CL.banner('⛽ Tanks dry — glide her home, Lark', 2600);
  }
  if (st.stalled && worldT - stallHornAt > 0.9) {
    stallHornAt = worldT; CL.audio.stallHorn();
  }

  if (ev.ground === 'touchdown') {
    mission.phase = 'rollout'; mission.landed = true;
    var landingBonus = 900 + Math.round(st.hull) * 6 + Math.round(st.fuel) * 4
      + mission.ringsDone * 120 + Math.max(0, 600 - Math.round(mission.elapsed) * 4);
    mission.score += landingBonus;
    mission.line = 'Touchdown! Roll her out straight';
    CL.banner('🛬 TOUCHDOWN  +' + landingBonus, 2400);
    CL.audio.thud(false);
  } else if (ev.ground === 'scrape') {
    st.pos.y += 7; st.pitch = 0.22; st.speed *= 0.74;
    damage(24, 'the canyon floor');
    if (!st.dead) CL.banner('⚠ Rough scrape — climb away!', 1600);
  } else if (ev.ground === 'crash') {
    st.dead = true; st.hull = Math.min(st.hull, 0);
    CL.audio.thud(true);
    endMission(false, 'Crashed in the canyon',
      ev.onRunway
        ? 'The strip was right there — arrive slower, level and lined up with the lamps.'
        : 'The mesas are unforgiving at dawn. Thread the rings higher and mind the stall.');
  }
}

function updatePlaneTransform() {
  plane.position.copy(st.pos);
  plane.rotation.order = 'YXZ';
  plane.rotation.y = -st.yaw;          // three.js yaw is mirrored vs heading
  plane.rotation.x = st.pitch;
  plane.rotation.z = -st.roll;
}

function updateCamera(dt) {
  var fwd = CL.forwardVector(st);
  if (mission.cockpit) {
    var head = new THREE.Vector3(0, 5.6, 2.6); // over the upper wing, nose + prop in view
    plane.localToWorld(head);
    camera.position.copy(head);
    var look = head.clone().addScaledVector(fwd, 120);
    look.y += Math.sin(st.pitch) * 10 - 7; // eyes over the nose, strip in frame
    camera.up.set(Math.sin(-st.roll) * Math.cos(st.yaw), Math.cos(st.roll), Math.sin(-st.roll) * Math.sin(st.yaw));
    camera.lookAt(look);
    camera.fov = 68;
  } else {
    camera.up.set(0, 1, 0);
    var back = new THREE.Vector3(Math.sin(st.yaw), 0, -Math.cos(st.yaw));
    var side = new THREE.Vector3(back.z, 0, -back.x);
    var wanted = st.pos.clone()
      .addScaledVector(back, -36)
      .addScaledVector(side, -7)
      .add(new THREE.Vector3(0, 12.5 - st.pitch * 9, 0));
    var groundY = CL.terrainHeight(wanted.x, wanted.z) + 5;
    if (wanted.y < groundY) wanted.y = groundY;
    camPos.lerp(wanted, Math.min(1, dt * 4.2));
    camera.position.copy(camPos);
    var lookAt = st.pos.clone().addScaledVector(fwd, 64);
    lookAt.y += 3;
    camera.lookAt(lookAt);
    camera.fov = 60;
  }
  camera.updateProjectionMatrix();
  // dawn shadows follow the Lark
  CL.sunLight.position.set(st.pos.x - 620, st.pos.y + 520, st.pos.z - 380);
  CL.sunLight.target.position.copy(st.pos);
}

function frame(now) {
  requestAnimationFrame(frame);
  var dt = Math.min(0.1, (now - lastT) / 1000 || 0.016);
  lastT = now;
  if (mission.paused) { renderer.render(scene, camera); return; }
  worldT += dt;

  if (mission.phase === 'flying') { var n = dt > 0.04 ? 2 : 1; for (var s2 = 0; s2 < n; s2++) stepMission(dt / n); }
  else if (mission.phase === 'rollout') {
    mission.elapsed += dt;
    if (CL.rollOut(st, dt)) {
      var allRings = mission.ringsDone === CL.RING_COURSE.length;
      endMission(true, allRings ? 'Perfect dawn patrol!' : 'Home on the plateau',
        allRings
          ? 'Eight rings, a lamplit strip, and coffee still warm at the hangar. The canyon salutes you.'
          : 'Down safe with ' + mission.ringsDone + ' of ' + CL.RING_COURSE.length +
            ' rings — the mail run counts, but the canyon keeps a few secrets.');
    }
  } else if (mission.phase === 'title') {
    // attract flight behind the briefing card
    st.pos.z -= dt * 26; st.pos.x = CL.riverX(st.pos.z) + Math.sin(worldT * 0.4) * 12;
    st.pos.y = 92 + Math.sin(worldT * 0.55) * 7;
    st.roll = Math.sin(worldT * 0.4) * 0.22; st.yaw = Math.cos(worldT * 0.4) * 0.1;
    if (st.pos.z < -700) { st.pos.z = 470; }
  }

  updatePlaneTransform();
  CL.animateBiplane(plane, worldT, st.throttle, st.speed);
  CL.animateWorld(worldT, dt);
  if (CL.ringBeacon.visible) {
    var pulse = 1 + Math.sin(worldT * 4) * 0.16;
    CL.rings[mission.ringsDone].scale.set(pulse, pulse, 1);
    CL.ringBeacon.material.opacity = 0.15 + Math.sin(worldT * 4) * 0.06;
  }
  updateCamera(dt);
  if (mission.phase !== 'title') CL.updateHud(st, mission);
  CL.audio.update(st.throttle, st.speed, mission.phase === 'flying' || mission.phase === 'rollout');
  renderer.render(scene, camera);
}

// ---- screenshot poses: real renders of the game, posed mid-sortie ----------
function poseShot(name) {
  CL.el('title').classList.add('hidden');
  CL.el('hud').classList.remove('hidden');
  mission.phase = 'flying';
  var R = CL.RUNWAY;
  function setRings(n, score, elapsed, line) {
    mission.ringsDone = n; mission.score = score; mission.elapsed = elapsed; mission.line = line;
    for (var i = 0; i < CL.rings.length; i++)
      CL.markRing(i, i < n ? 'done' : i === n ? 'next' : 'waiting');
    placeRingBeacon();
  }
  if (name === 'cover') {
    st.pos.set(CL.riverX(385) - 4, 86, 385); st.yaw = 0.05; st.pitch = 0.03; st.roll = -0.16;
    st.speed = 94; st.throttle = 0.78; st.fuel = 96;
    setRings(0, 0, 9, 'Ring 1 of 8 — follow the golden arrow');
    camPos.set(st.pos.x - 17, st.pos.y + 10, st.pos.z + 37);
  } else if (name === 'cockpit') {
    st.pos.set(R.x - 3, 89, R.z + 218); st.yaw = 0.01; st.pitch = -0.06; st.roll = 0.05;
    st.speed = 82; st.throttle = 0.46; st.fuel = 41;
    setRings(8, 5210, 118, 'All rings! Land on the plateau strip');
    mission.cockpit = true;
    CL.el('cockpit').classList.remove('hidden');
    CL.el('instruments').classList.add('hidden');
  } else if (name === 'bank') {
    st.pos.set(CL.riverX(-512) + 16, 74, -512); st.yaw = -0.24; st.pitch = 0.05; st.roll = 0.82;
    st.speed = 101; st.throttle = 0.84; st.fuel = 63; st.hull = 100;
    setRings(5, 3180, 74, 'Ring 6 of 8 — through the bridge gate');
    camPos.set(st.pos.x + 24, st.pos.y + 13, st.pos.z + 34);
  } else if (name === 'approach') {
    st.pos.set(R.x + 7, 90, R.z + 292); st.yaw = -0.03; st.pitch = -0.07; st.roll = 0.1;
    st.speed = 74; st.throttle = 0.34; st.fuel = 38;
    setRings(8, 5210, 126, 'Final approach — lamps lit, windsock west');
    camPos.set(st.pos.x - 31, st.pos.y + 11, st.pos.z + 34);
  }
  worldT = 12.3;
  updatePlaneTransform();
  CL.animateBiplane(plane, worldT, st.throttle, st.speed);
  CL.animateWorld(worldT, 0.016);
  updateCamera(1);           // snap, no smoothing lag in a still
  CL.updateHud(st, mission);
  renderer.render(scene, camera);
  window.__shotReady = true;
}

function setCockpit(on) {
  mission.cockpit = on;
  CL.el('cockpit').classList.toggle('hidden', !on);
  CL.el('instruments').classList.toggle('hidden', on);
  CL.banner(on ? '🕹 Cockpit — gauges lit' : '✈ Chase view', 1100);
}

function init() {
  renderer = new THREE.WebGLRenderer({ canvas: CL.el('gl'), antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.5, 9000);

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); resize();

  CL.buildWorld(scene);
  plane = CL.buildBiplane(); scene.add(plane);
  resetFlight();

  CL.bindInput({
    onKey: function (code) {
      if (code === 'Enter' && mission.phase !== 'flying' && mission.phase !== 'rollout') startMission();
      else if (code === 'KeyC' && mission.phase === 'flying') setCockpit(!mission.cockpit);
      else if (code === 'KeyR' && mission.phase !== 'title') startMission();
      else if (code === 'KeyP' && (mission.phase === 'flying' || mission.phase === 'rollout')) {
        mission.paused = !mission.paused;
        CL.el('paused').classList.toggle('hidden', !mission.paused);
      }
    },
    onPointer: function () { CL.audio.start(); }
  });
  window.addEventListener('wheel', function (e) {
    if (mission.phase === 'flying')
      st.throttle = CL.clamp(st.throttle - Math.sign(e.deltaY) * 0.06, 0, 1);
  }, { passive: true });
  CL.el('start-btn').addEventListener('click', startMission);
  CL.el('again-btn').addEventListener('click', startMission);

  if (shotMode) { poseShot(shotMode); return; }
  requestAnimationFrame(frame);
}

window.addEventListener('DOMContentLoaded', init);
