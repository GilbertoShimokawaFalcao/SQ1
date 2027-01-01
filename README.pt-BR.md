<p align="center"><img src="Resource/SQL_Champion.png" width="720" alt="SQL Champion"></p>

<p align="center">
  <img src="Resource/SQ1.png" width="96" height="96" alt="Símbolo do SQ1 Free">
</p>

# SQ1 Free 1.5.2

[English](README.md)

O SQ1 Free é um aplicativo portátil para trabalhar com **bancos SQLite e MariaDB** e **documentos JSON e TOON** no Windows. Edite registros em uma grade, execute consultas SQL e navegue por coleções JSON e TOON na mesma interface.

## Novidades da versão 1.5.2

- Editor SQL, consultas salvas e resultados reunidos em um painel recolhível acima da tabela.
- Tabela, descrição, filtros e registros podem ser recolhidos para liberar espaço. Transições mais rápidas e cores ajustadas nos temas.
- Resultados SQL têm altura limitada à janela e rolagem própria, com cópia e exportação acessíveis.
- MariaDB aceita roteiros com DELIMITER e rotinas BEGIN/END. SELECT e CALL exibem múltiplos conjuntos de resultados.
- Consulte definições de tabelas, views, functions, procedures, triggers, índices e events pelo explorador MariaDB.

### Correções de bugs

- Corrigido o retorno ao início da grade ao confirmar uma edição no SQLite. A posição de leitura é restaurada após a atualização.
- Erros exibem detalhes do motor ou parser em vermelho. Diagnósticos que podem conter credenciais são ocultados.
- O explorador MariaDB é atualizado após alterações estruturais, inclusive quando um comando posterior do lote falha.

## MariaDB

- Execute o MariaDB localmente com download opcional do motor.
- Explore tabelas e views em grupos distintos e carregue o exemplo Cybercafé.
- No SQLite e no MariaDB, edite ou clone consultas salvas pelo menu de contexto ou dê duplo clique na descrição ao lado do editor.
- Consulte a contagem de registros no cabeçalho das tabelas.

## Baixar e abrir

1. Baixe **SQ1-Free-1.5.2-win-x64-portatil.zip** na página de [Releases do GitHub](https://github.com/GilbertoShimokawaFalcao/SQ1/releases).
2. Extraia **todo o ZIP** para uma pasta em que você possa gravar.
3. Abra **SQ1.exe** na pasta extraída.

O runtime .NET vem no pacote. Mantenha os arquivos auxiliares ao lado do executável. O SQ1 usa a pasta **DB** ao lado do executável para bancos locais e preferências. Preserve essa pasta ao trocar os arquivos do aplicativo. Arquivos vinculados podem ficar em outros locais.

Quando existe uma versão portátil mais nova, aparece **Nova versão disponível** ao lado de **Free**. Clique no aviso para copiar a pasta DB ou, se já souber onde seus bancos estão, seguir para o download. Confirme que seus bancos abrem na nova cópia antes de apagar a pasta antiga.

## SQLite

![SQ1 Free com explorador SQLite, grade de registros e editor SQL](Resource/img_1.png)

- Crie, abra ou importe um banco como cópia. Use o menu de contexto do banco para salvar, escolher um novo destino, exportar um backup ou fechar a conexão. Bancos vinculados podem ser salvos automaticamente. O SQ1 avisa quando há conflito com alterações externas.
- Navegue por tabelas, views, triggers, índices e funções. Você pode incluir uma descrição na tabela e abri-la por duplo clique para ler o texto completo. Os menus das tabelas e colunas oferecem ações como renomear, clonar e excluir.
- Dê duplo clique em uma célula para editar. Ordene por coluna, combine condições de filtro e ajuste o número de registros por página.
- Use **Chaves** para configurar chaves primárias, únicas ou estrangeiras, inclusive compostas onde houver suporte. Crie índices no menu da coluna. **IDX** indica tabelas e colunas indexadas.
- Execute SQL, salve consultas para reutilizar, copie ou exporte resultados. **Ctrl+Enter** executa o SQL selecionado ou o conteúdo do editor.

<details>
<summary>Chaves e relacionamentos do SQLite</summary>

![Configuração de chave estrangeira com colunas locais, tabela referenciada e ações de atualização e exclusão](Resource/img_4.png)
</details>

## JSON e TOON

Edite coleções JSON e TOON em uma grade junto ao payload.

![Uma coleção JSON exibida como grade editável no SQ1 Free](Resource/img_2.png)

- Use **Abrir documento** ou **Carregar exemplo**. Um arquivo JSON pode guardar várias listas de registros com nomes distintos. No explorador, você pode alternar entre coleções, criar, renomear, clonar ou excluir.
- Adicione e edite registros e campos pela grade. Expanda **Payload JSON** para ler ou editar o documento completo. Digite texto normalmente na grade. Use **true** ou **false** sem aspas para booleanos, ou com aspas para guardar essas palavras como texto.
- Busque coleções pelo nome ou pelo campo no explorador. **Buscar no payload** também encontra valores e nomes de campos em objetos e listas aninhados e mostra o caminho de cada resultado.
- O **Filtro avançado** combina condições com **AND** e **OR** na coleção atual e distingue **null** de um campo ausente.
- **Importar dados** cria uma coleção a partir de outro arquivo. **Exportar dados** salva a coleção selecionada separadamente.

## Arquivos, proteção e opções

| Ação | Formatos ou comportamento |
| --- | --- |
| Abrir banco SQLite | .sqlite, .sqlite3, .db; bancos protegidos pelo SQ1 usam .sq1 |
| Abrir documento JSON | .json; documentos protegidos usam .sqdoc |
| Importar dados tabulares | CSV, TSV, JSON, XLSX |
| Exportar dados tabulares | CSV, JSON, XLSX |
| Consultar a ajuda | Passe o mouse sobre um comando ou navegue pelo teclado para ler sua função na **Ajuda rápida** |
| Personalizar | Use **Opções** para mudar o tema, o idioma ou os registros por página |

<details>
<summary>Opções e aparência</summary>

![Opções do SQ1 Free com paginação, tema, idioma e versão instalada](Resource/img_3.png)
</details>

Para relatar um problema, envie a versão do SQ1, os passos para reproduzir e o erro exibido para [contato@gilbertoshimokawafalcao.com.br](mailto:contato@gilbertoshimokawafalcao.com.br).
