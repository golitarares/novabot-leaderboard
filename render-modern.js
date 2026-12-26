// The "modern" leaderboard: everything drawn in code (sharp at any size).
// Proportions follow the reference mock-up: light text, thin borders, lots of air.
import { createCanvas } from '@napi-rs/canvas';
import { font, fitText, ICONS } from './render.js';

const W = 2400;
const PAD = 48;
const BANNER_H = 380;
const CARD_W = 720;
const CARD_GAP = (W - PAD * 2 - CARD_W * 3) / 2;
const CARD_H = 950;
const LIFT = 50; // the 1st place card stands higher
const CARDS_Y = PAD + BANNER_H + 90;
const ROW_H = 128;
const ROW_GAP = 20;
const ROWS_Y = CARDS_Y + LIFT + CARD_H + 56;
const H = ROWS_Y + 2 * ROW_H + ROW_GAP + PAD;

const BG = '#1e1f23';
const number = new Intl.NumberFormat('en-US');
const pts = (n) => `${number.format(n)} ${n === 1 ? 'pt' : 'pts'}`;
const alpha = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');

const PLACES = [
  { label: '1ST PLACE', title: 'Top Chatter', accent: '#e8bd4f', band: ['#4a3d1c', '#2e2a20'], text: '#f1cf6d' },
  { label: '2ND PLACE', title: 'Active Member', accent: '#9aa3b0', band: ['#5d636d', '#3a3e46'], text: '#dde2e8' },
  { label: '3RD PLACE', title: 'Rising Star', accent: '#d08a5e', band: ['#6b4634', '#3b2d27'], text: '#f0b48c' },
];

function circuit(ctx, x, y, w, h) {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  ctx.save();
  ctx.lineWidth = 2;
  for (const side of [0, 1]) {
    for (let i = 0; i < 11; i++) {
      const sy = y + 24 + rnd() * (h - 48);
      const len = 220 + rnd() * 380;
      const sx = side ? x + w : x;
      const dir = side ? -1 : 1;
      const bend = sx + dir * len * (0.3 + rnd() * 0.35);
      const dy = (rnd() > 0.5 ? 1 : -1) * (24 + rnd() * 50);
      const ex = sx + dir * len;
      ctx.strokeStyle = ctx.fillStyle = `rgba(140,160,195,${0.08 + rnd() * 0.1})`;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(bend, sy);
      ctx.lineTo(bend + dir * Math.abs(dy), sy + dy);
      ctx.lineTo(ex, sy + dy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex, sy + dy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBanner(ctx, month) {
  const x = PAD, y = PAD, w = W - PAD * 2, h = BANNER_H;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 24);
  ctx.fillStyle = '#25272c';
  ctx.fill();
  ctx.clip();
  circuit(ctx, x, y, w, h);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 24);
  ctx.stroke();

  const cx = W / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  fitText(ctx, 'SERVER ACTIVITY LEADERBOARD', cx, y + 200, w - 800, 700, 96, 64);
  ctx.fillStyle = '#b3b8c2';
  const label = month ? new Date(`${month}-15T12:00:00Z`).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : 'this Month';
  fitText(ctx, `Top 3 Most Active Members  •  ${label}`, cx, y + 280, w - 800, 400, 48, 34);
}

function pill(ctx, text, cx, cy, { color, fill, stroke, size = 38, padX = 28, h = size * 1.7, weight = 500 }) {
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
  return w;
}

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
  for (const [x, y] of [[-46, -18], [0, -30], [46, -18]]) {
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Small medal drawn in code (emoji medals look different on every phone). */
function medal(ctx, x, y, color) {
  ctx.fillStyle = '#c0453f';
  ctx.beginPath();
  ctx.moveTo(x - 9, y - 22);
  ctx.lineTo(x + 9, y - 22);
  ctx.lineTo(x + 4, y - 4);
  ctx.lineTo(x - 4, y - 4);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y + 6, 13, 0, Math.PI * 2);
  ctx.fill();
}

function drawCard(ctx, user, place, x, y, h) {
  const p = PLACES[place];
  const cx = x + CARD_W / 2;
  const bandH = 270 + (h - CARD_H);
  const R = 22;

  ctx.save();
  ctx.shadowColor = place === 0 ? alpha(p.accent, 0.22) : 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = place === 0 ? 50 : 24;
  ctx.beginPath();
  ctx.roundRect(x, y, CARD_W, h, R);
  ctx.fillStyle = '#26282d';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, CARD_W, h, R);
  ctx.clip();
  const band = ctx.createLinearGradient(0, y, 0, y + bandH);
  band.addColorStop(0, p.band[0]);
  band.addColorStop(1, p.band[1]);
  ctx.fillStyle = band;
  ctx.fillRect(x, y, CARD_W, bandH);
  ctx.fillStyle = alpha(p.accent, 0.7);
  ctx.fillRect(x, y + bandH - 1.5, CARD_W, 3);
  ctx.restore();
  ctx.lineWidth = place === 0 ? 4 : 3;
  ctx.strokeStyle = place === 0 ? p.accent : alpha(p.accent, 0.75);
  ctx.beginPath();
  ctx.roundRect(x, y, CARD_W, h, R);
  ctx.stroke();

  // Place badge: medal + label.
  ctx.font = font(700, 34);
  const bw = ctx.measureText(p.label).width + 100, by = y + 66;
  ctx.beginPath();
  ctx.roundRect(cx - bw / 2, by - 28, bw, 56, 28);
  ctx.fillStyle = 'rgba(20,21,24,0.35)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = alpha(p.accent, 0.6);
  ctx.stroke();
  medal(ctx, cx - bw / 2 + 36, by - 2, p.accent);
  ctx.fillStyle = p.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(p.label, cx - bw / 2 + 64, by + 2);

  // Avatar on the band's edge, with a small crown badge.
  const ay = y + bandH, r = 118;
  ctx.fillStyle = '#26282d';
  ctx.beginPath();
  ctx.arc(cx, ay, r + 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, ay, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#2f3238';
  ctx.fillRect(cx - r, ay - r, r * 2, r * 2);
  if (user?.avatar) ctx.drawImage(user.avatar, cx - r, ay - r, r * 2, r * 2);
  else silhouette(ctx, cx, ay, r);
  ctx.restore();
  ctx.lineWidth = 6;
  ctx.strokeStyle = p.accent;
  ctx.beginPath();
  ctx.arc(cx, ay, r + 4, 0, Math.PI * 2);
  ctx.stroke();
  const kx = cx + r * 0.72, ky = ay + r * 0.72;
  ctx.fillStyle = '#2a2c31';
  ctx.beginPath();
  ctx.arc(kx, ky, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = alpha(p.accent, 0.9);
  ctx.stroke();
  crown(ctx, kx, ky + 3, 0.42, '#cfd4db');

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = user ? '#f2f3f5' : '#8d94a0';
  fitText(ctx, user?.name ?? 'Open spot', cx, ay + r + 88, CARD_W - 100, 600, 54, 42);
  pill(ctx, p.title, cx, ay + r + 145, { color: p.text, fill: alpha(p.accent, 0.14), stroke: alpha(p.accent, 0.45), size: 32, padX: 24, weight: 500 });

  // Stats in one framed panel.
  const labels = ['Messages', 'Voice', 'Live Streams', 'Media'];
  const icons = ['messages', 'voice', 'live', 'media'];
  const values = user ? [number.format(user.messages), `${number.format(user.voiceHours)}h`, `${number.format(user.liveHours)}h`, number.format(user.media)] : ['–', '–', '–', '–'];
  const px = x + 60, pw = CARD_W - 120, py = ay + r + 200, ph = 250;
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 18);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const bx = px + 36 + (i % 2) * (pw / 2 - 6), by2 = py + 34 + Math.floor(i / 2) * 110;
    ctx.save();
    ctx.translate(bx + 16, by2 + 18);
    ctx.scale(0.62, 0.62);
    ctx.fillStyle = ctx.strokeStyle = '#9aa2ae';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ICONS[icons[i]](ctx);
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#a9b0bb';
    fitText(ctx, labels[i], bx + 48, by2 + 19, pw / 2 - 90, 400, 32, 24);
    ctx.fillStyle = '#ffffff';
    fitText(ctx, values[i], bx + 48, by2 + 64, pw / 2 - 90, 600, 42, 30);
  }

  const footY = y + h - 64;
  pill(ctx, user ? `${pts(user.points)}  •  🔥 ${user.streak}` : '–', cx, footY, { color: user ? '#d9dde3' : '#8d94a0', fill: 'rgba(255,255,255,0.05)', stroke: 'rgba(255,255,255,0.14)', size: 32, padX: 30, weight: 500 });
}

function drawRow(ctx, user, rank, y) {
  const x = PAD, w = W - PAD * 2, mid = y + ROW_H / 2;
  ctx.fillStyle = '#25272c';
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x, y, w, ROW_H, 22);
  ctx.fill();
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7f8693';
  fitText(ctx, `#${rank}`, x + 80, mid + 2, 100, 600, 46, 34);

  const ax = x + 200, r = 42;
  ctx.save();
  ctx.beginPath();
  ctx.arc(ax, mid, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#2f3238';
  ctx.fillRect(ax - r, mid - r, r * 2, r * 2);
  if (user?.avatar) ctx.drawImage(user.avatar, ax - r, mid - r, r * 2, r * 2);
  else silhouette(ctx, ax, mid, r);
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.fillStyle = user ? '#f2f3f5' : '#8d94a0';
  fitText(ctx, user?.name ?? 'Open spot', x + 270, mid + 2, 600, 600, 46, 36);
  if (!user) return;
  ctx.fillStyle = '#b3b8c2';
  fitText(ctx, `${pts(user.points)}  •  🔥 ${user.streak}`, x + 920, mid + 2, 380, 500, 40, 30);
  const values = [
    ['messages', number.format(user.messages)],
    ['voice', `${number.format(user.voiceHours)}h`],
    ['live', `${number.format(user.liveHours)}h`],
    ['media', number.format(user.media)],
  ];
  values.forEach(([icon, value], i) => {
    const sx = [1400, 1660, 1890, 2120][i];
    ctx.save();
    ctx.translate(sx, mid);
    ctx.scale(0.75, 0.75);
    ctx.fillStyle = ctx.strokeStyle = '#9aa2ae';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ICONS[icon](ctx);
    ctx.restore();
    ctx.fillStyle = '#e8eaee';
    fitText(ctx, value, sx + 32, mid + 2, i ? 170 : 210, 500, 40, 28);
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
    drawCard(ctx, users[place], place, x, CARDS_Y + (lifted ? 0 : LIFT), lifted ? CARD_H + LIFT : CARD_H);
  });
  for (let i = 0; i < 2; i++) drawRow(ctx, users[3 + i], 4 + i, ROWS_Y + i * (ROW_H + ROW_GAP));
  return format === 'jpeg' ? canvas.encode('jpeg', 92) : canvas.encode('png');
}
