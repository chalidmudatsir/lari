export const $ = (id) => document.getElementById(id);

export const formatTime = (seconds) => {
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60), c = Math.floor((seconds * 100) % 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
};

export const element = (tag, { text, className, color } = {}, ...children) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (className) e.className = className;
  if (color) e.style.background = color;
  e.append(...children);
  return e;
};
