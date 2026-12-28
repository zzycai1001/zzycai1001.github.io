// Private project. Do not deploy as a web app. Run setup once.
const SERVER = 'https://cncshaft-inquiries.https-github-com-zzycai1001-zzycai1001-github.workers.dev';
const OWNER = 'yczhanb@gmail.com';

function setup() {
  const props = PropertiesService.getUserProperties();
  if (!props.getProperty('relay')) {
    props.setProperty('relay', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  }
  const fingerprint = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, props.getProperty('relay'))
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
  const triggers = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'notifyInbox');
  if (!triggers.length) ScriptApp.newTrigger('notifyInbox').timeBased().everyMinutes(1).create();
  console.log('配对指纹（复制到询盘后台的邮件设置） ' + fingerprint);
  notifyInbox();
}

function callInbox_(key, payload) {
  const response = UrlFetchApp.fetch(SERVER + '/notify', {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload),
    headers: {Authorization: 'Bearer ' + key}, followRedirects: false, muteHttpExceptions: true
  });
  if (response.getResponseCode() === 401) return null;
  if (response.getResponseCode() !== 200) throw new Error('收件箱暂不可用 ' + response.getResponseCode());
  return JSON.parse(response.getContentText());
}

function notifyInbox() {
  const lock = LockService.getUserLock();
  if (!lock.tryLock(1000)) return;
  try {
    const props = PropertiesService.getUserProperties();
    const key = props.getProperty('relay');
    if (!key) return;
    const previous = props.getProperty('ack');
    if (previous) {
      if (!callInbox_(key, JSON.parse(previous))) return;
      props.deleteProperty('ack');
    }
    const result = callInbox_(key, {action:'poll', quota: MailApp.getRemainingDailyQuota() > 0});
    if (!result) { console.log('等待后台配对'); return; }
    if (!result.refs.length) return;
    const refs = result.refs;
    if (refs.some(r => !/^TY-[A-Z0-9]{6,14}-[A-Z0-9]{4,36}$/.test(r))) throw new Error('编号格式错误');
    let sent = false;
    try {
      MailApp.sendEmail({
        to: OWNER, name: 'CNCshaft 询盘提醒',
        subject: 'CNCshaft 收到 ' + refs.length + ' 条询盘 · ' + refs[0],
        body: '以下询盘已存入数据库。请登录后台查看客户资料并跟进。\n\n' +
          refs.join('\n') + '\n\n' + SERVER + '/admin'
      });
      sent = true;
    } finally {
      const ack = { action:'ack', batch:result.batch, sent:sent };
      props.setProperty('ack', JSON.stringify(ack));
      if (callInbox_(key, ack)) props.deleteProperty('ack');
    }
  } finally { lock.releaseLock(); }
}
