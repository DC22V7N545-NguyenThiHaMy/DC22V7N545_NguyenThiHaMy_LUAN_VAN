// HỲ.MA Android app (plan .claude/plans/2026-12-06-android-app.md).
// The app is a shell: it opens the shop served by the FastAPI server on the laptop, over the same Wi-Fi, so the pages,
// the session cookie and the same-origin CSRF check all stay as they are. The address is fixed when syncing:
//   npm run sync                                                     (this laptop's Wi-Fi address, port 8010)
//   $env:HYMA_SERVER_URL = 'http://192.168.1.23:8010'; npm run sync   (any other address)
// www/ only holds the page shown when that server cannot be reached (server.errorPath), written by scripts/prepare.js.
const os = require('os');

// The laptop's own Wi-Fi / LAN address: private IPv4 only, skipping virtual adapters (WSL, VirtualBox, VMware,
// Hyper-V, Docker) and Bluetooth, whose addresses a phone cannot reach.
function lanAddress() {
  const skip = /vethernet|wsl|virtualbox|vmware|hyper-v|bluetooth|loopback|docker/i;
  const privateV4 = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    if (skip.test(name)) continue;
    for (const a of addrs || []) {
      if (a.family === 'IPv4' && !a.internal && privateV4.test(a.address) && !a.address.startsWith('192.168.56.')) return a.address;
    }
  }
  return '';
}

const lan = lanAddress();
const url = (process.env.HYMA_SERVER_URL || (lan ? `http://${lan}:${process.env.HYMA_PORT || 8010}` : '')).replace(/\/+$/, '');
if (!url) throw new Error('Không tìm thấy địa chỉ Wi-Fi của laptop. Đặt HYMA_SERVER_URL, ví dụ http://192.168.1.23:8010');
if (!/^https?:\/\/[^/]+$/.test(url)) throw new Error(`HYMA_SERVER_URL phải có dạng http://IP:cổng, nhận được: ${url}`);
console.log(`[HỲ.MA] App sẽ mở: ${url}`);

/** @type {import('@capacitor/cli').CapacitorConfig} */
module.exports = {
  appId: 'vn.hyma.app',
  appName: 'HỲ.MA',
  webDir: 'www',
  server: {
    url,
    cleartext: url.startsWith('http://'),  // plain HTTP on the home network; a real deployment would use HTTPS
    errorPath: 'offline.html',
  },
  android: {
    // Lets the server logs tell the app from a phone browser.
    appendUserAgent: 'HYMA-Android',
  },
};
