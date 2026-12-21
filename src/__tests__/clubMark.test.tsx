// @ts-expect-error react-dom 在這個專案沒有型別宣告，只用來在測試裡把元件轉成字串
import { renderToStaticMarkup } from 'react-dom/server';

import { ClubCircle, ClubHeaderTitle } from '@/components/club-mark';

jest.mock('react-native', () => jest.requireActual('react-native-web'));
jest.mock('expo-image', () => ({ Image: ({ source }: { source: { uri: string } }) => <img src={source.uri} alt="" /> }));
jest.mock('@/theme/ThemeProvider', () => ({
  useTheme: () => ({ colors: jest.requireActual('@/theme/palette').lightPalette }),
}));

const URL = 'https://x.test/logo.png';

describe('ClubHeaderTitle', () => {
  it('shows only the logo when the club has one, and still reads the name aloud', () => {
    const html = renderToStaticMarkup(<ClubHeaderTitle name="Lausanne Mariners" url={URL} />);
    expect(html).toContain(URL);
    expect(html).toContain('aria-label="Lausanne Mariners"');
    expect(html).not.toContain('>Lausanne Mariners<');
  });
  it('shows the club name when there is no logo', () => {
    const html = renderToStaticMarkup(<ClubHeaderTitle name="Geneva Dragon" url={null} />);
    expect(html).toContain('>Geneva Dragon<');
    expect(html).not.toContain('<img');
  });
});

describe('ClubHeaderTitle with a long name', () => {
  it('limits its width so the bell is not pushed off screen', () => {
    const html = renderToStaticMarkup(<ClubHeaderTitle name="Association Lausannoise de Baseball et Softball" url={null} />);
    expect(html).toMatch(/max-width:/);
  });
});

describe('ClubCircle', () => {
  it('shows the logo when there is one', () => {
    expect(renderToStaticMarkup(<ClubCircle name="Lausanne Mariners" url={URL} size={76} rowSize={56} />)).toContain(URL);
  });
  it('shows the first letter when there is no logo', () => {
    expect(renderToStaticMarkup(<ClubCircle name="geneva" url={null} size={48} rowSize={32} />)).toContain('>G<');
  });
});
