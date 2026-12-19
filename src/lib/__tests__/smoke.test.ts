import { Colors } from '@/constants/theme';

test('草野球配色', () => {
  expect(Colors.light.lamp).toBe('#F2B134');
  expect(Colors.light.background).toBe('#F2F2F2');
  expect(Colors.dark.background).toBe('#0A0A0A');
});
