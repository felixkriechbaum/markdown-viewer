// Replaces the raw text of a Markdown document with the rendered page.
// Injected on demand by the service worker, after the libraries.
(() => {
  const MDV = (globalThis.MDV = globalThis.MDV || {});
  if (MDV.started) return;
  MDV.started = true;

  marked.use(markedFootnote({ description: 'Fußnoten' }));

  const html = document.documentElement;
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const narrow = matchMedia('(max-width: 900px)');

  const ui = {};
  const state = {
    source: '',
    storedTheme: undefined, // 'light' | 'dark' | undefined = follow the system
    raw: false,
    headings: [], // [{ heading, link }] in document order
    active: null,
    diagramRun: 0,
    diagramId: 0,
  };

  const diagramSources = new WeakMap(); // drawn .mdv-mermaid element -> its Mermaid source
  let mermaidLoading = null;

  const el = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };

  const fileName = () => {
    const last = location.pathname.split('/').filter(Boolean).pop() || location.hostname;
    try {
      return decodeURIComponent(last);
    } catch {
      return last;
    }
  };

  // ---------------------------------------------------------------- shell

  function buildShell() {
    ui.tocButton = el('button', { id: 'mdv-btn-toc', type: 'button', textContent: 'Inhalt' });
    ui.themeButton = el('button', { id: 'mdv-btn-theme', type: 'button' });
    ui.rawButton = el('button', { id: 'mdv-btn-raw', type: 'button', textContent: 'Rohtext' });
    ui.title = el('span', { className: 'mdv-title', textContent: fileName(), title: location.href });
    ui.toc = el('nav', { id: 'mdv-toc' });
    ui.toc.setAttribute('aria-label', 'Inhaltsverzeichnis');
    ui.content = el('article', { id: 'mdv-content' });
    ui.raw = el('pre', { id: 'mdv-raw', hidden: true });
    ui.root = el('div', { id: 'mdv-root' }, [
      el('header', { className: 'mdv-bar' }, [ui.tocButton, ui.title, ui.themeButton, ui.rawButton]),
      ui.toc,
      el('main', { className: 'mdv-main' }, [ui.content, ui.raw]),
    ]);

    ui.tocButton.addEventListener('click', toggleToc);
    ui.themeButton.addEventListener('click', toggleTheme);
    ui.rawButton.addEventListener('click', toggleRaw);
    ui.toc.addEventListener('click', (event) => {
      if (event.target.closest('a')) html.classList.remove('mdv-toc-open');
    });
    ui.content.addEventListener('click', (event) => {
      const button = event.target.closest('.mdv-copy');
      if (button) copyCode(button);
    });
  }

  // ------------------------------------------------------------ rendering

  // Parses and sanitises Markdown. The result is a DOM fragment, so no HTML
  // string from the document is ever assigned to innerHTML by this script.
  function toFragment(markdown) {
    const parsed = marked.parse(markdown, { gfm: true });
    return DOMPurify.sanitize(parsed, { FORBID_TAGS: ['style'], RETURN_DOM_FRAGMENT: true });
  }

  function metaTable(meta) {
    const rows = meta.map(([key, value]) =>
      el('tr', {}, [el('th', { scope: 'row', textContent: key }), el('td', { textContent: value })]));
    return el('table', { className: 'mdv-meta' }, [el('tbody', {}, rows)]);
  }

  const isMermaid = (code) => code.classList.contains('language-mermaid');

  function addAnchors(root) {
    const slug = MDV.createSlugger();
    for (const heading of root.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
      if (heading.closest('.footnotes')) continue;
      if (!heading.id) heading.id = slug(heading.textContent);
    }
  }

  function highlightCode(root) {
    for (const code of root.querySelectorAll('pre > code[class*="language-"]')) {
      if (isMermaid(code)) continue;
      const language = [...code.classList].find((name) => name.startsWith('language-')).slice(9);
      if (hljs.getLanguage(language)) hljs.highlightElement(code);
    }
  }

  function addCopyButtons(root) {
    for (const pre of root.querySelectorAll('pre')) {
      const code = pre.querySelector(':scope > code');
      if (code && isMermaid(code)) continue;
      const frame = el('div', { className: 'mdv-code' });
      pre.replaceWith(frame);
      frame.append(el('button', { className: 'mdv-copy', type: 'button', textContent: 'Kopieren' }), pre);
    }
  }

  async function copyCode(button) {
    const text = button.parentElement.querySelector('pre').textContent;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // No clipboard API on plain-http or sandboxed pages: copy through a selection.
      const area = el('textarea', { value: text });
      area.style.cssText = 'position:fixed;opacity:0';
      document.body.append(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    button.textContent = 'Kopiert';
    setTimeout(() => { button.textContent = 'Kopieren'; }, 1500);
  }

  function buildToc() {
    const headings = [...ui.content.querySelectorAll('h1, h2, h3, h4')]
      .filter((heading) => !heading.closest('.footnotes') && heading.textContent.trim());

    state.active = null;
    state.headings = headings.map((heading) => {
      const link = el('a', { className: `mdv-toc-${heading.localName}` }, [
        el('span', { textContent: heading.textContent.trim() }),
      ]);
      link.setAttribute('href', `#${heading.id}`);
      return { heading, link };
    });
    ui.toc.replaceChildren(...state.headings.map((entry) => entry.link));

    const empty = headings.length === 0;
    html.classList.toggle('mdv-no-toc', empty);
    ui.tocButton.hidden = empty;
  }

  // The current section is the last heading that has reached the top of the
  // window; at the very end of the page it is always the last one.
  function updateActive() {
    const entries = state.headings;
    let current = null;
    const atEnd = window.innerHeight + window.scrollY >= html.scrollHeight - 2;
    if (atEnd && window.scrollY > 0) {
      current = entries[entries.length - 1] ?? null;
    } else {
      for (const entry of entries) {
        if (entry.heading.getBoundingClientRect().top > 80) break;
        current = entry;
      }
    }
    if (current === state.active) return;
    state.active?.link.classList.remove('mdv-active');
    current?.link.classList.add('mdv-active');
    current?.link.scrollIntoView({ block: 'nearest' });
    state.active = current;
  }

  // -------------------------------------------------------------- diagrams

  // Mermaid is large, so the service worker only injects it into documents
  // that actually contain a diagram.
  function loadMermaid() {
    mermaidLoading ??= chrome.runtime.sendMessage({ type: 'mdv:mermaid' }).then((response) => {
      if (!response?.ok || typeof mermaid === 'undefined') throw new Error('Mermaid ließ sich nicht laden.');
    });
    return mermaidLoading;
  }

  function showDiagramError(pre, error) {
    const message = String(error?.message || error).split('\n')[0];
    const note = el('p', {
      className: 'mdv-mermaid-error',
      textContent: `Diagramm konnte nicht gezeichnet werden: ${message}`,
    });
    if (pre.previousElementSibling?.classList.contains('mdv-mermaid-error')) {
      pre.previousElementSibling.replaceWith(note);
    } else {
      pre.before(note);
    }
  }

  // Draws every Mermaid block that is still source code and redraws the ones
  // already drawn, so a theme change repaints them. A failing diagram keeps its
  // source visible and never stops the others.
  async function drawDiagrams() {
    const run = ++state.diagramRun;
    const pending = [...ui.content.querySelectorAll('pre > code.language-mermaid')]
      .map((code) => ({ node: code.parentElement, source: code.textContent }));
    const drawn = [...ui.content.querySelectorAll('.mdv-mermaid')]
      .map((node) => ({ node, source: diagramSources.get(node) }));
    const targets = [...pending, ...drawn];
    if (!targets.length) return;

    try {
      await loadMermaid();
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: currentTheme() === 'dark' ? 'dark' : 'default',
      });
    } catch (error) {
      for (const { node } of pending) showDiagramError(node, error);
      return;
    }

    for (const { node, source } of targets) {
      if (run !== state.diagramRun || !node.isConnected) return;
      const id = `mdv-diagram-${++state.diagramId}`;
      try {
        const { svg } = await mermaid.render(id, source);
        if (run !== state.diagramRun || !node.isConnected) return;
        const figure = el('div', { className: 'mdv-mermaid' });
        figure.innerHTML = svg; // Mermaid's own output, sanitised by its strict security level
        diagramSources.set(figure, source);
        if (node.previousElementSibling?.classList.contains('mdv-mermaid-error')) {
          node.previousElementSibling.remove();
        }
        node.replaceWith(figure);
      } catch (error) {
        if (node.localName === 'pre') showDiagramError(node, error);
      } finally {
        // Mermaid leaves its scratch elements in <body> when rendering fails.
        for (const stray of document.querySelectorAll(`body > [id$="${id}"]`)) stray.remove();
      }
    }
  }

  MDV.render = (text) => {
    const scrollY = window.scrollY;
    state.source = text;

    const { meta, body } = MDV.splitFrontmatter(text);
    const fragment = toFragment(body);
    addAnchors(fragment);
    highlightCode(fragment);
    addCopyButtons(fragment);
    if (meta) fragment.prepend(metaTable(meta));

    ui.content.replaceChildren(fragment);
    ui.raw.textContent = text;
    buildToc();
    document.title = ui.content.querySelector('h1')?.textContent.trim() || fileName();

    window.scrollTo({ top: scrollY, behavior: 'instant' });
    updateActive();
    drawDiagrams();
  };

  // --------------------------------------------------------------- controls

  const currentTheme = () => state.storedTheme ?? (systemDark.matches ? 'dark' : 'light');

  function applyTheme() {
    const theme = currentTheme();
    const changed = html.dataset.mdvTheme !== theme;
    html.dataset.mdvTheme = theme;
    ui.themeButton.textContent = theme === 'dark' ? 'Hell' : 'Dunkel';
    if (changed && ui.content.querySelector('.mdv-mermaid')) drawDiagrams();
  }

  function toggleTheme() {
    state.storedTheme = currentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme();
    chrome.storage.local.set({ mdvTheme: state.storedTheme }).catch(() => {});
  }

  // On wide windows the table of contents sits beside the text and its state
  // is remembered; on narrow ones it is an overlay that opens on demand.
  function toggleToc() {
    if (narrow.matches) {
      html.classList.toggle('mdv-toc-open');
      return;
    }
    const hidden = html.classList.toggle('mdv-toc-hidden');
    chrome.storage.local.set({ mdvTocHidden: hidden }).catch(() => {});
  }

  function toggleRaw() {
    state.raw = !state.raw;
    ui.content.hidden = state.raw;
    ui.raw.hidden = !state.raw;
    html.classList.toggle('mdv-raw-mode', state.raw);
    ui.rawButton.textContent = state.raw ? 'Aufbereitet' : 'Rohtext';
  }

  // ------------------------------------------------------------ live reload

  // A local file is re-read through the service worker while its tab is
  // visible, and rendered again when its text has changed.
  function watchLocalFile() {
    if (location.protocol !== 'file:') return;

    const unixLines = (text) => text.replace(/\r\n?/g, '\n');
    let lastRead = null;
    let failures = 0;
    let busy = false;

    const timer = setInterval(async () => {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      const response = await chrome.runtime.sendMessage({ type: 'mdv:read' }).catch(() => null);
      busy = false;

      if (!response?.ok) {
        // Editors replace files while saving, so a few misses are normal.
        if (++failures >= 5) clearInterval(timer);
        return;
      }
      failures = 0;

      // The browser hands the page its text with normalised line endings, so
      // the first read is compared that way; later reads are compared exactly.
      const changed = lastRead === null
        ? unixLines(response.text) !== unixLines(state.source)
        : response.text !== lastRead;
      lastRead = response.text;
      if (changed) MDV.render(response.text);
    }, 1500);
  }

  // ------------------------------------------------------------------ start

  async function start() {
    if (!document.body) html.append(document.createElement('body'));
    const source = (document.body.querySelector('pre') ?? document.body).textContent;

    const stored = await chrome.storage.local.get(['mdvTheme', 'mdvTocHidden']).catch(() => ({}));
    state.storedTheme = stored.mdvTheme;

    buildShell();
    html.classList.add('mdv');
    html.classList.toggle('mdv-toc-hidden', stored.mdvTocHidden === true);
    applyTheme();
    document.body.replaceChildren(ui.root);
    MDV.render(source);
    html.style.visibility = '';

    systemDark.addEventListener('change', applyTheme);
    chrome.storage.onChanged.addListener((changes) => {
      if (!changes.mdvTheme) return;
      state.storedTheme = changes.mdvTheme.newValue;
      applyTheme();
    });

    let queued = false;
    window.addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; updateActive(); });
    }, { passive: true });
    window.addEventListener('resize', updateActive, { passive: true });

    watchLocalFile();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
