import { render, screen } from '@testing-library/react-native';

import { ProgressBar } from '../progress-bar';

describe('ProgressBar', () => {
  it('exposes its value to assistive tech', async () => {
    await render(<ProgressBar value={40} accessibilityLabel="Course progress" />);

    const bar = screen.getByRole('progressbar', { name: 'Course progress' });
    expect(bar).toBeOnTheScreen();
    expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 40 });
  });

  it('clamps values above 100', async () => {
    await render(<ProgressBar value={140} accessibilityLabel="Overflow" />);

    expect(screen.getByRole('progressbar', { name: 'Overflow' }).props.accessibilityValue).toEqual(
      { min: 0, max: 100, now: 100 },
    );
  });

  it('clamps negative and non-finite values to zero', async () => {
    await render(
      <>
        <ProgressBar value={-10} accessibilityLabel="Negative" />
        <ProgressBar value={Number.NaN} accessibilityLabel="Not a number" />
      </>,
    );

    expect(screen.getByRole('progressbar', { name: 'Negative' }).props.accessibilityValue).toEqual(
      { min: 0, max: 100, now: 0 },
    );
    expect(
      screen.getByRole('progressbar', { name: 'Not a number' }).props.accessibilityValue,
    ).toEqual({ min: 0, max: 100, now: 0 });
  });
});
