import { describe, expect, it } from 'vitest';
import {
  aiAssistantStreamingNote,
  splitAiAssistantDois,
  splitAiAssistantReferences,
  trimAiAssistantStreamingTail,
} from './aiAssistantReferences';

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

describe('trimAiAssistantStreamingTail', () => {
  it('drops a citation that is still being written', () => {
    expect(trimAiAssistantStreamingTail('Es la forma más estudiada [')).toBe('Es la forma más estudiada');
    expect(trimAiAssistantStreamingTail('Es la forma más estudiada [1')).toBe('Es la forma más estudiada');
    expect(trimAiAssistantStreamingTail('Es la forma más estudiada [1, ')).toBe('Es la forma más estudiada');
    expect(trimAiAssistantStreamingTail('Es la forma más estudiada [1, 2')).toBe(
      'Es la forma más estudiada',
    );
  });

  it('keeps a citation once it is whole', () => {
    expect(trimAiAssistantStreamingTail('Es la forma más estudiada [1]')).toBe(
      'Es la forma más estudiada [1]',
    );
    expect(trimAiAssistantStreamingTail('Es la forma más estudiada [1].')).toBe(
      'Es la forma más estudiada [1].',
    );
  });

  it('drops the first letters of the references heading', () => {
    expect(trimAiAssistantStreamingTail('Es la forma más estudiada [1].\n\nRefer')).toBe(
      'Es la forma más estudiada [1].',
    );
    expect(trimAiAssistantStreamingTail('Hola.\nreferencias')).toBe('Hola.');
  });

  it('shows a line once it is not the heading', () => {
    expect(trimAiAssistantStreamingTail('Hola.\nRec')).toBe('Hola.\nRec');
    expect(trimAiAssistantStreamingTail('Hola.\nReferencias de tu plan')).toBe(
      'Hola.\nReferencias de tu plan',
    );
  });

  it('leaves plain text alone', () => {
    expect(trimAiAssistantStreamingTail('Toma 3-5 g al día')).toBe('Toma 3-5 g al día');
    expect(trimAiAssistantStreamingTail('')).toBe('');
  });
});

describe('aiAssistantStreamingNote', () => {
  it('hides the dash of a reference still arriving', () => {
    expect(aiAssistantStreamingNote('-')).toBeNull();
    expect(aiAssistantStreamingNote('• ')).toBeNull();
    expect(aiAssistantStreamingNote(null)).toBeNull();
  });

  it('keeps the closing note', () => {
    expect(aiAssistantStreamingNote('Es información general')).toBe('Es información general');
  });

  it('works on a partial answer split into its references', () => {
    const partial = splitAiAssistantReferences(
      'La creatina ayuda [1].\n\nReferencias:\n- [1] Kreider RB et al., 2017.\n-',
    );
    expect(partial?.items).toEqual(['[1] Kreider RB et al., 2017.']);
    expect(aiAssistantStreamingNote(partial?.note ?? null)).toBeNull();
  });
});
