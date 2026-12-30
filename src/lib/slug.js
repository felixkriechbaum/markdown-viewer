// Turns heading text into anchor ids that are unique within one document.
(() => {
  const MDV = (globalThis.MDV = globalThis.MDV || {});

  // `reserved` are ids the document already uses. Ids starting with "mdv-"
  // belong to the viewer's own elements and are never handed out.
  MDV.createSlugger = (reserved = []) => {
    const used = new Set(reserved);
    return (text) => {
      const plain =
        text
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\s-]/gu, '')
          .trim()
          .replace(/\s+/g, '-')
          .replace(/-+/g, '-')
          .replace(/^-|-$/g, '') || 'section';
      const base = plain.startsWith('mdv-') ? `section-${plain}` : plain;
      let id = base;
      for (let n = 1; used.has(id); n++) id = `${base}-${n}`;
      used.add(id);
      return id;
    };
  };
})();
