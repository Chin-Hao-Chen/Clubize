import { act } from 'react';
import { AppState, Text } from 'react-native';
import { createRoot, type Root } from 'test-renderer';

import { AuthProvider, useAuth } from '@/lib/auth';

type Listener = (event: string, session: unknown) => void;
const mockListeners = new Set<Listener>();
let mockSession: unknown;
const mockRefresh = jest.fn();

jest.mock('@/lib/auth-link', () => ({ useAuthLinkListener: () => {} }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: mockSession } }),
      onAuthStateChange: (l: Listener) => {
        mockListeners.add(l);
        return { data: { subscription: { unsubscribe: () => mockListeners.delete(l) } } };
      },
      refreshSession: () => mockRefresh(),
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
  },
}));

const sessionOf = (email: string, new_email?: string) => ({ user: { id: 'u1', email, new_email } });
function Probe() {
  return <Text>{useAuth().session?.user.email}</Text>;
}

let root: Root;
const shown = () => root.container.queryAll((e) => e.type === 'Text').map((e) => e.children.join('')).join('');
let onAppState: ((s: string) => void)[] = [];
const comeBack = () => act(async () => onAppState.forEach((f) => f('active')));
const show = async (session: unknown) => {
  mockSession = session;
  await act(async () => root.render(<AuthProvider><Probe /></AuthProvider>));
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  onAppState = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, f: (s: string) => void) => {
    onAppState.push(f);
    return { remove: () => { onAppState = onAppState.filter((x) => x !== f); } };
  }) as never);
  mockRefresh.mockImplementation(async () => {
    mockListeners.forEach((l) => l('TOKEN_REFRESHED', sessionOf('new@x.com')));
    return { data: {}, error: null };
  });
  root = createRoot();
});
afterEach(() => act(async () => root.unmount()));

test('等待確認新 Email 時，回到 App 會換成新的 Email，之後不再重讀', async () => {
  await show(sessionOf('old@x.com', 'new@x.com'));
  expect(shown()).toBe('old@x.com');
  await comeBack();
  expect(shown()).toBe('new@x.com');
  await comeBack();
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});

test('沒有等待確認時，回到 App 不重讀帳號', async () => {
  await show(sessionOf('old@x.com'));
  await comeBack();
  expect(mockRefresh).not.toHaveBeenCalled();
});
