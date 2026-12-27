// The "modern" leaderboard, built strictly from the user's page picture (templates/modern/page.png):
// banner and the 2nd / 1st / 3rd cards exactly as drawn there. Only the real data is drawn,
// in the places the picture leaves empty (avatar, name, the line under it, the four stats, the pill).
import { loadImage, createCanvas } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { fitText } from './render.js';

// Where the empty places are in page.png (its own pixels). Index = place (1st, 2nd, 3rd).
const CARDS = {
  1: { avatar: [1028, 798, 68], name: [870, 906, 1182, 936], sub: [968, 954, 1086, 970], stats: [[818, 1114, 998, 1132], [1108, 1114, 1288, 1132], [818, 1214, 998, 1232], [1108, 1214, 1288, 1232]], pill: [1028, 1326] },
  2: { avatar: [337, 794, 68], name: [182, 906, 494, 936], sub: [278, 954, 396, 970], stats: [[122, 1114, 308, 1132], [418, 1114, 598, 1132], [122, 1214, 308, 1232], [418, 1214, 598, 1232]], pill: [337, 1326] },
  3: { avatar: [1714, 796, 70], name: [1560, 906, 1872, 936], sub: [1658, 954, 1774, 970], stats: [[1506, 1114, 1686, 1132], [1796, 1114, 1978, 1132], [1506, 1214, 1686, 1232], [1796, 1214, 1978, 1232]], pill: [1716, 1326] },
};
const PILL_TEXT = { 1: '#f2eee3', 2: '#e7ebf2', 3: '#f5e5dc' }; // the colour of "Level -- • -- XP" in the picture

let page;
const number = new Intl.NumberFormat('en-US');
const pts = (n) => `${number.format(n)} ${n === 1 ? 'pt' : 'pts'}`;

export async function renderModern(users, format = 'png') {
  page ??= await loadImage(fileURLToPath(new URL('./templates/modern/page.png', import.meta.url)));
  const canvas = createCanvas(page.width, page.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(page, 0, 0);

  for (const place of [1, 2, 3]) {
    const spec = CARDS[place];
    const user = users[place - 1];
    if (user?.avatar) {
      const [cx, cy, r] = spec.avatar;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(user.avatar, cx - r, cy - r, r * 2, r * 2);
      ctx.restore();
    }
    const box = (r) => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2, r[2] - r[0], r[3] - r[1]];
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    let [cx, cy, w] = box(spec.name);
    ctx.fillStyle = user ? '#f2f3f5' : '#8d94a0';
    fitText(ctx, user?.name ?? 'Open spot', cx, cy + 1, w + 70, 600, 36, 26);
    if (user) {
      [cx, cy, w] = box(spec.sub);
      ctx.fillStyle = '#a3a9b3';
      fitText(ctx, `🔥 ${user.streak} ${user.streak === 1 ? 'day' : 'days'}`, cx, cy + 1, w + 80, 400, 24, 18);
    }
    const values = user ? [number.format(user.messages), `${number.format(user.voiceHours)}h`, `${number.format(user.liveHours)}h`, number.format(user.media)] : ['–', '–', '–', '–'];
    ctx.textAlign = 'left';
    spec.stats.forEach((r, i) => {
      const [, sy, sw] = box(r);
      ctx.fillStyle = user ? '#e8eaee' : '#8d94a0';
      fitText(ctx, values[i], r[0], sy + 1, sw, 600, 30, 20);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = PILL_TEXT[place];
    fitText(ctx, user ? pts(user.points) : '–', spec.pill[0], spec.pill[1] + 1, 200, 400, 26, 18);
  }
  return format === 'jpeg' ? canvas.encode('jpeg', 92) : canvas.encode('png');
}
