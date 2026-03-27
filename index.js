// index.js

const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const axios = require('axios');
const qrcode = require('qrcode-terminal');
const pino = require('pino');
const fs = require('fs');
const path = require('path');

const SERVER_URL = 'http://127.0.0.1:8000';
const logger = pino({ level: 'silent' });

// ===========================================================
// 📝 НОМЕРА АДМИНОВ И БЕЛЫЙ СПИСОК
// ===========================================================
const ADMIN_NUMBERS = [
    '994556983805', 
    '994554345006'  
];

// 👇 ВАШИ НОМЕРА В БЕЛОМ СПИСКЕ (для них НЕТ НИКАКИХ ОГРАНИЧЕНИЙ)
const WHITELIST_NUMBERS = [
    '994512051871',     // +994 51 205 18 71
    '994513916643',     // +994 51 391 66 43
    '994554345006',     // +994 55 434 50 06 (админ)
    '225481706229959',  // Номер в белом списке
    '279276473569525'   // Номер в белом списке
];

// Файл для хранения белого списка
const WHITELIST_FILE = 'whitelist.json';

// ===========================================================
// 📝 СИСТЕМА ЛОГИРОВАНИЯ
// ===========================================================

const LOG_FILE = 'bot_logs.txt';
const MAX_LOG_SIZE = 5 * 1024 * 1024; // 5 MB

function writeToLog(message) {
    try {
        const timestamp = new Date().toLocaleString('ru-RU', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
        
        const logEntry = `[${timestamp}] ${message}\n`;
        
        if (fs.existsSync(LOG_FILE)) {
            const stats = fs.statSync(LOG_FILE);
            if (stats.size > MAX_LOG_SIZE) {
                const backupFile = `bot_logs_${Date.now()}.txt`;
                fs.renameSync(LOG_FILE, backupFile);
                fs.writeFileSync(LOG_FILE, `[${timestamp}] Лог файл очищен. Старый лог сохранен в: ${backupFile}\n`);
            }
        }
        
        fs.appendFileSync(LOG_FILE, logEntry, 'utf8');
    } catch (error) {
        console.error('❌ Ошибка записи в лог:', error.message);
    }
}

function logError(error, context = '') {
    const errorMessage = `❌ ОШИБКА ${context}: ${error.message}\n${error.stack || ''}`;
    writeToLog(errorMessage);
    console.error(errorMessage);
}

function logAction(action, details) {
    const actionMessage = `✅ ДЕЙСТВИЕ: ${action} | ${details}`;
    writeToLog(actionMessage);
    console.log(actionMessage);
}

function logMessage(type, sender, content, action = '') {
    const senderShort = sender.split('@')[0];
    let logContent = content.substring(0, 100);
    if (content.length > 100) logContent += '...';
    
    const messageLog = `${type} | От: ${senderShort} | ${action} | Текст: ${logContent}`;
    writeToLog(messageLog);
}

// ===========================================================
// 📝 ФУНКЦИИ ДЛЯ БЕЛОГО СПИСКА
// ===========================================================

function loadWhitelist() {
    try {
        if (fs.existsSync(WHITELIST_FILE)) {
            return JSON.parse(fs.readFileSync(WHITELIST_FILE, 'utf8'));
        }
    } catch (e) {
        logError(e, 'загрузка белого списка');
    }
    return { numbers: [] };
}

function saveWhitelist(whitelist) {
    try {
        fs.writeFileSync(WHITELIST_FILE, JSON.stringify(whitelist, null, 2));
    } catch (e) {
        logError(e, 'сохранение белого списка');
    }
}

function isWhitelisted(sender) {
    try {
        const senderNumber = sender.split('@')[0];
        
        // Проверяем в массиве WHITELIST_NUMBERS
        if (WHITELIST_NUMBERS.includes(senderNumber)) {
            console.log(`✨ Номер ${senderNumber} в белом списке - ПОЛНЫЙ ДОСТУП (НЕТ ОГРАНИЧЕНИЙ)`);
            return true;
        }
        
        // Проверяем в файле whitelist.json
        const whitelist = loadWhitelist();
        if (whitelist.numbers && whitelist.numbers.includes(senderNumber)) {
            console.log(`✨ Номер ${senderNumber} в белом списке (из файла) - ПОЛНЫЙ ДОСТУП (НЕТ ОГРАНИЧЕНИЙ)`);
            return true;
        }
        
        // Также проверяем админов (админы автоматически в белом списке)
        if (ADMIN_NUMBERS.includes(senderNumber)) {
            console.log(`✨ Админ ${senderNumber} в белом списке - ПОЛНЫЙ ДОСТУП (НЕТ ОГРАНИЧЕНИЙ)`);
            return true;
        }
    } catch (e) {
        logError(e, 'isWhitelisted');
    }
    
    return false;
}

// Функция проверки админа
function isAdmin(sender) {
    const senderNumber = sender.split('@')[0];
    return ADMIN_NUMBERS.includes(senderNumber);
}

// Функция для загрузки JSON
function loadJSON(file) {
    try {
        if (fs.existsSync(file)) {
            return JSON.parse(fs.readFileSync(file, 'utf8'));
        }
    } catch (e) {}
    return {};
}

function saveJSON(file, data) {
    try {
        fs.writeFileSync(file, JSON.stringify(data, null, 2));
    } catch (e) {}
}

// ===========================================================
// ФУНКЦИЯ ОТПРАВКИ ПРЕДУПРЕЖДЕНИЙ (ТОЛЬКО В ЛИЧКУ)
// ===========================================================

async function sendWarning(sock, userId, groupId, warningText, reason) {
    try {
        const privateWarning = warningText.replace(/{user}/g, 'Siz');
        
        await sock.sendMessage(userId, { 
            text: `⚠️ *XƏBƏRDARLIQ!*\n\n${privateWarning}`
        });
        logAction('ПРЕДУПРЕЖДЕНИЕ В ЛИЧКУ', `Пользователь: ${userId.split('@')[0]} | Причина: ${reason}`);
        
    } catch (error) {
        logError(error, `отправка предупреждения пользователю ${userId.split('@')[0]}`);
    }
}

// ===========================================================
// 🚀 ФУНКЦИЯ ПРОВЕРКИ РАЗРЕШЕННЫХ ССЫЛОК
// ===========================================================

function isAllowedJobSite(text) {
    if (!text) return false;
    
    const textLower = text.toLowerCase();
    
    const allowedSites = [
        'linkedin.com', 'linkedin',
        'kwork.ru', 'kwork',
        'freelancer.ru', 'freelancer.com', 'freelancer',
        'upwork.com', 'upwork',
        'hh.ru', 'hhru', 'headhunter',
        'superjob.ru', 'superjob',
        'habr.com', 'habr',
        'fl.ru', 'flru',
        'weblancer.net', 'weblancer',
        'tproger.ru', 'tproger',
        'djinni.co', 'djinni',
        'dou.ua', 'dou',
        'career.habr', 'career',
        'moikrug.ru', 'moikrug'
    ];
    
    for (const site of allowedSites) {
        if (textLower.includes(site)) {
            console.log(`✅ Разрешенный сайт: ${site}`);
            return true;
        }
    }
    
    return false;
}

// ===========================================================
// 🚀 ФУНКЦИЯ ПРОВЕРКИ CV/РЕЗЮМЕ
// ===========================================================

function isResumeDocument(msg) {
    try {
        const messageType = Object.keys(msg.message)[0];
        if (messageType !== 'documentMessage') return false;
        
        const document = msg.message.documentMessage;
        if (!document) return false;
        
        const fileName = document.fileName || '';
        const mimetype = document.mimetype || '';
        const caption = msg.message.imageMessage?.caption || '';
        const text = msg.message.conversation || '';
        
        const resumeKeywords = [
            'cv', 'resume', 'rezume', 'my-cv', 'mycv', 'my_resume', 'myresume',
            'öz cv', 'menim cv', 'cv-im', 'cvim',
            'cv.pdf', 'cv.docx', 'resume.pdf', 'resume.docx',
            'curriculum', 'vitae', 'bio-data', 'biodata'
        ];
        
        const fileNameLower = fileName.toLowerCase();
        for (const keyword of resumeKeywords) {
            if (fileNameLower.includes(keyword)) return true;
        }
        
        const textLower = (caption + ' ' + text).toLowerCase();
        const textKeywords = [
            'cv', 'resume', 'rezume', 'my cv', 'my resume', 
            'öz cv', 'menim cv', 'cv göndərirəm', 'resume göndərirəm'
        ];
        for (const keyword of textKeywords) {
            if (textLower.includes(keyword)) return true;
        }
        
        const exceptions = loadJSON('resume_exceptions.json');
        if (exceptions.words) {
            for (const word of exceptions.words) {
                if (fileNameLower.includes(word)) return true;
                if (textLower.includes(word)) return true;
            }
        }
        
        const allowedTypes = [
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.oasis.opendocument.text',
            'application/rtf',
            'text/plain'
        ];
        
        if (allowedTypes.includes(mimetype)) {
            return true;
        }
        
        return false;
    } catch (e) {
        logError(e, 'isResumeDocument');
        return false;
    }
}

// ===========================================================
// ФУНКЦИЯ ПРОВЕРКИ ОБРАЩЕНИЯ К БОТУ
// ===========================================================

function isTalkingToBot(text, isGroup) {
    if (!text) return false;
    
    const textLower = text.toLowerCase().trim();
    
    // В личных сообщениях всегда отвечаем
    if (!isGroup) return true;
    
    // В группе отвечаем только если есть обращение
    const botTriggers = [
        'бот', 'бот,', 'бот:', 'бот?', 'бот!',
        'bot', 'bot,', 'bot:', 'bot?', 'bot!',
        '!bot', '@bot', 'salam bot', 'hi bot', 'hey bot',
        'vakansiya bot', 'iş bot', 'moderator'
    ];
    
    for (const trigger of botTriggers) {
        if (textLower.startsWith(trigger)) {
            return true;
        }
    }
    
    return false;
}

// ===========================================================
// ОБРАБОТКА АДМИНСКИХ КОМАНД
// ===========================================================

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

👥 *QRUP ÜZVLƏRİ*
!users - Qrupdakı bütün üzvləri göstər

✨ *BEYAZ LİSTE*
!whitelist - Beyaz listeni göster
!whitelistadd [nömrə] - Beyaz listeye əlavə et
!whitelistremove [nömrə] - Beyaz listeden çıkar

🎰 *KASİNO*
!addcasino [site] - Casino əlavə et

📱 *SOSİAL MEDİA*
!addsocial [site] - Sosial media əlavə et

💰 *KOMMERSİYA*
!addcommercial [söz] - Reklam sözü əlavə et

📄 *CV/REZUME*
!addresume [söz] - CV sözlərinə əlavə et

🧪 *TEST*
!test [mətn] - Mesajı test et

🤖 *AI*
!clearcontext - AI söhbət tarixçəsini sil

✅ Bot işləyir`;
            await sock.sendMessage(groupJid, { text: menuText });
            logAction('АДМИН КОМАНДА', '!admin показано');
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
🤖 AI status: ${health.data.ai_enabled ? '✅ Aktiv' : '❌ Deaktiv'}

📡 Status: ${health.data.status}`
            });
            logAction('АДМИН КОМАНДА', '!stats выполнено');
        }
        
        else if (cmd === '!warnings') {
            const warns = await axios.get(`${SERVER_URL}/warnings`);
            let text = '⚠️ *XƏBƏRDARLIQLAR*\n\n';
            if (Object.keys(warns.data).length === 0) {
                text += 'Heç bir xəbərdarlıq yoxdur ✅';
            } else {
                for (const [user, data] of Object.entries(warns.data)) {
                    const shortUser = user.split('_')[0].substring(0, 10) + '...';
                    const date = new Date(data.last_warning).toLocaleString('ru-RU');
                    text += `👤 ${shortUser}: ${data.count} xəbərdarlıq (${date})\n`;
                }
            }
            await sock.sendMessage(groupJid, { text });
            logAction('АДМИН КОМАНДА', '!warnings показано');
        }
        
        else if (cmd === '!clearwarnings') {
            await axios.post(`${SERVER_URL}/clear_all_warnings`);
            await sock.sendMessage(groupJid, { text: '✅ Bütün xəbərdarlıqlar silindi!' });
            logAction('АДМИН КОМАНДА', '!clearwarnings выполнено');
        }
        
        else if (cmd === '!clearcontext') {
            await axios.post(`${SERVER_URL}/clear_context`);
            await sock.sendMessage(groupJid, { text: '✅ AI söhbət tarixçəsi silindi!' });
            logAction('АДМИН КОМАНДА', '!clearcontext выполнено');
        }
        
        else if (cmd === '!users') {
            try {
                const metadata = await sock.groupMetadata(groupJid);
                let text = '👥 *QRUP ÜZVLƏRİ*\n\n';
                let count = 1;
                
                for (const participant of metadata.participants) {
                    const jid = participant.id;
                    const number = jid.split('@')[0];
                    const isAdmin = participant.admin ? '👑' : '👤';
                    
                    let displayNumber = number;
                    if (number.includes(':')) {
                        displayNumber = number.split(':')[0];
                    }
                    
                    text += `${count}. ${isAdmin} ${displayNumber}\n`;
                    count++;
                }
                
                text += `\n📊 Cəmi: ${metadata.participants.length} nəfər`;
                
                await sock.sendMessage(groupJid, { text });
                logAction('АДМИН КОМАНДА', '!users göstərildi');
            } catch (e) {
                logError(e, '!users komandası');
                await sock.sendMessage(groupJid, { text: '❌ Xəta: Üzvləri almaq mümkün olmadı' });
            }
        }
        
        else if (cmd === '!whitelist') {
            const whitelist = loadWhitelist();
            let text = '✨ *BEYAZ LİSTE* ✨\n\n';
            
            text += '📌 *DAİMİ NÖMRƏLƏR:*\n';
            WHITELIST_NUMBERS.forEach((num, index) => {
                text += `${index + 1}. ${num}\n`;
            });
            
            if (whitelist.numbers && whitelist.numbers.length > 0) {
                text += '\n📌 *ƏLAVƏ NÖMRƏLƏR:*\n';
                whitelist.numbers.forEach((num, index) => {
                    text += `${index + 1}. ${num}\n`;
                });
            }
            
            text += `\n👑 Adminlər avtomatik beyaz listedədir`;
            text += `\n\n✅ Beyaz listedəki nömrələrə HƏR ŞEY İCAZƏLİDİR (HEÇ BİR MƏHDUDİYYƏT YOXDUR)`;
            await sock.sendMessage(groupJid, { text });
            logAction('АДМИН КОМАНДА', '!whitelist показан');
        }
        
        else if (cmd === '!whitelistadd' && args.length > 1) {
            const number = args[1].replace(/[^0-9]/g, '');
            const whitelist = loadWhitelist();
            
            if (!whitelist.numbers.includes(number)) {
                whitelist.numbers.push(number);
                saveWhitelist(whitelist);
                await sock.sendMessage(groupJid, { text: `✅ ${number} beyaz listeye əlavə edildi! (HEÇ BİR MƏHDUDİYYƏT YOXDUR)` });
                logAction('АДМИН КОМАНДА', `!whitelistadd ${number}`);
            } else {
                await sock.sendMessage(groupJid, { text: `⚠️ ${number} artıq beyaz listede var!` });
            }
        }
        
        else if (cmd === '!whitelistremove' && args.length > 1) {
            const number = args[1].replace(/[^0-9]/g, '');
            const whitelist = loadWhitelist();
            
            const index = whitelist.numbers.indexOf(number);
            if (index > -1) {
                whitelist.numbers.splice(index, 1);
                saveWhitelist(whitelist);
                await sock.sendMessage(groupJid, { text: `✅ ${number} beyaz listeden çıkarıldı!` });
                logAction('АДМИН КОМАНДА', `!whitelistremove ${number}`);
            } else {
                await sock.sendMessage(groupJid, { text: `⚠️ ${number} beyaz listede tapılmadı!` });
            }
        }
        
        else if (cmd === '!addcasino' && args.length > 1) {
            const casino = args.slice(1).join(' ').toLowerCase();
            const response = await axios.post(`${SERVER_URL}/add_to_blacklist/casino/${encodeURIComponent(casino)}`);
            await sock.sendMessage(groupJid, { text: response.data.message });
            logAction('АДМИН КОМАНДА', `!addcasino ${casino}`);
        }
        
        else if (cmd === '!addsocial' && args.length > 1) {
            const social = args.slice(1).join(' ').toLowerCase();
            const response = await axios.post(`${SERVER_URL}/add_to_blacklist/social/${encodeURIComponent(social)}`);
            await sock.sendMessage(groupJid, { text: response.data.message });
            logAction('АДМИН КОМАНДА', `!addsocial ${social}`);
        }
        
        else if (cmd === '!addcommercial' && args.length > 1) {
            const commercial = args.slice(1).join(' ').toLowerCase();
            const response = await axios.post(`${SERVER_URL}/add_to_blacklist/commercial/${encodeURIComponent(commercial)}`);
            await sock.sendMessage(groupJid, { text: response.data.message });
            logAction('АДМИН КОМАНДА', `!addcommercial ${commercial}`);
        }
        
        else if (cmd === '!addresume' && args.length > 1) {
            const resumeWord = args.slice(1).join(' ').toLowerCase();
            const exceptions = loadJSON('resume_exceptions.json');
            if (!exceptions.words) exceptions.words = [];
            if (!exceptions.words.includes(resumeWord)) {
                exceptions.words.push(resumeWord);
                saveJSON('resume_exceptions.json', exceptions);
                await sock.sendMessage(groupJid, { text: `✅ "${resumeWord}" CV/rezume sözlərinə əlavə edildi!` });
                logAction('АДМИН КОМАНДА', `!addresume ${resumeWord}`);
            } else {
                await sock.sendMessage(groupJid, { text: `⚠️ "${resumeWord}" artıq siyahıda var!` });
            }
        }
        
        else if (cmd === '!test' && args.length > 1) {
            const testText = args.slice(1).join(' ');
            
            if (isAllowedJobSite(testText)) {
                await sock.sendMessage(groupJid, { text: `✅ Bu link İCAZƏLİDİR (LinkedIn və ya freelancer saytı)` });
                return;
            }
            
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
            logAction('АДМИН КОМАНДА', '!test выполнено');
        }
        
    } catch (error) {
        await sock.sendMessage(groupJid, { text: `❌ Xəta: ${error.message}` });
        logError(error, 'админ команда');
    }
}

// ===========================================================
// 🚀 ОСНОВНАЯ ФУНКЦИЯ БОТА
// ===========================================================

async function connectToWhatsApp() {
    console.log('🚀 WhatsApp botu işə salınır...\n');
    writeToLog('🚀 WhatsApp botu işə salınır...');
    
    const { version, isLatest } = await fetchLatestBaileysVersion();
    console.log(`🌐 WA Versiyası: ${version.join('.')}\n`);
    writeToLog(`🌐 WA Versiyası: ${version.join('.')}`);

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
            writeToLog('📱 QR kod göstərildi');
        }
        
        if (connection === 'open') {
            console.log('\n✅ BOT HAZIR VƏ QOŞULDU!\n');
            console.log('📊 Qruplarda işləyir...\n');
            console.log('⚠️ Xəbərdarlıqlar YALNIZ ŞƏXSİ MESAJDA göndərilir\n');
            console.log('👑 Admin komandaları: !admin\n');
            console.log('✨ BEYAZ LISTE (HEÇ BİR MƏHDUDİYYƏT YOXDUR):\n');
            WHITELIST_NUMBERS.forEach(num => {
                console.log(`   📱 +${num}`);
            });
            console.log('🤖 AI CAVAB: Bot-a yazın - insan kimi cavab verir!\n');
            console.log('📄 PDF/Word CV/rezume faylları HƏR KƏS ÜÇÜN İCAZƏLİDİR!\n');
            console.log('🔗 LinkedIn, Freelancer, Kwork saytları HƏR KƏS ÜÇÜN İCAZƏLİDİR!\n');
            writeToLog('✅ BOT HAZIR VƏ QOŞULDU!');
        }
        
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('❌ Bağlantı kəsildi. Yenidən qoşulur...');
            writeToLog(`❌ Bağlantı kəsildi. Yenidən qoşulur... Səbəb: ${lastDisconnect?.error?.message || 'bilinmir'}`);
            
            if (shouldReconnect) {
                setTimeout(() => connectToWhatsApp(), 3000);
            } else {
                console.log('🚪 Siz WhatsApp-dan çıxış etdiniz.');
                console.log('📁 auth_info qovluğunu silin və yenidən başladın.\n');
                writeToLog('🚪 Siz WhatsApp-dan çıxış etdiniz. auth_info qovluğunu silin.');
                process.exit(1);
            }
        }
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message || msg.key.fromMe) return;
        
        try {
            const isGroup = msg.key.remoteJid.includes('@g.us');
            if (!isGroup) return;

            const senderJid = msg.key.participant || msg.key.remoteJid;
            const groupJid = msg.key.remoteJid;
            
            let text = msg.message.conversation || 
                      msg.message.extendedTextMessage?.text || 
                      msg.message.imageMessage?.caption || '';
            
            // ===========================================================
            // 👑 ПРОВЕРКА АДМИНСКИХ КОМАНД
            // ===========================================================
            if (text.startsWith('!') && isAdmin(senderJid)) {
                await handleAdminCommand(sock, text, groupJid, senderJid);
                return;
            }
            
            // ===========================================================
            // ✨ ПРОВЕРКА БЕЛОГО СПИСКА - ПОЛНЫЙ ДОСТУП, НЕТ ПРОВЕРОК
            // ===========================================================
            const isWhitelistUser = isWhitelisted(senderJid);
            
            if (isWhitelistUser) {
                console.log(`✨ BEYAZ LISTE: ${senderJid.split('@')[0]} - HƏR ŞEYƏ İCAZƏ (HEÇ BİR MƏHDUDİYYƏT YOXDUR)`);
                
                // НЕ отправляем запрос на модерацию!
                // НЕ проверяем на маты, соцсети, короткие сообщения!
                // Разрешаем ВСЕ сообщения и медиа!
                
                // Проверяем, есть ли текст для AI ответа (если обращаются к боту)
                if (text && isTalkingToBot(text, isGroup)) {
                    try {
                        const response = await axios.post(`${SERVER_URL}/moderate`, {
                            message: text,
                            sender: senderJid,
                            chat_id: groupJid,
                            is_group: isGroup
                        });
                        
                        const result = response.data;
                        
                        if (result.action === 'reply' && result.ai_reply) {
                            try {
                                await sock.sendMessage(groupJid, { 
                                    text: result.ai_reply,
                                    mentions: [senderJid]
                                });
                                logAction('🤖 AI CAVAB (BEYAZ)', `İstifadəçi: ${senderJid.split('@')[0]} | Cavab: ${result.ai_reply.substring(0, 100)}...`);
                            } catch (e) {
                                logError(e, 'AI cavab göndərilərkən');
                            }
                        }
                    } catch (e) {
                        logError(e, 'beyaz liste AI yoxlaması');
                    }
                }
                
                // Логируем, но НЕ УДАЛЯЕМ
                logMessage('✨ BEYAZ LISTE (TAM İCAZƏ)', senderJid, text || 'MEDIA', 'HƏR ŞEY İCAZƏLİDİR');
                return; // Пропускаем все сообщения без удаления
            }
            
            // ===========================================================
            // 📸 ПРОВЕРКА МЕДИА ФАЙЛОВ (ДЛЯ ВСЕХ ОСТАЛЬНЫХ)
            // ===========================================================
            const messageType = Object.keys(msg.message)[0];
            let isMedia = false;
            let mediaType = '';
            let mediaWarning = '';
            
            if (text && isAllowedJobSite(text)) {
                console.log('✅ Разрешенный сайт (LinkedIn/Freelancer)');
                logMessage('✅ İŞ SAYTI', senderJid, text, 'İCAZƏ VERİLDİ');
                return;
            }
            
            if (messageType === 'imageMessage') {
                isMedia = true;
                mediaType = 'şəkil';
                mediaWarning = '{user} ⚠️ Qrupda şəkil paylaşmaq QADAĞANDIR! Bu xəbərdarlıqdır.';
                logMessage('📸 FOTO', senderJid, '', 'AŞKARLANDI');
            }
            else if (messageType === 'videoMessage') {
                isMedia = true;
                mediaType = 'video';
                mediaWarning = '{user} ⚠️ Qrupda video paylaşmaq QADAĞANDIR!';
                logMessage('🎥 VIDEO', senderJid, '', 'AŞKARLANDI');
            }
            else if (messageType === 'audioMessage') {
                isMedia = true;
                mediaType = 'səs';
                mediaWarning = '{user} ⚠️ Qrupda səs mesajı paylaşmaq QADAĞANDIR!';
                logMessage('🎵 AUDIO', senderJid, '', 'AŞKARLANDI');
            }
            else if (messageType === 'stickerMessage') {
                isMedia = true;
                mediaType = 'stiker';
                mediaWarning = '{user} ⚠️ Qrupda stiker paylaşmaq QADAĞANDIR!';
                logMessage('🖼️ STIKER', senderJid, '', 'AŞKARLANDI');
            }
            else if (messageType === 'documentMessage') {
                if (isResumeDocument(msg)) {
                    console.log(`📄 CV/Resume dokumenti icazə verildi`);
                    logMessage('📄 CV/REZUME', senderJid, msg.message.documentMessage?.fileName || '', 'İCAZƏ VERİLDİ');
                    return;
                } else {
                    isMedia = true;
                    mediaType = 'sənəd';
                    mediaWarning = '{user} ⚠️ Qrupda sənəd paylaşmaq QADAĞANDIR! Yalnız CV/rezume sənədlərinə icazə verilir.';
                    logMessage('📄 DOKUMENT', senderJid, msg.message.documentMessage?.fileName || '', 'SİLİNƏCƏK');
                }
            }
            
            if (isMedia) {
                console.log(`🗑️ ${mediaType} silinir...`);
                
                try {
                    await sock.sendMessage(groupJid, { delete: msg.key });
                    logAction('MEDIA SİLİNDİ', `${mediaType} | Göndərən: ${senderJid.split('@')[0]}`);
                } catch (e) {
                    logError(e, `media silinərkən (${mediaType})`);
                }
                
                await sendWarning(sock, senderJid, groupJid, mediaWarning, mediaType);
                return;
            }
            
            // ===========================================================
            // ✍️ ТЕКСТОВЫЕ СООБЩЕНИЯ (ДЛЯ ОСТАЛЬНЫХ)
            // ===========================================================
            if (!text) return;

            console.log(`📨 Mesaj alındı: ${text.substring(0, 50)}...`);
            logMessage('📨 MƏTN', senderJid, text, 'ALINDI');

            const response = await axios.post(`${SERVER_URL}/moderate`, {
                message: text,
                sender: senderJid,
                chat_id: groupJid,
                is_group: isGroup
            });

            const result = response.data;
            logMessage('📊 QƏRAR', senderJid, text, `QƏRAR: ${result.action} | SƏBƏB: ${result.reason}`);

            // ===========================================================
            // 🤖 ОБРАБОТКА AI ОТВЕТОВ
            // ===========================================================
            if (result.action === 'reply' && result.ai_reply) {
                try {
                    await sock.sendMessage(groupJid, { 
                        text: result.ai_reply,
                        mentions: [senderJid]
                    });
                    logAction('🤖 AI CAVAB', `İstifadəçi: ${senderJid.split('@')[0]} | Cavab: ${result.ai_reply.substring(0, 100)}...`);
                } catch (e) {
                    logError(e, 'AI cavab göndərilərkən');
                }
                return;
            }

            // ===========================================================
            // 🚫 ОБРАБОТКА УДАЛЕНИЯ И БАНА
            // ===========================================================
            if (result.action === 'delete' || result.action === 'ban') {
                try {
                    await sock.sendMessage(groupJid, { delete: msg.key });
                    logAction('MƏTN SİLİNDİ', `Səbəb: ${result.reason} | Göndərən: ${senderJid.split('@')[0]}`);
                } catch (e) {
                    logError(e, 'mətn silinərkən');
                }

                if (result.response_text) {
                    await sendWarning(sock, senderJid, groupJid, result.response_text, result.reason);
                }

                if (result.action === 'ban') {
                    try {
                        await sock.groupParticipantsUpdate(groupJid, [senderJid], 'remove');
                        logAction('İSTİFADƏÇİ BANLANDI', `Səbəb: ${result.reason} | İstifadəçi: ${senderJid.split('@')[0]}`);
                        await sock.sendMessage(senderJid, { text: `🚫 Siz qrupdan qadağan olundunuz!\nSəbəb: ${result.reason}` });
                    } catch (e) {
                        logError(e, 'istifadəçi banlanarkən');
                    }
                }
            }
        } catch (error) {
            if (error.code === 'ECONNREFUSED') {
                const errorMsg = '❌ Python serveri işləmir! Əvvəlcə python ai_server_deepseek_final.py işə salın.';
                console.log(errorMsg);
                writeToLog(errorMsg);
            } else {
                logError(error, 'mesaj işlənərkən');
            }
        }
    });
}

// Обработка завершения
process.on('SIGINT', () => {
    writeToLog('🛑 Bot dayandırıldı (Ctrl+C)');
    console.log('\n🛑 Bot dayandırıldı');
    process.exit(0);
});

process.on('uncaughtException', (error) => {
    logError(error, 'TUTULMAMIŞ XƏTA');
    console.error('❌ Kritik xəta:', error);
});

process.on('unhandledRejection', (reason, promise) => {
    logError(new Error(reason), 'İŞLƏNMƏYƏN REJECT');
    console.error('❌ İşlənməyən reject:', reason);
});

// Запуск
connectToWhatsApp().catch(err => {
    logError(err, 'BOT İŞƏ SALINARKƏN');
    console.error('❌ Kritik xəta:', err);
    process.exit(1);
});