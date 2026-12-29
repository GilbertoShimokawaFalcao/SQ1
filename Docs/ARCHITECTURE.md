# SQ1 — arquitetura

Interface independente de domínio, SQLite via SQL.js, sem servidor. Módulos:

- `Shared/Database/DatabaseEngine.js`: SQLite, leitura, lotes SQL sobre cópia, validação e exportação.
- `Shared/Database/CryptoVault.js`: versão 1 do contêiner autenticado, Web Crypto (PBKDF2 e AES-GCM). O cabeçalho é AAD; arquivo protegido é validado antes de adotar o engine. Chave não exportável; chave ativa apenas em memória.
- `Shared/Database/FilePersistence.js`: leitura, verificação prévia de versão por bytes, gravação via handle e leitura de confirmação. Não usa IndexedDB.
- `Modules/DatabaseManager/Interaction.js`: modais de confirmação/nome, distinção entre cancelar e criar sem criptografia, ajuda contextual e tooltips.
- `Modules/DatabaseManager/script.js`: orquestração da sessão, catálogo em memória, arquivos, ciclo de senha e estado pendente. Snapshots de bancos protegidos inativos permanecem cifrados em memória. Não armazena chaves por instância; solicita a senha ao selecionar uma instância protegida.
- `Modules/DatabaseManager/CatalogManager.js`: validação de nomes e contratos do catálogo.
- `Modules/DatabaseManager/VisualEditor.js` e `TableOperations.js`: CRUD, filtros, paginação, clonagem, dependências.
- `Modules/DataTransfer/DataTransfer.js` e `Shared/DataFormats/DataFormats.js`: conversões tabulares. `Modules/DataTransfer/BatchExport.js` centraliza seleção literal, nomes portáteis, ZIP local sem compressão e gravação em subpastas autorizadas.

## Fluxo de gravação

1. SQL confirma lote sobre uma cópia do SQLite antes de adotar alteração.
2. Marca a instância pendente antes de qualquer operação assíncrona e incrementa o contador de lotes efetivamente alterados. O estado pendente da instância é separado do total de bancos com pendência.
3. Serializa o SQLite; se protegido, cifra com nonce novo, usando a chave ativa.
4. Se há handle, valida arquivo anterior, grava e relê para verificar. Somente então zera o contador, atualiza a hora e remove a pendência. Se falhar, mantém bytes e contador intactos; sem handle, o usuário escolhe salvar/exportar. Uma exportação por download requer confirmação manual.
   O mesmo método de gravação vinculada é usado no ciclo de 60 segundos, na troca de banco e no encerramento; não dispara seletor nem solicita permissões durante retry. O mutex da interface (busy) evita gravações simultâneas. O handle permanece em RAM e não há acesso ao caminho absoluto.
5. Antes de trocar a instância, o orquestrador exige confirmação da gravação ou do backup manual; se falhar, a instância ativa permanece em memória. A remoção usa um sucessor sem criptografia ou um espaço vazio, nunca desbloqueando outra instância.
6. Ao sair, o browser é avisado sobre pendências; não depende de escrita assíncrona no evento de fechamento. A mudança de visibilidade pode tentar um flush antecipado. Encerrar sessão não é permitido com pendências.

## Limites e compatibilidade

A extensão padrão protegida é `.sq1`.


O protocolo de criptografia não é SQLCipher. SQLite de outros programas precisa ser aberto normalmente ou por conversão explícita. O arquivo protegido é compatível com implementações do contêiner SQCENC01, incluindo SQBridge. File System Access depende do navegador e permissões; não existe autosave garantido em fallback de download. O SQL.js precisa dos dados em memória para consultar. Não se promete apagar vestígios forenses, fazer sincronização entre processos, proteger memória desbloqueada ou recuperar senhas esquecidas.

- `Modules/DatabaseManager/SchemaRelations.js`: introspecção de PK, índices UNIQUE, FK e alias ROWID; construção de migrações conservadoras, executadas em cópia atômica pelo DatabaseEngine.
