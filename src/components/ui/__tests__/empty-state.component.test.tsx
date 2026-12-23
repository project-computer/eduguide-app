import { fireEvent, render, screen } from '@testing-library/react-native';

import { EmptyState } from '../empty-state';

describe('EmptyState', () => {
  it('renders the title and description', async () => {
    await render(<EmptyState title="No notebooks yet" description="Create your first notebook." />);

    expect(screen.getByText('No notebooks yet')).toBeOnTheScreen();
    expect(screen.getByText('Create your first notebook.')).toBeOnTheScreen();
  });

  it('omits the description when it is not provided', async () => {
    await render(<EmptyState title="No notebooks yet" />);

    expect(screen.queryByText('Create your first notebook.')).not.toBeOnTheScreen();
  });

  it('renders the action and fires it on press', async () => {
    const onPress = jest.fn();
    await render(<EmptyState title="Empty" action={{ label: 'New notebook', onPress }} />);

    fireEvent.press(screen.getByRole('button', { name: 'New notebook' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
