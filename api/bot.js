const https = require('https');

function makeRequest(url, method, headers, data) {
    return new Promise((resolve, reject) => {
        const parsedUrl = new URL(url);
        const options = {
            hostname: parsedUrl.hostname,
            path: parsedUrl.pathname + parsedUrl.search,
            method: method,
            headers: headers
        };
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => resolve({ statusCode: res.statusCode, body }));
        });
        req.on('error', (e) => reject(e));
        if (data) {
            req.write(typeof data === 'string' ? data : JSON.stringify(data));
        }
        req.end();
    });
}

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(200).send('BlueShare Bot Serverless is running. Set this URL as your Telegram webhook.');
    }

    const botToken = "8749357364:AAH2zq3lx--szmRPNvSiNorI3lNzA_rq0ow";
    const allowedChatId = "7086574224";
    const databaseUrl = "https://bluesharekotli-default-rtdb.firebaseio.com/";

    const update = req.body;
    if (!update) return res.status(200).send('No update info');

    const tgUrl = "https://api.telegram.org/bot" + botToken + "/sendMessage";

    const sendTelegramMessage = async (targetChatId, text, replyMarkup) => {
        const payload = { chat_id: targetChatId, text: text };
        if (replyMarkup) {
            payload.reply_markup = replyMarkup;
        }
        await makeRequest(tgUrl, 'POST', { 'Content-Type': 'application/json' }, payload);
    };

    try {
        if (update.message) {
            const currentChatId = update.message.chat.id.toString();
            const text = update.message.text || '';

            if (currentChatId !== allowedChatId) {
                await sendTelegramMessage(currentChatId, "⚠️ عذراً، أنت لست مسؤولاً في هذا النظام.");
                return res.status(200).json({ ok: true });
            }

            if (text === '/start' || text === 'menu' || text === '/menu' || text === 'الرئيسية') {
                const keyboard = {
                    inline_keyboard: [
                        [{ text: "📱 عرض الأجهزة المتصلة", callback_data: "list_devices" }],
                        [{ text: "📢 إرسال إشعار للكل", callback_data: "send_all_prompt" }]
                    ]
                };
                await sendTelegramMessage(currentChatId, "🛠 أهلاً بك في لوحة تحكم بوت BlueShare عن بعد:\nاختر أحد الخيارات للتحكم في التطبيق بالكامل من هنا.", keyboard);
            } else if (text.startsWith('/broadcast ')) {
                const broadcastMsg = text.substring(11);
                const notifId = "bot_" + Date.now();
                const data = {
                    id: notifId,
                    title: "إشعار من المسؤول عن بعد",
                    body: broadcastMsg,
                    target: "all",
                    timestamp: Date.now()
                };
                await makeRequest(databaseUrl + "admin_notifications/" + notifId + ".json", 'PUT', { 'Content-Type': 'application/json' }, data);
                await sendTelegramMessage(currentChatId, "✅ تم إرسال الإشعار لجميع الأجهزة المستهدفة بنجاح عبر البوت!");
            } else {
                await sendTelegramMessage(currentChatId, "ℹ️ تعليمات الاستخدام السريع للتحكم في الأجهزة:\n- اكتب `/broadcast [نص الرسالة]` لإرسال إشعار سريع للكل.\n- أرسل `/start` لعرض الأزرار التفاعلية.");
            }
        } else if (update.callback_query) {
            const callbackQuery = update.callback_query;
            const currentChatId = callbackQuery.message.chat.id.toString();
            const data = callbackQuery.data;

            if (currentChatId !== allowedChatId) {
                return res.status(200).json({ ok: true });
            }

            if (data === "list_devices") {
                const response = await makeRequest(databaseUrl + "devices.json", 'GET', {}, null);
                if (response.statusCode === 200) {
                    const devices = JSON.parse(response.body);
                    if (!devices || Object.keys(devices).length === 0) {
                        await sendTelegramMessage(currentChatId, "📭 لا توجد أجهزة متصلة مسجلة حالياً.");
                    } else {
                        let msg = "📱 الأجهزة المتصلة حالياً:\n\n";
                        Object.keys(devices).reverse().forEach((key) => {
                            const dev = devices[key];
                            msg += "🔹 IP: " + (dev.ip || 'Unknown') + "\n";
                            msg += "   الجهاز: " + (dev.model || 'Unknown') + "\n";
                            msg += "   أندرويد: " + (dev.os || 'Unknown') + "\n";
                            msg += "   التوقيت: " + (dev.timestamp ? new Date(dev.timestamp).toLocaleString('ar-EG') : 'غير معروف') + "\n\n";
                        });
                        await sendTelegramMessage(currentChatId, msg);
                    }
                } else {
                    await sendTelegramMessage(currentChatId, "❌ فشل جلب البيانات من قاعدة بيانات Firebase.");
                }
            } else if (data === "send_all_prompt") {
                await sendTelegramMessage(currentChatId, "📢 لإرسال إشعار لجميع الأجهزة، يرجى كتابة الأمر كالتالي:\n`/broadcast نص إشعارك هنا` (اضغط عليه للنسخ والتعديل)");
            }

            const answerUrl = "https://api.telegram.org/bot" + botToken + "/answerCallbackQuery";
            await makeRequest(answerUrl, 'POST', { 'Content-Type': 'application/json' }, { callback_query_id: callbackQuery.id });
        }
    } catch (err) {
        console.error(err);
    }

    return res.status(200).json({ ok: true });
};
