import { fireEvent, render, screen } from '@testing-library/react-native';

import { ThemedText } from '@/components/themed-text';

import { ContinueCard } from '../components/continue-card';

describe('ContinueCard', () => {
  it('renders the copy and fires the action', async () => {
    const onAction = jest.fn();
    await render(
      <ContinueCard
        eyebrow="Continue learning"
        title="Mechanics 1"
        actionLabel="Continue"
        onAction={onAction}>
        <ThemedText type="label">40% complete</ThemedText>
      </ContinueCard>,
    );

    expect(screen.getByText('Continue learning')).toBeOnTheScreen();
    expect(screen.getByText('Mechanics 1')).toBeOnTheScreen();
    expect(screen.getByText('40% complete')).toBeOnTheScreen();

    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));

    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('does not repeat the eyebrow when it matches the title', async () => {
    await render(<ContinueCard title="Mechanics 1" actionLabel="Continue" onAction={jest.fn()} />);

    expect(screen.getAllByText('Mechanics 1')).toHaveLength(1);
  });

  it('blocks the action while busy', async () => {
    const onAction = jest.fn();
    await render(
      <ContinueCard title="Mechanics 1" actionLabel="Continue" busy onAction={onAction} />,
    );

    const button = screen.getByRole('button', { name: 'Continue' });
    fireEvent.press(button);

    expect(onAction).not.toHaveBeenCalled();
    expect(button).toBeDisabled();
  });
});
