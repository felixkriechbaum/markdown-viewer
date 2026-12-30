// Replaces the raw text of a Markdown document with the rendered page.
// Injected on demand by the service worker, after the libraries.
(() => {
  const MDV = (globalThis.MDV = globalThis.MDV || {});
  if (MDV.started) return;
  MDV.started = true;

  marked.use(markedFootnote());

  const el = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };

  const ui = {};

  function buildShell() {
    ui.tocButton = el('button', { id: 'mdv-btn-toc', type: 'button', title: 'Inhaltsverzeichnis', textContent: 'Inhalt' });
    ui.themeButton = el('button', { id: 'mdv-btn-theme', type: 'button', title: 'Hell/Dunkel', textContent: 'Thema' });
    ui.rawButton = el('button', { id: 'mdv-btn-raw', type: 'button', title: 'Rohtext anzeigen', textContent: 'Rohtext' });
    ui.title = el('span', { className: 'mdv-title' });
    ui.toc = el('nav', { id: 'mdv-toc' });
    ui.content = el('article', { id: 'mdv-content' });
    ui.raw = el('pre', { id: 'mdv-raw', hidden: true });
    ui.root = el('div', { id: 'mdv-root' }, [
      el('header', { className: 'mdv-bar' }, [ui.tocButton, ui.title, ui.themeButton, ui.rawButton]),
      ui.toc,
      el('main', { className: 'mdv-main' }, [ui.content, ui.raw]),
    ]);
  }

  // Parses and sanitises Markdown. The result is a DOM fragment, so no HTML
  // string from the document is ever assigned to innerHTML by this script.
  function toFragment(markdown) {
    const html = marked.parse(markdown, { gfm: true });
    return DOMPurify.sanitize(html, { FORBID_TAGS: ['style'], RETURN_DOM_FRAGMENT: true });
  }

  MDV.render = (text) => {
    const { body } = MDV.splitFrontmatter(text);
    ui.content.replaceChildren(toFragment(body));
    ui.raw.textContent = text;
  };

  function start() {
    if (!document.body) document.documentElement.append(document.createElement('body'));
    const source = (document.body.querySelector('pre') ?? document.body).textContent;

    buildShell();
    MDV.render(source);
    document.body.replaceChildren(ui.root);
    document.documentElement.classList.add('mdv');
    document.documentElement.style.visibility = '';
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
