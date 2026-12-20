// Canyon Lark — instruments: the HUD readouts, compass strip, river-chart
// minimap and the lit cockpit gauges. Everything a screenshot must show:
// altitude, speed and heading, big and amber.
'use strict';
window.CL = window.CL || {};

CL.el = function (id) { return document.getElementById(id); };
CL.fmtTime = function (s) {
  var m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return m + ':' + (ss < 10 ? '0' : '') + ss;
};

CL.banner = function (text, holdMs) {
  var b = CL.el('banner');
  b.textContent = text; b.classList.remove('hidden');
  clearTimeout(CL._bannerTimer);
  CL._bannerTimer = setTimeout(function () { b.classList.add('hidden'); }, holdMs || 1900);
};

CL.updateHud = function (st, mission) {
  var altFt = Math.max(0, Math.round((st.pos.y - CL.terrainHeight(st.pos.x, st.pos.z)) * CL.FEET_PER_UNIT));
  var mslFt = Math.round(st.pos.y * CL.FEET_PER_UNIT);
  CL.el('alt').textContent = mslFt.toLocaleString('en-US');
  CL.el('spd').textContent = Math.round(st.speed);
  var hdg = Math.round(CL.headingDeg(st)) % 360;
  CL.el('hdg').textContent = ('00' + hdg).slice(-3) + '°';
  var vs = Math.round(st.vy * CL.FEET_PER_UNIT * 60 / 50) * 50;
  CL.el('vs').textContent = (vs > 0 ? '+' : '') + vs.toLocaleString('en-US');

  CL.el('score').textContent = mission.score.toLocaleString('en-US');
  CL.el('rings').textContent = mission.ringsDone + '/' + CL.RING_COURSE.length;
  CL.el('timer').textContent = CL.fmtTime(mission.elapsed);
  CL.el('mission-line').textContent = mission.line;

  CL.el('throttle-fill').style.width = (st.throttle * 100) + '%';
  CL.el('throttle-pct').textContent = Math.round(st.throttle * 100) + '%';
  CL.el('fuel-fill').style.width = st.fuel + '%';
  CL.el('fuel-pct').textContent = Math.round(st.fuel) + '%';
  CL.el('hull-fill').style.width = Math.max(0, st.hull) + '%';
  CL.el('hull-pct').textContent = Math.max(0, Math.round(st.hull)) + '%';
  var wind = st.windX;
  CL.el('wind-line').textContent = 'WIND ' + (Math.abs(wind) < 1.2 ? 'calm'
    : (wind > 0 ? '→ east ' : '← west ') + Math.abs(Math.round(wind * 2.2)) + ' kt')
    + ' · AGL ' + altFt.toLocaleString('en-US') + ' ft';

  CL.el('stall').classList.toggle('hidden', !st.stalled);
  CL.drawCompass(hdg);
  CL.drawMinimap(st, mission);
  if (mission.cockpit) CL.drawGauges(st);
  CL.pointRingArrow(st, mission);
};

// arrow around the reticle pointing at the next ring (or the runway)
CL.pointRingArrow = function (st, mission) {
  var target = mission.targetPos;
  var arrow = CL.el('ring-arrow');
  if (!target) { arrow.style.opacity = '0'; return; }
  arrow.style.opacity = '1';
  var dx = target.x - st.pos.x, dz = target.z - st.pos.z;
  var bearing = Math.atan2(dx, -dz);                    // 0 = north
  var rel = bearing - st.yaw;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  var dy = target.y - st.pos.y;
  var tilt = CL.clamp(-dy / 90, -0.7, 0.7);
  arrow.style.transform = 'translateX(-50%) rotate(' + (rel * 180 / Math.PI) + 'deg)';
  arrow.style.color = Math.abs(rel) < 0.16 && Math.abs(dy) < 26 ? '#7ef0c9' : '#ffd23e';
  arrow.title = 'target ' + Math.round(Math.sqrt(dx * dx + dz * dz)) + 'm';
  CL.el('reticle').style.transform =
    'translate(-50%,' + (-50 + tilt * 60) + '%)';
};

CL.drawCompass = function (hdg) {
  var cv = CL.el('compass-canvas'), g = cv.getContext('2d');
  var W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,248,234,0.06)'; g.fillRect(0, 0, W, H);
  var names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  g.textAlign = 'center'; g.font = '900 15px Trebuchet MS, sans-serif';
  for (var raw = Math.floor((hdg - 72) / 5) * 5; raw <= hdg + 72; raw += 5) {
    var d = raw - hdg;
    var deg = ((raw % 360) + 360) % 360;
    var x = W / 2 + d * 2.45;
    if (deg % 45 === 0) {
      g.fillStyle = deg === 0 ? '#ff5147' : '#ffd23e';
      g.fillText(names[deg], x, 17);
      g.fillRect(x - 1, 21, 2, 9);
    } else if (deg % 30 === 0) {
      g.fillStyle = '#fff3d6'; g.font = '700 12px Trebuchet MS, sans-serif';
      g.fillText(String(deg / 10), x, 16);
      g.font = '900 15px Trebuchet MS, sans-serif';
      g.fillRect(x - 0.75, 21, 1.5, 7);
    } else if (deg % 15 === 0) {
      g.fillStyle = 'rgba(255,243,214,.85)'; g.fillRect(x - 0.75, 21, 1.5, 7);
    } else {
      g.fillStyle = 'rgba(255,243,214,.65)'; g.fillRect(x - 0.5, 24, 1, 5);
    }
  }
  g.fillStyle = '#7ef0c9';
  g.beginPath(); g.moveTo(W / 2 - 7, 0); g.lineTo(W / 2 + 7, 0); g.lineTo(W / 2, 9); g.fill();
};

// river chart: the winding water, rings still to fly, strip, and the Lark
CL.drawMinimap = function (st, mission) {
  var cv = CL.el('minimap'), g = cv.getContext('2d');
  var W = cv.width, H = cv.height;
  function mx(x) { return W / 2 + x * 0.16; }
  function mz(z) { return H - (z + 1400) * (H / 2050); }
  var grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#c65a30'); grad.addColorStop(1, '#e0a45c');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#17b8b0'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath();
  for (var z = 640; z >= -1120; z -= 40) {
    var x = mx(CL.riverX(z)), y = mz(z);
    if (z === 640) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
  g.strokeStyle = '#7fe8dd'; g.lineWidth = 2.5; g.stroke();
  for (var i = 0; i < CL.RING_COURSE.length; i++) {
    var p = CL.ringPosition(i);
    g.beginPath(); g.arc(mx(p.x), mz(p.z), i === mission.ringsDone ? 5.5 : 4, 0, Math.PI * 2);
    g.fillStyle = i < mission.ringsDone ? '#53d769' : (i === mission.ringsDone ? '#ffd23e' : 'rgba(255,243,214,.8)');
    g.fill(); g.strokeStyle = '#7a4a00'; g.lineWidth = 1.2; g.stroke();
  }
  var R = CL.RUNWAY;
  g.fillStyle = '#4c4238'; g.fillRect(mx(R.x) - 3.5, mz(R.z + R.length / 2), 7, (R.length) * (H / 2050));
  g.fillStyle = '#ffd23e'; g.font = '900 10px Trebuchet MS, sans-serif'; g.textAlign = 'center';
  g.fillText('STRIP', mx(R.x), mz(R.z) - 4);
  // the Lark, as a little arrow
  g.save(); g.translate(mx(st.pos.x), mz(st.pos.z)); g.rotate(st.yaw);
  g.fillStyle = '#ffffff'; g.strokeStyle = '#c93a2e'; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(0, -8); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6); g.closePath();
  g.fill(); g.stroke(); g.restore();
  g.fillStyle = '#fff3d6'; g.font = '900 11px Trebuchet MS, sans-serif';
  g.fillText('N ↑', W - 18, 14);
};

// ---- lit cockpit gauges -----------------------------------------------------
function gaugeDial(g, cx, cy, r, label, valueText, frac, redFrom) {
  g.save();
  var grad = g.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  grad.addColorStop(0, '#3d4a52'); grad.addColorStop(1, '#10181d');
  g.fillStyle = grad; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.lineWidth = 5; g.strokeStyle = '#c9973f'; g.stroke();
  g.lineWidth = 2; g.strokeStyle = 'rgba(255,220,150,.5)';
  g.beginPath(); g.arc(cx, cy, r - 5, 0, Math.PI * 2); g.stroke();
  for (var i = 0; i <= 10; i++) {
    var a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    var inner = r - (i % 5 === 0 ? 17 : 12);
    g.strokeStyle = redFrom !== null && i / 10 >= redFrom ? '#ff5147' : '#ffe9c4';
    g.lineWidth = i % 5 === 0 ? 3.4 : 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    g.lineTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7));
    g.stroke();
  }
  var na = Math.PI * 0.75 + CL.clamp(frac, 0, 1) * Math.PI * 1.5;
  g.strokeStyle = '#ffd23e'; g.lineWidth = 4.5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx - Math.cos(na) * r * 0.18, cy - Math.sin(na) * r * 0.18);
  g.lineTo(cx + Math.cos(na) * (r - 14), cy + Math.sin(na) * (r - 14)); g.stroke();
  g.fillStyle = '#c9973f'; g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffcf87'; g.textAlign = 'center';
  g.font = '900 13px Trebuchet MS, sans-serif'; g.fillText(label, cx, cy + r * 0.52);
  g.fillStyle = '#ffffff'; g.font = '900 21px Trebuchet MS, sans-serif';
  g.fillText(valueText, cx, cy + r * 0.82);
  // glass glint
  g.fillStyle = 'rgba(255,255,255,.10)';
  g.beginPath(); g.ellipse(cx - r * 0.34, cy - r * 0.42, r * 0.42, r * 0.2, -0.6, 0, Math.PI * 2); g.fill();
  g.restore();
}

CL.drawGauges = function (st) {
  var cv = CL.el('gauges'), g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);
  var altFt = Math.round(st.pos.y * CL.FEET_PER_UNIT);
  var hdg = Math.round(CL.headingDeg(st)) % 360;
  gaugeDial(g, 105, 92, 78, 'ALTITUDE ft', altFt.toLocaleString('en-US'), altFt / 2400, null);
  gaugeDial(g, 275, 92, 78, 'AIRSPEED kt', String(Math.round(st.speed)), st.speed / 170, 0.82);
  // artificial horizon in the middle, banked with the Lark
  g.save();
  g.beginPath(); g.arc(445, 92, 78, 0, Math.PI * 2); g.clip();
  g.translate(445, 92); g.rotate(-st.roll);
  var pitchPx = st.pitch * 90;
  g.fillStyle = '#5db6e8'; g.fillRect(-110, -110 + pitchPx, 220, 110);
  g.fillStyle = '#c67a3a'; g.fillRect(-110, pitchPx, 220, 110);
  g.fillStyle = '#ffffff'; g.fillRect(-110, pitchPx - 1.5, 220, 3);
  g.restore();
  g.lineWidth = 5; g.strokeStyle = '#c9973f';
  g.beginPath(); g.arc(445, 92, 78, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#ffd23e'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(445 - 42, 92); g.lineTo(445 - 14, 92); g.lineTo(445, 102);
  g.lineTo(445 + 14, 92); g.lineTo(445 + 42, 92); g.stroke();
  g.fillStyle = '#ffcf87'; g.textAlign = 'center'; g.font = '900 13px Trebuchet MS, sans-serif';
  g.fillText('HORIZON', 445, 92 + 41);
  gaugeDial(g, 615, 92, 78, 'HEADING', ('00' + hdg).slice(-3) + '°', hdg / 360, null);
  // little fuel + throttle lamps on the right edge
  g.fillStyle = st.fuel < 22 ? '#ff5147' : '#53d769';
  g.beginPath(); g.arc(728, 52, 11, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffcf87'; g.font = '900 11px Trebuchet MS, sans-serif'; g.fillText('FUEL', 728, 82);
  g.fillStyle = st.stalled ? '#ff5147' : '#3d4a52';
  g.beginPath(); g.arc(728, 118, 11, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffcf87'; g.fillText('STALL', 728, 148);
};
