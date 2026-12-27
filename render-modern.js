// The "modern" leaderboard, built strictly from the user's pictures in templates/modern/:
// the banner on top, the 2nd / 1st / 3rd cards under it. Only the real data is drawn,
// in the places the pictures leave empty (avatar, name, the line under it, the four stats, the pill).
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { font, fitText } from './render.js';

const W = 2000;
const BG = '#1f2024'; // the pictures' own background
const SIDE = 24; // the banner's frame starts this far from its edge
const GAP = 40;
const BOTTOM = 24;

// Where the empty places are in each card picture (its own pixels).
const CARDS = {
  1: { size: [848, 1152], avatar: [423, 336, 97], name: [217, 484, 630, 527], sub: [345, 549, 502, 572], stats: [[147, 797, 385, 822], [530, 797, 769, 822], [147, 928, 385, 952], [530, 928, 769, 952]], pill: [424, 1070, 36], pillColor: '#e9cf86' },
  2: { size: [755, 1040], avatar: [377.5, 298, 87], name: [193, 437, 562, 476], sub: [307, 496, 448, 516], stats: [[132, 718, 344, 741], [472, 718, 685, 741], [132, 838, 344, 858], [472, 838, 685, 858]], pill: [378, 964, 33], pillColor: '#d9dde3' },
  3: { size: [697, 984], avatar: [348.5, 280, 81], name: [178, 413, 519, 451], sub: [284, 469, 414, 489], stats: [[121, 680, 317, 701], [436, 680, 632, 701], [121, 792, 317, 812], [436, 792, 632, 812]], pill: [349, 913, 31], pillColor: '#eab08f' },
};

const images = new Map();
const picture = async (name) => {
  if (!images.has(name)) images.set(name, await loadImage(fileURLToPath(new URL(`./templates/modern/${name}.png`, import.meta.url))));
  return images.get(name);
};

const number = new Intl.NumberFormat('en-US');
const pts = (n) => `${number.format(n)} ${n === 1 ? 'pt' : 'pts'}`;

function drawCard(ctx, img, spec, user, x, y, s) {
  ctx.drawImage(img, x, y, spec.size[0] * s, spec.size[1] * s);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  if (user?.avatar) {
    const [cx, cy, r] = spec.avatar;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(user.avatar, cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
  }

  const mid = (r) => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2, r[2] - r[0], r[3] - r[1]];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let [cx, cy, w, h] = mid(spec.name);
  ctx.fillStyle = user ? '#f2f3f5' : '#8d94a0';
  fitText(ctx, user?.name ?? 'Open spot', cx, cy + 2, w + 120, 600, Math.round(h * 1.05), Math.round(h * 0.75));
  if (user) {
    [cx, cy, w, h] = mid(spec.sub);
    ctx.fillStyle = '#a3a9b3';
    fitText(ctx, `🔥 ${user.streak} ${user.streak === 1 ? 'day' : 'days'}`, cx, cy + 1, w + 120, 400, Math.round(h * 1.25), Math.round(h * 0.9));
  }

  const values = user ? [number.format(user.messages), `${number.format(user.voiceHours)}h`, `${number.format(user.liveHours)}h`, number.format(user.media)] : ['–', '–', '–', '–'];
  ctx.textAlign = 'left';
  spec.stats.forEach((r, i) => {
    const [, sy, sw, sh] = mid(r);
    ctx.fillStyle = user ? '#e8eaee' : '#8d94a0';
    fitText(ctx, values[i], r[0], sy + 1, sw, 600, Math.round(sh * 1.6), Math.round(sh));
  });

  const [px, py, size] = spec.pill;
  ctx.textAlign = 'center';
  ctx.fillStyle = spec.pillColor;
  fitText(ctx, user ? pts(user.points) : '–', px, py + 1, size * 7, 400, size, Math.round(size * 0.7));
  ctx.restore();
}

export async function renderModern(users, format = 'png') {
  const banner = await picture('banner');
  const bannerH = Math.round((banner.height * W) / banner.width);
  // The three cards share one height and fill the banner's width.
  const aspect = (n) => CARDS[n].size[0] / CARDS[n].size[1];
  const cardH = Math.floor((W - SIDE * 2 - GAP * 2) / (aspect(1) + aspect(2) + aspect(3)));
  const H = bannerH + GAP + cardH + BOTTOM;

  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(banner, 0, 0, W, bannerH);

  let x = SIDE;
  for (const n of [2, 1, 3]) {
    const s = cardH / CARDS[n].size[1];
    drawCard(ctx, await picture(`card${n}`), CARDS[n], users[n - 1], x, bannerH + GAP, s);
    x += CARDS[n].size[0] * s + GAP;
  }
  return format === 'jpeg' ? canvas.encode('jpeg', 92) : canvas.encode('png');
}
