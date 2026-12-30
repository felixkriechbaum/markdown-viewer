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

// Targets the very document that asked, not whatever the tab shows by the time
// the injection runs: if the tab has moved on, the injection fails instead of
// landing in another page.
const targetOf = (sender) => ({ tabId: sender.tab.id, documentIds: [sender.documentId] });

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
  // The text is decoded with the charset the browser chose for the page, so a
  // file that is not UTF-8 reads the same as it did when it was opened.
  async 'mdv:read'(sender, message) {
    const url = (sender.url || '').split('#')[0];
    if (!url.startsWith('file://')) throw new Error('not a local file');
    const response = await fetch(url, { cache: 'no-store' });
    const bytes = await response.arrayBuffer();
    let decoder;
    try {
      decoder = new TextDecoder(String(message.charset || 'utf-8'));
    } catch {
      decoder = new TextDecoder('utf-8');
    }
    return { text: decoder.decode(bytes) };
  },
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handler = handlers[message?.type];
  if (!handler || !sender.tab) return false;
  handler(sender, message).then(
    (result) => sendResponse({ ok: true, ...result }),
    () => sendResponse({ ok: false }),
  );
  return true;
});
