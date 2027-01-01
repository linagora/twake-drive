module.exports = {
  roots: ['<rootDir>/src', '<rootDir>/plugins'],
  setupFiles: ['<rootDir>/jestHelpers/setup.js'],
  setupFilesAfterEnv: ['<rootDir>/jestHelpers/setupFilesAfterEnv.js'],
  moduleFileExtensions: ['js', 'jsx', 'ts', 'tsx', 'json', 'styl'],
  moduleNameMapper: {
    '.(png|gif|jpe?g)$': '<rootDir>/jestHelpers/mocks/fileMock.js',
    'illu-folder-empty-space\\.svg$':
      '<rootDir>/jestHelpers/mocks/folderEmptySpaceIllustrationMock.js',
    'illu-folder-empty\\.svg$':
      '<rootDir>/jestHelpers/mocks/folderEmptyIllustrationMock.js',
    'icon-twake-docs\\.svg$':
      '<rootDir>/jestHelpers/mocks/iconTwakeDocsMock.js',
    '.svg$': '<rootDir>/jestHelpers/mocks/iconMock.js',
    '^@excalidraw/excalidraw$': '<rootDir>/jestHelpers/mocks/excalidrawMock.js',
    '^lottie-react$': '<rootDir>/jestHelpers/mocks/lottieReactMock.js',
    '\\?raw$': '<rootDir>/jestHelpers/mocks/svgRawMock.js',
    '.styl$': 'identity-obj-proxy',
    '\\.(css|less)$': 'identity-obj-proxy',
    '^locales/.*': '<rootDir>/src/locales/en.json',
    '^models(.*)': '<rootDir>/src/models$1',
    '^sharing(.*)': '<rootDir>/src/sharing$1',
    '^authentication(.*)': '<rootDir>/src/authentication$1',
    '^viewer(.*)': '<rootDir>/src/viewer$1',
    '^react-cozy-helpers(.*)': '<rootDir>/src/lib/react-cozy-helpers$1',
    '^components(.*)': '<rootDir>/src/components$1',
    '^hooks(.*)': '<rootDir>/src/hooks$1',
    '^test(.*)': '<rootDir>/test/$1',
    '^lib(.*)': '<rootDir>/src/lib$1',
    '^cozy-client$': 'cozy-client/dist/index.js',
    '^react-redux': '<rootDir>/node_modules/react-redux',
    '^cozy-ui/react(.*)$': '<rootDir>/node_modules/cozy-ui/transpiled/react$1',
    '^config/(.*)': '<rootDir>/src/config/$1',
    '^constants/(.*)': '<rootDir>/src/constants/$1',
    '^modules/(.*)': '<rootDir>/src/modules/$1',
    '^queries(.*)': '<rootDir>/src/queries$1',
    '^@/(.*)$': '<rootDir>/src/$1'
  },
  clearMocks: true,
  transform: {
    '\\.(js|jsx|mjs)$': [
      '@swc/jest',
      {
        jsc: {
          experimental: {
            plugins: [['@swc-contrib/mut-cjs-exports', {}]]
          },
          parser: {
            jsx: true
          }
        }
      }
    ],
    '\\.(ts|tsx)$': [
      '@swc/jest',
      {
        jsc: {
          experimental: {
            plugins: [['@swc-contrib/mut-cjs-exports', {}]]
          },
          parser: {
            syntax: 'typescript',
            tsx: true
          },
          transform: {
            react: {
              runtime: 'automatic'
            }
          }
        }
      }
    ],
    '^.+\\.webapp$': '<rootDir>/test/jestLib/json-transformer.js'
  },
  transformIgnorePatterns: [
    'node_modules/(?!cozy-ui|cozy-sharing|cozy-viewer|cozy-search|cozy-bar|cozy-devtools|marked|react-dnd|react-dnd-html5-backend|dnd-core|@react-dnd|pdfjs-dist|@linagora/twake-embed|mime/)',
    'jest-runner'
  ],
  testEnvironment: '<rootDir>/jestHelpers/jsdomEnvironment.js',
  testEnvironmentOptions: {
    url: 'http://cozy.localhost:8080/'
  },
  testMatch: ['**/(*.)(spec|test).[jt]s?(x)'],
  reporters: ['default', '<rootDir>/jestHelpers/ConsoleUsageReporter.js']
}
