import { OneSayClient, ERROR_CODES, setCustomEndpoints } from '@onesay/sdk';

// Replace these with the URLs OneSay gave you.
setCustomEndpoints({ controlApi: 'https://YOUR_CONTROL_API_HOST/v1', realtime: 'wss://YOUR_REALTIME_HOST/v1' });
import { SPEC_SHA256, createConsentRequest, decideConsentRequest, normalizeConsentAction } from '@onesay/sdk';
import { createRTCExample, EXAMPLE_LOCALES, EXAMPLE_MESSAGES, exampleLocale } from './sample.mjs';

const byId = id => document.getElementById(id);
const applyLocale = locale => {
  const text = EXAMPLE_MESSAGES[locale];
  document.documentElement.lang = locale; document.title = text.title;
  for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = text[element.dataset.i18n];
  for (const element of document.querySelectorAll('[data-i18n-label]')) element.setAttribute('aria-label', text[element.dataset.i18nLabel]);
  // Only the initial placeholders change; an observation an operation wrote stays.
  for (const element of document.querySelectorAll('[data-i18n-initial]')) {
    if (EXAMPLE_LOCALES.some(value => EXAMPLE_MESSAGES[value][element.dataset.i18nInitial] === element.textContent)) element.textContent = text[element.dataset.i18nInitial];
  }
  for (const link of document.querySelectorAll('[data-locale]')) {
    if (link.dataset.locale === locale) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
  }
};
applyLocale(exampleLocale(location.search, navigator.languages));
// Switching in place keeps the in-memory token and any pending operation.
for (const link of document.querySelectorAll('[data-locale]')) link.addEventListener('click', event => {
  event.preventDefault();
  const url = new URL(location.href); url.searchParams.set('lang', link.dataset.locale);
  history.replaceState(null, '', url); applyLocale(link.dataset.locale);
});
let token = '', pending;
const show = value => { byId('result').textContent = JSON.stringify(value, null, 2); };
const options = { environment: 'custom', tokenProvider: async () => token };
const client = new OneSayClient(options);
const sample = createRTCExample(client, show, state => {
  // Keep asynchronous lifecycle observations separate from operation receipts.
  byId('connection-state').textContent = JSON.stringify(state, null, 2);
}, { environment: options.environment, auth: { tokenProvider: options.tokenProvider }, registryDigest: SPEC_SHA256,
  consent: { normalizeConsentAction, createConsentRequest, decideConsentRequest } });
const operations = Object.freeze(['currentUser', 'prepareConsent', 'decideConsent', 'createRoom', 'createAppSession', 'connect',
  'publishLocalMicrophone', 'mute', 'unmute', 'stopLocalMicrophone', 'listPeers', 'watchPeers', 'setPeerSubscribed',
  'setTrackSubscriptionPermissions', 'enablePlayback', 'sendData', 'receiveData', 'sendText', 'sendBytes', 'receiveStreams',
  'registerRPC', 'callRPC', 'publishDataTrack', 'pushDataTrack', 'stopDataTrack', 'listDataTracks', 'watchDataTracks',
  'nextDataTrackFrame', 'createAgent', 'getAgent', 'stopAgent', 'close']);
for (const operation of operations) {
  const button = document.createElement('button'); button.type = 'button'; button.textContent = operation;
  button.addEventListener('click', () => {
    if (pending) { show({ status: 'operation_pending', note: 'Cancel local waiting or wait for the current operation.' }); return; }
    let input;
    try {
      if (byId('input').value.length > 16384) throw new Error();
      input = JSON.parse(byId('input').value);
      if (!input || Array.isArray(input) || typeof input !== 'object') throw new Error();
    } catch { show({ status: 'invalid_example_input' }); return; }
    const current = new AbortController(); pending = current;
    const signal = AbortSignal.any([current.signal, AbortSignal.timeout(15000)]);
    // Direct invocation preserves the original user gesture for enablePlayback.
    let request;
    try { request = sample[operation](input, { signal, timeoutMs: 15000 }); }
    catch (error) { request = Promise.reject(error); }
    Promise.resolve(request).then(value => show({ operation, status: 'returned',
      observation: typeof value === 'function' ? 'listener_registered_until_close' : value ?? null,
      note: 'Native handoff and accepted intent do not prove delivery, effective stop, or human hearing.' }))
      .catch(error => show({ operation, status: 'failed_or_indeterminate',
        code: ERROR_CODES.includes(error?.code) ? error.code : 'example_operation_failed',
        resourceId: typeof error?.resourceId === 'string' && /^(conn|pub|aexec)_[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(error.resourceId) ? error.resourceId : null,
        note: 'No retry occurred. Reconcile using the original resource and mutation key; Consent requires explicit confirmation.' }))
      .finally(() => { if (pending === current) pending = undefined; if (operation === 'close') token = ''; });
  });
  byId('operations').append(button, document.createTextNode(' '));
}
byId('credential').addEventListener('click', () => {
  token = byId('token').value; byId('token').value = '';
  show({ status: 'short_lived_credential_kept_in_memory_only' });
});
byId('cancel').addEventListener('click', () => { pending?.abort(); });
// Unloading a page is not proof of server revoke or Agent stop. Use explicit
// close/stop first; no unload beacon or privileged cleanup is invented here.
window.addEventListener('pagehide', () => { token = ''; pending?.abort(); });
