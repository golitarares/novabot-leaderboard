// yt-dlp (finds and downloads the songs) and ffmpeg (turns them into Discord audio).
// yt-dlp is kept in data/yt-dlp and updates itself: when YouTube changes something, a new version fixes it.
import { spawn as nodeSpawn } from 'node:child_process';
import { existsSync, renameSync, writeFileSync } from 'node:fs';

const DOWNLOAD = 'https://github.com/yt-dlp/yt-dlp-nightly-builds/releases/latest/download/yt-dlp';
const MAX_PLAYLIST = 200;

export class YtDlp {
  constructor(file, { python = 'python3', ffmpeg = 'ffmpeg', spawn = nodeSpawn, fetch: get = fetch } = {}) {
    this.file = file;
    this.python = python;
    this.ffmpeg = ffmpeg;
    this.spawn = spawn;
    this.fetch = get;
    this.updating = null;
    this.lastUpdate = 0;
  }

  /** Arguments every call gets: Node (already installed for the bot) solves YouTube's JavaScript checks. */
  #base() {
    return [this.file, '--js-runtimes', `node:${process.execPath}`, '--no-warnings', '--ignore-config'];
  }

  #run(args, timeout = 60_000) {
    return new Promise((resolve) => {
      let out = '';
      let err = '';
      let p;
      try {
        p = this.spawn(this.python, [...this.#base(), ...args]);
      } catch (e) {
        return resolve({ code: -1, out, err: String(e?.message ?? e) });
      }
      const timer = setTimeout(() => p.kill('SIGKILL'), timeout);
      p.stdout.on('data', (d) => (out += d));
      p.stderr.on('data', (d) => (err = (err + d).slice(-4000)));
      p.on('error', (e) => (err += String(e?.message ?? e)));
      p.on('close', (code) => {
        clearTimeout(timer);
        resolve({ code: code ?? -1, out, err });
      });
    });
  }

  /** Checks python and ffmpeg; downloads yt-dlp the first time. Returns a problem to show, or null. */
  async ensure() {
    const has = (cmd, args) =>
      new Promise((resolve) => {
        try {
          const p = this.spawn(cmd, args);
          p.on('error', () => resolve(false));
          p.on('close', (code) => resolve(code === 0));
        } catch {
          resolve(false);
        }
      });
    if (!(await has(this.python, ['--version']))) {
      if (this.python === 'python3' && (await has('python', ['--version']))) this.python = 'python';
      else return 'python is missing. In Termux run:  pkg install python';
    }
    if (!(await has(this.ffmpeg, ['-version']))) return 'ffmpeg is missing. In Termux run:  pkg install ffmpeg';
    if (!existsSync(this.file)) {
      await this.#download();
      this.lastUpdate = Date.now();
    }
    return null;
  }

  async #download() {
    const res = await this.fetch(DOWNLOAD);
    if (!res.ok) throw new Error(`yt-dlp download failed (HTTP ${res.status})`);
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length < 1_000_000 || data.subarray(0, 2).toString() !== '#!') throw new Error('yt-dlp download was not the program');
    writeFileSync(`${this.file}.tmp`, data);
    renameSync(`${this.file}.tmp`, this.file);
  }

  async version() {
    const r = await this.#run(['--version'], 20_000);
    return r.code === 0 ? r.out.trim() : null;
  }

  /** Gets the newest yt-dlp. Two calls at the same time share one update. */
  update() {
    this.updating ??= (async () => {
      try {
        const before = await this.version();
        const r = await this.#run(['--update-to', 'nightly'], 120_000);
        let error = r.code === 0 ? null : lastError(r.err) || 'unknown error';
        if (error) {
          // yt-dlp could not update itself: download the newest one directly.
          error = await this.#download().then(() => null, (e) => `${error}; ${e?.message ?? e}`);
        }
        const after = await this.version();
        this.lastUpdate = Date.now();
        return { ok: !error && Boolean(after), before, after, changed: Boolean(after && before !== after), error };
      } finally {
        this.updating = null;
      }
    })();
    return this.updating;
  }

  /** Text or link → songs [{ title, url, duration, live }]. A playlist link gives up to 200. */
  async resolve(query) {
    const q = query.trim();
    if (/^https?:\/\/open\.spotify\.com\//i.test(q)) return this.#spotify(q);
    const target = /^https?:\/\//i.test(q) ? q : `ytsearch1:${q}`;
    const r = await this.#run(['-J', '--flat-playlist', '--no-playlist', '--playlist-end', String(MAX_PLAYLIST), target]);
    if (r.code !== 0 && !r.out) return { tracks: [], error: lastError(r.err) || 'yt-dlp did not answer' };
    let data;
    try {
      data = JSON.parse(r.out);
    } catch {
      return { tracks: [], error: lastError(r.err) || 'yt-dlp gave an answer I cannot read' };
    }
    const items = data._type === 'playlist' ? (data.entries ?? []) : [data];
    const tracks = items
      .filter((e) => e && (e.webpage_url || e.url))
      .map((e) => ({
        title: e.title || e.webpage_url || e.url,
        url: e.webpage_url || e.url,
        duration: Number.isFinite(e.duration) ? Math.round(e.duration) : null,
        live: e.is_live === true || e.live_status === 'is_live',
      }));
    return { tracks, error: tracks.length ? null : lastError(r.err), playlist: data._type === 'playlist' && target === q ? (data.title ?? 'playlist') : null };
  }

  /** Spotify does not let others play its songs: the names are read from its page and played from YouTube. */
  async #spotify(link) {
    const m = link.match(/open\.spotify\.com\/(?:intl-[\w-]+\/)?(track|album|playlist)\/([A-Za-z0-9]+)/i);
    if (!m) return { tracks: [], error: 'only Spotify track, album and playlist links work' };
    let entity;
    try {
      const res = await this.fetch(`https://open.spotify.com/embed/${m[1].toLowerCase()}/${m[2]}`, { headers: { 'user-agent': 'Mozilla/5.0' } });
      const html = await res.text();
      const json = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
      entity = json && JSON.parse(json)?.props?.pageProps?.state?.data?.entity;
    } catch {}
    if (!entity) return { tracks: [], error: 'could not read the Spotify link' };
    const song = (title, artist) => ({ title: artist ? `${artist} - ${title}` : title, url: `ytsearch1:${artist ? `${artist} - ` : ''}${title}`, duration: null, live: false });
    const list = Array.isArray(entity.trackList) && entity.trackList.length && m[1].toLowerCase() !== 'track'
      ? entity.trackList.slice(0, MAX_PLAYLIST).map((t) => song(t.title, t.subtitle))
      : [song(entity.name ?? entity.title, (entity.artists ?? []).map((a) => a.name).join(', ') || entity.subtitle)];
    const tracks = list.filter((t) => t.title);
    return { tracks, error: tracks.length ? null : 'the Spotify link has no songs', playlist: m[1].toLowerCase() === 'track' ? null : (entity.name ?? entity.title ?? 'Spotify') };
  }

  /** Starts a song: yt-dlp downloads it, ffmpeg turns it into Ogg Opus for Discord. */
  stream(url, { seek = 0, volume = 1 } = {}) {
    const yt = this.spawn(this.python, [...this.#base(), '-f', 'bestaudio/best', '--no-playlist', '-q', '--no-part', '-o', '-', url]);
    const ff = this.spawn(this.ffmpeg, [
      '-loglevel', 'error', '-i', 'pipe:0',
      ...(seek > 0 ? ['-ss', String(seek)] : []),
      '-vn', '-af', `volume=${volume}`, '-ac', '2', '-ar', '48000', '-c:a', 'libopus', '-b:a', '128k', '-f', 'ogg', 'pipe:1',
    ]);
    let err = '';
    yt.stderr.on('data', (d) => (err = (err + d).slice(-4000)));
    ff.stderr.on('data', () => {});
    for (const s of [yt.stdout, ff.stdin, ff.stdout]) s.on('error', () => {}); // a stopped song closes its pipes
    yt.stdout.pipe(ff.stdin);
    const done = new Promise((resolve) => {
      yt.on('error', (e) => resolve({ code: -1, error: String(e?.message ?? e) }));
      yt.on('close', (code) => resolve({ code: code ?? -1, error: code ? lastError(err) || `yt-dlp stopped (code ${code})` : null }));
    });
    const kill = () => {
      for (const p of [yt, ff]) {
        try {
          p.kill('SIGKILL');
        } catch {}
      }
    };
    return { audio: ff.stdout, done, kill };
  }

}

/** The last "ERROR:" line from yt-dlp, shortened for a Discord message. */
export function lastError(text) {
  const lines = String(text ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const line = [...lines].reverse().find((l) => l.startsWith('ERROR:')) ?? lines.at(-1) ?? '';
  return line.replace(/^ERROR:\s*/, '').replace(/\[[^\]]+\]\s*[\w-]+:\s*/, '').slice(0, 300);
}
