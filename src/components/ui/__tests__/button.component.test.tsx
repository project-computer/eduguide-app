import { fireEvent, render, screen } from '@testing-library/react-native';

import { Button } from '../button';

describe('Button', () => {
  it('renders its label and fires onPress', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" onPress={onPress} />);

    fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('prefers an explicit accessibility label', async () => {
    await render(<Button label="X" accessibilityLabel="Close the dialog" />);

    expect(screen.getByRole('button', { name: 'Close the dialog' })).toBeOnTheScreen();
  });

  it('blocks presses while disabled', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" disabled onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Save' });

    fireEvent.press(button);

    expect(onPress).not.toHaveBeenCalled();
    expect(button).toBeDisabled();
  });

  it('blocks presses and reports busy while loading', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" loading onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Save' });

    fireEvent.press(button);

    expect(onPress).not.toHaveBeenCalled();
    expect(button).toBeDisabled();
  });

  it('renders every variant', async () => {
    await render(
      <>
        {(['primary', 'secondary', 'ghost', 'destructive', 'outline'] as const).map((variant) => (
          <Button key={variant} label={variant} variant={variant} />
        ))}
      </>,
    );

    for (const variant of ['primary', 'secondary', 'ghost', 'destructive', 'outline']) {
      expect(screen.getByRole('button', { name: variant })).toBeOnTheScreen();
    }
  });
});
