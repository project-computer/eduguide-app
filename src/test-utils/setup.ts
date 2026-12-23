// @testing-library/react-native v14 registers its Jest matchers as a side
// effect of being imported, so importing it here makes them available to every
// component test without an extra extend-expect entry point.
import '@testing-library/react-native';
import { setUpTests } from 'react-native-reanimated';

// Reanimated's Jest utilities mock the animation runtime; the matching Jest
// resolver is configured in jest.config.js.
setUpTests();
