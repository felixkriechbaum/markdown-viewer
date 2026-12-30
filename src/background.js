// Service worker: loads the viewer into tabs that show raw Markdown and does
// the two things a content script cannot do itself.

const VIEWER_FILES = [
  'vendor/marked.umd.js',
  'vendor/marked-footnote.umd.js',
  'vendor/purify.min.js',
  'vendor/highlight.min.js',
  'src/lib/frontmatter.js',
  'src/lib/slug.js',
  'src/viewer.js',
];

const targetOf = (sender) => ({ tabId: sender.tab.id, frameIds: [sender.frameId] });

const handlers = {
  async 'mdv:inject'(sender) {
    const target = targetOf(sender);
    await chrome.scripting.insertCSS({ target, files: ['src/viewer.css'] });
    await chrome.scripting.executeScript({ target, files: VIEWER_FILES, injectImmediately: true });
  },

  async 'mdv:mermaid'(sender) {
    await chrome.scripting.executeScript({
      target: targetOf(sender),
      files: ['vendor/mermaid.min.js'],
      injectImmediately: true,
    });
  },

  // Re-reads a local file for live reload. The address always comes from the
  // sender, never from the message, so a page cannot ask for other files.
  async 'mdv:read'(sender) {
    const url = (sender.url || '').split('#')[0];
    if (!url.startsWith('file://')) throw new Error('not a local file');
    const response = await fetch(url, { cache: 'no-store' });
    return { text: await response.text() };
  },
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handler = handlers[message?.type];
  if (!handler || !sender.tab) return false;
  handler(sender).then(
    (result) => sendResponse({ ok: true, ...result }),
    () => sendResponse({ ok: false }),
  );
  return true;
});
