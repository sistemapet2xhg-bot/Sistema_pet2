# PetAgenda — Passo a passo para colocar no ar (custo zero para começar)

Sistema de agendamento e gestão para pet shops. **Multi-loja**: um único site atende todos os seus clientes, cada pet shop com sua conta, seus dados separados e seu link de agendamento online.

**O que vem pronto**

- Login e cadastro com período de teste grátis de 7 dias
- Agenda do dia com confirmação, conclusão e cancelamento
- Botão de WhatsApp com mensagem pronta (confirmação e lembrete)
- Cadastro de clientes (tutores) e pets
- Serviços com preço e duração
- Financeiro: entradas automáticas ao concluir atendimento + despesas
- Página pública de agendamento online (o cliente final escolhe serviço, dia e horário livre)
- Personalização por loja: nome, logo, cor, horários, dias, atendimentos simultâneos
- Bloqueio automático quando a assinatura vence (você libera ao receber)

**Tecnologias:** HTML + CSS + JavaScript puro (sem build), Supabase (banco + login), Cloudflare Pages (hospedagem), GitHub (código).

---

## Estrutura dos arquivos

```
petagenda/
├── index.html          → tela de login / criar conta
├── app.html            → painel do pet shop
├── agendar.html        → página pública de agendamento (?loja=slug)
├── admin.html          → painel do administrador (só você)
├── css/style.css       → visual
├── js/config.js        → ⚠️ ÚNICO arquivo que você edita
├── js/core.js          → conexão e utilidades
├── js/login.js         → lógica do login
├── js/app.js           → lógica do painel
├── js/agendar.js       → lógica do agendamento online
├── js/admin.js         → lógica do painel do administrador
└── supabase/schema.sql → banco de dados completo (cole no Supabase)
```

---

## PASSO 1 — Criar o banco no Supabase (10 min)

1. Acesse **supabase.com** → *Start your project* → entre com sua conta do GitHub.
2. Clique em **New project**. Nome: `petagenda`. Crie uma senha forte para o banco (guarde). Região: **South America (São Paulo)**. Clique em *Create new project* e aguarde 1–2 minutos.
3. No menu lateral, abra **SQL Editor** → **New query**.
4. Abra o arquivo `supabase/schema.sql`, copie **tudo**, cole no editor e clique em **Run**. Deve aparecer *Success. No rows returned*.
5. Vá em **Project Settings → API** (ou *Data API*) e copie:
   - **Project URL** (ex.: `https://abcdxyz.supabase.co`)
   - **anon public key** (uma chave longa que começa com `eyJ...`, ou a *publishable key* `sb_publishable_...`)

## PASSO 2 — Configurar o sistema (2 min)

Abra `js/config.js` em um editor de texto (Bloco de Notas ou VS Code) e preencha:

```js
SUPABASE_URL: 'https://abcdxyz.supabase.co',
SUPABASE_ANON_KEY: 'eyJhbGciOi...sua-chave...',
NOME_SISTEMA: 'PetAgenda',          // ou o nome da SUA marca
WHATSAPP_SUPORTE: '5511999999999'   // seu WhatsApp com DDI + DDD
```

> A chave *anon* pode ficar pública no site: quem protege os dados é a segurança do banco (RLS), já configurada no `schema.sql`. **Nunca** coloque a chave *service_role* aqui.

## PASSO 3 — Subir o código para o GitHub (5 min)

1. Crie uma conta em **github.com** (se ainda não tiver).
2. Clique em **+ → New repository**. Nome: `petagenda`. Marque **Private**. Clique em *Create repository*.
3. Na página do repositório, clique em **uploading an existing file**.
4. Arraste **o conteúdo** da pasta `petagenda` (os arquivos e as pastas `css`, `js`, `supabase` — não a pasta de fora).
5. Clique em **Commit changes**.

## PASSO 4 — Publicar no Cloudflare Pages (5 min)

1. Acesse **dash.cloudflare.com** e crie uma conta grátis.
2. Menu **Workers & Pages** → **Create** → aba **Pages** → **Connect to Git** (Importar repositório).
3. Autorize o GitHub e escolha o repositório `petagenda`.
4. Configurações de build:
   - Framework preset: **None**
   - Build command: **deixe vazio**
   - Build output directory: **/** (barra)
5. Clique em **Save and Deploy**. Em ~1 minuto você recebe um endereço como `https://petagenda-xxx.pages.dev`.

> Toda vez que você alterar um arquivo no GitHub, o Cloudflare publica a nova versão sozinho.

## PASSO 5 — Ajustar o login no Supabase (2 min)

1. No Supabase: **Authentication → URL Configuration**.
2. **Site URL**: cole o endereço do Cloudflare (ex.: `https://petagenda-xxx.pages.dev`).
3. Em **Redirect URLs**, adicione: `https://petagenda-xxx.pages.dev/**`
4. Salve.

Opcional para testes rápidos: **Authentication → Sign In / Providers → Email** → desligue *Confirm email*. Assim a conta entra direto, sem confirmar e-mail. (Para produção, recomendamos deixar ligado.)

## PASSO 6 — Testar (5 min)

1. Abra seu endereço `.pages.dev` → **Criar conta** → entre.
2. Preencha o nome do pet shop, o link e o WhatsApp. Serviços de exemplo já aparecem.
3. Cadastre um cliente com pet e crie um agendamento.
4. Vá em **Ajustes → Abrir** o link de agendamento e faça um pedido como se fosse cliente. Ele aparece na agenda como **pendente**.

Pronto: esta conta vira sua **demonstração** para mostrar aos donos de pet shop.

---

## Como gerenciar seus clientes (assinaturas)

Cada pet shop que cria conta ganha **7 dias de teste**. Depois disso o painel bloqueia automaticamente e mostra o botão do seu WhatsApp.

Quando o cliente pagar:

1. Supabase → **Table Editor → petshops**.
2. Encontre a loja e edite:
   - `vence_em` → nova data de vencimento (ex.: daqui a 30 dias)
   - `plano` → `essencial`, `profissional` ou `premium`
   - `ativo` → `true` (ou `false` para bloquear na hora)
3. Salve. O acesso é liberado imediatamente.

Para mudar os dias de teste, altere `current_date + 7` no `schema.sql` (função `tg_petshop_novo`) e rode de novo.

**Os donos de pet shop NÃO conseguem alterar** `vence_em`, `ativo` nem `plano` — só você.

## Domínio próprio (opcional)

- **Seu domínio** (ex.: `app.suamarca.com.br`): Cloudflare Pages → seu projeto → **Custom domains** → *Set up a custom domain*. Depois atualize o *Site URL* no Supabase.
- O link de agendamento de cada loja fica: `https://app.suamarca.com.br/agendar.html?loja=nome-da-loja`

## Mantendo o Supabase ativo

No plano grátis, um projeto com pouca atividade durante uma semana é pausado (os dados ficam guardados e você reativa com um clique no painel). Com pet shops usando todos os dias isso não acontece. Quando tiver uma carteira maior, considere o plano Pro do Supabase para ter backups diários.

## Problemas comuns

| Sintoma | Solução |
| --- | --- |
| Faixa amarela "Configure o arquivo js/config.js" | Você não preencheu o `config.js` ou não enviou a versão nova ao GitHub |
| "Invalid API key" | Copiou a chave errada. Use a *anon public* |
| Não chega e-mail de confirmação | Veja o spam, ou desligue *Confirm email* (Passo 5). O e-mail grátis do Supabase tem limite de envios por hora; para volume, configure um SMTP próprio em *Authentication → SMTP* |
| Link de confirmação abre "localhost" | Ajuste o *Site URL* (Passo 5) |
| "permission denied" ou o painel não carrega depois do login | Rode o `schema.sql` novamente, inteiro (a versão atual já inclui as permissões exigidas pelos projetos Supabase novos) |
| Página de agendamento diz "indisponível" | A loja está vencida/inativa ou o slug do link está errado |
| Alterei e não mudou | Aguarde 1 min o Cloudflare publicar e recarregue com Ctrl+F5 |

---

## Painel do administrador (só você)

Uma página exclusiva para você gerenciar todos os clientes: ver quem está ativo, em teste, vencendo ou vencido, renovar com um clique (+30 dias ou +1 ano), definir o valor da mensalidade de cada um, bloquear/desbloquear e mandar a cobrança pronta pelo WhatsApp. No topo aparece a sua receita mensal recorrente (MRR).

**Como ativar (uma vez só):**

1. Crie a sua conta normalmente no sistema (tela de login → *Criar conta*), com o e-mail que será o administrador.
2. No Supabase, abra **SQL Editor → New query**, cole o comando abaixo trocando o e-mail e clique em **Run**:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'seu@email.com'
on conflict do nothing;
```

3. Acesse **seusite.pages.dev/admin.html** e entre com esse e-mail e senha.

**Segurança:** a página não aparece em nenhum menu, e mesmo que alguém descubra o endereço, o banco de dados recusa qualquer pessoa que não esteja na tabela `admins`. Os donos dos estabelecimentos continuam sem conseguir alterar plano, valor ou vencimento.

**Já tinha instalado uma versão anterior?** Rode o `schema.sql` inteiro de novo no SQL Editor (ele não apaga dados) e depois faça o passo 2.

---

## Licença de uso

Você pode usar este sistema para prestar serviço e cobrar mensalidade de **quantos pet shops quiser**, e pode modificá-lo à vontade. **Não é permitido revender, redistribuir ou publicar o código-fonte** (gratuitamente ou não) como produto próprio.
