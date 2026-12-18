import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

const mockRpc = jest.fn();
const mockAuthSignOut = jest.fn(async (_o?: unknown) => ({ error: null }));
let mockUserId: string | null = 'user-a';
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...a),
    auth: {
      signOut: (o?: unknown) => mockAuthSignOut(o),
      getSession: async () => ({ data: { session: mockUserId ? { user: { id: mockUserId } } : null } }),
    },
  },
}));

// eslint-disable-next-line import/first
import { deleteMyAccount, disablePush, pushSwitchedOff, releaseStaleToken, signOut } from '@/lib/push';

beforeEach(async () => {
  await AsyncStorage.clear();
  mockRpc.mockReset();
  mockAuthSignOut.mockClear();
  mockUserId = 'user-a';
});

describe('signing out', () => {
  it('unregisters the token and signs out on this phone even when offline', async () => {
    await AsyncStorage.setItem('clubize.pushToken', 'tok');
    mockRpc.mockResolvedValue({ error: null });
    await signOut();
    expect(mockRpc).toHaveBeenCalledWith('unregister_push_token', { p_token: 'tok' });
    expect(await AsyncStorage.getItem('clubize.pushToken')).toBeNull();
    expect(await AsyncStorage.getItem('clubize.pushStale')).toBeNull();
    expect(mockAuthSignOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('keeps each user\'s push choice: off for A stays off for A, not for B', async () => {
    mockRpc.mockResolvedValue({ error: null });
    await disablePush();
    expect(await pushSwitchedOff()).toBe(true);
    await signOut();
    mockUserId = 'user-b';
    expect(await pushSwitchedOff()).toBe(false);
    mockUserId = 'user-a';
    expect(await pushSwitchedOff()).toBe(true);
  });

  it('remembers the token to release later when the phone is offline', async () => {
    await AsyncStorage.setItem('clubize.pushToken', 'tok');
    mockRpc.mockResolvedValue({ error: { message: 'Network request failed' } });
    await signOut();
    expect(await AsyncStorage.getItem('clubize.pushStale')).toBe('tok');
    expect(mockAuthSignOut).toHaveBeenCalled();
  });

  it('releases a remembered token at the next sign-in', async () => {
    await AsyncStorage.setItem('clubize.pushStale', 'tok');
    mockRpc.mockResolvedValue({ error: null });
    await releaseStaleToken();
    expect(mockRpc).toHaveBeenCalledWith('release_push_token', { p_token: 'tok' });
    expect(await AsyncStorage.getItem('clubize.pushStale')).toBeNull();
  });

  it('keeps the remembered token when releasing fails', async () => {
    await AsyncStorage.setItem('clubize.pushStale', 'tok');
    mockRpc.mockResolvedValue({ error: { message: 'offline' } });
    await releaseStaleToken();
    expect(await AsyncStorage.getItem('clubize.pushStale')).toBe('tok');
  });
});

describe('deleting the account', () => {
  it('deletes on the server, then clears push data on the phone and signs out', async () => {
    mockRpc.mockResolvedValue({ error: null });
    await disablePush();
    await AsyncStorage.setItem('clubize.pushToken', 'tok');
    await deleteMyAccount();
    expect(mockRpc).toHaveBeenCalledWith('delete_my_account');
    expect(await AsyncStorage.getItem('clubize.pushToken')).toBeNull();
    expect(await pushSwitchedOff()).toBe(false);
    expect(mockAuthSignOut).toHaveBeenCalled();
  });

  it('throws and stays signed in when the server refuses', async () => {
    mockRpc.mockResolvedValue({ error: { message: 'boom' } });
    await expect(deleteMyAccount()).rejects.toThrow('boom');
    expect(mockAuthSignOut).not.toHaveBeenCalled();
  });
});
