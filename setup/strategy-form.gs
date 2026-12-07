/**
 * R3PLY reply-strategy requests
 *
 * Receives the strategy form on r3ply.xyz and writes one row per request
 * into the "Requests" tab of the Sheet this script is attached to.
 * Sends a Telegram message and an email for each new request.
 *
 * Setup (once, about 10 minutes):
 *   1. Open the "R3PLY strategy requests" Sheet > Extensions > Apps Script.
 *   2. Delete what's there, paste this whole file, click Save.
 *   Telegram:
 *   a. In Telegram, message @BotFather, send /newbot, follow the prompts,
 *      and copy the token it gives you.
 *   b. Open your new bot in Telegram and press Start (or send it "hi").
 *   c. Here: Project Settings (gear icon) > Script properties > Add property.
 *      Property: TELEGRAM_TOKEN   Value: the token from step a. Save.
 *   d. Back in the Editor, choose connectTelegram in the function menu at
 *      the top and click Run. Allow the permissions. You get a test message.
 *   3. Deploy > New deployment > type: Web app.
 *        Execute as: Me    Who has access: Anyone
 *      Click Deploy and allow the permissions it asks for.
 *   4. Copy the Web app URL (ends in /exec) and paste it into index.html,
 *      in the <meta name="r3ply:strategy-endpoint" content="..."> tag.
 *
 * If you change this script later: Deploy > Manage deployments > edit
 * (pencil) > Version: New version > Deploy. The URL stays the same.
 */

var SHEET_NAME = 'Requests';
var NOTIFY_BY_EMAIL = true;
var NOTIFY_BY_TELEGRAM = true;

// Column order in the Requests tab (1-based).
var COL = {
  received: 1, handle: 2, profile: 3, investing: 4, budget: 5,
  contact: 6, form: 7, cameFrom: 8, status: 9, id: 10
};

var INVESTING = ['Yes, already spending', 'Planning to', 'Not yet'];
var BUDGET = ['Under $1K', '$1K-3K', '$3K-10K', '$10K+', 'Not sure yet'];

function doPost(e) {
  var p = (e && e.parameter) || {};

  // Bots fill the hidden "website" field; people never see it.
  if (p.website) return done_();

  var handle = cleanHandle_(p.handle);
  if (!handle) return done_();

  var id = clean_(p.id, 40).replace(/[^A-Za-z0-9_-]/g, '');
  var fields = {
    investing: oneOf_(p.investing, INVESTING),
    budget: oneOf_(p.budget, BUDGET),
    contact: clean_(p.contact, 120),
    form: clean_(p.form, 40),
    cameFrom: clean_(p.came_from, 300)
  };

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  var isNew = false;
  try {
    var sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
    var row = id ? findRow_(sheet, id) : 0;

    if (row) {
      // Second step of the hero form: fill in the optional answers.
      if (fields.investing) sheet.getRange(row, COL.investing).setValue(fields.investing);
      if (fields.budget) sheet.getRange(row, COL.budget).setValue(fields.budget);
      if (fields.contact) sheet.getRange(row, COL.contact).setValue(safe_(fields.contact));
    } else {
      isNew = true;
      sheet.appendRow([
        new Date(),
        '@' + handle,
        'https://x.com/' + handle,
        fields.investing,
        fields.budget,
        safe_(fields.contact),
        safe_(fields.form),
        safe_(fields.cameFrom),
        'new',
        id
      ]);
    }
  } finally {
    lock.releaseLock();
  }

  if (isNew && NOTIFY_BY_TELEGRAM) telegram_(handle, fields);
  if (isNew && NOTIFY_BY_EMAIL) notify_(handle, fields);
  return done_();
}

// Open the /exec URL in a browser to check the deployment is live.
function doGet() {
  return ContentService.createTextOutput('R3PLY strategy form endpoint is live.');
}

/**
 * Run this once from the Apps Script editor after adding TELEGRAM_TOKEN.
 * It finds the chat you opened with your bot, saves it, and sends a test message.
 */
function connectTelegram() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('TELEGRAM_TOKEN');
  if (!token) throw new Error('Add TELEGRAM_TOKEN in Project Settings > Script properties first.');
  var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/getUpdates', { muteHttpExceptions: true });
  var data = JSON.parse(res.getContentText());
  if (!data.ok) throw new Error('Telegram said: ' + (data.description || res.getResponseCode()) + '. Check the token.');
  var chatId = '';
  for (var i = data.result.length - 1; i >= 0 && !chatId; i--) {
    var msg = data.result[i].message || data.result[i].my_chat_member;
    if (msg && msg.chat) chatId = String(msg.chat.id);
  }
  if (!chatId) throw new Error('No chat found. Open your bot in Telegram, press Start or send it "hi", then run this again.');
  props.setProperty('TELEGRAM_CHAT_ID', chatId);
  sendTelegram_('R3PLY form connected. New strategy requests will show up here.');
  console.log('Connected to chat ' + chatId);
}

function telegram_(handle, f) {
  try {
    var lines = [
      'New strategy request',
      '',
      'X: https://x.com/' + handle,
      'Investing in growth: ' + (f.investing || '-'),
      'Monthly budget: ' + (f.budget || '-'),
      'Telegram or email: ' + (f.contact || '-'),
      'Form: ' + (f.form || '-'),
      '',
      'Promised: strategy by X DM within 24 hours.'
    ];
    sendTelegram_(lines.join('\n'));
  } catch (err) {
    console.error(err);
  }
}

function sendTelegram_(text) {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('TELEGRAM_TOKEN');
  var chatId = props.getProperty('TELEGRAM_CHAT_ID');
  if (!token || !chatId) return;
  UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
    method: 'post',
    payload: { chat_id: chatId, text: text, disable_web_page_preview: 'true' },
    muteHttpExceptions: true
  });
}

function notify_(handle, f) {
  try {
    var to = Session.getEffectiveUser().getEmail();
    if (!to) return;
    var lines = [
      'New reply strategy request on r3ply.xyz',
      '',
      'X: @' + handle + '  https://x.com/' + handle,
      'Investing in growth: ' + (f.investing || '-'),
      'Monthly budget: ' + (f.budget || '-'),
      'Telegram or email: ' + (f.contact || '-'),
      'Form: ' + (f.form || '-'),
      '',
      'Promised on the site: strategy by X DM within 24 hours.',
      'All requests: ' + SpreadsheetApp.getActive().getUrl()
    ];
    MailApp.sendEmail(to, 'Strategy request: @' + handle, lines.join('\n'));
  } catch (err) {
    // Never lose a request because the email failed.
    console.error(err);
  }
}

function findRow_(sheet, id) {
  var last = sheet.getLastRow();
  if (last < 2) return 0;
  var ids = sheet.getRange(2, COL.id, last - 1, 1).getValues();
  for (var i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0]) === id) return i + 2;
  }
  return 0;
}

// Accepts "name", "@name", "x.com/name" or "https://twitter.com/name/status/..."
function cleanHandle_(value) {
  var v = clean_(value, 200).replace(/^https?:\/\//i, '').replace(/^(www\.|mobile\.)/i, '');
  v = v.replace(/^(x|twitter)\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
  return /^[A-Za-z0-9_]{1,15}$/.test(v) ? v : '';
}

function clean_(value, max) {
  return String(value == null ? '' : value).replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, max || 200);
}

function oneOf_(value, allowed) {
  var v = clean_(value, 40);
  return allowed.indexOf(v) === -1 ? '' : v;
}

// Stop anything typed into the form from being read as a spreadsheet formula.
function safe_(value) {
  return /^[=+\-@]/.test(value) ? "'" + value : value;
}

function done_() {
  return HtmlService.createHtmlOutput(
    '<p style="font-family:sans-serif">Thanks, your request is in. ' +
    '<a href="https://r3ply.xyz/" target="_top">Back to R3PLY</a></p>'
  );
}
