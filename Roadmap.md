# Roadmap — Gestão T.I

> Plataforma interna da Premovale · foco atual: módulo T.I.
> Prod: `ti.premovale.com.br` (`chamados-p`) · Dev: `chamados-dev-1650a`
> Última revisão: 30/11/2026

## Em andamento

### Versão do sistema (entregas de 11/08)
> Splash de atualização e número da versão, refeitos (inicial 1.1.0)
- [x] Splash de atualização (`config/versao`)
- [x] Rótulo "Gestão · vX.Y.Z" na navbar
- [x] Impressão por lista fixa (JS + CSS + HTML)
- [ ] Validação no ambiente de teste

### Infraestrutura — Parque administrativo
> Computadores, notebooks, impressoras, roteadores e TVs da rede
- [x] Categorias fixas no lugar dos tipos
- [x] Dados de rede (IP, MAC, hostname) e Wi-Fi dos roteadores
- [x] Filtros por categoria, setor, status e mapa
- [x] Validação no ambiente de teste
- [ ] Limpeza dos registros da Fase 1 no dev (`infra_tipos` e equipamentos antigos)
- [ ] Deploy no `chamados-p` (com as regras)

## Planejado

### P1 — App-shell [pausado]
> Navbar e sidebar fixas, conteúdo trocado sem recarregar a página
- [x] Roteador `app-shell.js`
- [x] Passo 1 — `dashboard.js` extraído do HTML
- [x] Passo 2 — register / teardown
- [ ] Passo 3 — ativação (revertido: quebrou layouts)
- [ ] Sidebar pré-filtrada com skeleton

### P2 — Widgets editáveis
> Painéis dos módulos pai com layout configurável
- [x] Motor de widgets (somente leitura)
- [x] Painel do T.I.
- [ ] Layout editável pelo usuário
- [ ] Layout salvo por usuário

### P4 — Notificações + report de bugs
> Avisos dentro do sistema e canal de bugs
- [ ] Central de notificações
- [ ] Report de bugs

### Infraestrutura — Mapa interativo
> Plantas do 1º e 2º pavimento com editor
- Base: PDFs vetoriais do DWG, sem cotas e etiquetas
- [x] Plantas limpas (sem cotas e etiquetas) e móveis inteiros
- [x] Visualização por andar com zoom e camadas
- [x] Editor de paredes, salas, móveis e equipamentos
- [x] Alinhamento entre andares
- [ ] Regras do Firestore (`infra_andares`) em dev e prod
- [ ] Validação no ambiente de teste
- [x] Agrupar e desagrupar móveis

### Infraestrutura — Vista Técnica
> Mapa de calor dos roteadores e áreas críticas
- Base: máscara de paredes gerada dos PDFs (`img/plantas/*-paredes.png`)
- [x] Cálculo de sinal com as paredes lidas da planta
- [x] Vistas individual, por modelo e em conjunto
- [x] Simulação de posição com antes × depois
- [x] Medições reais e calibração
- [x] Relatório de áreas críticas, interferência e carga
- [x] Catálogo de modelos de roteador no Firestore (`infra_modelos_rede`)
- [ ] Regras do Firestore (`infra_medicoes`, `infra_modelos_rede`) em prod
- [ ] Validação no ambiente de teste

### Dívida técnica
> Limpezas e gargalos conhecidos
- [ ] `loadUltimosRegs()` travando as Rotinas
- [ ] Código morto do Comercial em 5 arquivos JS

## Em alinhamento

### Painel único de T.I.
> Máquinas, impressoras, rede, CFTV e servidores num lugar só
- Coleta: script Python próprio (ping/SNMP) gravando resumos no Firestore
- Fase 2 opcional: Zabbix + Grafana para histórico
- Pendente: definir a visualização

## Ideias

### Monitoramento de impressoras (SNMP)
> Status e toner ao vivo, primeiro bloco do painel único

### Notificações do navegador
> Alerta de novo chamado mesmo fora da aba do sistema

## Concluído

### Melhorias de novembro
> Ajustes no T.I. e nas Configurações
- [x] Remover o botão Novidades (Chamados e Menu Principal)
- [x] Arquivados nos Materiais
- [x] Acessos dentro da tela do usuário (Configurações)
- [x] Administração dividida em SLA, Servidores e Sistema

### Aba Roadmap
> Este roadmap dentro do T.I., lido direto deste arquivo
- [x] Formato do Roadmap.md
- [x] Página e leitor do MD
- [x] Aba restrita aos admins do T.I.
- [x] Validação no ambiente de teste

### Chamados
- [x] Cards por prioridade e tema claro/escuro
- [x] Atribuição manual de chamados
- [x] Templates de chamado
- [x] Solicitante vê só os próprios chamados

### Rotinas
- [x] Checklist de Servidor, Impressoras e CFTV
- [x] Leitura anterior do servidor para comparação
- [x] Faturamento das impressoras salvo no Firestore
- [x] Exportação XLS/PDF por registro
- [x] CFTV com DVRs em blocos separados

### Módulos pai + painéis
- [x] Sidebar por módulo pai
- [x] Motor de widgets
- [x] Painéis do T.I. e do Comercial

### Acessos em 2 níveis
- [x] Módulo concedido pelo Super Admin
- [x] Abas liberadas pelo admin do módulo
- [x] Migração sem perda de dados

### Zero diálogos nativos
- [x] `showConfirm()` global no lugar de `confirm()`
- [x] Toasts no lugar de `alert()`

### Sessão e conexão
- [x] Auto-logoff de 1h em todos os perfis
- [x] Sessão compartilhada entre abas
- [x] Indicador de conexão do Firebase

### Comercial [congelado]
> Em uso até a migração para o sistema novo
- [x] Controle de Obras + Arquivo Morto

---

## Como editar

Só as seções **Ideias**, **Em alinhamento**, **Planejado**, **Em andamento** e **Concluído** aparecem na aba Roadmap.

- `### Título` cria um card. `[pausado]`, `[bloqueado]` ou `[congelado]` no fim do título viram etiqueta.
- `> texto` logo abaixo do título é a descrição curta.
- `- [x]` / `- [ ]` são subtarefas e formam a barra de progresso.
- `- texto` (sem caixa) é uma anotação, fora da contagem.
- O progresso geral soma as subtarefas de Planejado, Em andamento e Concluído.

## Princípios

1. Ideia ou bug descrito não é autorização: plano completo primeiro, implementação só depois do "pode".
2. Necessidades do T.I. furam a fila do roadmap.
3. Proteção por interface é cosmética; regras reais do Firestore entram na fase de servidor.
4. Coleção nova no Firestore exige regra explícita em dev **e** prod.

## Convenções técnicas

- HTML/CSS/JS puro + Firestore, sem frameworks e sem Firebase Auth.
- Ícones Lucide (SVG inline), fontes Plus Jakarta Sans + Space Mono, nada de `confirm()` / `alert()` / `prompt()` nativos.
- Textos da interface curtos e diretos.
- Submódulo novo do T.I. se registra só em `NAV_MODULOS` no `ui.js`.
- Line endings por arquivo (conferir por bytes antes de editar):
  - CRLF: `comercial.js`, `dashboard.js`, `menu.js`, `configuracoes.js`, `widgets.js`, `app-shell.js`, `dashboard.html`, `login.html`, `menu.html`, `comercial.html`, `materiais.html`, `infraestrutura.html/.js/.css`, `comercial.css`, `widgets.css`, `Roadmap.md`
  - LF: `ui.js`, `auth.js`, `rotinas.js`, `inventario.js`, `materials_new.js`, `detail.js`, `forms.js`, `comunicados.js`, `tickets.js`, `firebase.js`, `index.html`, `rotinas.html`, `inventario.html`, `configuracoes.html`, `roadmap.html/.js/.css`
