// Writes www/ for the Capacitor shell before `cap sync`: the page shown when the HỲ.MA server cannot be reached
// (server.errorPath), with the address it tried and a button to try again, plus the index.html Capacitor requires.
const fs = require('fs');
const path = require('path');
const config = require('../capacitor.config.js');

const url = config.server.url;
const www = path.join(__dirname, '..', 'www');
fs.mkdirSync(www, { recursive: true });
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const renderHosted = new URL(url).hostname.endsWith('.onrender.com');
const offline = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>HỲ.MA</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 32px 24px; background: #141414; color: #ffffff;
      font: 400 16px/1.55 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    main { width: 100%; max-width: 380px; }
    .mark { margin: 0 0 40px; font-size: 40px; font-weight: 800; letter-spacing: -.02em; }
    .mark i { font-family: Georgia, serif; font-weight: 400; }
    h1 { margin: 0 0 12px; font-size: 24px; line-height: 1.25; }
    p { margin: 0 0 12px; color: #c8c8c8; }
    ol { margin: 0 0 28px; padding-left: 20px; color: #c8c8c8; }
    li + li { margin-top: 6px; }
    code { padding: 1px 6px; border-radius: 4px; background: #262626; color: #ffffff; font-size: 14px; word-break: break-all; }
    button { width: 100%; height: 52px; border: 0; border-radius: 999px; background: #ffffff; color: #141414; font: inherit; font-weight: 700; cursor: pointer; }
    button:active { transform: translateY(1px); }
  </style>
</head>
<body>
  <main>
    <p class="mark">HỲ.<i>MA</i></p>
    <h1>Chưa kết nối được cửa hàng</h1>
    ${renderHosted ? `<p>App kết nối đến <code>${esc(url)}</code>. Sau khi nghỉ, máy chủ có thể mất khoảng một phút để mở lại.</p>
    <p>Kiểm tra kết nối Internet rồi bấm Thử lại.</p>` : `<p>App mở HỲ.MA từ máy chủ trên laptop tại <code>${esc(url)}</code>.</p>
    <ol>
      <li>Điện thoại và laptop dùng chung một mạng Wi-Fi.</li>
      <li>Trên laptop đã chạy <code>.\start.ps1 -Lan</code>.</li>
      <li>Địa chỉ trên đúng với địa chỉ LAN mà lệnh đó in ra.</li>
    </ol>`}
    <button type="button" onclick="location.replace(${esc(JSON.stringify(url + '/'))})">Thử lại</button>
  </main>
</body>
</html>
`;
fs.writeFileSync(path.join(www, 'offline.html'), offline);
fs.writeFileSync(path.join(www, 'index.html'),
  `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>HỲ.MA</title><meta http-equiv="refresh" content="0; url=${esc(url)}/"></head><body></body></html>\n`);
console.log('[HỲ.MA] Đã ghi www/offline.html và www/index.html');
