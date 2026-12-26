// The "modern" leaderboard: everything drawn in code (sharp at any size).
// Banner with faint circuit traces, a 2-1-3 podium of cards and rows for places 4 and 5.
import { createCanvas } from '@napi-rs/canvas';
import { font, fitText, ICONS } from './render.js';

const W = 2400;
const PAD = 40;
const BANNER_H = 400;
const CARD_W = 740;
const CARD_GAP = (W - PAD * 2 - CARD_W * 3) / 2;
const CARD_H = 1140;
const LIFT = 70; // the 1st place card stands higher
const CARDS_Y = PAD + BANNER_H + 50;
const ROW_H = 150;
const ROW_GAP = 22;
const ROWS_Y = CARDS_Y + LIFT + CARD_H + 45;
const H = ROWS_Y + 2 * ROW_H + ROW_GAP + PAD;

const BG = '#1b1c20';
const number = new Intl.NumberFormat('en-US');
const pts = (n) => `${number.format(n)} ${n === 1 ? 'pt' : 'pts'}`;

const PLACES = [
  { label: '1ST PLACE', medal: '🥇', title: 'Top Chatter', accent: '#e9c15a', top: '#4a4026', bottom: '#2a2820' },
  { label: '2ND PLACE', medal: '🥈', title: 'Active Member', accent: '#b9c3d1', top: '#3b4049', bottom: '#2a2d33' },
  { label: '3RD PLACE', medal: '🥉', title: 'Rising Star', accent: '#e0976a', top: '#4a3429', bottom: '#2c2522' },
];

function circuit(ctx, x, y, w, h) {
  // Faint circuit-board traces on both sides of the title.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  ctx.save();
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const side of [0, 1]) {
    for (let i = 0; i < 9; i++) {
      const sy = y + 30 + rnd() * (h - 60);
      const len = 250 + rnd() * 420;
      const sx = side ? x + w - 20 : x + 20;
      const dir = side ? -1 : 1;
      const bend = sx + dir * len * (0.35 + rnd() * 0.3);
      const dy = (rnd() > 0.5 ? 1 : -1) * (30 + rnd() * 60);
      const ex = sx + dir * len;
      ctx.strokeStyle = `rgba(150,175,215,${0.1 + rnd() * 0.12})`;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(bend, sy);
      ctx.lineTo(bend + dir * Math.abs(dy), sy + dy);
      ctx.lineTo(ex, sy + dy);
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.arc(ex, sy + dy, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBanner(ctx, month) {
  const x = PAD, y = PAD, w = W - PAD * 2, h = BANNER_H;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 30);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#2a2d34');
  g.addColorStop(1, '#202227');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  circuit(ctx, x, y, w, h);
  ctx.restore();

  const cx = W / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  fitText(ctx, 'SERVER ACTIVITY LEADERBOARD', cx, y + 215, w - 700, 800, 108, 70);
  ctx.fillStyle = '#b5bac4';
  const label = month ? new Date(`${month}-15T12:00:00Z`).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : 'this Month';
  fitText(ctx, `Top 3 Most Active Members  •  ${label}`, cx, y + 300, w - 700, 600, 52, 36);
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

function crownBadge(ctx, x, y, r, accent) {
  ctx.fillStyle = '#2b2d33';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = accent;
  ctx.stroke();
  crown(ctx, x, y + 3, r / 62, '#c9ced6');
}

function drawCard(ctx, user, place, x, y, h) {
  const p = PLACES[place];
  const cx = x + CARD_W / 2;
  const extra = h - CARD_H;
  const bandH = 320 + extra * 0.7;
  const R = 26;

  ctx.save();
  ctx.shadowColor = place === 0 ? alpha(p.accent, 0.3) : 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = place === 0 ? 55 : 28;
  ctx.beginPath();
  ctx.roundRect(x, y, CARD_W, h, R);
  ctx.fillStyle = '#25272c';
  ctx.fill();
  ctx.restore();

  // Lighter band at the top, tinted with the place colour.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, CARD_W, h, R);
  ctx.clip();
  const band = ctx.createLinearGradient(0, y, 0, y + bandH);
  band.addColorStop(0, alpha(p.accent, place === 0 ? 0.55 : 0.42));
  band.addColorStop(1, alpha(p.accent, place === 0 ? 0.22 : 0.16));
  ctx.fillStyle = band;
  ctx.fillRect(x, y, CARD_W, bandH);
  const body = ctx.createLinearGradient(0, y + bandH, 0, y + h);
  body.addColorStop(0, '#26282e');
  body.addColorStop(1, '#202227');
  ctx.fillStyle = body;
  ctx.fillRect(x, y + bandH, CARD_W, h - bandH);
  ctx.fillStyle = alpha(p.accent, 0.9);
  ctx.fillRect(x, y + bandH - 3, CARD_W, 6);
  ctx.restore();
  ctx.lineWidth = 5;
  ctx.strokeStyle = alpha(p.accent, place === 0 ? 1 : 0.8);
  ctx.beginPath();
  ctx.roundRect(x, y, CARD_W, h, R);
  ctx.stroke();

  pill(ctx, `${p.medal} ${p.label}`, cx, y + 80, { color: '#ffffff', fill: alpha(p.accent, 0.35), stroke: alpha(p.accent, 0.9), size: 42, padX: 32, weight: 800 });

  // Avatar sits on the band's edge.
  const ay = y + bandH, r = 135;
  ctx.fillStyle = '#26282d';
  ctx.beginPath();
  ctx.arc(cx, ay, r + 12, 0, Math.PI * 2);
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
  ctx.lineWidth = 8;
  ctx.strokeStyle = p.accent;
  ctx.beginPath();
  ctx.arc(cx, ay, r + 4, 0, Math.PI * 2);
  ctx.stroke();
  crownBadge(ctx, cx + r * 0.74, ay + r * 0.74, 40, p.accent);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = user ? '#ffffff' : '#8d94a0';
  fitText(ctx, user?.name ?? 'Open spot', cx, ay + r + 100, CARD_W - 80, 800, 62, 50);
  pill(ctx, p.title, cx, ay + r + 165, { color: place === 2 ? '#f0b48c' : place === 0 ? '#f0cf74' : '#d8dde5', fill: alpha(p.accent, 0.2), stroke: alpha(p.accent, 0.5), size: 38 });

  // Stats: one framed panel, 2x2.
  const labels = ['Messages', 'Voice', 'Live Streams', 'Media'];
  const icons = ['messages', 'voice', 'live', 'media'];
  const values = user ? [number.format(user.messages), `${number.format(user.voiceHours)}h`, `${number.format(user.liveHours)}h`, number.format(user.media)] : ['–', '–', '–', '–'];
  const px = x + 55, pw = CARD_W - 110, py = ay + r + 225, ph = 320;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 22);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const bx = px + 40 + (i % 2) * (pw / 2), by = py + 40 + Math.floor(i / 2) * 145;
    ctx.save();
    ctx.translate(bx + 20, by + 22);
    ctx.scale(0.75, 0.75);
    ctx.fillStyle = ctx.strokeStyle = '#a3abb8';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ICONS[icons[i]](ctx);
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#b8bec8';
    fitText(ctx, labels[i], bx + 58, by + 24, pw / 2 - 100, 600, 38, 26);
    ctx.fillStyle = '#ffffff';
    fitText(ctx, values[i], bx + 58, by + 85, pw / 2 - 100, 800, 54, 34);
  }

  const footY = y + h - 75;
  if (user) pill(ctx, `${pts(user.points)}  •  🔥 ${user.streak}`, cx, footY, { color: '#e8ebf0', fill: 'rgba(255,255,255,0.07)', stroke: 'rgba(255,255,255,0.2)', size: 42, weight: 600 });
  else pill(ctx, '–', cx, footY, { color: '#8d94a0', fill: 'rgba(255,255,255,0.05)', stroke: 'rgba(255,255,255,0.12)', size: 42 });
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
    drawCard(ctx, users[place], place, x, CARDS_Y + (lifted ? 0 : LIFT), lifted ? CARD_H + LIFT : CARD_H);
  });
  for (let i = 0; i < 2; i++) drawRow(ctx, users[3 + i], 4 + i, ROWS_Y + i * (ROW_H + ROW_GAP));
  return format === 'jpeg' ? canvas.encode('jpeg', 92) : canvas.encode('png');
}
