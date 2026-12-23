import { fireEvent, render, screen } from '@testing-library/react-native';

import { Input } from '../input';

describe('Input', () => {
  it('forwards typed text', async () => {
    const onChangeText = jest.fn();
    await render(<Input accessibilityLabel="Email" onChangeText={onChangeText} />);

    fireEvent.changeText(screen.getByLabelText('Email'), 'student@example.com');

    expect(onChangeText).toHaveBeenCalledWith('student@example.com');
  });

  it('keeps the caller accessibility state when read-only', async () => {
    await render(<Input accessibilityLabel="Email" editable={false} />);

    expect(screen.getByLabelText('Email')).toBeDisabled();
  });

  it('accepts multiline content', async () => {
    const onChangeText = jest.fn();
    await render(<Input accessibilityLabel="Notes" multiline onChangeText={onChangeText} />);

    fireEvent.changeText(screen.getByLabelText('Notes'), 'line one\nline two');

    expect(onChangeText).toHaveBeenCalledWith('line one\nline two');
  });

  it('lets the caller style win over the defaults', async () => {
    await render(<Input accessibilityLabel="Email" style={{ borderRadius: 2 }} />);

    expect(screen.getByLabelText('Email')).toHaveStyle({ borderRadius: 2 });
  });
});
