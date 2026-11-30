import messages from '../../locale/settings.codearts.json';

export const LOCALE_MESSAGES = messages ?? { zh: {}, en: {} };
globalThis.__dshCodeArtsLocale = (LOCALE_MESSAGES as any).zh ?? {};
export default LOCALE_MESSAGES;
