/**
 * main.js — маршрутизация и экраны: каталог, страница скульптуры, справка.
 */
import { createViewer, drawQr, downloadQrPng } from './viewer.js';

const app = document.getElementById('app');
let catalog = null;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

async function loadCatalog() {
  const res = await fetch('data/catalog.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Не удалось загрузить каталог: HTTP ${res.status}`);
  catalog = await res.json();
}

/* ---------- каталог ---------- */

function renderCatalog(query = '') {
  const q = query.trim().toLowerCase();
  const items = catalog.sculptures.filter((s) =>
    !q || [s.title, s.author, s.description, s.material, s.year]
      .join(' ').toLowerCase().includes(q));

  app.innerHTML = `
    <section class="page">
      <p class="kicker">Каталог экспозиции · ${catalog.sculptures.length} ${plural(catalog.sculptures.length)}</p>
      <div class="catalog-head">
        <h1 class="display">Авторская <em>скульптура</em><br>в дополненной реальности</h1>
        <label class="search">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
            <circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>
          </svg>
          <input id="search" type="search" placeholder="Название, автор, материал…" value="${esc(query)}" aria-label="Поиск по каталогу">
        </label>
      </div>
      ${items.length ? `<ol class="exhibit-list">${items.map((s, i) => exhibitRow(s, i)).join('')}</ol>`
        : `<p class="empty">По запросу «${esc(query)}» ничего не найдено.</p>`}
    </section>`;

  // ленивые 3D-превью
  app.querySelectorAll('.exhibit-preview').forEach((box) => {
    box.appendChild(createViewer({
      src: box.dataset.model,
      alt: `3D-модель: ${box.dataset.title}`,
      autoRotate: true,
    }));
  });

  const input = app.querySelector('#search');
  input.addEventListener('input', () => {
    const pos = input.selectionStart;
    renderCatalog(input.value);
    const next = app.querySelector('#search');
    next.focus();
    next.setSelectionRange(pos, pos);
  });
}

function exhibitRow(s, i) {
  const facts = [s.author, s.year, s.material].filter(Boolean)
    .map(esc).join('<span class="sep">·</span>');
  return `
    <li>
      <a class="exhibit" href="#/sculpture/${esc(s.id)}">
        <span class="exhibit-num">${String(i + 1).padStart(2, '0')}</span>
        <span>
          <h2 class="exhibit-title">${esc(s.title)}</h2>
          <p class="exhibit-meta">${facts}</p>
          <p class="exhibit-desc">${esc(s.description)}</p>
        </span>
        <span class="exhibit-preview" data-model="${esc(s.model)}" data-title="${esc(s.title)}">
          <svg class="exhibit-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
            <path d="M6 18 18 6M9 6h9v9"/>
          </svg>
        </span>
      </a>
    </li>`;
}

function plural(n) {
  const d = n % 10, h = n % 100;
  if (d === 1 && h !== 11) return 'работа';
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return 'работы';
  return 'работ';
}

/* ---------- страница скульптуры ---------- */

function renderSculpture(id) {
  const s = catalog.sculptures.find((x) => x.id === id);
  if (!s) {
    app.innerHTML = `<section class="page">
      <a class="back-link" href="#/">← Каталог</a>
      <h1 class="artwork-title">Экспонат не найден</h1>
      <p class="artwork-desc">Возможно, модель была удалена из каталога.</p>
    </section>`;
    return;
  }

  const pageUrl = `${location.origin}${location.pathname}#/sculpture/${s.id}`;
  const facts = [
    ['Автор', s.author],
    ['Год', s.year],
    ['Материал', s.material],
  ].filter(([, v]) => v);

  app.innerHTML = `
    <section class="page">
      <a class="back-link" href="#/">← Каталог</a>
      <div class="artwork">
        <div class="viewer-stage">
          <p class="viewer-hint">Вращайте · масштабируйте · смотрите в AR</p>
        </div>
        <div class="artwork-info">
          <p class="kicker">Экспонат выставки</p>
          <h1 class="artwork-title">${esc(s.title)}</h1>
          <ul class="artwork-facts">
            ${facts.map(([k, v]) => `<li><span class="k">${esc(k)}</span><span>${esc(v)}</span></li>`).join('')}
          </ul>
          <div class="artwork-desc">
            ${s.description.split(/\n+/).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('')}
          </div>
          <div class="actions">
            <button class="btn ghost" id="copy-link" type="button">Скопировать ссылку</button>
          </div>
          <div class="qr-block">
            <div class="qr-frame"><canvas id="qr-canvas" width="592" height="592" role="img" aria-label="QR-код со ссылкой на AR-просмотр скульптуры «${esc(s.title)}»"></canvas></div>
            <div>
              <p class="qr-sub">QR-код экспоната</p>
              <p class="qr-note"><strong>Наведите камеру смартфона</strong> — откроется эта страница, а на ней кнопка запуска AR-сеанса. QR-код можно скачать картинкой и распечатать для выставочной этикетки.</p>
              <div class="qr-actions">
                <button class="btn" id="qr-download" type="button">Скачать QR-код (PNG)</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>`;

  // 3D + AR
  const stage = app.querySelector('.viewer-stage');
  const mv = createViewer({ src: s.model, alt: `3D-модель скульптуры «${s.title}»`, interactive: true });

  const arBtn = document.createElement('button');
  arBtn.slot = 'ar-button';
  arBtn.className = 'btn';
  arBtn.id = 'ar-launch';
  arBtn.textContent = 'Смотреть в AR';
  arBtn.style.cssText = 'position:absolute;left:50%;bottom:18px;transform:translateX(-50%);display:none;';
  mv.appendChild(arBtn);
  mv.addEventListener('ar-status', (e) => {
    if (e.detail.status === 'failed') showArFallback(mv, arBtn);
  });
  stage.prepend(mv);

  // кнопка AR показывается только там, где AR реально доступен
  mv.canActivateAR
    ? arBtn.style.display = 'inline-flex'
    : mv.addEventListener('load', () => {
        if (mv.canActivateAR) arBtn.style.display = 'inline-flex';
        else showArFallback(mv, arBtn);
      });

  // QR
  const canvas = app.querySelector('#qr-canvas');
  drawQr(canvas, pageUrl, 592);
  app.querySelector('#qr-download').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Готовим PNG…';
    try {
      await downloadQrPng(pageUrl, { title: s.title, author: s.author }, s.id);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Скачать QR-код (PNG)';
    }
  });

  // копирование ссылки
  app.querySelector('#copy-link').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(pageUrl);
      btn.textContent = 'Ссылка скопирована';
    } catch {
      btn.textContent = pageUrl;
    }
    setTimeout(() => { btn.textContent = 'Скопировать ссылку'; }, 2000);
  });
}

function showArFallback(mv, arBtn) {
  arBtn.style.display = 'none';
  const hint = mv.parentElement.querySelector('.viewer-hint');
  if (hint) hint.textContent = 'AR доступен на смартфоне — откройте страницу по QR-коду';
}

/* ---------- справка ---------- */

function renderHelp() {
  app.innerHTML = `
    <section class="page">
      <p class="kicker">Справка</p>
      <h1 class="display">Как работает <em>AR</em></h1>
      <p class="lead">Выставка работает прямо в браузере: устанавливать приложения не нужно. Дополненная реальность доступна на смартфонах с поддержкой ARCore (Android) и ARKit (iOS).</p>
      <div class="help-grid">
        <div class="help-step">
          <span class="n">01</span>
          <h3>Откройте экспонат</h3>
          <p>Выберите скульптуру в каталоге на смартфоне — или наведите камеру на QR-код рядом с экспонатом на экране компьютера либо на распечатанной этикетке.</p>
        </div>
        <div class="help-step">
          <span class="n">02</span>
          <h3>Запустите AR-сеанс</h3>
          <p>На странице скульптуры нажмите «Смотреть в AR» и разрешите доступ к камере. Браузер запустит WebXR или Scene Viewer на Android и AR Quick Look на iPhone.</p>
        </div>
        <div class="help-step">
          <span class="n">03</span>
          <h3>Разместите скульптуру</h3>
          <p>Медленно поводите камерой по полу, чтобы устройство нашло поверхность, затем коснитесь экрана — скульптура появится в натуральную величину. Её можно обойти и рассмотреть со всех сторон.</p>
        </div>
      </div>
      <div class="help-note">
        Для работы камеры страница должна быть открыта по HTTPS (или на localhost). На iPhone и iPad для AR Quick Look каждой модели нужен дополнительный файл в формате USDZ — как его добавить, описано в README проекта.
      </div>
    </section>`;
}

/* ---------- маршрутизация ---------- */

function route() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const [_, page, param] = hash.match(/^\/([^/]*)\/?(.*)$/) || [];
  document.querySelectorAll('[data-nav]').forEach((a) => {
    a.classList.toggle('active', a.dataset.nav === (page || 'catalog'));
  });
  if (page === 'sculpture' && param) renderSculpture(param);
  else if (page === 'help') renderHelp();
  else renderCatalog();
  app.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

loadCatalog()
  .then(() => {
    window.addEventListener('hashchange', route);
    route();
  })
  .catch((err) => {
    app.innerHTML = `<section class="page"><p class="empty">${esc(err.message)}</p></section>`;
  });
