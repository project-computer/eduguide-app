const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// expo-sqlite ships its web worker as a wasm module; Metro only bundles it when
// wasm is treated as an asset.
config.resolver.assetExts.push('wasm');

module.exports = config;
