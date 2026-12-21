import * as PhoneNumberModule from 'awesome-phonenumber';
import chalk from 'chalk';
import { watchFile, unwatchFile } from 'fs';

const urlRegex = (await import('url-regex-safe')).default({ strict: false });

function esJid(value) {
    return typeof value === 'string' && /^[^\s@]+@(?:s\.whatsapp\.net|lid|g\.us|broadcast|newsletter|c\.us)$/i.test(value);
}

function mostrarJid(jid) {
    if (!jid) return '?';
    const value = String(jid);
    if (!/@(?:s\.whatsapp\.net|c\.us)$/i.test(value)) return value;
    const number = '+' + value.split('@')[0].split(':')[0];
    try {
        if (typeof PhoneNumberModule.parsePhoneNumber === 'function') {
            const parsed = PhoneNumberModule.parsePhoneNumber(number);
            return parsed?.number?.international || number;
        }
        if (typeof PhoneNumberModule.default === 'function') {
            return PhoneNumberModule.default(number)?.getNumber?.('international') || number;
        }
    } catch {}
    return number;
}

async function nombreSeguro(conn, jid) {
    if (!jid || typeof conn?.getName !== 'function') return '';
    try {
        const name = await conn.getName(jid);
        return typeof name === 'string' ? name : '';
    } catch {
        return '';
    }
}

function numeroSeguro(value) {
    try {
        const n = typeof value?.toNumber === 'function' ? value.toNumber() : Number(value);
        return Number.isFinite(n) && n >= 0 ? n : 0;
    } catch {
        return 0;
    }
}

function tamanioMensaje(m) {
    const msg = m?.msg || {};
    if (msg.fileLength != null) return numeroSeguro(msg.fileLength);
    if (typeof msg.vcard === 'string') return Buffer.byteLength(msg.vcard);
    if (msg.axolotlSenderKeyDistributionMessage?.length) return msg.axolotlSenderKeyDistributionMessage.length;
    return typeof m?.text === 'string' ? Buffer.byteLength(m.text) : 0;
}

function formatoTamanio(bytes) {
    if (!bytes) return '0 B';
    const unidad = Math.min(5, Math.max(0, Math.floor(Math.log(bytes) / Math.log(1000))));
    return (bytes / 1000 ** unidad).toFixed(1) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB', 'PB'][unidad];
}

function etiquetaMensaje(m, recepcion) {
    if (recepcion?.viewOnce) {
        const tipo = recepcion.tipo || 'Mensaje';
        return `${tipo} de visualización única`;
    }
    if (recepcion?.mensajeAusente) return 'Mensaje sin contenido identificable';
    const mtype = typeof m?.mtype === 'string' ? m.mtype : '';
    if (!mtype) return 'Desconocido';
    return mtype.replace(/message$/i, '')
        .replace(/audio/i, m?.msg?.ptt ? 'PTT' : 'Audio')
        .replace(/^./, v => v.toUpperCase());
}

export default async function (m, conn = { user: {} }, recepcion = m?.recepcionOriginal || null) {
    if (!m || typeof m !== 'object') return;

    // Respaldo para llamadas directas a print.js, fuera del handler principal.
    if (!recepcion) {
        const raw = m.message || {};
        const unica = m.key?.isViewOnce === true || m.isViewOnce === true || m.viewOnce === true ||
            m.msg?.viewOnce === true || /viewOnceMessage/i.test(m.mtype || '') ||
            Boolean(raw.viewOnceMessage || raw.viewOnceMessageV2 || raw.viewOnceMessageV2Extension);
        const params = Array.isArray(m.messageStubParameters) ? m.messageStubParameters : [];
        const unicaAusente = params.some(p => typeof p === 'string' && /^(view_once_unavailable(?:_fanout)?)$/i.test(p.trim()));
        const ausente = params.some(p => typeof p === 'string' && /message absent from node/i.test(p));
        if (unica || unicaAusente || ausente) {
            recepcion = { viewOnce: unica || unicaAusente, tipo: null, noDisponible: unicaAusente || ausente, mensajeAusente: ausente || unicaAusente };
        }
    }

    // Nunca mostrar miniaturas, texto ni descargar multimedia de un evento especial.
    const especial = Boolean(recepcion?.viewOnce || recepcion?.mensajeAusente);
    const chatJid = m.chat || m.key?.remoteJid || '';
    const senderJid = m.sender || m.key?.participant || (m.key?.fromMe ? conn.user?.jid || conn.user?.id : chatJid) || '';
    const isGroup = Boolean(m.isGroup || chatJid.endsWith('@g.us'));
    const botJid = conn.user?.jid || conn.user?.id || '';
    const [_name, chat] = await Promise.all([
        nombreSeguro(conn, senderJid),
        nombreSeguro(conn, chatJid)
    ]);
    const sender = mostrarJid(senderJid) + (_name ? ' ~' + _name : '');
    const me = mostrarJid(botJid) + (conn.user?.name ? ' ~' + conn.user.name : '');
    const chatName = chatJid ? (isGroup ? 'Grupo: ' : 'Chat privado: ') + (chat || chatJid) : '';
    const user = global.db?.data?.users?.[senderJid];
    const filesize = especial ? null : tamanioMensaje(m);
    const hora = new Date().toLocaleString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    console.log(`╭────────────────────────────────···
│❍  ${chalk.black(chalk.bgCyanBright(me))}
│⧖ㅤ${chalk.cyanBright(hora)}
│⎙ㅤ${chalk.cyanBright(String(m.messageStubType ?? 'WAMessageStubType'))}
│⌨ㅤ${chalk.cyanBright(filesize == null ? 'No consultado' : filesize + ' [' + formatoTamanio(filesize) + ']')}
│✦ㅤ${chalk.white(sender)}
│⚑ㅤ${chalk.cyanBright(String(m.exp ?? '?') + '|' + (user?.exp ?? '?') + '|' + (user?.limit ?? user?.level ?? '?'))}
│❑ㅤ${chalk.cyanBright(chatName)}
│⎙ ⎗ㅤ${chalk.cyanBright(etiquetaMensaje(m, recepcion))}
╰───────────────────···`);

    if (especial) {
        if (recepcion.viewOnce) {
            console.log(chalk.yellow(recepcion.noDisponible
                ? '[RECEPCIÓN] Visualización única: contenido no disponible en el evento.'
                : '[RECEPCIÓN] Visualización única: evento identificado (sin abrir el archivo).'));
        } else {
            console.log(chalk.gray('[RECEPCIÓN] Message absent from node — no se puede determinar el tipo.'));
        }
        console.log();
        return;
    }

    let img;
    try {
        if (global.opts?.img && /sticker|image/gi.test(m.mtype || '') && typeof m.download === 'function') {
            const terminalImage = (await import('terminal-image')).default;
            img = await terminalImage.buffer(await m.download());
        }
    } catch (e) {
        console.error('[PRINT] Miniatura no disponible:', e?.message || String(e));
    }
    if (img) console.log(img.trimEnd());

    if (typeof m.text === 'string' && m.text) {
        let log = m.text.replace(/\u200e+/g, '');
        const mdRegex = /(?<=(?:^|[\s\n])\S?)(?:([*_~])(.+?)\1|```((?:.||[\n\r])+?)```)(?=\S?(?:[\s\n]|$))/g;
        const mdFormat = (depth = 4) => (_, type, text, monospace) => {
            const types = { _: 'italic', '*': 'bold', '~': 'strikethrough' };
            text = text || monospace;
            return !types[type] || depth < 1 ? text : chalk[types[type]](text.replace(mdRegex, mdFormat(depth - 1)));
        };
        if (log.length < 4096) {
            log = log.replace(urlRegex, (url, i, text) => {
                const end = url.length + i;
                const valido = (i === 0 || /\s/.test(text[i - 1] || '')) && (end === text.length || /\s/.test(text[end] || ''));
                return valido ? chalk.blueBright(url) : url;
            });
        }
        log = log.replace(mdRegex, mdFormat(4));
        if (Array.isArray(m.mentionedJid)) {
            for (const jid of m.mentionedJid) {
                if (!esJid(jid)) continue;
                const mention = '@' + jid.split('@')[0];
                log = log.replace(mention, chalk.blueBright('@' + (await nombreSeguro(conn, jid) || jid.split('@')[0])));
            }
        }
        console.log(m.error != null ? chalk.red(log) : m.isCommand ? chalk.yellow(log) : log);
    }

    // Los parámetros de stub pueden ser avisos de texto, no solo identificadores.
    if (Array.isArray(m.messageStubParameters)) {
        const parametros = [];
        for (const value of m.messageStubParameters) {
            if (typeof value !== 'string' || !value.trim()) continue;
            if (!esJid(value)) {
                parametros.push(chalk.gray(value));
                continue;
            }
            let jid = value;
            try {
                if (typeof conn.decodeJid === 'function') jid = conn.decodeJid(value) || value;
            } catch {}
            const name = await nombreSeguro(conn, jid);
            parametros.push(chalk.gray(mostrarJid(jid) + (name ? ' (' + name + ')' : '')));
        }
        if (parametros.length) console.log(parametros.join(', '));
    }

    const tipo = m.mtype || '';
    const msg = m.msg || {};
    if (/document/i.test(tipo)) {
        console.log(`🗂️ ${msg.fileName || msg.displayName || 'Documento'}`);
    } else if (/contactsArray/i.test(tipo)) {
        console.log('👨‍👩‍👧‍👦 Contactos');
    } else if (/contact/i.test(tipo)) {
        console.log(`👨 ${msg.displayName || ''}`);
    } else if (/audio/i.test(tipo)) {
        const duration = Math.floor(numeroSeguro(msg.seconds));
        const minutes = String(Math.floor(duration / 60)).padStart(2, '0');
        const seconds = String(duration % 60).padStart(2, '0');
        console.log(`${msg.ptt ? '🎤ㅤ(PTT)' : '🎵ㅤ(AUDIO)'} ${minutes}:${seconds}`);
    }
    console.log();
}

const file = global.__filename(import.meta.url);
watchFile(file, () => {
    unwatchFile(file);
    console.log(chalk.redBright("Update 'lib/print.js'"));
});
