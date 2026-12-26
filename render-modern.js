// The "modern" leaderboard: everything drawn in code (sharp at any size).
// Proportions follow the reference mock-up: light text, thin borders, lots of air.
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { font, fitText, ICONS } from './render.js';

const W = 2400;
const PAD = 48;
// Measured from the 1344px mock-up and scaled by 2.29 (its cards are 316px wide, ours 724).
const BANNER_H = 560;
const CARD_W = 724;
const CARD_GAP = (W - PAD * 2 - CARD_W * 3) / 2;
const CARD_H = 905;
const LIFT = 0; // all three cards are the same height
const CARDS_Y = PAD + BANNER_H + 64;
const ROW_H = 128;
const ROW_GAP = 20;
const ROWS_Y = CARDS_Y + LIFT + CARD_H + 56;
const H = ROWS_Y + 2 * ROW_H + ROW_GAP + PAD;

const BG = '#1c1d20';
const number = new Intl.NumberFormat('en-US');
const pts = (n) => `${number.format(n)} ${n === 1 ? 'pt' : 'pts'}`;
const alpha = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');

const PLACES = [
  { label: '1st Place', title: 'Top Chatter', accent: '#d9b44a', fill: ['#3d3722', '#2f2c20'], text: '#f0d27a' },
  { label: '2nd Place', title: 'Active Member', accent: '#8e96a3', fill: ['#363a41', '#2c2f35'], text: '#e2e5ea' },
  { label: '3rd Place', title: 'Rising Star', accent: '#c98663', fill: ['#3d2f2a', '#302724'], text: '#efb08c' },
];
// Discord logo, 71x55 viewBox.
const LOGO = new Path2D('M60.1 4.9A58.5 58.5 0 0 0 45.6.4a.2.2 0 0 0-.2.1 40.8 40.8 0 0 0-1.8 3.7 54 54 0 0 0-16.2 0A37.4 37.4 0 0 0 25.6.5a.2.2 0 0 0-.2-.1A58.4 58.4 0 0 0 10.9 4.9a.2.2 0 0 0-.1.1C1.6 18.7-.9 32.1.3 45.4a.2.2 0 0 0 .1.2 58.8 58.8 0 0 0 17.7 8.9.2.2 0 0 0 .2-.1 42 42 0 0 0 3.6-5.9.2.2 0 0 0-.1-.3 38.8 38.8 0 0 1-5.5-2.6.2.2 0 0 1 0-.4l1.1-.9a.2.2 0 0 1 .2 0 41.9 41.9 0 0 0 35.6 0 .2.2 0 0 1 .2 0l1.1.9a.2.2 0 0 1 0 .4 36.4 36.4 0 0 1-5.5 2.6.2.2 0 0 0-.1.3 47.2 47.2 0 0 0 3.6 5.9.2.2 0 0 0 .2.1 58.6 58.6 0 0 0 17.7-8.9.2.2 0 0 0 .1-.2c1.5-15.3-2.5-28.6-10.5-40.4a.2.2 0 0 0-.1-.1ZM23.7 37.3c-3.5 0-6.4-3.2-6.4-7.2s2.8-7.2 6.4-7.2c3.6 0 6.5 3.3 6.4 7.2 0 4-2.8 7.2-6.4 7.2Zm23.6 0c-3.5 0-6.4-3.2-6.4-7.2s2.8-7.2 6.4-7.2c3.6 0 6.5 3.3 6.4 7.2 0 4-2.8 7.2-6.4 7.2Z');

function laurel(ctx, cx, cy, side) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(side, 1);
  const g = ctx.createLinearGradient(0, -80, 0, 80);
  g.addColorStop(0, '#f0d58a');
  g.addColorStop(1, '#a8812f');
  ctx.fillStyle = ctx.strokeStyle = g;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  const R = 80;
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
      ctx.ellipse(0, -15, 9, 19, 0, 0, Math.PI * 2);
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
  ctx.roundRect(x, y, w, h, 30);
  const g = ctx.createLinearGradient(x, y, x + w * 0.6, y + h);
  g.addColorStop(0, '#203046');
  g.addColorStop(0.5, '#1a2433');
  g.addColorStop(1, '#172029');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  // Square grid, fading out towards the middle.
  const cell = 96;
  ctx.lineWidth = 2;
  for (let gx = x; gx <= x + w; gx += cell) {
    for (let gy = y; gy <= y + h; gy += cell) {
      const d = Math.abs(gx + cell / 2 - (x + w / 2)) / (w / 2);
      ctx.strokeStyle = `rgba(150,175,210,${0.03 + 0.13 * d * d})`;
      ctx.strokeRect(gx, gy, cell, cell);
    }
  }
  const shade = ctx.createLinearGradient(0, y, 0, y + h);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(10,14,20,0.35)');
  ctx.fillStyle = shade;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.strokeStyle = '#3a475a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 30);
  ctx.stroke();

  const cx = W / 2;
  ctx.save();
  ctx.translate(cx - 71 * 1.1, y + 135);
  ctx.scale(2.2, 2.2);
  ctx.fillStyle = '#ffffff';
  ctx.fill(LOGO);
  ctx.restore();
  laurel(ctx, cx - 150, y + 195, 1);
  laurel(ctx, cx + 150, y + 195, -1);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  fitText(ctx, 'SERVER ACTIVITY LEADERBOARD', cx, y + 395, w - 600, 700, 84, 60);
  ctx.fillStyle = '#9aa3b1';
  const label = month ? new Date(`${month}-15T12:00:00Z`).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
  fitText(ctx, label ? `Top 3 Most Active Members  •  ${label}` : 'Top 3 Most Active Members', cx, y + 470, w - 600, 400, 42, 30);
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
  const R = 26;

  ctx.save();
  ctx.shadowColor = place === 0 ? alpha(p.accent, 0.25) : 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = place === 0 ? 50 : 24;
  ctx.beginPath();
  ctx.roundRect(x, y, CARD_W, h, R);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, p.fill[0]);
  g.addColorStop(1, p.fill[1]);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 4;
  ctx.strokeStyle = alpha(p.accent, 0.85);
  ctx.beginPath();
  ctx.roundRect(x, y, CARD_W, h, R);
  ctx.stroke();

  // Badge on the top edge: an opaque pill, then the tinted one over it.
  ctx.font = font(600, 34);
  const bw = ctx.measureText(p.label).width + 104;
  for (const fill of ['#2a2c31', alpha(p.accent, 0.22)]) {
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, y - 32, bw, 64, 32);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.lineWidth = 3;
  ctx.strokeStyle = alpha(p.accent, 0.8);
  ctx.stroke();
  medal(ctx, cx - bw / 2 + 38, y - 2, p.accent);
  ctx.fillStyle = p.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(p.label, cx - bw / 2 + 66, y + 2);

  // Avatar with a glowing ring; a crown over the 1st place.
  const ay = y + 232, r = 86;
  ctx.save();
  ctx.shadowColor = alpha(p.accent, 0.9);
  ctx.shadowBlur = 60;
  ctx.lineWidth = 7;
  ctx.strokeStyle = p.accent;
  ctx.beginPath();
  ctx.arc(cx, ay, r + 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, ay, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#25272c';
  ctx.fillRect(cx - r, ay - r, r * 2, r * 2);
  if (user?.avatar) ctx.drawImage(user.avatar, cx - r, ay - r, r * 2, r * 2);
  else silhouette(ctx, cx, ay, r);
  ctx.restore();
  if (place === 0) crown(ctx, cx, ay - r - 22, 0.85, '#f2c94c');

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = user ? '#f2f3f5' : '#8d94a0';
  fitText(ctx, user?.name ?? 'Open spot', cx, ay + r + 92, CARD_W - 110, 600, 48, 38);
  pill(ctx, p.title, cx, y + 488, { color: p.text, fill: alpha(p.accent, 0.14), stroke: alpha(p.accent, 0.55), size: 32, padX: 26, weight: 400 });

  // Stats: four separate boxes, icon + value.
  const icons = ['messages', 'voice', 'live', 'media'];
  const values = user ? [number.format(user.messages), `${number.format(user.voiceHours)}h`, `${number.format(user.liveHours)}h`, number.format(user.media)] : ['–', '–', '–', '–'];
  const gap = 20, bw2 = (CARD_W - 76 - gap) / 2, bh = 96;
  for (let i = 0; i < 4; i++) {
    const bx = x + 38 + (i % 2) * (bw2 + gap), by = y + 556 + Math.floor(i / 2) * (bh + 20);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw2, bh, 16);
    ctx.fill();
    ctx.save();
    ctx.translate(bx + 44, by + bh / 2);
    ctx.scale(0.72, 0.72);
    ctx.fillStyle = ctx.strokeStyle = '#a9b0bb';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ICONS[icons[i]](ctx);
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = user ? '#eef0f3' : '#8d94a0';
    fitText(ctx, values[i], bx + 84, by + bh / 2 + 2, bw2 - 100, 600, 40, 28);
  }

  pill(ctx, user ? `${pts(user.points)}  •  🔥 ${user.streak}` : '–', cx, y + h - 70, { color: user ? '#d9dde3' : '#8d94a0', fill: 'rgba(255,255,255,0.05)', stroke: alpha(p.accent, 0.45), size: 32, padX: 28, weight: 400 });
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
