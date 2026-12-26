// The "modern" leaderboard: everything drawn in code (sharp at any size).
// Banner with a faint grid, a 2-1-3 podium of cards and rows for places 4 and 5.
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { font, fitText, ICONS } from './render.js';

const W = 2400;
const PAD = 40;
const BANNER_H = 520;
const CARD_W = 740;
const CARD_GAP = (W - PAD * 2 - CARD_W * 3) / 2;
const CARD_H = 1260;
const LIFT = 0; // all cards the same height, as in the template
const CARDS_Y = PAD + BANNER_H + 40;
const ROW_H = 150;
const ROW_GAP = 22;
const ROWS_Y = CARDS_Y + LIFT + CARD_H + 50;
const H = ROWS_Y + 2 * ROW_H + ROW_GAP + PAD;

const BG = '#1b1c20';
const number = new Intl.NumberFormat('en-US');
const pts = (n) => `${number.format(n)} ${n === 1 ? 'pt' : 'pts'}`;

const PLACES = [
  { label: '1st Place', medal: '🥇', title: 'Top Chatter', accent: '#e9c15a', top: '#4a4026', bottom: '#2a2820' },
  { label: '2nd Place', medal: '🥈', title: 'Active Member', accent: '#b9c3d1', top: '#3b4049', bottom: '#2a2d33' },
  { label: '3rd Place', medal: '🥉', title: 'Rising Star', accent: '#e0976a', top: '#4a3429', bottom: '#2c2522' },
];

// Discord logo, 71x55 viewBox.
const LOGO = new Path2D('M60.1 4.9A58.5 58.5 0 0 0 45.6.4a.2.2 0 0 0-.2.1 40.8 40.8 0 0 0-1.8 3.7 54 54 0 0 0-16.2 0A37.4 37.4 0 0 0 25.6.5a.2.2 0 0 0-.2-.1A58.4 58.4 0 0 0 10.9 4.9a.2.2 0 0 0-.1.1C1.6 18.7-.9 32.1.3 45.4a.2.2 0 0 0 .1.2 58.8 58.8 0 0 0 17.7 8.9.2.2 0 0 0 .2-.1 42 42 0 0 0 3.6-5.9.2.2 0 0 0-.1-.3 38.8 38.8 0 0 1-5.5-2.6.2.2 0 0 1 0-.4l1.1-.9a.2.2 0 0 1 .2 0 41.9 41.9 0 0 0 35.6 0 .2.2 0 0 1 .2 0l1.1.9a.2.2 0 0 1 0 .4 36.4 36.4 0 0 1-5.5 2.6.2.2 0 0 0-.1.3 47.2 47.2 0 0 0 3.6 5.9.2.2 0 0 0 .2.1 58.6 58.6 0 0 0 17.7-8.9.2.2 0 0 0 .1-.2c1.5-15.3-2.5-28.6-10.5-40.4a.2.2 0 0 0-.1-.1ZM23.7 37.3c-3.5 0-6.4-3.2-6.4-7.2s2.8-7.2 6.4-7.2c3.6 0 6.5 3.3 6.4 7.2 0 4-2.8 7.2-6.4 7.2Zm23.6 0c-3.5 0-6.4-3.2-6.4-7.2s2.8-7.2 6.4-7.2c3.6 0 6.5 3.3 6.4 7.2 0 4-2.8 7.2-6.4 7.2Z');

function laurel(ctx, cx, cy, side) {
  // A branch of leaves along an arc, mirrored for the right side.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(side, 1);
  const g = ctx.createLinearGradient(0, -90, 0, 90);
  g.addColorStop(0, '#f3d98b');
  g.addColorStop(1, '#a8812f');
  ctx.fillStyle = g;
  ctx.strokeStyle = g;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  const R = 92;
  ctx.beginPath();
  ctx.arc(R, 0, R, Math.PI * 0.62, Math.PI * 1.32);
  ctx.stroke();
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.66 + i * 0.1);
    const x = R + Math.cos(a) * R, y = Math.sin(a) * R;
    for (const off of [-0.55, 0.55]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + Math.PI / 2 + off + (off > 0 ? 0 : Math.PI));
      ctx.beginPath();
      ctx.ellipse(0, -17, 11, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawBanner(ctx, month) {
  const x = PAD, y = PAD, w = W - PAD * 2, h = BANNER_H;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 36);
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#24324a');
  g.addColorStop(0.55, '#1b2230');
  g.addColorStop(1, '#202a3a');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  // Faint grid, brighter towards the corners.
  const glow = ctx.createRadialGradient(x + w / 2, y + h / 2, 100, x + w / 2, y + h / 2, w * 0.6);
  glow.addColorStop(0, 'rgba(160,185,230,0.03)');
  glow.addColorStop(1, 'rgba(160,185,230,0.16)');
  ctx.strokeStyle = glow;
  ctx.lineWidth = 2;
  for (let gx = x + 60; gx < x + w; gx += 90) {
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
    ctx.stroke();
  }
  for (let gy = y + 40; gy < y + h; gy += 90) {
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#3a475c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 36);
  ctx.stroke();

  const cx = W / 2;
  ctx.save();
  ctx.translate(cx - 71 * 1.35, y + 70);
  ctx.scale(2.7, 2.7);
  ctx.fillStyle = '#ffffff';
  ctx.fill(LOGO);
  ctx.restore();
  laurel(ctx, cx - 180, y + 145, 1);
  laurel(ctx, cx + 180, y + 145, -1);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  fitText(ctx, 'SERVER ACTIVITY LEADERBOARD', cx, y + 380, w - 160, 800, 124, 80);
  ctx.fillStyle = '#9aa4b5';
  const label = month ? new Date(`${month}-15T12:00:00Z`).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
  fitText(ctx, label ? `Top 3 Most Active Members  •  ${label}` : 'Top 3 Most Active Members', cx, y + 460, w - 160, 600, 58, 40);
}

function pill(ctx, text, cx, cy, { color, fill, stroke, size = 40, padX = 30, h = size * 1.75, weight = 600 }) {
  ctx.font = font(weight, size);
  const w = ctx.measureText(text).width + padX * 2;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 2);
}

const alpha = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');

function silhouette(ctx, cx, cy, r) {
  ctx.fillStyle = '#4a4f59';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.18, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.62, r * 0.55, r * 0.42, 0, Math.PI, 0);
  ctx.fill();
}

function crown(ctx, cx, cy, s, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(-40, 22);
  ctx.lineTo(-46, -18);
  ctx.lineTo(-20, 2);
  ctx.lineTo(0, -30);
  ctx.lineTo(20, 2);
  ctx.lineTo(46, -18);
  ctx.lineTo(40, 22);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  for (const [x, y] of [[-46, -18], [0, -30], [46, -18]]) {
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCard(ctx, user, place, x, y, h) {
  const p = PLACES[place];
  const cx = x + CARD_W / 2;
  ctx.save();
  ctx.shadowColor = place === 0 ? alpha(p.accent, 0.35) : 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = place === 0 ? 60 : 30;
  ctx.beginPath();
  ctx.roundRect(x, y, CARD_W, h, 34);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, p.top);
  g.addColorStop(1, p.bottom);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 5;
  ctx.strokeStyle = alpha(p.accent, 0.85);
  ctx.beginPath();
  ctx.roundRect(x, y, CARD_W, h, 34);
  ctx.stroke();

  // An opaque pill first so the card border does not show through the tinted one.
  pill(ctx, `${p.medal} ${p.label}`, cx, y + 85, { color: place === 0 ? p.accent : '#ffffff', fill: alpha(p.accent, 0.18), stroke: alpha(p.accent, 0.8), size: 44, padX: 34 });

  // Avatar with a glowing ring.
  const ay = y + 330, r = 130;
  ctx.save();
  ctx.shadowColor = alpha(p.accent, 0.7);
  ctx.shadowBlur = 50;
  ctx.fillStyle = '#26282d';
  ctx.beginPath();
  ctx.arc(cx, ay, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, ay, r, 0, Math.PI * 2);
  ctx.clip();
  if (user?.avatar) ctx.drawImage(user.avatar, cx - r, ay - r, r * 2, r * 2);
  else silhouette(ctx, cx, ay, r);
  ctx.restore();
  ctx.lineWidth = 10;
  ctx.strokeStyle = p.accent;
  ctx.beginPath();
  ctx.arc(cx, ay, r, 0, Math.PI * 2);
  ctx.stroke();
  if (place === 0) crown(ctx, cx, ay - r - 14, 1.3, '#f2c94c');

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = user ? '#ffffff' : '#8d94a0';
  fitText(ctx, user?.name ?? 'Open spot', cx, ay + r + 105, CARD_W - 80, 800, 66, 54);
  pill(ctx, p.title, cx, ay + r + 170, { color: p.accent, fill: alpha(p.accent, 0.16), stroke: alpha(p.accent, 0.55), size: 38 });

  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 50, ay + r + 235);
  ctx.lineTo(x + CARD_W - 50, ay + r + 235);
  ctx.stroke();

  // Stats: 2x2 boxes.
  const labels = ['Messages', 'Voice', 'Live Streams', 'Media'];
  const icons = ['messages', 'voice', 'live', 'media'];
  const values = user ? [number.format(user.messages), `${number.format(user.voiceHours)}h`, `${number.format(user.liveHours)}h`, number.format(user.media)] : ['–', '–', '–', '–'];
  const bw = (CARD_W - 60 * 2 - 24) / 2, bh = 160, top = ay + r + 275;
  for (let i = 0; i < 4; i++) {
    const bx = x + 60 + (i % 2) * (bw + 24), by = top + Math.floor(i / 2) * (bh + 22);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 22);
    ctx.fill();
    ctx.save();
    ctx.translate(bx + 46, by + 48);
    ctx.scale(0.8, 0.8);
    ctx.fillStyle = ctx.strokeStyle = '#a3abb8';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ICONS[icons[i]](ctx);
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#a3abb8';
    fitText(ctx, labels[i], bx + 80, by + 50, bw - 96, 600, 36, 26);
    ctx.fillStyle = '#ffffff';
    fitText(ctx, values[i], bx + 30, by + 108, bw - 50, 800, 56, 34);
  }

  ctx.textAlign = 'center';
  const footY = y + h - 80;
  if (user) pill(ctx, `${pts(user.points)}  •  🔥 ${user.streak}`, cx, footY, { color: '#e8ebf0', fill: 'rgba(255,255,255,0.07)', stroke: 'rgba(255,255,255,0.18)', size: 44, weight: 800 });
  else pill(ctx, '–', cx, footY, { color: '#8d94a0', fill: 'rgba(255,255,255,0.05)', stroke: 'rgba(255,255,255,0.12)', size: 44 });
}

function drawRow(ctx, user, rank, y) {
  const x = PAD, w = W - PAD * 2, mid = y + ROW_H / 2;
  ctx.fillStyle = '#26282e';
  ctx.strokeStyle = '#3a3e47';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, ROW_H, 30);
  ctx.fill();
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8d94a0';
  fitText(ctx, `#${rank}`, x + 85, mid + 2, 110, 800, 60, 40);

  const ax = x + 230, r = 52;
  ctx.save();
  ctx.beginPath();
  ctx.arc(ax, mid, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#1f2125';
  ctx.fillRect(ax - r, mid - r, r * 2, r * 2);
  if (user?.avatar) ctx.drawImage(user.avatar, ax - r, mid - r, r * 2, r * 2);
  else silhouette(ctx, ax, mid, r);
  ctx.restore();
  ctx.strokeStyle = '#5a606c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(ax, mid, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = user ? '#ffffff' : '#8d94a0';
  fitText(ctx, user?.name ?? 'Open spot', x + 310, mid + 2, 560, 800, 58, 46);
  if (!user) return;
  ctx.fillStyle = '#c3cbd8';
  fitText(ctx, `${pts(user.points)}  •  🔥 ${user.streak}`, x + 900, mid + 2, 400, 800, 50, 34);
  const values = [
    ['messages', number.format(user.messages)],
    ['voice', `${number.format(user.voiceHours)}h`],
    ['live', `${number.format(user.liveHours)}h`],
    ['media', number.format(user.media)],
  ];
  values.forEach(([icon, value], i) => {
    const sx = [1390, 1650, 1880, 2110][i];
    ctx.save();
    ctx.translate(sx, mid);
    ctx.fillStyle = ctx.strokeStyle = '#a3abb8';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ICONS[icon](ctx);
    ctx.restore();
    ctx.fillStyle = '#f1f3f6';
    fitText(ctx, value, sx + 38, mid + 2, i ? 160 : 200, 800, 48, 30);
  });
}

export async function renderModern(users, format = 'png', { month } = {}) {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  drawBanner(ctx, month);
  // Podium order: 2nd, 1st, 3rd.
  [1, 0, 2].forEach((place, col) => {
    const x = PAD + col * (CARD_W + CARD_GAP);
    const lifted = place === 0;
    drawCard(ctx, users[place], place, x, CARDS_Y + (lifted ? 0 : LIFT), CARD_H);
  });
  for (let i = 0; i < 2; i++) drawRow(ctx, users[3 + i], 4 + i, ROWS_Y + i * (ROW_H + ROW_GAP));
  return format === 'jpeg' ? canvas.encode('jpeg', 92) : canvas.encode('png');
}
