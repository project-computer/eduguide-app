/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // Resolve the web implementations of Reanimated and Worklets under Jest
  // instead of the native ones, as their testing setup requires.
  resolver: 'react-native-reanimated/jest/resolver',
  testMatch: ['<rootDir>/src/**/*.component.test.tsx'],
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/android/', '<rootDir>/ios/'],
  setupFilesAfterEnv: ['<rootDir>/src/test-utils/setup.ts'],
  moduleNameMapper: {
    '\\.css$': '<rootDir>/src/test-utils/style-mock.ts',
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  clearMocks: true,
};
