// Draws `assets/widget-previews`: what the list of widgets of Android shows before one is added.
// Run again after a change in `src/widgets/layouts.android.tsx` or in the words it shows. Needs `playwright`.
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// `require` also looks in NODE_PATH: the application does not depend on a browser.
const { chromium } = createRequire(import.meta.url)('playwright');
const mobile = join(dirname(fileURLToPath(import.meta.url)), '..');
const locales = join(mobile, '../../packages/i18n/src/locales');
const picture = (file) => `data:image/png;base64,${readFileSync(join(mobile, 'assets', file)).toString('base64')}`;
const icon = (name, color) => `<i style="background:${color};-webkit-mask:url(${picture(`widget-icons/${name}.png`)}) center/contain"></i>`;
const head = (name, color, title) => `<header>${icon(name, color)}<div><b>${title}</b><small>MediTime</small></div></header>`;
const upperFirst = (text) => text[0].toUpperCase() + text.slice(1);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 180, height: 180 }, deviceScaleFactor: 3 });
for (const language of readdirSync(locales)) {
  const words = JSON.parse(readFileSync(join(locales, language, 'translation.json'), 'utf8'));
  const day = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const week = `${day.format(Date.UTC(2027, 0, 4))} – ${day.format(Date.UTC(2027, 0, 10))}`;
  const left = (words.widgets.days_left_few ?? words.widgets.days_left_other).replace('{{count}}', '3');
  const drawn = {
    intakes: `${head('morning', '#D70015', upperFirst(words.calendar_list.when_morning))}<ul>${[['Bisoprolol', '1'], ['Metformin', '1'], ['Atorvastatin', '½']].map(([name, count]) => `<li>${name}<b>${count}</b></li>`).join('')}</ul>`,
    stock: `${head('bag', '#B25000', words.shopping.title)}<footer><b>Metformin</b><small>${left}</small><hr></footer>`,
    pillbox: `<img src="${picture('widget-logo.png')}"><button>${words.widgets.fill}</button><footer><b>${words.widgets.to_fill}</b><small>MediTime</small><small>${week}</small></footer>`,
  };
  mkdirSync(join(mobile, 'assets/widget-previews', language), { recursive: true });
  for (const [name, content] of Object.entries(drawn)) {
    await page.setContent(`<html lang="${language}"><style>
      body { margin: 0; font: 14px Roboto, "Noto Sans", "Noto Sans CJK JP", sans-serif; color: #111 }
      main { position: relative; box-sizing: border-box; width: 180px; height: 180px; padding: 14px; border-radius: 24px; background: #F0F3F8 }
      header { display: flex; align-items: center; gap: 8px } header b { font-size: 15px } i { width: 22px; height: 22px; flex: none } b, small { display: block } small { font-size: 12px; color: #5F6368 }
      ul { list-style: none; margin: 8px 0 0; padding: 0 } li { display: flex; justify-content: space-between; padding: 2px 0 } li b { color: #D70015 }
      footer { position: absolute; inset: auto 14px 14px } footer b { font-size: 16px } img { width: 28px }
      hr { height: 6px; margin: 6px 0 0; border: 0; border-radius: 3px; background: linear-gradient(90deg, #FF9F0A 25%, #DADCE0 25%) }
      button { position: absolute; top: 14px; right: 14px; height: 30px; padding: 0 13px; border: 0; border-radius: 15px; background: #0B57D0; color: #fff; font: bold 13px Roboto, "Noto Sans", "Noto Sans CJK JP", sans-serif }
    </style><main>${content}</main></html>`);
    await page.screenshot({ path: join(mobile, 'assets/widget-previews', language, `${name}.png`), omitBackground: true });
  }
}
await browser.close();
