// Splits a leading "--- key: value ---" block from the Markdown body.
(() => {
  const MDV = (globalThis.MDV = globalThis.MDV || {});

  const BLOCK = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
  const PAIR = /^([A-Za-z_][\w-]*):[ \t]*(.*)$/;

  MDV.splitFrontmatter = (text) => {
    const match = BLOCK.exec(text);
    if (!match) return { meta: null, body: text };

    const meta = [];
    for (const line of match[1].split(/\r?\n/)) {
      const pair = PAIR.exec(line);
      if (pair) {
        meta.push([pair[1], pair[2].trim()]);
      } else if (meta.length && line.trim()) {
        const last = meta[meta.length - 1];
        last[1] = last[1] ? `${last[1]}\n${line.trim()}` : line.trim();
      }
    }
    if (!meta.length) return { meta: null, body: text };
    return { meta, body: text.slice(match[0].length) };
  };
})();
