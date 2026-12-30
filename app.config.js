// Configuração dinâmica: parte do app.json e ajusta-o conforme a variante.
// A versão "preview" (independente, com o código lá dentro) tem outro identificador,
// para poder ficar instalada ao lado da app de desenvolvimento.
module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== 'preview') return config;
  return {
    ...config,
    name: 'Wayfinder (beta)',
    scheme: 'wayfinder-preview',
    android: { ...config.android, package: 'com.wayfinder.app.preview' },
    ios: { ...config.ios, bundleIdentifier: 'com.wayfinder.app.preview' },
  };
};
