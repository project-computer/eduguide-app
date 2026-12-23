import { fireEvent, render, screen } from '@testing-library/react-native';

import { ThemedText } from '@/components/themed-text';
import { Collapsible } from '@/components/ui/collapsible';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

describe('Collapsible', () => {
  it('keeps its content hidden until the heading is pressed', async () => {
    await render(
      <Collapsible title="File-based routing">
        <ThemedText>Routes live in src/app</ThemedText>
      </Collapsible>,
    );

    expect(screen.queryByText('Routes live in src/app')).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByText('File-based routing'));

    expect(screen.getByText('Routes live in src/app')).toBeOnTheScreen();
  });

  it('hides the content again on a second press', async () => {
    await render(
      <Collapsible title="Animations">
        <ThemedText>FadeIn animates the content</ThemedText>
      </Collapsible>,
    );

    await fireEvent.press(screen.getByText('Animations'));
    expect(screen.getByText('FadeIn animates the content')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Animations'));
    expect(screen.queryByText('FadeIn animates the content')).not.toBeOnTheScreen();
  });
});
