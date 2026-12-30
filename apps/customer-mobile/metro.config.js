const { getSentryExpoConfig } = require("@sentry/react-native/metro");

// La grabación de Sentry para la web no se usa: sin esto igual viaja dentro de la app. No sumar
// `includeWebFeedback: false`: en Windows el SDK lo saca a medias y la app se cierra al abrir.
module.exports = getSentryExpoConfig(__dirname, { includeWebReplay: false });
