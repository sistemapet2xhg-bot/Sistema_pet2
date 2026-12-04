import { sb, CFG, $, $$ } from './core.js';

$('#nomeSistema').textContent = CFG.NOME_SISTEMA || 'PetAgenda';
document.title = `Entrar — ${CFG.NOME_SISTEMA || 'PetAgenda'}`;

let aba = 'entrar';
const msg = (t, tipo = 'erro') => { const m = $('#msg'); m.textContent = t; m.className = `msg ${tipo}`; };

// Se já está logado, vai direto para o painel
sb.auth.getSession().then(({ data }) => { if (data.session) location.href = 'app.html'; });

$$('.abas button').forEach(b => b.onclick = () => {
  aba = b.dataset.aba;
  $$('.abas button').forEach(x => x.classList.toggle('ativa', x === b));
  $('#btnAuth').textContent = aba === 'entrar' ? 'Entrar' : 'Criar minha conta grátis';
  $('#senha').autocomplete = aba === 'entrar' ? 'current-password' : 'new-password';
  msg('');
});

$('#formAuth').onsubmit = async e => {
  e.preventDefault();
  const email = $('#email').value.trim();
  const password = $('#senha').value;
  const btn = $('#btnAuth');
  btn.disabled = true;
  try {
    if (aba === 'entrar') {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      location.href = 'app.html';
    } else {
      const { data, error } = await sb.auth.signUp({
        email, password,
        options: { emailRedirectTo: new URL('app.html', location.href).href }
      });
      if (error) throw error;
      if (data.session) location.href = 'app.html';
      else msg('Conta criada! Confira seu e-mail para confirmar o cadastro e depois entre.', 'ok');
    }
  } catch (err) {
    const t = String(err.message || err);
    msg(t.includes('Invalid login') ? 'E-mail ou senha incorretos.'
      : t.includes('already registered') ? 'Este e-mail já tem conta. Use "Entrar".'
      : t);
  } finally { btn.disabled = false; }
};

$('#esqueci').onclick = async e => {
  e.preventDefault();
  const email = $('#email').value.trim();
  if (!email) return msg('Digite seu e-mail acima e clique de novo em "Esqueci minha senha".');
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: new URL('app.html#senha', location.href).href });
  msg(error ? error.message : 'Enviamos um link para redefinir sua senha.', error ? 'erro' : 'ok');
};
