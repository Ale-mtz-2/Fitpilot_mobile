import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { connectedHealthService } from './connectedHealth';

type PermissionStatus = { platform: 'health_connect'; granted: string[]; missing: string[] };

const GRANTED_STATUS: PermissionStatus = {
  platform: 'health_connect',
  granted: ['android.permission.health.READ_STEPS'],
  missing: [],
};

const EMPTY_STATUS: PermissionStatus = {
  platform: 'health_connect',
  granted: [],
  missing: ['android.permission.health.READ_STEPS'],
};

const mocks = vi.hoisted(() => ({
  requestPermissions: vi.fn(),
  getGrantedPermissions: vi.fn(),
  listeners: new Set<(state: string) => void>(),
  remove: vi.fn(),
}));

vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
  AppState: {
    currentState: 'active',
    addEventListener: (_event: string, listener: (state: string) => void) => {
      mocks.listeners.add(listener);
      return { remove: mocks.remove };
    },
  },
}));

vi.mock('../../modules/fitpilot-health', () => ({
  default: {
    requestPermissions: mocks.requestPermissions,
    getGrantedPermissions: mocks.getGrantedPermissions,
  },
}));

vi.mock('./api', () => ({
  nutritionClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));

const emitAppState = (state: string) => {
  mocks.listeners.forEach((listener) => listener(state));
};

describe('connectedHealthService.requestPermissions recovery (Android)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.requestPermissions.mockReset();
    mocks.getGrantedPermissions.mockReset();
    mocks.listeners.clear();
    mocks.remove.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves with the native status when the dialog result comes back normally', async () => {
    mocks.requestPermissions.mockResolvedValueOnce(GRANTED_STATUS);

    await expect(connectedHealthService.requestPermissions()).resolves.toEqual(GRANTED_STATUS);
    expect(mocks.getGrantedPermissions).not.toHaveBeenCalled();
    expect(mocks.remove).toHaveBeenCalled();
  });

  it('recovers by re-querying the system when the native promise never settles after granting', async () => {
    // El resultado del activity result se pierde (Activity recreada con el diálogo abierto):
    // la promesa nativa nunca resuelve, pero el usuario sí concedió los permisos.
    mocks.requestPermissions.mockReturnValueOnce(new Promise(() => undefined));
    mocks.getGrantedPermissions.mockResolvedValueOnce(GRANTED_STATUS);

    const pending = connectedHealthService.requestPermissions();
    emitAppState('active');
    await vi.advanceTimersByTimeAsync(1_600);

    await expect(pending).resolves.toEqual(GRANTED_STATUS);
    expect(mocks.remove).toHaveBeenCalled();
  });

  it('does not settle from a foreground recheck that still shows no grants', async () => {
    mocks.requestPermissions.mockReturnValueOnce(new Promise(() => undefined));
    mocks.getGrantedPermissions.mockResolvedValueOnce(EMPTY_STATUS).mockResolvedValueOnce(EMPTY_STATUS);

    let settled = false;
    const pending = connectedHealthService.requestPermissions().then((status) => {
      settled = true;
      return status;
    });

    emitAppState('active');
    await vi.advanceTimersByTimeAsync(1_600);
    expect(settled).toBe(false);

    // El timeout final resuelve con el estado fresco del sistema en vez de colgar la UI.
    await vi.advanceTimersByTimeAsync(120_000);
    await expect(pending).resolves.toEqual(EMPTY_STATUS);
    expect(settled).toBe(true);
  });

  it('propagates a native rejection instead of masking it', async () => {
    mocks.requestPermissions.mockRejectedValueOnce(new Error('native boom'));

    await expect(connectedHealthService.requestPermissions()).rejects.toThrow('native boom');
  });
});
