import { describe, expect, it } from 'vitest';
import { splitAiAssistantDois, splitAiAssistantReferences } from './aiAssistantReferences';

const answer = [
  'La creatina monohidratada a 3-5 g al día es la forma más estudiada.',
  '',
  'Referencias:',
  '- Kreider RB et al., 2017, J Int Soc Sports Nutr. doi:10.1186/s12970-017-0173-z',
  '- ISSN, 2021, posición sobre creatina',
  '',
  'Es información general; adáptala con tu profesional de FitPilot.',
].join('\n');

describe('splitAiAssistantReferences', () => {
  it('splits the body, the list and the closing note', () => {
    expect(splitAiAssistantReferences(answer)).toEqual({
      body: 'La creatina monohidratada a 3-5 g al día es la forma más estudiada.',
      heading: null,
      items: [
        'Kreider RB et al., 2017, J Int Soc Sports Nutr. doi:10.1186/s12970-017-0173-z',
        'ISSN, 2021, posición sobre creatina',
      ],
      note: 'Es información general; adáptala con tu profesional de FitPilot.',
    });
  });

  it('keeps the text written on the heading line', () => {
    expect(
      splitAiAssistantReferences('Depende.\nReferencias: no tengo una fuente específica que pueda citar con seguridad.'),
    ).toMatchObject({ heading: 'no tengo una fuente específica que pueda citar con seguridad.', items: [], note: null });
  });

  it('works while the answer is still arriving and leaves other answers alone', () => {
    expect(splitAiAssistantReferences('Hola.\nReferencias:\n- Kreid')).toMatchObject({
      body: 'Hola.',
      items: ['Kreid'],
    });
    expect(splitAiAssistantReferences('Tu siguiente sesión es Pierna.')).toBeNull();
  });
});

describe('splitAiAssistantDois', () => {
  it('turns each DOI into a doi.org link and leaves the period out', () => {
    expect(splitAiAssistantDois('Miller KC, 2010. doi:10.1249/MSS.0b013e3181c0647e.')).toEqual([
      { kind: 'text', text: 'Miller KC, 2010. ' },
      {
        kind: 'doi',
        text: 'doi:10.1249/MSS.0b013e3181c0647e',
        url: 'https://doi.org/10.1249/MSS.0b013e3181c0647e',
      },
      { kind: 'text', text: '.' },
    ]);
    expect(splitAiAssistantDois('Ver https://doi.org/10.1186/s12970-017-0173-z')[1]).toMatchObject({
      kind: 'doi',
      url: 'https://doi.org/10.1186/s12970-017-0173-z',
    });
  });

  it('never builds a link from anything but a DOI', () => {
    expect(splitAiAssistantDois('OMS, 2020, https://evil.example/10.1234/x')).toEqual([
      { kind: 'text', text: 'OMS, 2020, https://evil.example/' },
      { kind: 'doi', text: '10.1234/x', url: 'https://doi.org/10.1234/x' },
    ]);
    expect(splitAiAssistantDois('ACSM, 2021')).toEqual([{ kind: 'text', text: 'ACSM, 2021' }]);
  });
});
