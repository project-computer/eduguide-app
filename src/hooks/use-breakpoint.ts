import { useWindowDimensions } from 'react-native';

import { resolveBreakpoint, type Breakpoint } from '@/theme/responsive';

/** Chooses the tablet or compact layout for the current window width. */
export const useBreakpoint = (): Breakpoint => {
  const { width } = useWindowDimensions();
  return resolveBreakpoint(width);
};
