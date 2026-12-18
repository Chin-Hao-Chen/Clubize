import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

const mockRpc = jest.fn();
const mockAuthSignOut = jest.fn(async () => ({ error: null }));
jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...a: unknown[]) => mockRpc(...a), auth: { signOut: () => mockAuthSignOut() } },
}));

// eslint-disable-next-line import/first
import { deleteMyAccount, releaseStaleToken, signOut } from '@/lib/push';

beforeEach(async () => {
  await AsyncStorage.clear();
  mockRpc.mockReset();
  mockAuthSignOut.mockClear();
});

describe('signing out', () => {
  it('unregisters the token and forgets the push choice for the next user', async () => {
    await AsyncStorage.multiSet([['clubize.pushToken', 'tok'], ['clubize.push', 'off']]);
    mockRpc.mockResolvedValue({ error: null });
    await signOut();
    expect(mockRpc).toHaveBeenCalledWith('unregister_push_token', { p_token: 'tok' });
    expect(await AsyncStorage.getItem('clubize.push')).toBeNull();
    expect(await AsyncStorage.getItem('clubize.pushToken')).toBeNull();
    expect(await AsyncStorage.getItem('clubize.pushStale')).toBeNull();
    expect(mockAuthSignOut).toHaveBeenCalled();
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
    await AsyncStorage.multiSet([['clubize.pushToken', 'tok'], ['clubize.push', 'off']]);
    mockRpc.mockResolvedValue({ error: null });
    await deleteMyAccount();
    expect(mockRpc).toHaveBeenCalledWith('delete_my_account');
    expect(await AsyncStorage.getItem('clubize.pushToken')).toBeNull();
    expect(await AsyncStorage.getItem('clubize.push')).toBeNull();
    expect(mockAuthSignOut).toHaveBeenCalled();
  });

  it('throws and stays signed in when the server refuses', async () => {
    mockRpc.mockResolvedValue({ error: { message: 'boom' } });
    await expect(deleteMyAccount()).rejects.toThrow('boom');
    expect(mockAuthSignOut).not.toHaveBeenCalled();
  });
});
