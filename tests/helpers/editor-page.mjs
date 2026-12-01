// Opening the built editor in a test browser, with the hooks the editor tests share.
import { SEEDED_RANDOM, VIEWPORT } from './editor-sessions.mjs';

/**
 * Open the editor in a fresh browser profile. Resolves to { context, page, problems, app }:
 * `problems` collects console errors, page errors and failed requests; `app` reads the editor's state.
 * options: { seeded, welcomed, setup (extra script run before the page loads), viewport }
 */
export async function openEditor(browser, baseUrl, { seeded = false, welcomed = true, setup = '', viewport = VIEWPORT } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript((seeded ? SEEDED_RANDOM : '') + (welcomed ? "try{localStorage.setItem('tm1:welcomed','1')}catch(e){}" : '') + setup);
  const page = await context.newPage();
  const problems = [];
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('requestfailed', (request) => problems.push('request failed: ' + request.url()));
  await page.goto(baseUrl + 'editor.html');
  await page.waitForSelector('body[data-editor="ready"]');
  return { context, page, problems, app: editorApp(page) };
}

export function editorApp(page) {
  return {
    /** The map as file text. */
    mapText: () => page.evaluate(async () => (await window.tmEditor).session.mapJson()),
    camera: () => page.evaluate(async () => {
      const { editor } = await window.tmEditor;
      const box = document.getElementById('view').getBoundingClientRect();
      return { left: box.left, top: box.top, zoom: editor.ed.zoom, panX: editor.ed.panX, panY: editor.ed.panY };
    }),
    /** Wait until the page has finished reacting and the picture on screen is final. */
    settled: async () => {
      await page.waitForTimeout(100);
      // two fresh frames in a row that had nothing left to do (ground tiles, blend masks and sprites all ready)
      for (let final = 0; final < 2;) {
        const isFinal = await page.evaluate(async () => {
          const { frame, editor } = await window.tmEditor;
          const before = frame.frameStats().frames;
          editor.render();
          const started = performance.now();
          while (frame.frameStats().frames === before && performance.now() - started < 2000) await new Promise((resolve) => setTimeout(resolve, 10));
          const stats = frame.frameStats();
          return !stats.working && !stats.showsOldGround && document.getElementById('edBusy').hidden;
        });
        final = isFinal ? final + 1 : 0;
        await page.waitForTimeout(isFinal ? 40 : 150);
      }
    },
    /** Map position (in grid squares) to a position on the page. */
    async at(x, y) {
      const camera = await this.camera();
      return [camera.left + camera.panX + x * 60 * camera.zoom, camera.top + camera.panY + y * 60 * camera.zoom];
    },
  };
}
