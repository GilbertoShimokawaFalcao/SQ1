# SQ1 1.0.2 — chaves e relacionamento

Executar: `node --test Tests/*.test.cjs`.

Cobertura nova com SQL.js real:
- FK composta, CASCADE, renomeação nativa de tabela e coluna referenciadas.
- Preservação de registros, índices explícitos e sequência AUTOINCREMENT.
- PK composta com ROWID preservado e rejeição de NULL.
- UNIQUE com rejeição de valores duplicados.
- Criação e conversão de INTEGER PRIMARY KEY AUTOINCREMENT.
- FK órfã, PK duplicada e dependências de entrada: operação bloqueada e banco original preservado.

Validação manual sugerida (cópia de teste, Chrome):
1. Abra SQ1.sqlite e selecione Exemplo. Duplo clique no nome acima da grade, renomeie e confira a lista lateral.
2. Duplo clique no cabeçalho de uma coluna para renomeá-la.
3. Crie duas tabelas simples. Na primeira, defina um ID INTEGER como PK/AUTOINCREMENT. Na segunda, clique na corrente no cabeçalho da coluna que fará a referência, escolha a primeira tabela e seu ID.
4. Confira as etiquetas PK, ROWID, AI e FK. Insira um valor inexistente na tabela filha: o SQLite deve recusar.
5. Teste UNIQUE em uma coluna com duplicatas; os dados devem permanecer iguais.
6. Vincule um arquivo físico e confira a gravação automática após a alteração de esquema.

Limitação: o Chromium instalado neste ambiente não tem o executável real, por isso não foi possível rodar a interface no navegador. O teste de motor usa SQLite real e a regressão de sessão usa simulação.
