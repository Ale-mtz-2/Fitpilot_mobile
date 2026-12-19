import { describe, expect, it } from 'vitest';
import { describeAiAssistantNotice } from './aiAssistantNotice';

describe('describeAiAssistantNotice', () => {
  it('says the team does not see a private conversation', () => {
    const notice = describeAiAssistantNotice(false);
    expect(notice.short).toContain('Tu equipo no ve este chat');
    expect(notice.full).toContain('Tu equipo no ve este chat');
  });

  it('never says the team does not see a shared conversation', () => {
    const notice = describeAiAssistantNotice(true);
    expect(notice.short).not.toMatch(/no ve/);
    expect(notice.full).not.toMatch(/no ve/);
    expect(notice.short).toContain('Compartiste este chat con tu profesional');
    expect(notice.full).toContain('puede leer los mensajes nuevos');
  });

  it('always says that nothing changes until the client confirms', () => {
    for (const shared of [false, true]) {
      const notice = describeAiAssistantNotice(shared);
      expect(notice.short).toContain('nada cambia en tu plan hasta que lo confirmas');
      expect(notice.full).toContain('nada cambia en tu plan hasta que lo confirmas');
    }
  });
});
