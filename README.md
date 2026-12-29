# SQ1 — Standalone SQLite Manager

**Local. Secure. Independent. Zero Installation.**

Gerenciador visual de bancos SQLite que funciona diretamente no navegador, sem instalação, servidor ou conexão com a internet. Desenvolvido em HTML, CSS e JavaScript, utiliza o SQLite real por meio do SQL.js (WebAssembly).

**Versão documentada:** 1.0.5 · Interface em português (Brasil).

## Sumário

- [Recursos](#recursos)
- [Como começar](#como-começar)
- [Gerenciamento de bancos](#gerenciamento-de-bancos)
- [Tabelas e registros](#tabelas-e-registros)
- [Console SQL](#console-sql)
- [Importação e exportação](#importação-e-exportação)
- [Salvamento e backups](#salvamento-e-backups)
- [Atualizações](#atualizações)
- [Segurança e criptografia](#segurança-e-criptografia)
- [Integração com SQBridge](#integração-com-sqbridge)
- [Solução de problemas](#solução-de-problemas)
- [Arquitetura e testes](#arquitetura-e-testes)
- [Tecnologias e licenças](#tecnologias-e-licenças)

## Recursos

- Criação, abertura e gerenciamento de múltiplos bancos na mesma sessão.
- Editor visual de tabelas, colunas e registros, com filtros e paginação.
- Renomeação por duplo clique e editor de PK, UNIQUE, AUTOINCREMENT e FK, inclusive chaves compostas.
- Console SQL com execução de consultas e comandos SQLite.
- Importação e exportação Excel, CSV, JSON e TXT.
- Salvamento automático em arquivos físicos vinculados, quando suportado pelo navegador.
- Criptografia opcional AES-256-GCM para bancos `.sq1`.
- Compatibilidade com bancos SQLite convencionais e arquivos protegidos `.sq1`.
- Funcionamento offline, sem telemetria e sem armazenamento persistente de bancos ou senhas no navegador.

## Como começar

1. Baixe o pacote ZIP do SQ1 e extraia **todos** os arquivos em uma pasta.
2. Abra `index.html` em um navegador atualizado. Chrome, Edge e Brave são opções para testar a gravação direta, sujeita às permissões e ao suporte do ambiente.
3. O programa inicia com um banco vazio. Para experimentar com dados fictícios, abra o arquivo opcional `SQ1.sqlite` incluído no pacote.
4. Use **Novo banco** para criar seu próprio banco ou **Abrir arquivo** para carregar um existente.
5. Use **Salvar arquivo** para escolher o destino físico e aguarde a confirmação de gravação.

Não é necessário instalar Node.js, configurar um servidor ou baixar dependências adicionais para utilizar a aplicação. A extração completa é necessária porque o HTML referencia arquivos locais.

## Gerenciamento de bancos

| Controle | Função |
| --- | --- |
| Novo banco | Cria um banco vazio, com proteção por senha opcional. |
| Abrir arquivo | Abre um banco físico e tenta vinculá-lo para gravação. |
| Importar cópia | Abre uma cópia em memória, sem vínculo de gravação. |
| Salvar arquivo | Salva o banco ativo ou solicita um destino. |
| Novo destino | Salva uma cópia em outro arquivo e altera o vínculo após confirmação. |
| Exportar cópia | Exporta uma cópia completa do banco. |
| Renomear | Altera o nome no catálogo da sessão, não o nome do arquivo físico. |
| Clonar | Cria um banco independente; clones protegidos mantêm a proteção. |
| Excluir | Remove a instância da sessão, não apaga o arquivo físico. |
| Proteger por senha | Prepara uma nova cópia criptografada do banco. |
| Bloquear banco | Bloqueia o banco protegido; exige senha para reabertura. |
| Encerrar sessão | Libera bancos e chaves da sessão após resolver pendências. |

O explorador permite alternar entre bancos. Antes da troca, o SQ1 tenta resolver alterações pendentes do banco atual. Cancelar um salvamento necessário impede a troca. A largura do explorador é ajustável e os controles oferecem ajuda contextual.

## Tabelas e registros

1. Clique em **+ Nova tabela**, informe o nome e configure as colunas.
2. Selecione a tabela no explorador para visualizar seus registros.
3. Use **+ Novo registro** para inserir dados; dê duplo clique em uma célula para editar e pressione Enter para confirmar.
4. Use as ações da linha para clonar ou excluir registros. A clonagem gera novos IDs automáticos quando aplicável; chaves manuais precisam ser informadas.
5. Use **+ Coluna** ou **Estrutura** para gerenciar colunas. Um duplo clique no cabeçalho permite renomeá-las.

Dê duplo clique no **nome da tabela**, ao lado da quantidade de registros, para renomeá-la. As referências compatíveis são atualizadas pelo SQLite.

### Chaves e relacionamentos

Clique em **Chaves** ou na corrente 🔗 do cabeçalho de uma coluna. Selecione a restrição, as colunas locais e confirme. Para FK, selecione a tabela de destino e uma chave primária ou UNIQUE completa. Para chaves compostas, a ordem das colunas locais é a ordem em que aparecem na tabela; confira a correspondência com a chave de destino. As ações ON DELETE e ON UPDATE são opcionais (padrão NO ACTION). CASCADE pode alterar ou remover registros relacionados em operações futuras.

| Indicador | Significado |
| --- | --- |
| 🔑 PK | Chave primária |
| U | Índice/restrição UNIQUE (pode ser composta) |
| 🔗 FK | Chave estrangeira; passe o mouse para ver a referência |
| ROWID | Coluna INTEGER PRIMARY KEY, alias do identificador interno |
| AI | AUTOINCREMENT, disponível para uma única coluna INTEGER PRIMARY KEY |

UNIQUE é criado por índice. Para adicionar PK, FK ou AUTOINCREMENT a uma tabela existente, o SQLite precisa reconstruí-la. O SQ1 executa o lote em uma cópia, conserva os dados, índices explícitos e sequência AUTOINCREMENT existente e rejeita falhas. A adição de uma PK INTEGER pode alterar ROWIDs antigos. Tabelas com chaves de entrada, autorreferências, views ou triggers no banco, estruturas especiais (STRICT, WITHOUT ROWID, geradas ou virtuais) e DDL não suportado requerem migração SQL manual. Não há remoção automática de chaves nem substituição de PK existente. Exporte um backup antes de fazer alterações estruturais.

A exclusão de colunas verifica dependências. Índices explícitos podem ser removidos após confirmação; dependências complexas exigem uma migração SQL planejada.

A grade consulta o SQLite em páginas de 10 registros. Role a grade ou use **Carregar mais 10**. Os filtros consultam o banco inteiro, não apenas os registros visíveis. Condições disponíveis: contém, igual a, começa com, maior que, menor que, é NULL e não é NULL.

## Console SQL

Digite os comandos no editor e clique em **Executar SQL** ou pressione `Ctrl+Enter`. O console oferece atalhos para listar tabelas e demonstrar INSERT, além de copiar e exportar resultados.

Exemplo independente, para executar em um banco de testes:

```sql
CREATE TABLE IF NOT EXISTS Produtos (
    Id INTEGER PRIMARY KEY AUTOINCREMENT,
    Nome TEXT NOT NULL,
    Valor REAL NOT NULL
);

INSERT INTO Produtos (Nome, Valor)
VALUES ('Monitor', 1500.90);
```

```sql
SELECT Id, Nome, Valor
FROM Produtos
ORDER BY Id DESC
LIMIT 10;
```

```sql
UPDATE Produtos SET Valor = 1400.90 WHERE Id = 1;
DELETE FROM Produtos WHERE Id = 1;
```

Execute os exemplos de alteração apenas em dados de teste. Confira o `WHERE` antes de executar UPDATE ou DELETE. Para listar tabelas:

```sql
SELECT name FROM sqlite_master
WHERE type = 'table' AND name NOT LIKE 'sqlite_%';
```

O dialeto é SQLite, não SQL Server: use `LIMIT` em vez de `TOP`. Lotes SQL são atômicos no motor antes da tentativa de gravação física. Valores `REAL` usam ponto flutuante; para valores monetários que exigem exatidão, considere inteiros em unidades mínimas.

## Importação e exportação

Use **Importar dados** para criar uma tabela ou acrescentar registros compatíveis a uma tabela existente.

| Formato | Observação |
| --- | --- |
| Excel (.xlsx) | Apenas a primeira aba é importada. |
| CSV / TXT | Dados tabulares. |
| JSON | Registros estruturados. |

Use cabeçalhos únicos na primeira linha dos formatos tabulares. Limites de importação: 20.000 linhas, 256 colunas e 20 MB. Confira os tipos de dados e a prévia antes de confirmar.

**Exportar dados** permite escolher a tabela atual, todas as tabelas do banco ativo ou aquelas cujo nome começa com um prefixo (comparação literal sem distinção entre maiúsculas e minúsculas, por exemplo: `Custos`). A prévia informa a quantidade e os nomes das tabelas. A exportação inclui todos os registros, ignorando filtros e paginação da grade. A seleção em lote inclui tabelas, não views; uma view selecionada pode ser exportada individualmente.

Escolha o formato de cada arquivo (Excel, CSV, JSON ou TXT) e o destino:
- **Download:** uma tabela gera um arquivo; várias tabelas geram um ZIP offline com um arquivo por tabela.
- **Escolher pasta:** quando o navegador permite, autorize uma pasta de destino. O SQ1 cria uma subpasta exclusiva para o lote, com nomes de arquivos sem colisões, e não substitui exportações anteriores. Se ocorrer uma falha, informa quantos arquivos foram concluídos; os anteriores são mantidos.

O formato ZIP não utiliza compressão e tem limite de 4 GiB; grandes exportações podem consumir bastante RAM. Para lotes grandes, prefira a gravação em pasta. O seletor de pasta depende do navegador e das permissões; quando indisponível, use o download.

**Exportar resultado** continua exportando o resultado SQL. **Exportar cópia** gera uma cópia completa do banco, incluindo o esquema e as restrições. Exportações tabulares, inclusive ZIP, não preservam PK/FK/UNIQUE e não herdam a criptografia do banco protegido; há confirmação antes da exportação.

## Salvamento e backups

Com um arquivo vinculado e permissão de escrita, alterações SQL, visuais e importações ficam pendentes em memória e são gravadas em lotes a cada 60 segundos enquanto a sessão estiver ativa e disponível. Salvar manualmente, trocar de banco ou encerrar a sessão pelo SQ1 força a gravação. Uma interrupção abrupta pode perder alterações pendentes; o navegador não garante gravação ao fechar a aba. A gravação é verificada por releitura e comparação dos bytes.

O indicador mostra o estado da gravação, pendências e a hora da última gravação ou backup confirmado. O contador representa operações que modificaram o banco, não a quantidade de linhas afetadas. Consultas e erros SQL não aumentam o contador.

- `Ctrl+S`: salva o banco ativo.
- Sem suporte à gravação direta, use importação/exportação de cópias ou download manual. Confirme o arquivo no disco antes de confirmar o backup na interface.
- Não edite o mesmo arquivo simultaneamente em outros programas ou abas. O SQ1 detecta mudanças externas antes de sobrescrever, mas não oferece coordenação transacional entre programas.
- Aguarde a ausência de pendências antes de fechar. Fechamento forçado, falha do navegador ou queda de energia podem perder mudanças não gravadas.

Mantenha backups independentes em outro local. Não há backup periódico automático.

## Atualizações

O SQ1 consulta silenciosamente a versão publicada na branch `main` do [repositório oficial](https://github.com/GilbertoShimokawaFalcao/SQ1) ao iniciar. A consulta não envia os seus bancos, arquivos, senhas ou chaves; o GitHub recebe a requisição normal de rede. Sem internet, o SQ1 continua funcionando. Use **Atualizações** para verificar manualmente.

Quando há versão superior, o modal mostra as notas. **Mais tarde** fecha o aviso. **Baixar ZIP** abre o download do snapshot do commit. **Atualizar agora** instala somente arquivos de aplicação alterados, se o navegador permitir acesso autorizado à pasta: salve os bancos, encerre a sessão, selecione a pasta do SQ1 e aguarde o recarregamento. Faça backup da pasta antes de testar. O instalador compara SHA-256 e protege arquivos locais modificados; não altera arquivos de banco e não apaga arquivos. Se não conseguir escrever, use o ZIP em outra pasta.

O SHA-256 é uma verificação de integridade, não uma assinatura digital independente. O canal confia na segurança do repositório oficial e no HTTPS. Uma interrupção forçada durante gravação de vários arquivos pode deixar a instalação parcial: preserve o ZIP anterior e feche as demais abas do SQ1 antes de atualizar.

Para publicar e testar novas versões pela `develop` e `main`, consulte [Atualizações e releases](Docs/ATUALIZACOES.md).

## Segurança e criptografia

| Extensão | Descrição |
| --- | --- |
| `.sqlite`, `.db`, `.sqlite3` | SQLite convencional, sem criptografia do SQ1. |
| `.sq1` | Contêiner criptografado próprio do SQ1. |

Ao criar um banco protegido ou usar **Proteger por senha**, informe uma senha de pelo menos 12 caracteres. Use uma frase secreta longa e exclusiva. Não existe recuperação de senha. Ao proteger um banco existente, salve a nova cópia e confira sua abertura antes de tratar o arquivo original sem proteção.

### Especificação do contêiner protegido

- AES-256-GCM, tag de autenticação de 128 bits.
- PBKDF2-HMAC-SHA-256, 600.000 iterações.
- Salt aleatório de 16 bytes e nonce de 12 bytes novo por cifragem.
- Chave Web Crypto não exportável; cabeçalho autenticado.
- Formato: `SQCENC01 | salt (16 bytes) | IV (12 bytes) | ciphertext + tag (16 bytes)`.

O contêiner não é SQLCipher nem um arquivo SQLite diretamente legível por ferramentas convencionais. A criptografia exige Web Crypto em contexto seguro e protege os dados em repouso, não contra malware, extensões maliciosas ou acesso à sessão desbloqueada.

O SQ1 não persiste bancos, senhas ou chaves em IndexedDB, localStorage ou sessionStorage. Preferências visuais podem ser armazenadas. O navegador e o sistema operacional podem manter vestígios fora do controle da aplicação. Não há garantia de apagamento forense de memória nem auditoria independente de segurança.

## Integração com SQBridge

O SQBridge é uma biblioteca complementar e independente, destinada ao acesso programático a bancos SQLite e arquivos protegidos `.sq1`. Não é necessário para executar o SQ1.

## Solução de problemas

| Problema | Orientação |
| --- | --- |
| A interface não abre corretamente | Confira se todo o ZIP foi extraído e se os arquivos auxiliares estão presentes. |
| Não consigo salvar diretamente | Verifique as permissões ou utilize exportação de cópia e confirmação manual. |
| Arquivo alterado externamente | Preserve a cópia externa e salve em um novo destino para evitar perda de dados. |
| Senha incorreta ou arquivo adulterado | Confira a senha e tente um backup íntegro; não há recuperação de senha. |
| Banco grande ou consulta lenta | Use filtros e LIMIT. O banco aberto reside em memória e gravações copiam o arquivo inteiro. |

## Arquitetura e testes

```text
SQ1/
├── index.html
├── SQ1.sqlite             # Banco demonstrativo
├── Modules/               # Interface, operações e transferência
├── Shared/                # Motor, criptografia, persistência e estilos
├── Database/              # Scripts e geração do exemplo
├── Docs/                  # Arquitetura e histórico de testes
└── Tests/                 # Testes automatizados
```

Para desenvolvimento, com Node.js instalado:

```bash
node --test Tests/*.test.cjs
```

**Resultado verificado: 61 testes aprovados, 0 falhas.** Os testes cobrem SQL, importação, catálogo, criptografia e persistência, incluindo cenários de DOM e arquivos simulados. O teste opcional `Tests/BrowserPersistence.check.cjs` requer Playwright e Chromium. A validação do seletor nativo, permissões e fechamento em navegador real permanece pendente.

Consulte [a arquitetura](Docs/ARCHITECTURE.md) e [os testes da v1.0](Docs/TESTES_V10.md) para detalhes técnicos.

## Tecnologias e licenças

O SQ1 oferece uma interface visual e uma camada de gerenciamento e persistência sobre tecnologias existentes. Não implementa um novo motor SQLite.

- [SQLite](https://www.sqlite.org/copyright.html): motor de banco de dados, domínio público.
- [SQL.js 1.14.1](https://github.com/sql-js/sql.js): disponibiliza SQLite em JavaScript/WebAssembly, licença MIT. [Licença distribuída](Shared/Database/vendor/LICENSE.txt).
- [ExcelJS 4.4.0](https://github.com/exceljs/exceljs): leitura e escrita de planilhas Excel, licença MIT. [Licença distribuída](Shared/DataFormats/vendor/LICENSE-ExcelJS.txt).
- Web Crypto API e File System Access API: recursos nativos do navegador.

Preserve os avisos de direitos autorais e os textos de licença das dependências ao redistribuir o pacote. As licenças de terceiros não definem automaticamente a licença do código próprio do SQ1; consulte a licença do projeto quando publicada.

---

**SQ1 — Seu banco de dados, seus arquivos, seu ambiente.**

### Ordenação da grade
Use ↕ no cabeçalho para ordenar toda a consulta; clique novamente para inverter ↑/↓. A ordenação segue os tipos e collation do SQLite, mantém o filtro e não altera o arquivo.
