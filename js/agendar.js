// Página pública: o cliente do pet shop escolhe serviço, dia e horário.
import { sb, CFG, $, $$, esc, moeda, hojeISO, linkWhats, aplicarCor } from './core.js';

const slug = new URLSearchParams(location.search).get('loja') || '';
const pub = $('#pub');
let loja = null;
const escolha = { servico: null, dia: null, hora: null };

carregar();

async function carregar() {
  if (!slug) { pub.innerHTML = '<div class="vazio" style="margin-top:40px">Link inválido. Peça o link de agendamento ao pet shop.</div>'; return; }
  const { data, error } = await sb.rpc('loja_publica', { p_slug: slug });
  if (error || !data) {
    pub.innerHTML = '<div class="vazio" style="margin-top:40px">Agendamento online indisponível no momento. Entre em contato com o pet shop.</div>';
    return;
  }
  loja = data;
  aplicarCor(loja.cor);
  document.title = `Agendar — ${loja.nome}`;
  desenhar();
}

function proximosDias(qtd = 21) {
  const lista = [];
  const d = new Date(); d.setHours(12, 0, 0, 0);
  while (lista.length < qtd) {
    if (loja.dias.includes(d.getDay())) lista.push(hojeISO(d));
    d.setDate(d.getDate() + 1);
    if (lista.length === 0 && d - new Date() > 60 * 864e5) break;
  }
  return lista;
}

function desenhar() {
  const dias = proximosDias();
  const nomeDia = iso => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  pub.innerHTML = `
    <div class="pub-topo">
      ${loja.logo_url ? `<img src="${esc(loja.logo_url)}" alt="">` : `<div class="ini">${esc(loja.nome[0])}</div>`}
      <h1>${esc(loja.nome)}</h1>
      ${loja.endereco ? `<p>📍 ${esc(loja.endereco)}</p>` : ''}
      <p>Agende o banho e tosa em menos de 1 minuto</p>
    </div>

    <section class="passo">
      <h3><span class="n">1</span> Escolha o serviço</h3>
      <div class="opcoes" id="servicos">
        ${loja.servicos.length ? loja.servicos.map(s => `
          <button type="button" class="opcao" data-id="${s.id}">
            <span><b>${esc(s.nome)}</b><small>${s.duracao} min</small></span><b>${moeda(s.preco)}</b>
          </button>`).join('') : '<div class="vazio">Nenhum serviço disponível.</div>'}
      </div>
    </section>

    <section class="passo">
      <h3><span class="n">2</span> Escolha o dia e o horário</h3>
      <select id="dia"><option value="">Selecione o dia…</option>${dias.map(d => `<option value="${d}">${nomeDia(d)}</option>`).join('')}</select>
      <div class="horas" id="horas"></div>
      <p id="dicaHoras" style="color:var(--suave);font-size:14px;margin:8px 0 0">Escolha o serviço e o dia para ver os horários livres.</p>
    </section>

    <form class="passo" id="formDados">
      <h3><span class="n">3</span> Seus dados</h3>
      <label>Seu nome</label><input name="nome" required maxlength="80" autocomplete="name">
      <label>WhatsApp</label><input name="telefone" required maxlength="30" inputmode="tel" autocomplete="tel" placeholder="(11) 99999-9999">
      <label>Nome do pet</label><input name="pet" required maxlength="60">
      <label>Observações (raça, porte, alergias…)</label><textarea name="obs" rows="2" maxlength="500"></textarea>
      <div style="margin-top:16px"><button class="btn bloco" id="btnAgendar">Solicitar agendamento</button></div>
      <div class="msg erro" id="erro"></div>
    </form>
    <p class="creditos">Agendamento por ${esc(CFG.NOME_SISTEMA || 'PetAgenda')}</p>`;

  $('#servicos').onclick = e => {
    const b = e.target.closest('.opcao'); if (!b) return;
    escolha.servico = loja.servicos.find(s => s.id === b.dataset.id);
    $$('.opcao').forEach(x => x.classList.toggle('sel', x === b));
    escolha.hora = null;
    carregarHoras();
  };
  $('#dia').onchange = e => { escolha.dia = e.target.value || null; escolha.hora = null; carregarHoras(); };
  $('#formDados').onsubmit = enviar;
}

const paraMin = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

async function carregarHoras() {
  const box = $('#horas'); const dica = $('#dicaHoras');
  box.innerHTML = '';
  if (!escolha.servico || !escolha.dia) { dica.textContent = 'Escolha o serviço e o dia para ver os horários livres.'; return; }
  dica.textContent = 'Buscando horários…';

  const { data: ocupados, error } = await sb.rpc('horarios_ocupados', { p_slug: slug, p_dia: escolha.dia });
  if (error) { dica.textContent = 'Não foi possível carregar os horários.'; return; }

  const abre = paraMin(loja.hora_abre), fecha = paraMin(loja.hora_fecha);
  const dur = escolha.servico.duracao;
  const agora = Date.now();
  const livres = [];
  for (let m = abre; m + dur <= fecha; m += loja.intervalo) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0'), mm = String(m % 60).padStart(2, '0');
    const ini = new Date(`${escolha.dia}T${hh}:${mm}:00`);
    const fim = new Date(ini.getTime() + dur * 60000);
    if (ini.getTime() < agora + 30 * 60000) continue; // mínimo 30 min de antecedência
    const conflitos = ocupados.filter(o => new Date(o.inicio) < fim && new Date(o.fim) > ini).length;
    if (conflitos < loja.simultaneos) livres.push({ txt: `${hh}:${mm}`, iso: ini.toISOString() });
  }

  if (!livres.length) { dica.textContent = 'Nenhum horário livre neste dia. Tente outro dia.'; return; }
  dica.textContent = 'Toque no horário desejado:';
  box.innerHTML = livres.map(h => `<button type="button" data-iso="${h.iso}">${h.txt}</button>`).join('');
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    escolha.hora = b.dataset.iso;
    $$('#horas button').forEach(x => x.classList.toggle('sel', x === b));
  };
}

async function enviar(e) {
  e.preventDefault();
  const f = e.target;
  const erro = $('#erro');
  erro.textContent = '';
  if (!escolha.servico) return erro.textContent = 'Escolha um serviço.';
  if (!escolha.hora) return erro.textContent = 'Escolha um dia e um horário.';
  const btn = $('#btnAgendar'); btn.disabled = true;

  const { error } = await sb.rpc('agendar_publico', {
    p_slug: slug, p_servico_id: escolha.servico.id, p_inicio: escolha.hora,
    p_nome: f.nome.value, p_telefone: f.telefone.value, p_nome_pet: f.pet.value, p_obs: f.obs.value || null
  });
  btn.disabled = false;
  if (error) { erro.textContent = error.message; carregarHoras(); return; }

  const quando = new Date(escolha.hora).toLocaleString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const msg = `Olá! Acabei de solicitar um agendamento pelo site: ${escolha.servico.nome} para o(a) ${f.pet.value}, ${quando}. Meu nome é ${f.nome.value}.`;
  pub.innerHTML = `
    <div class="passo sucesso">
      <div class="ico">🐾</div>
      <h2>Pedido enviado!</h2>
      <p>${esc(escolha.servico.nome)} para <b>${esc(f.pet.value)}</b><br>${esc(quando)}</p>
      <p style="color:var(--suave)">O ${esc(loja.nome)} vai confirmar seu horário pelo WhatsApp.</p>
      ${loja.whatsapp ? `<a class="btn ok" target="_blank" href="${linkWhats(loja.whatsapp, msg)}">Avisar o pet shop no WhatsApp</a>` : ''}
      <p style="margin-top:16px"><a href="">Fazer outro agendamento</a></p>
    </div>`;
}
