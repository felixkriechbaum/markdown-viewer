// Runs on every page at document_start. It only looks at the content type and
// the path; everything else is loaded on demand when the page is raw Markdown.
(() => {
  const isMarkdown = globalThis.MDV.isMarkdownDocument({
    contentType: document.contentType,
    pathname: location.pathname,
  });
  if (!isMarkdown) return;

  // Hide the raw text until the viewer has replaced it. Set through the CSSOM,
  // so no page CSP can block it; the timer is the safety net if loading fails.
  const root = document.documentElement;
  if (root) root.style.visibility = 'hidden';
  const reveal = () => {
    clearTimeout(timer);
    if (document.documentElement) document.documentElement.style.visibility = '';
  };
  const timer = setTimeout(reveal, 3000);

  chrome.runtime.sendMessage({ type: 'mdv:inject' }).then(
    (response) => { if (!response?.ok) reveal(); },
    reveal,
  );
})();
