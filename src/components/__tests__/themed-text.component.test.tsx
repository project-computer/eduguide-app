import { render, screen } from '@testing-library/react-native';

import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';

describe('ThemedText', () => {
  it('renders its children with the default theme color and type style', async () => {
    await render(<ThemedText>Hello theme</ThemedText>);

    const text = screen.getByText('Hello theme');
    expect(text).toBeOnTheScreen();
    expect(text).toHaveStyle({ color: Colors.light.text, fontSize: 16 });
  });

  it('applies the requested theme color and type', async () => {
    await render(
      <ThemedText type="subtitle" themeColor="textSecondary">
        Library
      </ThemedText>,
    );

    const text = screen.getByText('Library');
    expect(text).toHaveStyle({ color: Colors.light.textSecondary, fontSize: 32 });
  });

  it('forwards accessibility props and lets a style override the theme', async () => {
    await render(
      <ThemedText
        accessibilityRole="header"
        accessibilityLabel="Courses header"
        style={{ color: '#123456' }}>
        Courses
      </ThemedText>,
    );

    const text = screen.getByRole('header', { name: 'Courses header' });
    expect(text).toHaveStyle({ color: '#123456' });
  });
});
