const { chromium } = require("playwright");
(async () => {
  const [from, to, fps] = [+process.argv[2], +process.argv[3], 30];
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto("file://" + process.cwd() + "/video.html", { waitUntil: "networkidle" }); await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction("window.done");
  for (let i = Math.round(from * fps); i < Math.round(to * fps); i++) {
    await p.evaluate((t) => seek(t), i / fps); await p.screenshot({ path: `fr/${String(i).padStart(4, "0")}.jpg`, type: "jpeg", quality: 88 });
  }
  await b.close();
})();
