// For the type check only (tsconfig.plugins.json): the plug-ins read the page's elements without saying which kind each
// one is (an event's target, what querySelector finds), so the fields they use are known on every element here.
interface EventTarget {
  closest(selector: string): HTMLElement | null;
  matches(selector: string): boolean;
  tagName: string;
  value: any;
}
interface Event {
  detail: any;
  key: string;
}
interface Element {
  onclick: any;
  onchange: any;
  checked: any;
  files: any;
  hidden: any;
  dataset: DOMStringMap;
  click(): void;
}
interface HTMLElement {
  dnFold: any; // bar-more.js: the fold this box is in
  _to: any; // stage.js: a timer
}
interface HTMLCanvasElement {
  bit: any; // the wildlife masks: the canvas's number in the set
}
declare module '*.woff2' { // the build gives the file's address
  const url: string;
  export default url;
}
