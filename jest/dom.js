// 讓測試能實際點按畫面：jest-expo 的環境不能直接換成 jsdom，所以只把需要的 DOM 物件放到全域。
// 必須在 react-dom 之前載入。
const { JSDOM } = require('jsdom');

const { window } = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost', pretendToBeVisual: true });
for (const k of ['document', 'location', 'history', 'HTMLElement', 'HTMLIFrameElement', 'Element', 'ShadowRoot', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'getComputedStyle', 'MutationObserver']) {
  Object.defineProperty(globalThis, k, { value: window[k], configurable: true, writable: true });
}
globalThis.addEventListener ??= window.addEventListener.bind(window);
globalThis.removeEventListener ??= window.removeEventListener.bind(window);
globalThis.matchMedia ??= () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
