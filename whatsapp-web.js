// whatsapp-web.js - Альтернативный клиент (более стабильный)
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const axios = require('axios');

const SERVER_URL = 'http://127.0.0.1:8000';

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

client.on('qr', (qr) => {
    console.log('\n📱 QR KOD:\n');
    qrcode.generate(qr, { small: true });
    console.log('\n➡️ WhatsApp → Ayarlar → WhatsApp Web\n');
});

client.on('ready', () => {
    console.log('\n✅ BOT HAZIR!\n');
});

client.on('message', async (message) => {
    if (message.fromMe || !message.body) return;
    
    console.log(`📨 ${message.body.substring(0, 50)}...`);
    
    try {
        const response = await axios.post(`${SERVER_URL}/moderate`, {
            message: message.body,
            sender: message.from,
            chat_id: message.from,
            is_group: message.from.includes('@g.us')
        });
        
        const result = response.data;
        
        if (result.action === 'delete') {
            await message.reply(result.response_text);
            try {
                await message.delete(true);
            } catch (e) {}
        }
    } catch (error) {
        console.log('❌ Xəta:', error.message);
    }
});

client.initialize();