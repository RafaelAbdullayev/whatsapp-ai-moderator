// whatsapp_client.js - ОБНОВЛЕННАЯ ВЕРСИЯ
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const axios = require('axios');
const qrcode = require('qrcode-terminal');
const pino = require('pino');

const SERVER_URL = 'http://127.0.0.1:8000';
const logger = pino({ level: 'silent' });
const ADMIN_NUMBERS = ['994556983805', '994554345006']; // Добавьте номера админов

async function connectToWhatsApp() {
    console.log('🚀 WhatsApp botu işə salınır...\n');
    
    const { version, isLatest } = await fetchLatestBaileysVersion();
    console.log(`🌐 WA Versiyası: ${version.join('.')}\n`);

    const { state, saveCreds } = await useMultiFileAuthState('auth_info');
    
    const sock = makeWASocket({
        version,
        auth: state,
        logger: logger,
        browser: ['Chrome', 'Windows', '10'],
        syncFullHistory: false,
        generateHighQualityLinkPreview: false,
        shouldIgnoreJid: () => false,
        patchMessageBeforeSending: (msg) => msg,
        shouldSyncHistoryMessage: () => false
    });

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        if (qr) {
            console.log('\n📱 QR KOD (Skan etmək üçün WhatsApp-ı açın):\n');
            qrcode.generate(qr, { small: true });
            console.log('\n⏳ QR kodu skan edildikdən sonra gözləyin...\n');
        }
        
        if (connection === 'open') {
            console.log('\n✅ BOT HAZIR VƏ QOŞULDU!\n');
            console.log('📊 Qruplarda işləyir...\n');
        }
        
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('❌ Bağlantı kəsildi. Yenidən qoşulur...');
            
            if (shouldReconnect) {
                setTimeout(() => connectToWhatsApp(), 3000);
            } else {
                console.log('🚪 Siz WhatsApp-dan çıxış etdiniz.');
                console.log('📁 auth_info qovluğunu silin və yenidən başladın.\n');
                process.exit(1);
            }
        }
    });

    sock.ev.on('creds.update', saveCreds);

    // Функция для проверки является ли пользователь админом
    function isAdmin(sender) {
        const senderNumber = sender.split('@')[0];
        return ADMIN_NUMBERS.includes(senderNumber);
    }

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message || msg.key.fromMe) return;
        
        try {
            let text = msg.message.conversation || 
                      msg.message.extendedTextMessage?.text || 
                      msg.message.imageMessage?.caption || '';
            
            if (!text) return;
            
            const isGroup = msg.key.remoteJid.includes('@g.us');
            const senderJid = msg.key.participant || msg.key.remoteJid;
            const groupJid = msg.key.remoteJid;

            // Обработка команд админа
            if (isGroup && isAdmin(senderJid) && text.startsWith('!')) {
                await handleAdminCommand(sock, text, groupJid, senderJid);
                return;
            }

            // Только группы
            if (!isGroup) return;

            console.log(`📨 Mesaj alındı: ${text.substring(0, 30)}...`);

            const response = await axios.post(`${SERVER_URL}/moderate`, {
                message: text,
                sender: senderJid,
                chat_id: groupJid,
                is_group: isGroup
            });

            const result = response.data;

            if (result.action === 'delete' || result.action === 'ban') {
                // Mesajı sil
                try {
                    await sock.sendMessage(groupJid, { delete: msg.key });
                    console.log(`🗑️ Mesaj silindi. Səbəb: ${result.reason}`);
                } catch (e) {
                    console.log('❌ Mesajı silmək mümkün olmadı');
                }

                // Xəbərdarlıq mesajı göndər
                if (result.response_text) {
                    setTimeout(async () => {
                        try {
                            await sock.sendMessage(groupJid, { 
                                text: result.response_text,
                                mentions: [senderJid]
                            });
                        } catch (e) {}
                    }, 1000);
                }

                // İstifadəçini qrupdan at
                if (result.action === 'ban') {
                    try {
                        await sock.groupParticipantsUpdate(groupJid, [senderJid], 'remove');
                        console.log(`🚫 İstifadəçi qrupdan atıldı`);
                    } catch (e) {}
                }
            }
        } catch (error) {
            if (error.code === 'ECONNREFUSED') {
                console.log('❌ Python serveri işləmir! Əvvəlcə python ai_server_deepseek_final.py işə salın.');
            } else {
                console.log('❌ Xəta:', error.message);
            }
        }
    });
}

// Обработка админских команд
async function handleAdminCommand(sock, command, groupJid, senderJid) {
    const args = command.split(' ');
    const cmd = args[0].toLowerCase();
    
    try {
        if (cmd === '!admin' || cmd === '!help') {
            const menuText = `🔐 *ADMİN PANEL*

📊 *STATİSTİKA*
!stats - Ümumi statistika
!warnings - Xəbərdarlıqlar
!clearwarnings - Bütün xəbərdarlıqları sil

🎰 *KASİNO*
!addcasino [site] - Casino əlavə et
!listcasino - Casino siyahısı

📱 *SOSİAL MEDİA*
!addsocial [site] - Bloklanacaq sosial media əlavə et (instagram.com, tiktok.com)
!listsocial - Sosial media siyahısı

💰 *KOMMERSİYA*
!addcommercial [söz] - Reklam sözü əlavə et
!listcommercial - Reklam sözləri siyahısı

🛡️ *DİGƏR*
!test [mətn] - Mesajı test et

Bot işləyir ✅`;
            await sock.sendMessage(groupJid, { text: menuText });
        }
        
        else if (cmd === '!stats') {
            const health = await axios.get(`${SERVER_URL}/health`);
            await sock.sendMessage(groupJid, { 
                text: `📊 *STATİSTİKA*

🔞 Söyüş sözləri: ${health.data.bad_words_count}
🎰 Casino siyahı: ${health.data.casino_blacklist}
📱 Sosial media: ${health.data.social_media_blacklist}
💰 Reklam sözləri: ${health.data.commercial_keywords}
📞 Telefon kodları: ${health.data.phone_codes}
💳 Bank kartı: ${health.data.bank_card_patterns}

📡 Status: ${health.data.status}`
            });
        }
        
        else if (cmd === '!warnings') {
            const warns = await axios.get(`${SERVER_URL}/warnings`);
            let text = '⚠️ *XƏBƏRDARLIQLAR*\n\n';
            if (Object.keys(warns.data).length === 0) {
                text += 'Heç bir xəbərdarlıq yoxdur ✅';
            } else {
                for (const [user, data] of Object.entries(warns.data)) {
                    const shortUser = user.split('_')[0].substring(0, 10) + '...';
                    text += `👤 ${shortUser}: ${data.count} xəbərdarlıq (${new Date(data.last_warning).toLocaleString()})\n`;
                }
            }
            await sock.sendMessage(groupJid, { text });
        }
        
        else if (cmd === '!clearwarnings') {
            await axios.post(`${SERVER_URL}/clear_all_warnings`);
            await sock.sendMessage(groupJid, { text: '✅ Bütün xəbərdarlıqlar silindi!' });
        }
        
        else if (cmd === '!addcasino' && args.length > 1) {
            const casino = args.slice(1).join(' ').toLowerCase();
            const response = await axios.post(`${SERVER_URL}/add_to_blacklist/casino/${encodeURIComponent(casino)}`);
            await sock.sendMessage(groupJid, { text: response.data.message });
        }
        
        else if (cmd === '!addsocial' && args.length > 1) {
            const social = args.slice(1).join(' ').toLowerCase();
            const response = await axios.post(`${SERVER_URL}/add_to_blacklist/social/${encodeURIComponent(social)}`);
            await sock.sendMessage(groupJid, { text: response.data.message });
        }
        
        else if (cmd === '!addcommercial' && args.length > 1) {
            const commercial = args.slice(1).join(' ').toLowerCase();
            const response = await axios.post(`${SERVER_URL}/add_to_blacklist/commercial/${encodeURIComponent(commercial)}`);
            await sock.sendMessage(groupJid, { text: response.data.message });
        }
        
        else if (cmd === '!test' && args.length > 1) {
            const testText = args.slice(1).join(' ');
            const response = await axios.post(`${SERVER_URL}/test_message?text=${encodeURIComponent(testText)}`);
            
            let resultText = `🔍 *TEST NƏTİCƏLƏRİ*\n\n`;
            resultText += `📝 Mətn: ${response.data.text}\n\n`;
            resultText += `📊 Söz sayı: ${response.data.word_count}\n\n`;
            resultText += `⚡ *TAPILANLAR:*\n`;
            
            if (response.data.has_photo_indication) resultText += `📸 Şəkil paylaşımı\n`;
            if (response.data.has_social_media) resultText += `📱 Sosial media: ${response.data.social_media_found}\n`;
            if (response.data.has_commercial) resultText += `💰 Reklam: ${response.data.commercial_found}\n`;
            if (response.data.has_bank_card) resultText += `💳 Bank kartı: ${response.data.bank_card_found}\n`;
            if (response.data.has_bad_words) resultText += `🔞 Söyüş: ${response.data.bad_words_found.join(', ')}\n`;
            if (response.data.has_dangerous_link) resultText += `⚠️ Təhlükəli link: ${response.data.dangerous_link}\n`;
            if (response.data.is_vacancy) resultText += `✅ Vakansiya\n`;
            
            resultText += `\n🎯 *NƏTİCƏ:*\n`;
            resultText += response.data.actions.join('\n');
            
            await sock.sendMessage(groupJid, { text: resultText });
        }
        
    } catch (error) {
        await sock.sendMessage(groupJid, { text: `❌ Xəta: ${error.message}` });
    }
}

// İşə sal
connectToWhatsApp().catch(err => {
    console.error('❌ Kritik xəta:', err);
    process.exit(1);
});