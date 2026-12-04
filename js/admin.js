// Painel do administrador: gerencia todas as lojas, planos, valores e vencimentos.
// A segurança é feita no banco: as funções admin_* recusam quem não está na tabela "admins".
import { sb, CFG, $, $$, esc, moeda, dataBR, hojeISO, linkWhats, toast, modal, confirmar } from './core.js';

const raiz = $('#raiz');
const NOME = CFG.NOME_SISTEMA || 'Sistema';
document.title = `Administrador — ${NOME}`;
let lojas = [];
let filtro = 'todos';
let busca = '';

iniciar();

async function iniciar() {
  const { data } = await sb.auth.getSession();
  if (!data.session) return telaLogin();
  const { data: ok, error } = await sb.rpc('eh_admin');
  if (error || !ok) {
    raiz.innerHTML = `<div class="bloqueio"><h2>Acesso restrito</h2><p>Esta área é exclusiva do administrador do ${esc(NOME)}.</p>
      <div class="acoes" style="justify-content:center;margin-top:14px"><a class="btn sec" href="app.html">Ir para o painel</a><button class="btn sec" id="sairX">Sair</button></div></div>`;
    $('#sairX').onclick = sair;
    return;
  }
  montar(data.session.user.email);
  carregar();
}

function telaLogin() {
  raiz.innerHTML = `<main class="auth-tela"><form class="auth-card" id="f">
    <div class="logo">${esc(NOME)}</div><p class="sub">Área do administrador</p>
    <label>E-mail</label><input name="email" type="email" required autocomplete="email">
    <label>Senha</label><input name="senha" type="password" required autocomplete="current-password">
    <div style="margin-top:16px"><button class="btn bloco">Entrar</button></div><div class="msg erro" id="msg"></div></form></main>`;
  $('#f').onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.senha.value });
    if (error) { $('#msg').textContent = 'E-mail ou senha incorretos.'; return; }
    iniciar();
  };
}

async function sair() { await sb.auth.signOut(); location.reload(); }

function montar(email) {
  raiz.innerHTML = `
    <div class="adm-topo"><div><b>${esc(NOME)} · Administrador</b><br><small>${esc(email)}</small></div>
      <div class="acoes"><button class="btn sec peq" id="atualizar">↻ Atualizar</button><a href="#" id="sair">Sair</a></div></div>
    <div class="adm">
      <div class="cards" id="resumo"></div>
      <div class="filtros" id="filtros">
        ${[['todos', 'Todos'], ['ativo', 'Ativos'], ['vencendo', 'Vencem em 7 dias'], ['teste', 'Em teste'], ['vencido', 'Vencidos'], ['bloqueado', 'Bloqueados']]
          .map(([k, t]) => `<button data-f="${k}" class="${k === filtro ? 'on' : ''}">${t}</button>`).join('')}
        <input id="busca" placeholder="Buscar por nome, e-mail ou WhatsApp…">
      </div>
      <div id="lista"><div class="vazio">Carregando…</div></div>
    </div>`;
  $('#sair').onclick = e => { e.preventDefault(); sair(); };
  $('#atualizar').onclick = carregar;
  $('#filtros').onclick = e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    filtro = b.dataset.f;
    $$('#filtros button').forEach(x => x.classList.toggle('on', x === b));
    desenhar();
  };
  $('#busca').oninput = e => { busca = e.target.value.toLowerCase().trim(); desenhar(); };
}

function diasAte(d) { return Math.round((new Date(d + 'T12:00:00') - new Date(hojeISO() + 'T12:00:00')) / 864e5); }

function status(l) {
  if (!l.ativo) return 'bloqueado';
  const d = diasAte(l.vence_em);
  if (d < 0) return 'vencido';
  if (l.plano === 'teste') return 'teste';
  if (d <= 7) return 'vencendo';
  return 'ativo';
}
const ROTULO = { ativo: 'Ativo', teste: 'Em teste', vencendo: 'Vence em breve', vencido: 'Vencido', bloqueado: 'Bloqueado' };

async function carregar() {
  const { data, error } = await sb.rpc('admin_listar');
  if (error) { toast(error.message, 'erro'); return; }
  lojas = data || [];
  desenhar();
}

function desenhar() {
  const ativos = lojas.filter(l => ['ativo', 'vencendo'].includes(status(l)));
  const mrr = ativos.reduce((s, l) => s + Number(l.valor_mensal || 0), 0);
  $('#resumo').innerHTML = `
    <div class="card"><div class="rot">Clientes pagantes</div><div class="num">${ativos.length}</div></div>
    <div class="card"><div class="rot">Receita mensal (MRR)</div><div class="num verde">${moeda(mrr)}</div></div>
    <div class="card"><div class="rot">Em teste</div><div class="num">${lojas.filter(l => status(l) === 'teste').length}</div></div>
    <div class="card"><div class="rot">Vencem em 7 dias</div><div class="num" style="color:var(--alerta)">${lojas.filter(l => status(l) === 'vencendo').length}</div></div>
    <div class="card"><div class="rot">Vencidos / bloqueados</div><div class="num vermelho">${lojas.filter(l => ['vencido', 'bloqueado'].includes(status(l))).length}</div></div>`;

  const lista = lojas.filter(l => {
    if (filtro === 'ativo' && status(l) !== 'ativo') return false;
    if (filtro !== 'todos' && filtro !== 'ativo' && status(l) !== filtro) return false;
    return !busca || [l.nome, l.email, l.whatsapp, l.slug].join(' ').toLowerCase().includes(busca);
  });
  const el = $('#lista');
  if (!lista.length) { el.innerHTML = `<div class="vazio">${lojas.length ? 'Nenhum cliente neste filtro.' : 'Nenhum cliente cadastrado ainda. Quando alguém criar conta no sistema, aparece aqui.'}</div>`; return; }

  el.innerHTML = lista.map(l => {
    const st = status(l), d = diasAte(l.vence_em);
    const prazo = d < 0 ? `venceu há ${-d} dia(s)` : d === 0 ? 'vence hoje' : `faltam ${d} dia(s)`;
    return `<div class="loja" data-id="${l.id}">
      <div class="nome"><b>${esc(l.nome)}</b><small>${esc(l.email || '')}${l.whatsapp ? ' · ' + esc(l.whatsapp) : ''}</small>
        <span class="st ${st}">${ROTULO[st]}</span>${l.obs_admin ? `<small style="margin-top:4px">📝 ${esc(l.obs_admin)}</small>` : ''}</div>
      <div class="meta">Plano<br><b>${esc(l.plano)}</b> · ${moeda(l.valor_mensal)}/mês</div>
      <div class="meta">Vencimento<br><b>${dataBR(l.vence_em)}</b><br>${prazo}</div>
      <div class="botoes">
        <button class="btn ok peq" data-ac="r30">+30 dias</button>
        <button class="btn sec peq" data-ac="r365">+1 ano</button>
        <button class="btn sec peq" data-ac="editar">Editar</button>
        ${l.whatsapp ? '<button class="btn sec peq" data-ac="whats">Cobrar</button>' : ''}
        <button class="btn ${l.ativo ? 'perigo' : 'sec'} peq" data-ac="bloq">${l.ativo ? 'Bloquear' : 'Desbloquear'}</button>
      </div>
      <div class="meta" style="grid-column:1/-1;font-size:13px">${l.clientes} cliente(s) cadastrados · ${l.agendamentos_30d} agendamento(s) nos últimos 30 dias · desde ${dataBR(String(l.criado_em).slice(0, 10))}</div>
    </div>`;
  }).join('');

  el.onclick = async e => {
    const b = e.target.closest('[data-ac]'); if (!b) return;
    const l = lojas.find(x => x.id === b.closest('.loja').dataset.id);
    await acao(b.dataset.ac, l);
  };
}

async function acao(ac, l) {
  if (ac === 'r30' || ac === 'r365') {
    const dias = ac === 'r30' ? 30 : 365;
    if (!(await confirmar(`Renovar ${l.nome} por mais ${dias === 30 ? '30 dias' : '1 ano'}?`))) return;
    const { data, error } = await sb.rpc('admin_renovar', { p_id: l.id, p_dias: dias });
    if (error) return toast(error.message, 'erro');
    toast(`Renovado até ${dataBR(data)}`);
    if (l.whatsapp && await confirmar('Enviar confirmação de pagamento pelo WhatsApp?')) {
      window.open(linkWhats(l.whatsapp, `Olá! Confirmamos o pagamento do ${NOME} do ${l.nome}. Seu acesso está liberado até ${dataBR(data)}. Obrigado pela parceria! 🙌`), '_blank');
    }
  }
  if (ac === 'bloq') {
    if (!(await confirmar(l.ativo ? `Bloquear o acesso de ${l.nome} agora?` : `Desbloquear ${l.nome}?`))) return;
    const { error } = await sb.rpc('admin_atualizar', { p_id: l.id, p_plano: l.plano, p_vence: l.vence_em, p_ativo: !l.ativo, p_valor: l.valor_mensal, p_obs: l.obs_admin });
    if (error) return toast(error.message, 'erro');
    toast(l.ativo ? 'Acesso bloqueado.' : 'Acesso liberado.');
  }
  if (ac === 'whats') {
    const d = diasAte(l.vence_em);
    const quando = d < 0 ? `venceu em ${dataBR(l.vence_em)}` : `vence em ${dataBR(l.vence_em)}`;
    const valor = Number(l.valor_mensal) > 0 ? ` no valor de ${moeda(l.valor_mensal)}` : '';
    window.open(linkWhats(l.whatsapp, `Olá! Passando para lembrar que a mensalidade do ${NOME} do ${l.nome}${valor} ${quando}. Posso te enviar o Pix? 😊`), '_blank');
    return;
  }
  if (ac === 'editar') {
    const r = await modal(`Editar ${l.nome}`, `
      <div class="linha">
        <div><label>Plano</label><select name="plano">${['teste', 'essencial', 'profissional', 'premium'].map(p => `<option ${p === l.plano ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
        <div><label>Mensalidade (R$)</label><input name="valor" type="number" step="0.01" min="0" value="${Number(l.valor_mensal).toFixed(2)}"></div>
      </div>
      <div class="linha">
        <div><label>Vencimento</label><input name="vence" type="date" value="${l.vence_em}" required></div>
        <div><label>Acesso</label><select name="ativo"><option value="true" ${l.ativo ? 'selected' : ''}>Liberado</option><option value="false" ${!l.ativo ? 'selected' : ''}>Bloqueado</option></select></div>
      </div>
      <label>Anotações (só você vê)</label><textarea name="obs" rows="2" placeholder="Ex.: paga todo dia 10 por Pix">${esc(l.obs_admin)}</textarea>`);
    if (!r) return;
    const { error } = await sb.rpc('admin_atualizar', { p_id: l.id, p_plano: r.plano, p_vence: r.vence, p_ativo: r.ativo === 'true', p_valor: Number(r.valor || 0), p_obs: r.obs || null });
    if (error) return toast(error.message, 'erro');
    toast('Cliente atualizado!');
  }
  carregar();
}
