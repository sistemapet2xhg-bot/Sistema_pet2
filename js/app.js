import { sb, CFG, $, $$, esc, moeda, hora, dataBR, hojeISO, linkWhats, toast, modal, confirmar, aplicarCor } from './core.js';

let usuario = null;
let loja = null;
let diaAgenda = hojeISO();

// ---------------------------------------------------------------------
// Inicialização
// ---------------------------------------------------------------------
sb.auth.onAuthStateChange(async evento => {
  if (evento === 'PASSWORD_RECOVERY') {
    const r = await modal('Criar nova senha',
      `<label>Nova senha</label><input name="senha" type="password" minlength="6" required autocomplete="new-password">`);
    if (r) {
      const { error } = await sb.auth.updateUser({ password: r.senha });
      toast(error ? error.message : 'Senha alterada!', error ? 'erro' : 'ok');
    }
  }
});

init();

async function init() {
  const { data } = await sb.auth.getSession();
  if (!data.session) { location.href = 'index.html'; return; }
  usuario = data.session.user;

  const { data: l, error } = await sb.from('petshops').select('*').eq('dono_id', usuario.id).maybeSingle();
  $('#carregando').classList.add('oculto');
  if (error) { mostrarBloqueio('Erro ao carregar', esc(error.message)); return; }
  if (!l) { onboarding(); return; }
  loja = l;
  aplicarCor(loja.cor);

  if (!loja.ativo || loja.vence_em < hojeISO()) {
    mostrarBloqueio('Assinatura vencida',
      `O acesso do <b>${esc(loja.nome)}</b> está pausado desde ${dataBR(loja.vence_em)}.<br>Fale com o suporte para renovar — seus dados estão guardados.`,
      true);
    return;
  }
  montar();
}

function mostrarBloqueio(titulo, texto, comSuporte = false) {
  const b = $('#bloqueio');
  b.classList.remove('oculto');
  b.innerHTML = `
    <div class="bloqueio">
      <h2>${titulo}</h2>
      <p>${texto}</p>
      <div class="acoes" style="justify-content:center;margin-top:16px">
        ${comSuporte ? `<a class="btn ok" target="_blank" href="${linkWhats(CFG.WHATSAPP_SUPORTE, 'Olá! Quero renovar minha assinatura do ' + (CFG.NOME_SISTEMA || 'PetAgenda') + '.')}">Falar com o suporte</a>` : ''}
        <button class="btn sec" id="sairB">Sair</button>
      </div>
    </div>`;
  $('#sairB').onclick = sair;
}

function slugify(t) {
  return String(t).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

function onboarding() {
  const b = $('#bloqueio');
  b.classList.remove('oculto');
  b.innerHTML = `
    <form class="bloqueio" id="formOnb" style="text-align:left">
      <h2>Bem-vindo! 🐾</h2>
      <p style="color:var(--suave)">Vamos configurar seu pet shop. Leva 1 minuto.</p>
      <label>Nome do pet shop</label>
      <input name="nome" required placeholder="Ex.: Pet Feliz Banho e Tosa">
      <label>Endereço do seu link de agendamento</label>
      <input name="slug" required pattern="[a-z0-9-]{3,40}" placeholder="pet-feliz">
      <small style="color:var(--suave)">Seus clientes vão agendar em: <b id="prevLink"></b></small>
      <label>WhatsApp do pet shop</label>
      <input name="whatsapp" required placeholder="(11) 99999-9999">
      <div style="margin-top:18px"><button class="btn bloco">Começar a usar</button></div>
      <div class="msg erro" id="msgOnb"></div>
    </form>`;
  const f = $('#formOnb');
  const prev = () => $('#prevLink').textContent = new URL('agendar.html?loja=' + (f.slug.value || 'seu-link'), location.href).href;
  let editouSlug = false;
  f.nome.oninput = () => { if (!editouSlug) f.slug.value = slugify(f.nome.value); prev(); };
  f.slug.oninput = () => { editouSlug = true; f.slug.value = slugify(f.slug.value); prev(); };
  prev();
  f.onsubmit = async e => {
    e.preventDefault();
    const btn = $('button', f); btn.disabled = true;
    const { data, error } = await sb.from('petshops').insert({
      dono_id: usuario.id, nome: f.nome.value.trim(), slug: f.slug.value, whatsapp: f.whatsapp.value.trim()
    }).select().single();
    btn.disabled = false;
    if (error) {
      $('#msgOnb').textContent = error.code === '23505' ? 'Esse link já está em uso. Escolha outro.' : error.message;
      return;
    }
    loja = data;
    b.classList.add('oculto');
    toast('Pet shop criado! Já deixamos alguns serviços de exemplo.');
    montar();
  };
}

function montar() {
  $('#app').classList.remove('oculto');
  aplicarCor(loja.cor);
  document.title = `${loja.nome} — ${CFG.NOME_SISTEMA || 'PetAgenda'}`;
  $('#marca').innerHTML = `
    ${loja.logo_url ? `<img src="${esc(loja.logo_url)}" alt="">` : `<div class="ini">${esc(loja.nome[0] || 'P')}</div>`}
    <div><b>${esc(loja.nome)}</b><small>${esc(CFG.NOME_SISTEMA || 'PetAgenda')}</small></div>`;
  const dias = Math.ceil((new Date(loja.vence_em + 'T23:59:59') - new Date()) / 864e5);
  $('#statusPlano').innerHTML = loja.plano === 'teste'
    ? `Teste grátis: ${dias} dia(s) restante(s)<br>` : `Plano ativo até ${dataBR(loja.vence_em)}<br>`;
  $('#sair').onclick = e => { e.preventDefault(); sair(); };
  window.addEventListener('hashchange', rotear);
  rotear();
}

async function sair() { await sb.auth.signOut(); location.href = 'index.html'; }

const TELAS = { agenda, clientes, servicos, financeiro, config };

function rotear() {
  const nome = (location.hash || '#agenda').slice(1);
  const fn = TELAS[nome] || agenda;
  $$('.menu a.item').forEach(a => a.classList.toggle('ativo', a.dataset.tela === (TELAS[nome] ? nome : 'agenda')));
  fn().catch(err => { console.error(err); toast(err.message || 'Erro', 'erro'); });
}

function falhou(error) { if (error) { toast(error.message, 'erro'); throw error; } }

// ---------------------------------------------------------------------
// AGENDA
// ---------------------------------------------------------------------
async function agenda() {
  const t = $('#tela');
  t.innerHTML = `
    <div class="topo">
      <h2>Agenda</h2>
      <div class="acoes">
        <button class="btn sec peq" id="ant">◀</button>
        <input type="date" id="dia" value="${diaAgenda}">
        <button class="btn sec peq" id="prox">▶</button>
        <button class="btn sec peq" id="hoje">Hoje</button>
        <button class="btn" id="novo">+ Agendamento</button>
      </div>
    </div>
    <div class="cards" id="cards"></div>
    <div class="lista" id="lista"><div class="vazio">Carregando…</div></div>`;

  const mudarDia = d => { diaAgenda = d; agenda(); };
  const somar = n => { const d = new Date(diaAgenda + 'T12:00:00'); d.setDate(d.getDate() + n); mudarDia(hojeISO(d)); };
  $('#dia').onchange = e => mudarDia(e.target.value || hojeISO());
  $('#ant').onclick = () => somar(-1);
  $('#prox').onclick = () => somar(1);
  $('#hoje').onclick = () => mudarDia(hojeISO());
  $('#novo').onclick = () => novoAgendamento();

  const ini = new Date(diaAgenda + 'T00:00:00');
  const fim = new Date(ini); fim.setDate(fim.getDate() + 1);
  const mesIni = diaAgenda.slice(0, 8) + '01';
  const mesFimD = new Date(ini.getFullYear(), ini.getMonth() + 1, 0);

  const [ags, pend, lanc] = await Promise.all([
    sb.from('agendamentos').select('*, clientes(nome,telefone), pets(nome), servicos(nome)')
      .gte('inicio', ini.toISOString()).lt('inicio', fim.toISOString()).order('inicio'),
    sb.from('agendamentos').select('id', { count: 'exact', head: true })
      .eq('status', 'pendente').gte('inicio', new Date().toISOString()),
    sb.from('lancamentos').select('tipo,valor').gte('data', mesIni).lte('data', hojeISO(mesFimD))
  ]);
  falhou(ags.error); falhou(pend.error); falhou(lanc.error);

  const lista = ags.data;
  const entradas = lanc.data.filter(l => l.tipo === 'entrada').reduce((s, l) => s + Number(l.valor), 0);
  const previsto = lista.filter(a => a.status !== 'cancelado').reduce((s, a) => s + Number(a.valor), 0);
  $('#cards').innerHTML = `
    <div class="card"><div class="rot">Atendimentos no dia</div><div class="num">${lista.filter(a => a.status !== 'cancelado').length}</div></div>
    <div class="card"><div class="rot">Previsto no dia</div><div class="num">${moeda(previsto)}</div></div>
    <div class="card"><div class="rot">Pedidos online aguardando</div><div class="num" style="color:var(--alerta)">${pend.count || 0}</div></div>
    <div class="card"><div class="rot">Entradas no mês</div><div class="num verde">${moeda(entradas)}</div></div>`;

  const el = $('#lista');
  if (!lista.length) {
    el.innerHTML = `<div class="vazio">Nenhum agendamento em ${dataBR(diaAgenda)}.<br><br>
      <button class="btn" id="novo2">+ Criar agendamento</button></div>`;
    $('#novo2').onclick = () => novoAgendamento();
    return;
  }

  el.innerHTML = lista.map(a => {
    const cliente = a.clientes?.nome || a.nome_cliente || 'Cliente';
    const pet = a.pets?.nome || a.nome_pet || '';
    const serv = a.servicos?.nome || 'Serviço';
    let botoes = '';
    if (a.status === 'pendente') botoes = `<button class="btn ok peq" data-ac="confirmar">Confirmar</button><button class="btn perigo peq" data-ac="cancelar">Recusar</button>`;
    if (a.status === 'confirmado') botoes = `<button class="btn ok peq" data-ac="concluir">Concluir</button><button class="btn perigo peq" data-ac="cancelar">Cancelar</button>`;
    if (a.status === 'concluido') botoes = `<span class="selo concluido">${a.pago ? 'Pago' : 'Concluído'}${a.forma_pagamento ? ' · ' + esc(a.forma_pagamento) : ''}</span>`;
    const tel = a.clientes?.telefone || a.telefone_cliente;
    if (tel && a.status !== 'cancelado') botoes += `<button class="btn sec peq" data-ac="whats">WhatsApp</button>`;
    if (a.origem === 'online' && !a.cliente_id && a.status !== 'cancelado') botoes += `<button class="btn sec peq" data-ac="salvarCli">Salvar cliente</button>`;
    if (a.status !== 'concluido') botoes += `<button class="btn sec peq" data-ac="excluir" title="Excluir">🗑</button>`;
    return `
      <div class="item-ag ${a.status}" data-id="${a.id}">
        <div class="h">${hora(a.inicio)}<small>até ${hora(a.fim)}</small></div>
        <div class="info">
          <b>${esc(pet)} ${pet ? '·' : ''} ${esc(serv)}</b>
          <span>${esc(cliente)} · ${moeda(a.valor)}</span>
          <div style="margin-top:4px">
            <span class="selo ${a.status}">${a.status}</span>
            ${a.origem === 'online' ? '<span class="selo online">online</span>' : ''}
          </div>
          ${a.observacoes ? `<span style="display:block;margin-top:4px">📝 ${esc(a.observacoes)}</span>` : ''}
        </div>
        <div class="botoes">${botoes}</div>
      </div>`;
  }).join('');

  el.onclick = async e => {
    const b = e.target.closest('[data-ac]'); if (!b) return;
    const id = b.closest('.item-ag').dataset.id;
    const a = lista.find(x => x.id === id);
    await acaoAgendamento(b.dataset.ac, a);
  };
}

async function acaoAgendamento(acao, a) {
  const cliente = a.clientes?.nome || a.nome_cliente || '';
  const pet = a.pets?.nome || a.nome_pet || 'seu pet';
  const tel = a.clientes?.telefone || a.telefone_cliente;
  const quando = `${new Date(a.inicio).toLocaleDateString('pt-BR')} às ${hora(a.inicio)}`;

  if (acao === 'confirmar') {
    falhou((await sb.from('agendamentos').update({ status: 'confirmado' }).eq('id', a.id)).error);
    toast('Agendamento confirmado!');
    if (tel) window.open(linkWhats(tel, `Olá, ${cliente}! Seu agendamento para o(a) ${pet} no ${loja.nome} está CONFIRMADO para ${quando}. Até lá! 🐾`), '_blank');
  }
  if (acao === 'whats') {
    window.open(linkWhats(tel, `Olá, ${cliente}! Passando para lembrar do horário do(a) ${pet} no ${loja.nome}: ${quando}. Podemos confirmar? 🐾`), '_blank');
    return;
  }
  if (acao === 'cancelar') {
    if (!(await confirmar('Cancelar este agendamento?'))) return;
    falhou((await sb.from('agendamentos').update({ status: 'cancelado' }).eq('id', a.id)).error);
    toast('Agendamento cancelado.');
  }
  if (acao === 'excluir') {
    if (!(await confirmar('Excluir este agendamento de vez?'))) return;
    falhou((await sb.from('agendamentos').delete().eq('id', a.id)).error);
    toast('Excluído.');
  }
  if (acao === 'concluir') {
    const r = await modal('Concluir atendimento', `
      <div class="linha">
        <div><label>Valor cobrado (R$)</label><input name="valor" type="number" step="0.01" min="0" value="${Number(a.valor).toFixed(2)}" required></div>
        <div><label>Forma de pagamento</label>
          <select name="forma"><option>Pix</option><option>Dinheiro</option><option>Cartão de débito</option><option>Cartão de crédito</option><option value="">Pagar depois</option></select></div>
      </div>`, { botao: 'Concluir' });
    if (!r) return;
    const pago = r.forma !== '';
    falhou((await sb.from('agendamentos').update({
      status: 'concluido', valor: r.valor, pago, forma_pagamento: r.forma || null
    }).eq('id', a.id)).error);
    if (pago) {
      falhou((await sb.from('lancamentos').insert({
        petshop_id: loja.id, tipo: 'entrada', valor: r.valor, agendamento_id: a.id,
        descricao: `${a.servicos?.nome || 'Serviço'} — ${pet}`, data: hojeISO(new Date(a.inicio))
      })).error);
    }
    toast('Atendimento concluído!');
  }
  if (acao === 'salvarCli') {
    const { data: c, error } = await sb.from('clientes').insert({
      petshop_id: loja.id, nome: a.nome_cliente || 'Cliente', telefone: a.telefone_cliente
    }).select().single();
    falhou(error);
    let petId = null;
    if (a.nome_pet) {
      const p = await sb.from('pets').insert({ petshop_id: loja.id, cliente_id: c.id, nome: a.nome_pet }).select().single();
      falhou(p.error); petId = p.data.id;
    }
    falhou((await sb.from('agendamentos').update({ cliente_id: c.id, pet_id: petId }).eq('id', a.id)).error);
    toast('Cliente salvo no cadastro!');
  }
  agenda();
}

async function novoAgendamento() {
  const [cl, sv] = await Promise.all([
    sb.from('clientes').select('id,nome,pets(id,nome)').order('nome'),
    sb.from('servicos').select('*').eq('ativo', true).order('nome')
  ]);
  falhou(cl.error); falhou(sv.error);
  if (!cl.data.length) { toast('Cadastre um cliente primeiro.'); location.hash = '#clientes'; return; }
  if (!sv.data.length) { toast('Cadastre um serviço primeiro.'); location.hash = '#servicos'; return; }

  const r = await modal('Novo agendamento', `
    <label>Cliente</label>
    <select name="cliente_id" required><option value="">Selecione…</option>${cl.data.map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select>
    <label>Pet</label>
    <select name="pet_id"><option value="">—</option></select>
    <label>Serviço</label>
    <select name="servico_id" required>${sv.data.map(s => `<option value="${s.id}">${esc(s.nome)} · ${moeda(s.preco)} · ${s.duracao_min}min</option>`).join('')}</select>
    <div class="linha">
      <div><label>Data</label><input name="data" type="date" value="${diaAgenda}" required></div>
      <div><label>Hora</label><input name="hora" type="time" value="${String(loja.hora_abre).slice(0, 5)}" step="300" required></div>
    </div>
    <label>Valor (R$)</label><input name="valor" type="number" step="0.01" min="0" required>
    <label>Observações</label><textarea name="observacoes" rows="2" placeholder="Ex.: usar shampoo hipoalergênico"></textarea>`,
  {
    onOpen: f => {
      const atualizaPets = () => {
        const c = cl.data.find(x => x.id === f.cliente_id.value);
        f.pet_id.innerHTML = '<option value="">—</option>' + (c?.pets || []).map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join('');
        if (c?.pets?.length === 1) f.pet_id.value = c.pets[0].id;
      };
      const atualizaValor = () => { const s = sv.data.find(x => x.id === f.servico_id.value); if (s) f.valor.value = Number(s.preco).toFixed(2); };
      f.cliente_id.onchange = atualizaPets;
      f.servico_id.onchange = atualizaValor;
      atualizaValor();
    }
  });
  if (!r) return;

  const s = sv.data.find(x => x.id === r.servico_id);
  const inicio = new Date(`${r.data}T${r.hora}:00`);
  const fim = new Date(inicio.getTime() + s.duracao_min * 60000);

  const { count } = await sb.from('agendamentos').select('id', { count: 'exact', head: true })
    .neq('status', 'cancelado').lt('inicio', fim.toISOString()).gt('fim', inicio.toISOString());
  if ((count || 0) >= loja.atendimentos_simultaneos &&
      !(await confirmar('Já existe atendimento nesse horário. Agendar mesmo assim (encaixe)?'))) return;

  falhou((await sb.from('agendamentos').insert({
    petshop_id: loja.id, cliente_id: r.cliente_id, pet_id: r.pet_id || null, servico_id: s.id,
    inicio: inicio.toISOString(), fim: fim.toISOString(), valor: r.valor,
    observacoes: r.observacoes || null, status: 'confirmado', origem: 'painel'
  })).error);
  toast('Agendamento criado!');
  diaAgenda = r.data;
  if (location.hash !== '#agenda' && location.hash !== '') location.hash = '#agenda'; else agenda();
}

// ---------------------------------------------------------------------
// CLIENTES E PETS
// ---------------------------------------------------------------------
async function clientes() {
  const t = $('#tela');
  t.innerHTML = `
    <div class="topo">
      <h2>Clientes e pets</h2>
      <div class="acoes">
        <input id="busca" placeholder="Buscar por nome, telefone ou pet…" style="min-width:240px">
        <button class="btn" id="novoCli">+ Cliente</button>
      </div>
    </div>
    <div id="listaCli"><div class="vazio">Carregando…</div></div>`;
  $('#novoCli').onclick = () => formCliente();

  const { data, error } = await sb.from('clientes').select('*, pets(*)').order('nome');
  falhou(error);

  const desenhar = () => {
    const q = $('#busca').value.toLowerCase().trim();
    const lista = data.filter(c => !q || [c.nome, c.telefone, ...c.pets.map(p => p.nome)].join(' ').toLowerCase().includes(q));
    const el = $('#listaCli');
    if (!lista.length) { el.innerHTML = `<div class="vazio">${data.length ? 'Nada encontrado.' : 'Nenhum cliente ainda. Cadastre o primeiro!'}</div>`; return; }
    el.innerHTML = `<div class="tab-wrap"><table class="tab">
      <thead><tr><th>Cliente</th><th>Telefone</th><th>Pets</th><th></th></tr></thead>
      <tbody>${lista.map(c => `
        <tr data-id="${c.id}">
          <td><b>${esc(c.nome)}</b>${c.observacoes ? `<br><small style="color:var(--suave)">${esc(c.observacoes)}</small>` : ''}</td>
          <td>${c.telefone ? `<a target="_blank" href="${linkWhats(c.telefone, '')}">${esc(c.telefone)}</a>` : '—'}</td>
          <td><div class="pets-chips">${c.pets.map(p => `<a href="#" class="chip" data-pet="${p.id}">${esc(p.nome)}${p.raca ? ' · ' + esc(p.raca) : ''}</a>`).join('')}
            <a href="#" class="chip" data-ac="pet">+ pet</a></div></td>
          <td><div class="botoes"><button class="btn sec peq" data-ac="editar">Editar</button><button class="btn perigo peq" data-ac="excluir">🗑</button></div></td>
        </tr>`).join('')}</tbody></table></div>`;
  };
  $('#busca').oninput = desenhar;
  desenhar();

  $('#listaCli').onclick = async e => {
    const alvo = e.target.closest('[data-ac],[data-pet]'); if (!alvo) return;
    e.preventDefault();
    const c = data.find(x => x.id === alvo.closest('tr').dataset.id);
    if (alvo.dataset.pet) return formPet(c.id, c.pets.find(p => p.id === alvo.dataset.pet));
    if (alvo.dataset.ac === 'pet') return formPet(c.id);
    if (alvo.dataset.ac === 'editar') return formCliente(c);
    if (alvo.dataset.ac === 'excluir') {
      if (!(await confirmar(`Excluir ${c.nome} e todos os pets dele?`))) return;
      falhou((await sb.from('clientes').delete().eq('id', c.id)).error);
      toast('Cliente excluído.'); clientes();
    }
  };
}

async function formCliente(c = {}) {
  const r = await modal(c.id ? 'Editar cliente' : 'Novo cliente', `
    <label>Nome do tutor</label><input name="nome" required value="${esc(c.nome)}">
    <div class="linha">
      <div><label>Telefone / WhatsApp</label><input name="telefone" value="${esc(c.telefone)}" placeholder="(11) 99999-9999"></div>
      <div><label>E-mail</label><input name="email" type="email" value="${esc(c.email)}"></div>
    </div>
    <label>Observações</label><textarea name="observacoes" rows="2">${esc(c.observacoes)}</textarea>
    ${c.id ? '' : `<hr style="border:0;border-top:1px solid var(--borda);margin:16px 0 4px">
      <label>Nome do pet (opcional)</label><input name="pet" placeholder="Ex.: Thor">`}`);
  if (!r) return;
  const dados = { nome: r.nome, telefone: r.telefone || null, email: r.email || null, observacoes: r.observacoes || null };
  if (c.id) {
    falhou((await sb.from('clientes').update(dados).eq('id', c.id)).error);
  } else {
    const { data: novo, error } = await sb.from('clientes').insert({ ...dados, petshop_id: loja.id }).select().single();
    falhou(error);
    if (r.pet) falhou((await sb.from('pets').insert({ petshop_id: loja.id, cliente_id: novo.id, nome: r.pet })).error);
  }
  toast('Cliente salvo!'); clientes();
}

async function formPet(clienteId, p = {}) {
  const r = await modal(p.id ? 'Editar pet' : 'Novo pet', `
    <div class="linha">
      <div><label>Nome</label><input name="nome" required value="${esc(p.nome)}"></div>
      <div><label>Espécie</label><select name="especie">${['Cachorro', 'Gato', 'Outro'].map(o => `<option ${p.especie === o ? 'selected' : ''}>${o}</option>`).join('')}</select></div>
    </div>
    <div class="linha">
      <div><label>Raça</label><input name="raca" value="${esc(p.raca)}"></div>
      <div><label>Porte</label><select name="porte"><option value="">—</option>${['P', 'M', 'G'].map(o => `<option ${p.porte === o ? 'selected' : ''}>${o}</option>`).join('')}</select></div>
    </div>
    <label>Nascimento</label><input name="nascimento" type="date" value="${esc(p.nascimento)}">
    <label>Observações (alergias, comportamento…)</label><textarea name="observacoes" rows="2">${esc(p.observacoes)}</textarea>
    ${p.id ? '<p><a href="#" id="excluirPet" class="vermelho">Excluir este pet</a></p>' : ''}`,
  {
    onOpen: f => {
      const x = $('#excluirPet', f);
      if (x) x.onclick = async e => {
        e.preventDefault();
        f.closest('.modal-fundo').remove();
        if (!(await confirmar(`Excluir o pet ${p.nome}?`))) return clientes();
        falhou((await sb.from('pets').delete().eq('id', p.id)).error);
        toast('Pet excluído.'); clientes();
      };
    }
  });
  if (!r) return;
  const dados = { nome: r.nome, especie: r.especie, raca: r.raca || null, porte: r.porte || null, nascimento: r.nascimento || null, observacoes: r.observacoes || null };
  if (p.id) falhou((await sb.from('pets').update(dados).eq('id', p.id)).error);
  else falhou((await sb.from('pets').insert({ ...dados, petshop_id: loja.id, cliente_id: clienteId })).error);
  toast('Pet salvo!'); clientes();
}

// ---------------------------------------------------------------------
// SERVIÇOS
// ---------------------------------------------------------------------
async function servicos() {
  const t = $('#tela');
  t.innerHTML = `<div class="topo"><h2>Serviços</h2><div class="acoes"><button class="btn" id="novoS">+ Serviço</button></div></div><div id="listaS"></div>`;
  $('#novoS').onclick = () => formServico();
  const { data, error } = await sb.from('servicos').select('*').order('nome');
  falhou(error);
  $('#listaS').innerHTML = !data.length ? '<div class="vazio">Nenhum serviço cadastrado.</div>' : `
    <div class="tab-wrap"><table class="tab"><thead><tr><th>Serviço</th><th>Preço</th><th>Duração</th><th>Agendamento online</th><th></th></tr></thead>
    <tbody>${data.map(s => `<tr data-id="${s.id}">
      <td><b>${esc(s.nome)}</b></td><td>${moeda(s.preco)}</td><td>${s.duracao_min} min</td>
      <td>${s.ativo ? '<span class="verde">Disponível</span>' : '<span class="vermelho">Oculto</span>'}</td>
      <td><div class="botoes"><button class="btn sec peq" data-ac="editar">Editar</button><button class="btn perigo peq" data-ac="excluir">🗑</button></div></td>
    </tr>`).join('')}</tbody></table></div>`;
  $('#listaS').onclick = async e => {
    const b = e.target.closest('[data-ac]'); if (!b) return;
    const s = data.find(x => x.id === b.closest('tr').dataset.id);
    if (b.dataset.ac === 'editar') return formServico(s);
    if (!(await confirmar(`Excluir o serviço ${s.nome}?`))) return;
    falhou((await sb.from('servicos').delete().eq('id', s.id)).error);
    toast('Serviço excluído.'); servicos();
  };
}

async function formServico(s = { ativo: true, duracao_min: 60 }) {
  const r = await modal(s.id ? 'Editar serviço' : 'Novo serviço', `
    <label>Nome</label><input name="nome" required value="${esc(s.nome)}" placeholder="Ex.: Banho - porte M">
    <div class="linha">
      <div><label>Preço (R$)</label><input name="preco" type="number" step="0.01" min="0" required value="${s.preco ?? ''}"></div>
      <div><label>Duração (minutos)</label><input name="duracao_min" type="number" min="10" max="600" step="5" required value="${s.duracao_min}"></div>
    </div>
    <label>Mostrar no agendamento online?</label>
    <select name="ativo"><option value="true" ${s.ativo ? 'selected' : ''}>Sim</option><option value="false" ${!s.ativo ? 'selected' : ''}>Não</option></select>`);
  if (!r) return;
  const dados = { nome: r.nome, preco: r.preco, duracao_min: Number(r.duracao_min), ativo: r.ativo === 'true' };
  if (s.id) falhou((await sb.from('servicos').update(dados).eq('id', s.id)).error);
  else falhou((await sb.from('servicos').insert({ ...dados, petshop_id: loja.id })).error);
  toast('Serviço salvo!'); servicos();
}

// ---------------------------------------------------------------------
// FINANCEIRO
// ---------------------------------------------------------------------
let mesFin = hojeISO().slice(0, 7);

async function financeiro() {
  const t = $('#tela');
  t.innerHTML = `
    <div class="topo"><h2>Financeiro</h2>
      <div class="acoes"><input type="month" id="mes" value="${mesFin}"><button class="btn" id="novoL">+ Lançamento</button></div></div>
    <div class="cards" id="cardsF"></div><div id="listaL"></div>`;
  $('#mes').onchange = e => { mesFin = e.target.value || hojeISO().slice(0, 7); financeiro(); };
  $('#novoL').onclick = () => formLancamento();

  const [a, m] = mesFin.split('-').map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  const { data, error } = await sb.from('lancamentos').select('*')
    .gte('data', `${mesFin}-01`).lte('data', `${mesFin}-${String(ultimo).padStart(2, '0')}`)
    .order('data', { ascending: false }).order('criado_em', { ascending: false });
  falhou(error);

  const ent = data.filter(l => l.tipo === 'entrada').reduce((s, l) => s + Number(l.valor), 0);
  const sai = data.filter(l => l.tipo === 'saida').reduce((s, l) => s + Number(l.valor), 0);
  $('#cardsF').innerHTML = `
    <div class="card"><div class="rot">Entradas</div><div class="num verde">${moeda(ent)}</div></div>
    <div class="card"><div class="rot">Saídas</div><div class="num vermelho">${moeda(sai)}</div></div>
    <div class="card"><div class="rot">Saldo do mês</div><div class="num">${moeda(ent - sai)}</div></div>`;
  $('#listaL').innerHTML = !data.length ? '<div class="vazio">Nenhum lançamento neste mês. Atendimentos concluídos entram aqui automaticamente.</div>' : `
    <div class="tab-wrap"><table class="tab"><thead><tr><th>Data</th><th>Descrição</th><th>Valor</th><th></th></tr></thead>
    <tbody>${data.map(l => `<tr data-id="${l.id}">
      <td>${dataBR(l.data)}</td><td>${esc(l.descricao)}</td>
      <td class="${l.tipo === 'entrada' ? 'verde' : 'vermelho'}"><b>${l.tipo === 'entrada' ? '+' : '−'} ${moeda(l.valor)}</b></td>
      <td><div class="botoes"><button class="btn perigo peq" data-ac="excluir">🗑</button></div></td></tr>`).join('')}</tbody></table></div>`;
  $('#listaL').onclick = async e => {
    const b = e.target.closest('[data-ac]'); if (!b) return;
    if (!(await confirmar('Excluir este lançamento?'))) return;
    falhou((await sb.from('lancamentos').delete().eq('id', b.closest('tr').dataset.id)).error);
    toast('Lançamento excluído.'); financeiro();
  };
}

async function formLancamento() {
  const r = await modal('Novo lançamento', `
    <div class="linha">
      <div><label>Tipo</label><select name="tipo"><option value="entrada">Entrada</option><option value="saida">Saída (despesa)</option></select></div>
      <div><label>Data</label><input name="data" type="date" value="${hojeISO()}" required></div>
    </div>
    <label>Descrição</label><input name="descricao" required placeholder="Ex.: Compra de shampoo, venda de ração…">
    <label>Valor (R$)</label><input name="valor" type="number" min="0" step="0.01" required>`);
  if (!r) return;
  falhou((await sb.from('lancamentos').insert({ ...r, petshop_id: loja.id })).error);
  toast('Lançamento salvo!'); financeiro();
}

// ---------------------------------------------------------------------
// AJUSTES DO PET SHOP
// ---------------------------------------------------------------------
async function config() {
  const link = new URL('agendar.html?loja=' + loja.slug, location.href).href;
  const nomesDias = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const t = $('#tela');
  t.innerHTML = `
    <div class="topo"><h2>Ajustes do pet shop</h2></div>
    <div class="card" style="margin-bottom:16px">
      <b>Seu link de agendamento online</b>
      <p style="margin:6px 0 10px;word-break:break-all"><a href="${link}" target="_blank">${link}</a></p>
      <div class="acoes">
        <button class="btn peq" id="copiar">Copiar link</button>
        <a class="btn sec peq" target="_blank" href="${link}">Abrir</a>
        <a class="btn sec peq" target="_blank" href="https://wa.me/?text=${encodeURIComponent('Agende o banho e tosa do seu pet pelo link: ' + link)}">Enviar no WhatsApp</a>
      </div>
      <p style="color:var(--suave);font-size:13px;margin:10px 0 0">Coloque este link na bio do Instagram e no WhatsApp Business.</p>
    </div>
    <form class="card" id="formCfg">
      <div class="linha">
        <div><label>Nome do pet shop</label><input name="nome" required value="${esc(loja.nome)}"></div>
        <div><label>WhatsApp</label><input name="whatsapp" value="${esc(loja.whatsapp)}"></div>
      </div>
      <label>Endereço</label><input name="endereco" value="${esc(loja.endereco)}" placeholder="Rua, número, bairro, cidade">
      <div class="linha">
        <div><label>Abre às</label><input name="hora_abre" type="time" value="${String(loja.hora_abre).slice(0, 5)}" required></div>
        <div><label>Fecha às</label><input name="hora_fecha" type="time" value="${String(loja.hora_fecha).slice(0, 5)}" required></div>
      </div>
      <label>Dias de funcionamento</label>
      <div class="acoes">${nomesDias.map((d, i) => `<label style="margin:0;display:flex;gap:4px;align-items:center;color:var(--texto)"><input type="checkbox" name="dias" value="${i}" style="width:auto" ${loja.dias_funcionamento.includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div>
      <div class="linha">
        <div><label>Intervalo entre horários (min)</label><select name="intervalo_min">${[15, 20, 30, 45, 60].map(n => `<option ${loja.intervalo_min === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div><label>Atendimentos ao mesmo tempo</label><input name="atendimentos_simultaneos" type="number" min="1" max="20" value="${loja.atendimentos_simultaneos}"></div>
      </div>
      <div class="linha">
        <div><label>Cor da marca</label><input name="cor" type="color" value="${esc(loja.cor)}" style="height:44px;padding:4px"></div>
        <div><label>Link da logo (imagem)</label><input name="logo_url" type="url" value="${esc(loja.logo_url)}" placeholder="https://…/logo.png"></div>
      </div>
      <label>Endereço do link (slug)</label><input name="slug" required pattern="[a-z0-9-]{3,40}" value="${esc(loja.slug)}">
      <div style="margin-top:16px"><button class="btn">Salvar ajustes</button></div>
    </form>
    <div class="card" style="margin-top:16px">
      <b>Assinatura</b>
      <p style="margin:6px 0">${loja.plano === 'teste' ? 'Período de teste' : 'Plano ' + esc(loja.plano)} — válido até <b>${dataBR(loja.vence_em)}</b>.</p>
      <a class="btn ok peq" target="_blank" href="${linkWhats(CFG.WHATSAPP_SUPORTE, 'Olá! Sou do ' + loja.nome + ' e quero falar sobre minha assinatura.')}">Falar com o suporte</a>
    </div>`;

  $('#copiar').onclick = async () => {
    try { await navigator.clipboard.writeText(link); toast('Link copiado!'); } catch { toast('Copie manualmente: ' + link); }
  };

  $('#formCfg').onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    const fd = new FormData(f);
    const dias = fd.getAll('dias').map(Number);
    if (!dias.length) return toast('Marque pelo menos um dia de funcionamento.', 'erro');
    if (fd.get('hora_fecha') <= fd.get('hora_abre')) return toast('O horário de fechamento deve ser depois da abertura.', 'erro');
    const dados = {
      nome: fd.get('nome'), whatsapp: fd.get('whatsapp') || null, endereco: fd.get('endereco') || null,
      hora_abre: fd.get('hora_abre'), hora_fecha: fd.get('hora_fecha'), dias_funcionamento: dias,
      intervalo_min: Number(fd.get('intervalo_min')), atendimentos_simultaneos: Number(fd.get('atendimentos_simultaneos')),
      cor: fd.get('cor'), logo_url: fd.get('logo_url') || null, slug: slugify(fd.get('slug'))
    };
    const { data, error } = await sb.from('petshops').update(dados).eq('id', loja.id).select().single();
    if (error) return toast(error.code === '23505' ? 'Esse link já está em uso.' : error.message, 'erro');
    loja = data;
    toast('Ajustes salvos!');
    montarMarca();
    config();
  };
}

function montarMarca() {
  aplicarCor(loja.cor);
  $('#marca').innerHTML = `
    ${loja.logo_url ? `<img src="${esc(loja.logo_url)}" alt="">` : `<div class="ini">${esc(loja.nome[0] || 'P')}</div>`}
    <div><b>${esc(loja.nome)}</b><small>${esc(CFG.NOME_SISTEMA || 'PetAgenda')}</small></div>`;
}
