// On-screen layer: title, captions (word-highlight with <y>), big text, flash/fade, end card. Pure DOM over the canvas.
const CSS = `
.vs-cap{position:absolute;left:36px;right:36px;text-align:center;font-family:Montserrat,Arial,sans-serif;font-weight:900;color:#fff;-webkit-text-stroke:10px #000;paint-order:stroke fill;line-height:1.15;opacity:0;pointer-events:none}
.vs-cap .y{color:#ffd400}
.vs-title{top:110px;font-size:50px}.vs-sub{top:930px;font-size:46px}
.vs-big{top:470px;font-size:112px;color:#ffd400;-webkit-text-stroke:14px #000}
.vs-big small{display:block;font-size:44px;color:#fff;-webkit-text-stroke:9px #000;margin-top:8px}
.vs-fill{position:absolute;inset:0;opacity:0;pointer-events:none}
.vs-end{position:absolute;left:0;right:0;top:470px;text-align:center;opacity:0;font-family:Montserrat,Arial,sans-serif;font-weight:900;pointer-events:none}
.vs-end .a{font-size:78px;color:#ffd400;-webkit-text-stroke:12px #000;paint-order:stroke fill}
.vs-end .b{font-size:42px;color:#fff;-webkit-text-stroke:9px #000;paint-order:stroke fill;margin-top:10px}
.vs-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 55%,rgba(0,0,0,.38) 100%)}`;
export function createUI(root) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const mk = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; root.appendChild(d); return d; };
  const vig = mk('vs-vig'), title = mk('vs-cap vs-title'), big = mk('vs-cap vs-big'), sub = mk('vs-cap vs-sub'), end = mk('vs-end', '<div class="a"></div><div class="b"></div>');
  const flash = mk('vs-fill'); flash.style.background = '#fff'; const black = mk('vs-fill'); black.style.background = '#000';
  const y = s => (s || '').replace(/<y>/g, '<span class="y">').replace(/<\/y>/g, '</span>');
  const set = (el, html) => { if (el._h !== html) { el.innerHTML = html; el._h = html; } };
  return {
    reset() { Object.assign(this, { title: '', titleOp: 0, sub: null, big: '', bigOp: 0, bigY: 470, flash: 0, black: 0, endA: '', endB: '', endOp: 0 }); },
    apply() { set(title, y(this.title)); title.style.opacity = this.titleOp; set(sub, y(this.sub || '')); sub.style.opacity = this.sub ? 1 : 0;
      set(big, y(this.big)); big.style.opacity = this.bigOp; big.style.top = this.bigY + 'px'; flash.style.opacity = this.flash; black.style.opacity = this.black;
      set(end.children[0], this.endA); set(end.children[1], this.endB); end.style.opacity = this.endOp; },
  };
}
