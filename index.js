const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const fs = require('fs');
const yts = require('yt-search');
const axios = require('axios');

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState('auth_info');
  
  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: ['MusicBot', 'Chrome', '1.0'],
  });

  sock.ev.on('creds.update', saveCreds);

  // Pairing Code - only if not already logged in
  if (!sock.authState.creds.registered) {
    const phone = process.env.PHONE_NUMBER;
    if (!phone) {
      console.log('❌ Please set PHONE_NUMBER in Render Environment Variables!');
    } else {
      // Wait a bit for socket to be ready
      setTimeout(async () => {
        try {
          const code = await sock.requestPairingCode(phone);
          console.log('=================================');
          console.log('YOUR PAIRING CODE IS: ' + code);
          console.log('Go to WhatsApp > Linked Devices > Link with phone number');
          console.log('=================================');
        } catch (e) {
          console.log('Pairing failed:', e.message);
        }
      }, 3000);
    }
  }

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === 'close') {
      const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      console.log('Connection closed, reconnecting:', shouldReconnect);
      if (shouldReconnect) startBot();
    } else if (connection === 'open') {
      console.log('✅ BOT CONNECTED SUCCESSFULLY!');
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return;
    const from = msg.key.remoteJid;
    const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
    if (!text.startsWith('.')) return;

    const [cmd, ...args] = text.slice(1).trim().split(' ');
    const query = args.join(' ');

    if (cmd === 'play' || cmd === 'song') {
      if (!query) return sock.sendMessage(from, { text: 'Usage: .play <song name>' });
      await sock.sendMessage(from, { text: `🔎 Searching for: ${query}...` });
      try {
        const search = await yts(query);
        const video = search.videos[0];
        if (!video) return sock.sendMessage(from, { text: '❌ Not found!' });
        await sock.sendMessage(from, { text: `🎵 *${video.title}*\n⏱ ${video.timestamp}\n🔗 ${video.url}\n\nDownloading...` });
        const downloadUrl = `https://api.example.com/download?url=${encodeURIComponent(video.url)}`;
        await sock.sendMessage(from, { text: '⚠️ Download API not set up yet. Got the link above!' });
      } catch (e) {
        await sock.sendMessage(from, { text: '❌ Error: ' + e.message });
      }
    }
    if (cmd === 'stop') {
      await sock.sendMessage(from, { text: '⏹️ Stopped!' });
    }
  });
}

startBot();
