# AI Document Processing Lab

**Node.js · Automação de documentos · Integrações · Validação · Testes**

Demonstração independente e offline, inspirada na arquitetura de um fluxo de processamento documental com n8n. Explora como coordenar uma etapa de auditoria e extração assistida por IA, validar o resultado, detectar duplicidades e controlar um registro opcional em um sistema externo.

Não utiliza documentos reais, informações pessoais, código de clientes ou serviços externos. O auditor/extrator, o banco de dados e o ERP são componentes simulados.

## Arquitetura

```mermaid
flowchart TD
    A[Entrada sintética] --> B[Estado inicial e eventos]
    B --> C{Validação de arquivo}
    C -- Inválido --> R[Rejeitado]
    C -- Válido --> D[Auditor e extrator simulado]
    D --> E{Resultado conclusivo e campos válidos?}
    E -- Rejeitado --> R
    E -- Ambíguo --> H[Revisão necessária]
    E -- Sim --> M{Município reconhecido?}
    M -- Não --> H
    M -- Sim --> F{Identidade já reservada?}
    F -- Sim --> X[Duplicado]
    F -- Não --> G[Persistir campos simulados]
    G --> I{Registro solicitado?}
    I -- Não --> J[Concluído]
    I -- Sim --> K[ERP simulado]
    K -- Confirmação válida --> J
    K -- Falha ou estado incerto --> H
```

Cada etapa registra um evento no histórico. Somente resultados que atendem a regras explícitas autorizam efeitos posteriores. A solicitação de cadastro exige uma flag booleana; o sistema impede mais de um registro para a mesma referência fictícia, inclusive quando a resposta do ERP é ambígua.

## Rodar localmente

Requisito: **Node.js 22+**. Nenhuma dependência externa.

```bash
npm test
npm run demo
```

A demonstração processa duas requisições fictícias referentes à mesma identidade:

| Requisição | Resultado | Chamadas acumuladas ao ERP |
|---|---|---:|
| DEMO-REQ-001 | Concluído | 1 |
| DEMO-REQ-002 | Duplicado | 1 |

Os resultados incluem status, referências fictícias e eventos estruturados; não incluem o conteúdo do arquivo recebido.

## Cobertura dos testes

| Categoria | Exemplos |
|---|---|
| Validação da entrada | Flag booleana, arquivo inválido, limite de tamanho |
| Controle de qualidade | Rejeição, extração inconclusiva, falha do auditor |
| Consistência | Município inválido, dados persistidos e separação da trilha |
| Integração | Registro opcional e confirmação com referência válida |
| Idempotência | Duplicidade sequencial e concorrente no adaptador em memória |
| Falhas | Identificador ausente, rejeição explícita e timeout sem reenvio |

**Validação local:** 14 de 14 testes aprovados no Node.js 24.24.0. O workflow de CI configura Node 22 e 24; a execução no [GitHub Actions](https://github.com/fakenmh/ai-document-processing-lab/actions/runs/51500105007) foi concluída com sucesso.

## Organização

```text
src/pipeline.js        Orquestração, regras e estados
src/mocks.js           Banco, auditoria e ERP fictícios
src/demo.js            Exemplo de execução local
test/pipeline.test.js  Testes de cenários e efeitos
.github/workflows/ci.yml
```

## Limitações e próximos passos

- A entrada representa os dados de um webhook, porém não existe servidor HTTP ou autenticação real neste exemplo.
- O arquivo contém somente um cabeçalho fictício para teste. A checagem de MIME, prefixo e tamanho não substitui um parser seguro, verificação de conteúdo e análise antimalware.
- O auditor simulado não executa OCR, Gemini nem outro modelo de IA. A lista de municípios também é fictícia.
- Em um fluxo real, a reserva atômica de identidade e o estado de processamento exigiriam armazenamento persistente e restrições de unicidade. O mock demonstra somente a coordenação em um processo Node.
- A repetição de uma mesma referência de requisição é rejeitada pelo repositório; não há replay de resposta armazenada. O registro em estado incerto exige reconciliação externa, implementada apenas como estado de revisão neste laboratório.
- Um erro explícito também fica em revisão; não libera automaticamente a identidade.
- A arquitetura pode ser transposta para nós de webhook, validação, auditoria, banco e HTTP Request no n8n, mas este código não é um workflow importável nem foi testado no runtime do n8n.
- Para uma aplicação real seriam necessários controles de acesso, proteção e minimização de dados pessoais, auditoria persistente, autenticação externa e reconciliação transacional.

## English summary

A dependency-free Node.js lab for document-processing orchestration, using entirely synthetic inputs and mock audit, extraction, database and ERP adapters. It demonstrates validation, state transitions, duplicate guards and conservative handling of ambiguous registration outcomes. No network calls or real AI inference. Run `npm test` and `npm run demo`.
