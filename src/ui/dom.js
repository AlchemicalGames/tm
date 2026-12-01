// Tiny helpers for building page elements without a framework.

/**
 * Create an element. `props` may hold text, class, attributes (attrs: {...}), data values
 * (data: {...}) and event listeners (on: {...}); `children` are elements or strings.
 */
export function el(tag, props = {}, children = []) {
  const element = document.createElement(tag);
  if (props.text !== undefined) element.textContent = props.text;
  if (props.class) element.className = props.class;
  if (props.id) element.id = props.id;
  for (const [name, value] of Object.entries(props.attrs || {})) element.setAttribute(name, value);
  for (const [name, value] of Object.entries(props.data || {})) element.dataset[name] = value;
  for (const [name, listener] of Object.entries(props.on || {})) element.addEventListener(name, listener);
  for (const child of children) element.append(child);
  return element;
}

export function clear(element) {
  element.replaceChildren();
  return element;
}
