# Roadmap — Gestão T.I

> Plataforma interna da Premovale · foco atual: módulo T.I.
> Prod: `ti.premovale.com.br` (`chamados-p`) · Dev: `chamados-dev-1650a`
> Última revisão: 07/12/2026

## Em andamento

### Versão do sistema (entregas de 11/08)
> Splash de atualização e número da versão, refeitos (inicial 1.1.0)
- [x] Splash de atualização (`config/versao`)
- [x] Rótulo "Gestão · vX.Y.Z" na navbar
- [x] Impressão por lista fixa (JS + CSS + HTML)
- [x] Validação no ambiente de teste (vai junto para a produção)

### Infraestrutura — Parque administrativo
> Computadores, notebooks, impressoras, roteadores e TVs da rede
- [x] Categorias fixas no lugar dos tipos
- [x] Dados de rede (IP, MAC, hostname) e Wi-Fi dos roteadores
- [x] Filtros por categoria, setor, status e mapa
- [x] Validação no ambiente de teste
- [x] Limpeza dos registros da Fase 1 no dev (`infra_tipos` e equipamentos antigos)
- [x] Regras do Firestore e dados migrados para o `chamados-p`
- [ ] Deploy do site no `chamados-p`
- [ ] Acesso à Infraestrutura para os admins do T.I. na produção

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
- [x] Regras do Firestore (`infra_andares`) em dev e prod
- [x] Validação no ambiente de teste
- [x] Agrupar e desagrupar móveis
- [x] Redimensionar e espelhar móveis; novas peças (Reuleaux, estação dupla, mesa em U…)
- [x] Portas com tipo e estado (aberta/fechada)
- [x] Estante com piso (4,35 × 0,85 m, mezanino de madeira)

### Infraestrutura — Vista Técnica
> Mapa de calor dos roteadores e áreas críticas
- Cálculo com a planta configurada; paredes do DWG (`img/plantas/*-paredes.png`) só com a chave do andar
- [x] Cálculo de sinal com as paredes lidas da planta
- [x] Vistas individual, por modelo e em conjunto
- [x] Simulação de posição com antes × depois
- [x] Medições reais e calibração
- [x] Relatório de áreas críticas, interferência e carga
- [x] Catálogo de modelos de roteador no Firestore (`infra_modelos_rede`)
- [x] Regras do Firestore (`infra_medicoes`, `infra_modelos_rede`) em prod
- [x] Validação no ambiente de teste

### Infraestrutura — CFTV no mapa (piloto ADM)
> Câmeras do administrativo com campo de visão e status do relatório diário
- Fonte única: cadastro da Rotinas (`rotinas_config/cameras`), ligado pelo `camId`
- Escopo: DVR 1 (ADM, 32 câmeras) + 3 do DVR 3 (Seg. do Trabalho, Almoxarifado interno e frente)
- Câmeras Intelbras VIP: padrão por lente 2,8 mm (104°, 9 m) e 3,6 mm (85°, 12 m), ajustável
- Status do último `rotinas_cftv`: ativo, inativo, intermitente e não instalado
- Posições por ambiente (ids novos da Rotinas mudam entre dev e prod)
- Móveis altos tapam a visão (estante com piso), para achar os pontos cegos
- [x] Modo próprio "CFTV" ao lado de Planta e Vista Técnica
- [x] Ferramenta Câmera no editor (posição, direção, abertura e alcance)
- [x] Cone colorido pelo status e aviso de relatório antigo
- [x] Cone recortado pelas paredes e móveis altos (vidro e porta aberta não bloqueiam)
- [x] Painel com contadores, lista por DVR e câmeras sem posição
- [x] Bordas do cone ajustáveis (1°) e fim da visão manual por câmera
- [x] Altura dos móveis: a partir de 1,50 m tapa a visão (estante com piso: 4,3 m)
- [x] Cálculo só com a planta configurada; paredes do DWG por chave no andar (Wi-Fi e câmeras)
- [x] Validação da fase 1 no ambiente de teste
- [x] Fase 2: áreas sem câmera tracejadas e % de cobertura por sala
- [ ] Validação da fase 2 no ambiente de teste

### Infraestrutura — Mapa da produção (câmeras)
> Área fabril no mapa para posicionar câmeras e mapear racks, com cálculo de visão que considera alturas
- Planta do DWG atualizado (ADEQUAÇÕES 2026 - MOD - LAVADOR - 01, em cm): sem hachuras; pilares (333) e postes (84) destacados; formas das peças, trilhos dos pórticos, limite do terreno e taludes; 8 px/m (~608 × 389 m)
- Módulos mapeados à mão (salas com nível do piso)
- Central de Concreto: piso superior (10 m) dentro da própria área Produção (seletor Térreo/Superior); laboratório no térreo; equipamentos em cinza-claro e estrutura em destaque
- Câmeras dos DVRs 2 a 5 listadas na produção; altura padrão de 7 m, ajustável por câmera
- Ponto visto = pessoa a 1,50 m do piso; parede sem altura = 3 m; porta = 2,10 m
- [x] Fase 1: área Produção, resolução do cálculo proporcional ao tamanho, Wi-Fi separado por prédio
- [x] Fase 2: cálculo com altura (câmera, paredes, móveis com base e topo, nível do piso, sombras)
- [x] Planta atualizada pelo DWG novo
- [x] Validação no ambiente de teste
- [x] Móveis da produção: pórtico rolante e ponte rolante (encaixam entre os trilhos do DWG e deslizam ao longo deles), esteira, silo, reservatório e máquina
- [x] Racks no mapa: móvel Rack com número; no modo CFTV, lista de racks com as câmeras de cada um e ligação rack → câmeras
- [x] Validação dos móveis e racks no ambiente de teste
- [x] Piso superior na mesma área: sala com laje, paredes/móveis/salas/câmeras por piso, visão e cobertura por piso
- [ ] Validação do piso superior da Central no ambiente de teste

### Dívida técnica
> Limpezas e gargalos conhecidos
- [x] `loadUltimosRegs()` travando as Rotinas (falha isolada por consulta; config e registros em paralelo)
- [x] Código morto da sidebar antiga (botão do Comercial e submenus) em 6 arquivos JS
- [ ] Regras legadas (`changelog`, `counters`, `_ping`, `infra_tipos`) depois do deploy na produção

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
