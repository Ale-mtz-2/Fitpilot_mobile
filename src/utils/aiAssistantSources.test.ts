import { describe, expect, it } from 'vitest';
import {
  AI_ASSISTANT_UI_CAPABILITIES,
  getAiAssistantCards,
  getAiAssistantSources,
  sanitizeAiAssistantParts,
  validateSourceListV1,
} from './aiAssistantParts';
import {
  aiAssistantSourceAuthors,
  aiAssistantSourceHost,
  aiAssistantSourceLabel,
  aiAssistantSourceSiteName,
  groupAiAssistantCitations,
  splitAiAssistantCitations,
} from './aiAssistantReferences';

const kreider = {
  n: 1,
  citation: 'Kreider RB et al., 2017. ISSN position stand: creatine. JISSN.',
  verified: true,
  title: 'International Society of Sports Nutrition position stand: creatine',
  authors: 'Kreider RB, Kalman DS, Antonio J, et al.',
  journal: 'Journal of the International Society of Sports Nutrition',
  year: 2017,
  doi: '10.1186/s12970-017-0173-z',
  pmid: '28615996',
  url: 'https://doi.org/10.1186/s12970-017-0173-z',
};

const unverified = {
  n: 2,
  citation: 'Pérez J et al., 2019. Un estudio. Revista X.',
  verified: false,
  title: null,
  authors: null,
  journal: null,
  year: null,
  doi: null,
  pmid: null,
  url: null,
};

describe('validateSourceListV1', () => {
  it('keeps verified and unverified sources', () => {
    expect(validateSourceListV1({ sources: [kreider, unverified] })).toEqual({
      sources: [kreider, unverified],
    });
  });

  it('never links outside doi.org or PubMed', () => {
    const [source] = validateSourceListV1({
      sources: [{ ...kreider, url: 'javascript:alert(1)' }],
    })!.sources;
    expect(source).toMatchObject({ verified: false, url: null, title: null, doi: null });

    expect(
      validateSourceListV1({
        sources: [{ ...kreider, url: 'https://pubmed.ncbi.nlm.nih.gov/28615996/' }],
      })!.sources[0].url,
    ).toBe('https://pubmed.ncbi.nlm.nih.gov/28615996/');
  });

  it('drops malformed entries and empty lists', () => {
    expect(validateSourceListV1({ sources: [{ n: 0, citation: 'x', verified: true }] })).toBe(null);
    expect(validateSourceListV1({ sources: [] })).toBe(null);
    expect(validateSourceListV1(null)).toBe(null);
  });
});

describe('source_list parts', () => {
  const parts = sanitizeAiAssistantParts([
    { type: 'text', text: 'La creatina es segura [1].' },
    {
      type: 'ui',
      id: 'ui_1',
      component: 'source_list',
      version: 1,
      props: { sources: [kreider] },
      summary: 'Fuentes: 1 de 1 verificadas',
    },
  ]);

  it('is announced and kept, but is not a card', () => {
    expect(AI_ASSISTANT_UI_CAPABILITIES).toContain('source_list@1');
    expect(parts).toHaveLength(2);
    expect(getAiAssistantCards(parts)).toEqual([]);
    expect(getAiAssistantSources(parts)).toEqual([kreider]);
  });

  it('gives no sources for an answer without them', () => {
    expect(getAiAssistantSources(undefined)).toEqual([]);
    expect(getAiAssistantSources([{ type: 'text', text: 'Hola' }])).toEqual([]);
  });
});

describe('splitAiAssistantCitations', () => {
  it('cuts the text at each citation number', () => {
    expect(splitAiAssistantCitations('Es segura [1] y útil [1, 2].')).toEqual([
      { kind: 'text', text: 'Es segura' },
      { kind: 'cite', n: 1 },
      { kind: 'text', text: ' y útil' },
      { kind: 'cite', n: 1 },
      { kind: 'cite', n: 2 },
      { kind: 'text', text: '.' },
    ]);
  });

  it('leaves text without citations whole', () => {
    expect(splitAiAssistantCitations('Hoy te toca pierna.')).toEqual([
      { kind: 'text', text: 'Hoy te toca pierna.' },
    ]);
  });
});

describe('source labels', () => {
  it('names a verified source by first author and year', () => {
    expect(aiAssistantSourceLabel(kreider)).toBe('Kreider 2017');
    expect(aiAssistantSourceLabel({ ...kreider, authors: null })).toBe(
      'Journal of the Internat… 2017',
    );
    expect(aiAssistantSourceLabel(unverified)).toBe('Fuente 2');
  });

  it('shortens the authors and shows where the link opens', () => {
    expect(aiAssistantSourceAuthors(kreider.authors)).toBe('Kreider RB et al.');
    expect(aiAssistantSourceAuthors('Schoenfeld BJ')).toBe('Schoenfeld BJ');
    expect(aiAssistantSourceHost(kreider.url)).toBe('doi.org');
    expect(aiAssistantSourceHost(null)).toBe(null);
  });
});

const ICON = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAE=';

describe('source sites', () => {
  const withSite = {
    ...kreider,
    site: 'biomedcentral.com',
    site_name: 'BioMed Central',
    site_icon: ICON,
  };

  it('keeps the site, its name and an inline icon', () => {
    expect(validateSourceListV1({ sources: [withSite] })!.sources[0]).toEqual(withSite);
  });

  it('never takes an icon that would be fetched, nor a bad site', () => {
    const [remote] = validateSourceListV1({
      sources: [{ ...withSite, site_icon: 'https://example.com/favicon.png' }],
    })!.sources;
    expect(remote).toMatchObject({ site: 'biomedcentral.com', site_icon: null });

    const [svg] = validateSourceListV1({
      sources: [{ ...withSite, site_icon: 'data:image/svg+xml;base64,PHN2Zz4=' }],
    })!.sources;
    expect(svg.site_icon).toBe(null);

    const [badSite] = validateSourceListV1({
      sources: [{ ...withSite, site: 'javascript:alert(1)' }],
    })!.sources;
    expect(badSite.site).toBeUndefined();
    expect(badSite.site_icon).toBeUndefined();
  });

  it('names the site by its domain when the name is missing', () => {
    const [source] = validateSourceListV1({
      sources: [{ ...withSite, site_name: '' }],
    })!.sources;
    expect(source.site_name).toBe('biomedcentral.com');
  });

  it('gives an unverified source no site', () => {
    const [source] = validateSourceListV1({
      sources: [{ ...unverified, site: 'example.com', site_icon: ICON }],
    })!.sources;
    expect(source.site).toBeUndefined();
  });

  it('shows the site name, or the link host for an older message', () => {
    expect(aiAssistantSourceSiteName(withSite)).toBe('BioMed Central');
    expect(aiAssistantSourceSiteName({ ...withSite, site_name: null })).toBe('biomedcentral.com');
    expect(aiAssistantSourceSiteName(kreider)).toBe('doi.org');
    expect(aiAssistantSourceSiteName(unverified)).toBe(null);
  });
});

describe('groupAiAssistantCitations', () => {
  it('puts citations side by side under one tag', () => {
    expect(
      groupAiAssistantCitations(splitAiAssistantCitations('Es segura [1] y útil [1, 2][3].')),
    ).toEqual([
      { kind: 'text', text: 'Es segura' },
      { kind: 'cites', ns: [1] },
      { kind: 'text', text: ' y útil' },
      { kind: 'cites', ns: [1, 2, 3] },
      { kind: 'text', text: '.' },
    ]);
  });

  it('lists a number once', () => {
    expect(groupAiAssistantCitations(splitAiAssistantCitations('Sí [2][2].'))).toEqual([
      { kind: 'text', text: 'Sí' },
      { kind: 'cites', ns: [2] },
      { kind: 'text', text: '.' },
    ]);
  });
});
