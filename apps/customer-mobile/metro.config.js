const { getSentryExpoConfig } = require("@sentry/react-native/metro");

// La grabación de Sentry para la web no se usa: sin esto igual viaja dentro de la app. No sumar
// `includeWebFeedback: false`: en Windows el SDK lo saca a medias y la app se cierra al abrir.
const config = getSentryExpoConfig(__dirname, { includeWebReplay: false });

// Solo en desarrollo: Expo Go en Android corta la descarga por partes («Something went wrong», con
// `ProtocolException: Expected leading [0-9a-fA-F]` en el registro). Sin `multipart` la recibe entera.
const enhance = config.server?.enhanceMiddleware;
config.server = {
  ...config.server,
  enhanceMiddleware: (middleware, server) => {
    const next = enhance ? enhance(middleware, server) : middleware;
    return (req, res, done) => {
      if (req.url?.includes(".bundle") && req.headers.accept?.includes("multipart/mixed")) req.headers.accept = "*/*";
      return next(req, res, done);
    };
  },
};

module.exports = config;
