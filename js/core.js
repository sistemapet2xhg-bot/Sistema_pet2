// Núcleo compartilhado: conexão com Supabase e utilidades de interface.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export const CFG = window.PETAGENDA_CONFIG || {};

if (!CFG.SUPABASE_URL || CFG.SUPABASE_URL.includes('SEU-PROJETO')) {
  document.addEventListener('DOMContentLoaded', () => {
    document.body.insertAdjacentHTML('afterbegin',
      '<div class="aviso-config">Configure o arquivo <b>js/config.js</b> com a URL e a chave do seu projeto Supabase.</div>');
  });
}

export const sb = createClient(CFG.SUPABASE_URL || 'https://exemplo.supabase.co', CFG.SUPABASE_ANON_KEY || 'x');

export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const moeda = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const hora = d => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
export const dataBR = d => new Date(d + (String(d).length === 10 ? 'T12:00:00' : '')).toLocaleDateString('pt-BR');

export function hojeISO(d = new Date()) {
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export function soNumeros(t) { return String(t || '').replace(/\D/g, ''); }

export function linkWhats(tel, msg) {
  let n = soNumeros(tel);
  if (n.length === 10 || n.length === 11) n = '55' + n;
  return `https://wa.me/${n}?text=${encodeURIComponent(msg || '')}`;
}

export function toast(msg, tipo = 'ok') {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = `toast ${tipo}`;
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

// Modal simples: abre um formulário e resolve com os dados (ou null se cancelar)
export function modal(titulo, htmlCorpo, { botao = 'Salvar', onOpen } = {}) {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-fundo';
    wrap.innerHTML = `
      <form class="modal" novalidate>
        <div class="modal-topo"><h3>${esc(titulo)}</h3><button type="button" class="x" aria-label="Fechar">×</button></div>
        <div class="modal-corpo">${htmlCorpo}</div>
        <div class="modal-rodape">
          <button type="button" class="btn sec cancelar">Cancelar</button>
          ${botao ? `<button type="submit" class="btn">${esc(botao)}</button>` : ''}
        </div>
      </form>`;
    document.body.appendChild(wrap);
    const form = $('form', wrap);
    const fechar = v => { wrap.remove(); resolve(v); };
    $('.x', wrap).onclick = () => fechar(null);
    $('.cancelar', wrap).onclick = () => fechar(null);
    wrap.addEventListener('click', e => { if (e.target === wrap) fechar(null); });
    form.onsubmit = e => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      fechar(Object.fromEntries(new FormData(form).entries()));
    };
    onOpen?.(form);
    setTimeout(() => $('input,select,textarea', form)?.focus(), 50);
  });
}

export function confirmar(msg) {
  return modal('Confirmar', `<p>${esc(msg)}</p>`, { botao: 'Sim, confirmar' }).then(r => r !== null);
}

export function aplicarCor(cor) {
  if (cor) document.documentElement.style.setProperty('--cor', cor);
}
