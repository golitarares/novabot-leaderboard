// Music: /play and the rest. One voice channel at a time (one server).
// When a song does not start, yt-dlp is updated by itself and the song is tried again; /repara does it by hand.
import * as discordVoice from '@discordjs/voice';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, Events, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';

const ALONE_MS = 60_000; // leave a minute after everyone left the channel
const IDLE_MS = 5 * 60_000; // leave 5 minutes after the queue ended
const RETRY_UPDATE_MS = 30 * 60_000; // a failed song updates yt-dlp at most every 30 minutes
const UPDATE_HOUR = 4; // daily update at 4 in the morning (phone time)

export const MUSIC_COMMANDS = [
  new SlashCommandBuilder()
    .setName('play')
    .setDescription('Play a song (name or link: YouTube, Spotify, SoundCloud, radio…)')
    .addStringOption((o) => o.setName('song').setDescription('Song name or link').setRequired(true).setMaxLength(500)),
  new SlashCommandBuilder().setName('skip').setDescription('Skip the current song'),
  new SlashCommandBuilder().setName('pause').setDescription('Pause the music'),
  new SlashCommandBuilder().setName('resume').setDescription('Resume the music'),
  new SlashCommandBuilder().setName('stop').setDescription('Stop the music, clear the queue and leave'),
  new SlashCommandBuilder().setName('queue').setDescription('Show the songs in the queue'),
  new SlashCommandBuilder()
    .setName('volume')
    .setDescription('Change the volume')
    .addIntegerOption((o) => o.setName('percent').setDescription('1 to 200 (100 = normal)').setRequired(true).setMinValue(1).setMaxValue(200)),
  new SlashCommandBuilder()
    .setName('repara')
    .setDescription('Owner: update the music player when songs stop working')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
];
export const MUSIC_NAMES = new Set(MUSIC_COMMANDS.map((c) => c.name));

export function duration(sec) {
  if (sec == null) return '';
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
const len = (t) => (t.live ? 'LIVE' : duration(t.duration));
const clean = (s, max = 80) => {
  const t = String(s ?? '').replace(/[*_`~|[\]]/g, '');
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

export class Music {
  constructor(client, config, ytdlp, { voice = discordVoice, log = console.log, now = () => new Date() } = {}) {
    this.client = client;
    this.config = config;
    this.ytdlp = ytdlp;
    this.voice = voice;
    this.log = log;
    this.now = now;
    this.queue = [];
    this.current = null; // { track, stream, resource }
    this.connection = null;
    this.player = null;
    this.textChannel = null;
    this.nowMessage = null;
    this.volume = Math.min(200, Math.max(1, Number(config.volume) || 80));
    this.problem = 'the music player is still starting, try again in a minute';
    this.playId = 0;
    this.aloneTimer = null;
    this.idleTimer = null;
    this.updatedDay = null;
    this.timer = null;
  }

  /** Gets yt-dlp ready and updates it now and every morning. */
  async start() {
    this.client.on(Events.VoiceStateUpdate, (oldState, newState) => {
      try {
        this.onVoiceState(oldState, newState);
      } catch (err) {
        this.log('Eroare la muzică (voce):', err?.message ?? err);
      }
    });
    try {
      this.problem = await this.ytdlp.ensure();
    } catch (err) {
      this.problem = `could not download the music player (${err?.message ?? err}); restart the bot to try again`;
    }
    if (this.problem) return this.log('Muzica nu merge:', this.problem);
    this.log('Muzica e gata.');
    this.timer = setInterval(() => this.dailyUpdate(), 10 * 60_000);
    await this.autoUpdate('la pornire');
  }

  stop() {
    clearInterval(this.timer);
    this.leave();
  }

  async dailyUpdate() {
    const now = this.now();
    const day = now.toDateString();
    if (now.getHours() !== UPDATE_HOUR || this.updatedDay === day) return;
    this.updatedDay = day;
    await this.autoUpdate('zilnică');
  }

  async autoUpdate(why) {
    const r = await this.ytdlp.update().catch((err) => ({ ok: false, error: err?.message ?? err }));
    if (r.changed) this.log(`Muzica: yt-dlp actualizat (${why}): ${r.before} → ${r.after}.`);
    else if (!r.ok) this.log(`Muzica: actualizarea ${why} nu a mers:`, r.error);
    return r;
  }

  // ---------- commands ----------

  async command(i) {
    const name = i.commandName;
    if (name === 'repara') return this.#repair(i);
    if (this.problem) return i.reply({ content: `🎵 Music is not available: ${this.problem}.`, flags: MessageFlags.Ephemeral });
    if (name === 'play') return this.#play(i);
    if (name === 'queue') return i.reply({ ...this.queueView(), flags: MessageFlags.Ephemeral });
    const blocked = this.#notWithMe(i.member);
    if (blocked) return i.reply({ content: blocked, flags: MessageFlags.Ephemeral });
    if (name === 'skip') return i.reply(this.skip(i.user.id));
    if (name === 'pause') return i.reply(this.pause(true));
    if (name === 'resume') return i.reply(this.pause(false));
    if (name === 'stop') return i.reply(this.stopAll(i.user.id));
    if (name === 'volume') return i.reply(this.setVolume(i.options.getInteger('percent', true)));
  }

  async button(i) {
    const action = i.customId.split(':')[1];
    if (action === 'queue') return i.reply({ ...this.queueView(), flags: MessageFlags.Ephemeral });
    const blocked = this.#notWithMe(i.member);
    if (blocked) return i.reply({ content: blocked, flags: MessageFlags.Ephemeral });
    if (action === 'pause') {
      const paused = this.player?.state.status === this.voice.AudioPlayerStatus.Paused;
      this.pause(!paused, { edit: false });
      return i.update(this.#nowView());
    }
    if (action === 'skip') return i.reply(this.skip(i.user.id));
    if (action === 'stop') return i.reply(this.stopAll(i.user.id));
  }

  /** Skip, pause and stop only for people in the bot's voice channel. */
  #notWithMe(member) {
    if (!this.connection) return 'Nothing is playing.';
    if (member?.voice?.channelId !== this.connection.joinConfig.channelId) return `Join <#${this.connection.joinConfig.channelId}> to control the music.`;
    return null;
  }

  async #play(i) {
    const channel = i.member?.voice?.channel;
    if (!channel) return i.reply({ content: 'Join a voice channel first, then use /play.', flags: MessageFlags.Ephemeral });
    if (this.connection && this.connection.joinConfig.channelId !== channel.id && this.current) {
      return i.reply({ content: `I am already playing in <#${this.connection.joinConfig.channelId}>. Join it or wait until the music ends.`, flags: MessageFlags.Ephemeral });
    }
    const me = i.guild.members.me;
    const can = channel.permissionsFor?.(me);
    if (can && !can.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])) {
      return i.reply({ content: `I am not allowed to join or speak in <#${channel.id}>. Give my role **Connect** and **Speak** there.`, flags: MessageFlags.Ephemeral });
    }
    await i.deferReply();
    const query = i.options.getString('song', true);
    let found = await this.ytdlp.resolve(query);
    if (!found.tracks.length && this.#mayUpdate()) {
      // Nothing found can mean YouTube changed something: update and look once more.
      await this.autoUpdate('după o căutare eșuată');
      found = await this.ytdlp.resolve(query);
    }
    if (!found.tracks.length) return i.editReply(`❌ Nothing found for **${clean(query)}**.${found.error ? `\n-# ${clean(found.error, 200)}` : ''}`);
    const tracks = found.tracks.map((t) => ({ ...t, by: i.user.id }));
    this.queue.push(...tracks);
    this.textChannel = i.channel ?? this.textChannel;
    const wasPlaying = Boolean(this.current);
    if (!this.connection || this.connection.joinConfig.channelId !== channel.id) this.#join(channel);
    clearTimeout(this.idleTimer);
    if (!wasPlaying) this.#next();
    const first = tracks[0];
    if (found.playlist) await i.editReply(`📃 Added **${tracks.length}** songs from **${clean(found.playlist)}**.`);
    else if (wasPlaying) await i.editReply(`➕ Added **${clean(first.title)}** \`${len(first)}\` · #${this.queue.length} in the queue.`);
    else await i.editReply(`▶️ Starting **${clean(first.title)}** \`${len(first)}\`.`);
  }

  async #repair(i) {
    const owner = this.config.ownerId || i.guild?.ownerId;
    if (i.user.id !== owner) return i.reply({ content: 'Only the server owner can use /repara.', flags: MessageFlags.Ephemeral });
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    if (this.problem) {
      // Maybe python or ffmpeg were installed in the meantime.
      this.problem = await this.ytdlp.ensure().catch((err) => `could not download the music player (${err?.message ?? err})`);
      if (this.problem) return i.editReply(`❌ ${this.problem}.`);
      this.log('Muzica e gata.');
      this.timer ??= setInterval(() => this.dailyUpdate(), 10 * 60_000);
    }
    const r = await this.autoUpdate('cerută cu /repara');
    if (!r.ok) return i.editReply(`❌ The update did not work: ${clean(r.error, 300)}\nTry again in a few minutes.`);
    if (r.changed) return i.editReply(`✅ Repaired: music player updated **${r.before} → ${r.after}**. Try /play again.`);
    return i.editReply(`✅ The music player is already the newest (**${r.after}**).\nIf songs still fail, YouTube changed something new: a fix usually comes in a few hours (at most 1-2 days). Use /repara again later; the bot also checks every morning by itself.`);
  }

  // ---------- playing ----------

  #join(channel) {
    const v = this.voice;
    // Joining again while connected moves the bot (the same connection), without leaving in between.
    const old = this.connection;
    this.connection = v.joinVoiceChannel({ channelId: channel.id, guildId: channel.guild.id, adapterCreator: channel.guild.voiceAdapterCreator, selfDeaf: true });
    if (old && old === this.connection) return;
    if (!this.player) {
      this.player = v.createAudioPlayer();
      this.player.on(v.AudioPlayerStatus.Idle, () => this.#ended(this.playId));
      this.player.on('error', (err) => this.log('Eroare la redare:', err?.message ?? err));
    }
    this.connection.subscribe(this.player);
    const conn = this.connection;
    conn.on(v.VoiceConnectionStatus.Disconnected, async () => {
      try {
        // Moved to another channel: Discord reconnects by itself within a few seconds.
        await Promise.race([v.entersState(conn, v.VoiceConnectionStatus.Signalling, 5_000), v.entersState(conn, v.VoiceConnectionStatus.Connecting, 5_000)]);
      } catch {
        if (this.connection === conn) this.leave();
      }
    });
  }

  #next() {
    this.current?.stream.kill();
    this.current = null;
    const track = this.queue.shift();
    if (!track) {
      this.#post(null);
      clearTimeout(this.idleTimer);
      this.idleTimer = setTimeout(() => this.leave(), IDLE_MS);
      this.idleTimer.unref?.();
      return;
    }
    const id = ++this.playId;
    const stream = this.ytdlp.stream(track.url, { seek: track.live ? 0 : (track.seek ?? 0), volume: this.volume / 100 });
    const resource = this.voice.createAudioResource(stream.audio, { inputType: this.voice.StreamType.OggOpus });
    this.current = { id, track, stream, resource, manual: false };
    this.player.play(resource);
    if (!track.seek) this.#post(track);
  }

  /** A song ended (or never started). */
  async #ended(id) {
    const cur = this.current;
    if (!cur || cur.id !== id) return;
    if (!cur.manual) {
      const played = cur.resource.playbackDuration ?? 0;
      const result = await Promise.race([cur.stream.done, new Promise((r) => setTimeout(() => r(null), 3_000))]);
      if (this.current !== cur) return;
      if (played < 3_000 && result?.error) {
        cur.stream.kill();
        if (!cur.track.retried && this.#mayUpdate()) {
          this.#say(`🔧 **${clean(cur.track.title)}** did not start. Updating the music player and trying again…`);
          const r = await this.autoUpdate('după o melodie care nu a pornit');
          if (this.current !== cur) return;
          if (r.ok) {
            this.queue.unshift({ ...cur.track, retried: true });
            return this.#next();
          }
        }
        this.log('Melodia nu a pornit:', cur.track.title, '·', result.error);
        this.#say(`❌ Could not play **${clean(cur.track.title)}**.\n-# ${clean(result.error, 200)}`);
      }
    }
    this.#next();
  }

  #mayUpdate() {
    return Date.now() - this.ytdlp.lastUpdate > RETRY_UPDATE_MS;
  }

  skip(userId) {
    if (!this.current) return { content: 'Nothing is playing.', flags: MessageFlags.Ephemeral };
    const title = this.current.track.title;
    this.current.manual = true; // no 'did it start?' check: go to the next song at once
    this.player.stop(true);
    return { content: `⏭️ <@${userId}> skipped **${clean(title)}**.`, allowedMentions: { users: [] } };
  }

  pause(on, { edit = true } = {}) {
    if (!this.current) return { content: 'Nothing is playing.', flags: MessageFlags.Ephemeral };
    if (on) this.player.pause();
    else this.player.unpause();
    if (edit) this.#refresh();
    return { content: on ? '⏸️ Paused. Use /resume to continue.' : '▶️ Resumed.' };
  }

  stopAll(userId) {
    this.leave();
    return { content: `⏹️ <@${userId}> stopped the music.`, allowedMentions: { users: [] } };
  }

  /** The new volume starts right away: the song goes on from the same second. */
  setVolume(percent) {
    this.volume = percent;
    const cur = this.current;
    if (cur && !cur.track.live) {
      const at = (cur.track.seek ?? 0) + (cur.resource.playbackDuration ?? 0) / 1000;
      cur.manual = true;
      this.queue.unshift({ ...cur.track, seek: at });
      this.player.stop(true);
    }
    this.#refresh();
    return { content: `🔊 Volume: **${percent}%**` };
  }

  leave() {
    clearTimeout(this.aloneTimer);
    clearTimeout(this.idleTimer);
    this.queue = [];
    const cur = this.current;
    this.current = null;
    this.playId++;
    cur?.stream.kill();
    this.player?.stop(true);
    this.connection?.destroy();
    this.connection = null;
    if (cur) this.#post(null);
  }

  /** Leaves a minute after the last person left the channel (and comes back with the next /play). */
  onVoiceState(oldState, newState) {
    if (!this.connection) return;
    const me = this.client.user?.id;
    if (newState.id === me && oldState.channelId && !newState.channelId) return this.leave(); // disconnected by someone
    const channel = newState.guild.channels.cache.get(this.connection.joinConfig.channelId);
    const people = channel ? [...channel.members.values()].filter((m) => !m.user.bot).length : 0;
    clearTimeout(this.aloneTimer);
    if (!people) {
      this.aloneTimer = setTimeout(() => this.leave(), ALONE_MS);
      this.aloneTimer.unref?.();
    }
  }

  // ---------- messages ----------

  #say(content) {
    this.textChannel?.send({ content, allowedMentions: { users: [] } }).catch(() => {});
  }

  /** One "Now playing" message with buttons; the old one is removed when the next song starts. */
  #post(track) {
    const old = this.nowMessage;
    this.nowMessage = null;
    old?.delete().catch(() => {});
    if (!track || !this.textChannel) return;
    this.textChannel
      .send(this.#nowView())
      .then((m) => (this.current?.track === track ? (this.nowMessage = m) : m.delete().catch(() => {})))
      .catch((err) => this.log('Nu pot trimite mesajul cu melodia:', err?.message ?? err));
  }

  #refresh() {
    this.nowMessage?.edit(this.#nowView()).catch(() => {});
  }

  #nowView() {
    const t = this.current?.track;
    const paused = this.player?.state.status === this.voice.AudioPlayerStatus.Paused;
    const next = this.queue.find((q) => !q.seek);
    const text = t
      ? `🎶 **Now playing:** ${clean(t.title, 120)} \`${len(t)}\`\n-# Requested by <@${t.by}> · volume ${this.volume}%${next ? ` · next: ${clean(next.title, 60)}` : ''}`
      : '⏹️ Nothing is playing.';
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('mu:pause').setEmoji(paused ? '▶️' : '⏸️').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('mu:skip').setEmoji('⏭️').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('mu:stop').setEmoji('⏹️').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('mu:queue').setEmoji('📜').setLabel('Queue').setStyle(ButtonStyle.Secondary),
    );
    return { content: text, components: t ? [row] : [], allowedMentions: { users: [] } };
  }

  queueView() {
    const t = this.current?.track;
    if (!t) return { content: 'The queue is empty. Add a song with /play.' };
    const rest = this.queue.filter((q) => !q.seek);
    const lines = rest.slice(0, 10).map((q, n) => `\`${n + 1}.\` ${clean(q.title, 70)} \`${len(q)}\``);
    const total = rest.reduce((s, q) => s + (q.duration ?? 0), 0);
    return {
      content: [
        `🎶 **Now:** ${clean(t.title, 100)} \`${len(t)}\``,
        ...(lines.length ? ['', '**Next:**', ...lines] : ['', 'Nothing after this song.']),
        ...(rest.length > 10 ? [`…and ${rest.length - 10} more`] : []),
        ...(rest.length ? [`-# ${rest.length} songs · ${duration(total)}`] : []),
      ].join('\n'),
      allowedMentions: { users: [] },
    };
  }
}
