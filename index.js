const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const yts = require('yt-search');
const ytdl = require('ytdl-core');
const pino = require('pino');

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState('session');
  const sock = makeWASocket({ auth: state, logger: pino({ level: 'silent' }), printQRInTerminal: true });
  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (u) => {
    if (u.connection === 'open') console.log('Bot connected!');
    if (u.connection === 'close' && u.lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut) startBot();
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const m = messages[0];
    if (!m.message || m.key.fromMe) return;
    const text = m.message.conversation || m.message.extendedTextMessage?.text || '';
    const from = m.key.remoteJid;

    if (text === '.ping') {
      await sock.sendMessage(from, { text: 'Pong! Music bot is alive 🎵' }, { quoted: m });
    }

    if (text === '.menu' || text === '.help') {
      await sock.sendMessage(from, { text: '*MUSIC BOT MENU*\n\n.play <song name> - Download song\n.ping - Check bot\n.menu - Show menu' }, { quoted: m });
    }

    if (text.startsWith('.play ')) {
      const query = text.replace('.play ', '');
      await sock.sendMessage(from, { text: `Searching for *${query}*... 🔍` }, { quoted: m });
      try {
        const r = await yts(query);
        const video = r.videos[0];
        if (!video) return sock.sendMessage(from, { text: 'Not found 😢' }, { quoted: m });
        const stream = ytdl(video.url, { filter: 'audioonly', quality: 'highestaudio' });
        await sock.sendMessage(from, { audio: { stream }, mimetype: 'audio/mp4', fileName: `${video.title}.mp3` }, { quoted: m });
      } catch (e) {
        await sock.sendMessage(from, { text: 'Failed to download, try another song.' }, { quoted: m });
      }
    }
  });
}
startBot();
