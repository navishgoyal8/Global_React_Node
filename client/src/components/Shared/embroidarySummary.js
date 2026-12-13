// Summarizes `embroidery` ({ fee, placements }) saved by SeatCoverEditor.
// One placement (e.g. Backrest) can hold a logo, text, or both. A "both" placement is stored as two
// entries that share `areaId`: { type: 'logo', logoUrl } and { type: 'text', logoUrl (text image), row1, row2 }.
// Older carts have one entry per placement and no areaId; those still work.
export function describeEmbroidery(embroidery) {
  const list = (embroidery && embroidery.placements) || [];
  const byArea = new Map();

  list.forEach((p) => {
    const key = p.areaId != null ? p.areaId : p.id;
    const cur = byArea.get(key) || { key, label: p.label, logoUrl: null, textUrl: null, rows: [] };
    if (p.type === 'text') {
      cur.textUrl = p.logoUrl;
      cur.rows = [p.row1, p.row2].filter(Boolean);
    } else {
      cur.logoUrl = p.logoUrl;
    }
    byArea.set(key, cur);
  });

  const areas = Array.from(byArea.values()).map((a) => ({ ...a, hasLogo: !!a.logoUrl, hasText: !!a.textUrl }));
  const anyLogo = areas.some((a) => a.hasLogo);
  const anyText = areas.some((a) => a.hasText);
  const kind = anyLogo && anyText ? 'Logo + Text' : anyLogo ? 'Logo' : anyText ? 'Text' : '';

  return {
    areas,                                   // one entry per placement
    count: areas.length,
    kind,                                    // 'Logo' | 'Text' | 'Logo + Text' | ''
    title: kind === 'Logo' ? 'Logo Uploaded' : kind ? `${kind} Added` : '',
    labels: areas.map((a) => a.label).join(' + '),
    // every image to show as a thumbnail, in order: logo then text, per placement
    thumbs: areas.flatMap((a) => [
      a.logoUrl && { key: `${a.key}-logo`, type: 'logo', src: a.logoUrl, alt: `${a.label} logo` },
      a.textUrl && { key: `${a.key}-text`, type: 'text', src: a.textUrl, alt: `${a.label} text` },
    ].filter(Boolean)),
  };
}