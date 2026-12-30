// Decides whether a document is raw Markdown that should be rendered.
(() => {
  const MDV = (globalThis.MDV = globalThis.MDV || {});

  const MARKDOWN_TYPES = new Set(['text/markdown', 'text/x-markdown']);
  const MARKDOWN_PATH = /\.(md|markdown|mdown|mkdn?|mdwn)$/i;

  MDV.isMarkdownDocument = ({ contentType, pathname }) => {
    if (MARKDOWN_TYPES.has(contentType)) return true;
    return contentType === 'text/plain' && MARKDOWN_PATH.test(pathname);
  };
})();
