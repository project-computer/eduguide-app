import { fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n/config';

import { SubmitConfirmModal } from '../components/submit-confirm-modal';

// The React Native Jest mock of `Modal` only mounts its content once per test
// file, so this file renders one modal (the partial-answers state). The other
// states are covered by `describeSubmitProgress` in state.test.ts.
describe('SubmitConfirmModal', () => {
  it('shows answered and missing counts and keeps both actions available', async () => {
    const onStay = jest.fn();
    const onGo = jest.fn();
    await render(
      <SubmitConfirmModal
        visible
        totalQuestions={5}
        unanswered={[2, 4]}
        isSubmitting={false}
        onStay={onStay}
        onGo={onGo}
      />,
    );

    expect(screen.getByText('ส่งคำตอบไหม?')).toBeOnTheScreen();
    expect(screen.getByText('ตอบแล้ว 3 จาก 5 ข้อ')).toBeOnTheScreen();
    expect(screen.getByText('ยังไม่ได้ตอบ ข้อ 2, 4')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'กลับไปทำต่อ' }));
    expect(onStay).toHaveBeenCalledTimes(1);
    expect(onGo).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'ส่งเลย' }));
    expect(onGo).toHaveBeenCalledTimes(1);
  });
});
