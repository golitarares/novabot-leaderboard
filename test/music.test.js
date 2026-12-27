// Music with fake voice and a fake yt-dlp: the queue, skipping, the self-repair and /repara.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Music, duration } from '../src/music.js';
import { lastError } from '../src/ytdlp.js';

function fakeVoice() {
  const v = {
    AudioPlayerStatus: { Idle: 'idle', Playing: 'playing', Paused: 'paused' },
    VoiceConnectionStatus: { Disconnected: 'disconnected', Signalling: 'signalling', Connecting: 'connecting' },
    StreamType: { OggOpus: 'ogg/opus' },
    joins: [],
    joinVoiceChannel(cfg) {
      const open = v.joins.find((c) => !c.destroyed);
      if (open) return Object.assign(open, { joinConfig: cfg }); // like the real library: moves the same connection
      const conn = Object.assign(new EventEmitter(), { joinConfig: cfg, destroyed: false, subscribe() {}, destroy() { conn.destroyed = true; } });
      v.joins.push(conn);
      return conn;
    },
    createAudioPlayer() {
      const p = Object.assign(new EventEmitter(), {
        state: { status: 'idle' },
        playing: null,
        play(res) { p.playing = res; p.state = { status: 'playing' }; },
        stop() { if (p.state.status === 'idle') return; p.state = { status: 'idle' }; p.emit('idle'); },
        pause() { p.state = { status: 'paused' }; },
        unpause() { p.state = { status: 'playing' }; },
      });
      v.player = p;
      return p;
    },
    createAudioResource: (audio) => ({ audio, playbackDuration: 0 }),
    entersState: async () => {},
  };
  return v;
}

function fakeYtDlp(songs = {}) {
  const y = {
    lastUpdate: 0,
    updates: 0,
    streams: [],
    failing: new Set(),
    async ensure() { return null; },
    async update() { y.updates++; y.lastUpdate = Date.now(); return { ok: true, changed: true, before: '1', after: '2', error: null }; },
    async resolve(q) { return songs[q] ?? { tracks: [{ title: q, url: `https://yt/${q}`, duration: 200, live: false }], error: null, playlist: null }; },
    stream(url, opts) {
      const s = { url, opts, killed: false, kill() { s.killed = true; } };
      s.done = y.failing.has(url) ? Promise.resolve({ code: 1, error: 'Sign in to confirm you are not a bot' }) : new Promise(() => {});
      y.streams.push(s);
      return { audio: url, done: s.done, kill: () => s.kill() };
    },
  };
  return y;
}

function setup(songs) {
  const voice = fakeVoice();
  const ytdlp = fakeYtDlp(songs);
  const sent = [];
  const text = { send: async (p) => { const m = { p, deleted: false, edits: [], delete: async () => { m.deleted = true; }, edit: async (e) => m.edits.push(e) }; sent.push(m); return m; } };
  const client = Object.assign(new EventEmitter(), { user: { id: 'BOT' } });
  const music = new Music(client, {}, ytdlp, { voice, log: () => {} });
  music.problem = null;
  const vc = { id: 'VC', guild: { id: 'G', voiceAdapterCreator: () => {} }, permissionsFor: () => ({ has: () => true }) };
  const inter = (commandName, { user = 'U1', inVoice = true, opts = {} } = {}) => {
    const i = {
      commandName,
      customId: commandName,
      user: { id: user },
      member: { voice: inVoice ? { channel: vc, channelId: 'VC' } : { channel: null, channelId: null } },
      guild: { ownerId: 'OWNER', members: { me: {} } },
      channel: text,
      options: { getString: () => opts.song, getInteger: () => opts.percent },
      replies: [],
      reply: async (p) => i.replies.push(p),
      deferReply: async () => {},
      editReply: async (p) => i.replies.push(p),
      update: async (p) => i.replies.push(p),
    };
    return i;
  };
  const run = async (name, o) => {
    const i = inter(name, o);
    await music.command(i);
    return i.replies.at(-1);
  };
  return { music, voice, ytdlp, sent, run, inter };
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const text = (r) => (typeof r === 'string' ? r : r.content);

test('/play needs a voice channel; then joins, plays and queues', async () => {
  const { music, voice, ytdlp, sent, run } = setup();
  assert.match(text(await run('play', { inVoice: false, opts: { song: 'a' } })), /Join a voice channel/);
  assert.match(text(await run('play', { opts: { song: 'song a' } })), /Starting \*\*song a\*\*/);
  assert.equal(voice.joins.length, 1);
  assert.equal(ytdlp.streams[0].url, 'https://yt/song a');
  assert.equal(ytdlp.streams[0].opts.volume, 0.8);
  assert.match(text(await run('play', { opts: { song: 'song b' } })), /Added \*\*song b\*\*.*#1 in the queue/);
  await flush();
  assert.match(sent[0].p.content, /Now playing:\*\* song a/);
  assert.match(text(await run('queue')), /Now:\*\* song a[\s\S]*1\.` song b/);
  assert.match(text(await run('skip')), /skipped \*\*song a\*\*/);
  assert.equal(ytdlp.streams[0].killed, true);
  assert.equal(ytdlp.streams[1].url, 'https://yt/song b');
  await flush();
  assert.equal(sent[0].deleted, true, 'the old "Now playing" message is removed');
  assert.match(sent[1].p.content, /song b/);
  assert.match(text(await run('stop')), /stopped the music/);
  assert.equal(voice.joins[0].destroyed, true);
  assert.equal(music.queue.length, 0);
});

test('only people in the bot\'s channel control it; /pause and /resume', async () => {
  const { music, voice, run, inter } = setup();
  await run('play', { opts: { song: 'x' } });
  const i = inter('skip');
  i.member.voice.channelId = 'OTHER';
  await music.command(i);
  assert.match(i.replies[0].content, /Join <#VC>/);
  await run('pause');
  assert.equal(voice.player.state.status, 'paused');
  await run('resume');
  assert.equal(voice.player.state.status, 'playing');
});

test('a song that does not start updates yt-dlp and is tried once more, then skipped with a message', async () => {
  const { voice, ytdlp, sent, run } = setup();
  ytdlp.failing.add('https://yt/bad');
  await run('play', { opts: { song: 'bad' } });
  await run('play', { opts: { song: 'good' } });
  voice.player.stop(); // the song ended at once
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(ytdlp.updates, 1);
  assert.equal(ytdlp.streams[1].url, 'https://yt/bad', 'tried again after the update');
  assert.ok(sent.some((m) => /did not start\. Updating/.test(m.p.content)));
  voice.player.stop(); // fails again: no second update right away
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(ytdlp.updates, 1);
  assert.ok(sent.some((m) => /Could not play \*\*bad\*\*[\s\S]*Sign in/.test(m.p.content)));
  assert.equal(ytdlp.streams[2].url, 'https://yt/good');
});

test('/repara is for the owner only and says what changed', async () => {
  const { ytdlp, run } = setup();
  assert.match(text(await run('repara', { user: 'U1' })), /Only the server owner/);
  assert.equal(ytdlp.updates, 0);
  assert.match(text(await run('repara', { user: 'OWNER' })), /Repaired.*1 → 2/);
  ytdlp.update = async () => ({ ok: true, changed: false, before: '2', after: '2' });
  assert.match(text(await run('repara', { user: 'OWNER' })), /already the newest/);
});

test('volume restarts the song from the same second; a playlist adds all its songs', async () => {
  const songs = { list: { tracks: [1, 2, 3].map((n) => ({ title: `t${n}`, url: `u${n}`, duration: 60 })), playlist: 'Mix' } };
  const { music, ytdlp, run } = setup(songs);
  assert.match(text(await run('play', { opts: { song: 'list' } })), /Added \*\*3\*\* songs from \*\*Mix\*\*/);
  music.current.resource.playbackDuration = 42_000;
  assert.match(text(await run('volume', { opts: { percent: 50 } })), /50%/);
  const last = ytdlp.streams.at(-1);
  assert.equal(last.url, 'u1');
  assert.equal(last.opts.seek, 42);
  assert.equal(last.opts.volume, 0.5);
  assert.equal(music.queue.length, 2);
});

test('leaves a minute after everyone left the channel', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { music, voice, run } = setup();
  await run('play', { opts: { song: 'x' } });
  const members = new Map([['BOT', { user: { bot: true } }]]);
  const state = { id: 'U1', channelId: null, guild: { channels: { cache: new Map([['VC', { members }]]) } } };
  music.onVoiceState({}, state);
  t.mock.timers.tick(59_000);
  assert.equal(voice.joins[0].destroyed, false);
  t.mock.timers.tick(2_000);
  assert.equal(voice.joins[0].destroyed, true);
});

test('/play from another channel while idle moves the bot instead of leaving', async () => {
  const { music, voice, run, inter } = setup();
  await run('play', { opts: { song: 'x' } });
  await run('stop');
  await run('play', { opts: { song: 'y' } });
  music.current.manual = true;
  music.player.stop(); // queue ended: idle but still connected
  await new Promise((r) => setTimeout(r, 5));
  const i = inter('play', { opts: { song: 'z' } });
  i.member.voice.channel = { ...i.member.voice.channel, id: 'VC2' };
  await music.command(i);
  assert.equal(music.connection.joinConfig.channelId, 'VC2');
  assert.equal(music.connection.destroyed, false);
  music.onVoiceState({ channelId: 'VC' }, { id: 'BOT', channelId: 'VC2', guild: { channels: { cache: new Map([['VC2', { members: new Map([['U1', { user: { bot: false } }]]) }]]) } } });
  assert.equal(music.current.track.title, 'z');
  music.leave();
});

test('helpers: durations and yt-dlp error lines', () => {
  assert.equal(duration(65), '1:05');
  assert.equal(duration(3725), '1:02:05');
  assert.equal(lastError('[youtube] abc: x\nERROR: [youtube] dQw4w9WgXcQ: Sign in to confirm you’re not a bot'), 'Sign in to confirm you’re not a bot');
});

test('onlyMusic: registers only the music commands and counts nothing', async () => {
  const { LeaderboardBot } = await import('../src/bot.js');
  const registered = [];
  const created = [];
  const guild = { id: 'G', name: 'S', available: true, commands: { set: async (c) => registered.push(...c) }, channels: { create: async (o) => created.push(o) } };
  const recorded = [];
  const bot = new LeaderboardBot({ user: { id: 'BOT' } }, { record: (...a) => recorded.push(a) }, { onlyMusic: true });
  await bot.onGuild(guild);
  assert.deepEqual(registered.map((c) => c.name), ['play', 'skip', 'pause', 'resume', 'stop', 'queue', 'volume', 'repara']);
  assert.equal(created.length, 0);
  assert.equal(bot.timer, null);
  await bot.onMessage({ guildId: 'G', author: { bot: false }, type: 0 });
  assert.equal(recorded.length, 0);
});
