/**
 * 通过 Chrome DevTools Protocol 在真实设备视口下截图。
 * 用法：node tools/screenshot.mjs <url> <out.png> [width] [height] [scale] [waitMs] [tab]
 * 需要先启动带 --remote-debugging-port=9222 的 Edge/Chrome。
 */
import fs from "node:fs";

const [, , url, out, w = "390", h = "844", scale = "2", waitMs = "4500"] =
  process.argv;
const width = Number(w);
const height = Number(h);

const list = await fetch("http://127.0.0.1:9222/json/list").then((r) => r.json());
const target = list.find((t) => t.type === "page");
if (!target) throw new Error("没有找到可用的浏览器页面");

const ws = new WebSocket(target.webSocketDebuggerUrl);
const pending = new Map();
let seq = 0;

ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
};

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

await new Promise((resolve) => {
  ws.onopen = resolve;
});

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width,
  height,
  deviceScaleFactor: Number(scale),
  mobile: width < 600,
  screenWidth: width,
  screenHeight: height,
});
await send("Page.navigate", { url });
await new Promise((r) => setTimeout(r, Number(waitMs)));

const metrics = await send("Runtime.evaluate", {
  expression:
    "JSON.stringify({w:innerWidth,h:innerHeight,dpr:devicePixelRatio,sw:document.documentElement.scrollWidth})",
  returnByValue: true,
});
console.log("viewport", metrics.result.value);

const shot = await send("Page.captureScreenshot", {
  format: "png",
  fromSurface: true,
  captureBeyondViewport: false,
});
fs.writeFileSync(out, Buffer.from(shot.data, "base64"));
console.log("saved", out);
ws.close();
