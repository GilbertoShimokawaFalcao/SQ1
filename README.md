<p align="center"><img src="Resource/SQL_Champion.png" width="720" alt="SQL Champion"></p>

<p align="center">
  <img src="Resource/SQ1.png" width="96" height="96" alt="SQ1 Free logo">
</p>

# SQ1 Free 1.5.1

[Português (Brasil)](README.pt-BR.md)

SQ1 Free is a portable desktop app for working with **SQLite and MariaDB databases** and **JSON and TOON documents** on Windows. Edit records in a grid, run SQL queries and explore JSON and TOON collections in the same app.

## 1.5.1

Validated CSV/Excel imports in SQLite and MariaDB, BLOB extensions and 2-second tooltips.

### Bug fixes

Fixed type changes in empty SQLite tables blocked by unrelated dependencies and clarified credential selection; invalid imports preserve data.


## New in 1.5.1

- Database menus organized by connection, security, import and export.
- Right-click the Tables folder to create tables or open the relationship designer. Database types are grouped by category.
- Native BLOBs display only their size in forms. All MariaDB binary types remain available, without chunked attachments.
- Insert columns before or after in the display order. Double-click a type or key badge to open its options.
- Select accounts by double-clicking in the user manager and view internal account permissions.
- Clearer messages for large files, incompatible values and column or connection limits.
- View installed components from the release information panel.

## MariaDB

- Run MariaDB locally with an optional engine download.
- Browse tables and views separately and load the Cybercafé sample.
- In SQLite and MariaDB, edit or clone saved queries from the context menu, or double-click their description beside the editor.
- View row counts in table headers.

## Download and run

1. Download **SQ1-Free-1.1.5-win-x64-portatil.zip** from [GitHub Releases](https://github.com/GilbertoShimokawaFalcao/SQ1/releases).
2. Extract **the entire ZIP** into a folder you can write to.
3. Open **SQ1.exe** from the extracted folder.

The .NET runtime is included. Keep the other files beside the executable. SQ1 uses the **DB** folder beside the executable for local databases and preferences. Keep that folder when replacing the application files. Linked files can be stored elsewhere.

When a newer portable release is available, **New version available** appears next to **Free**. Click it to back up the DB folder or, if you know where your databases are saved, continue to the download. Confirm that your databases open in the new copy before deleting the old folder.

## SQLite

![SQ1 Free with the SQLite explorer, record grid and SQL editor](Resource/img_1.png)

- Create, open or import a database as a copy. Use the database context menu to save, choose a new destination, export a backup or close the connection. Linked databases can save automatically. SQ1 reports conflicts with external changes.
- Browse tables, views, triggers, indexes and functions. Add an optional table description and double-click it to read it in full. Table and column menus offer actions such as renaming, cloning and deleting.
- Double-click a cell to edit it. Sort by column, combine filter conditions and adjust the number of records per page.
- Use **Keys** to configure primary, unique or foreign keys, including composite keys where supported. Create an index from the column menu. **IDX** marks indexed tables and columns.
- Run SQL, save queries for reuse, then copy or export the results. **Ctrl+Enter** runs the selected SQL or the current editor contents.

<details>
<summary>SQLite keys and relationships</summary>

![Foreign-key settings with local columns, referenced table and update and delete actions](Resource/img_4.png)
</details>

## JSON and TOON

Edit JSON and TOON collections in a grid alongside the payload.

![A JSON collection shown as an editable grid in SQ1 Free](Resource/img_2.png)

- Use **Open document** or **Load sample**. One JSON file can hold several named arrays of records. Use the explorer to switch between collections, create one, rename it, clone it or delete it.
- Add and edit records and fields in the grid. Expand **JSON payload** to read or edit the complete document. In the grid, plain text is accepted directly. Use unquoted **true** or **false** for boolean values, or quote them to store text.
- Find collections by name or field in the explorer. **Search payload** also finds values and field names inside nested objects and arrays and shows their paths.
- **Advanced filter** combines conditions with **AND** and **OR** in the current collection, and distinguishes **null** from a missing field.
- **Import data** creates a collection from another file. **Export data** saves the selected collection separately.

## Files, protection and options

| Task | Formats or behavior |
| --- | --- |
| Open SQLite | .sqlite, .sqlite3, .db; password-protected SQ1 databases use .sq1 |
| Open JSON | .json; password-protected documents use .sqdoc |
| Import tabular data | CSV, TSV, JSON, XLSX |
| Export tabular data | CSV, JSON, XLSX |
| Get help | Hover over or focus a command to read its purpose in **Quick help** |
| Customize the app | Use **Options** to change the theme, language or rows per page |

<details>
<summary>Options and appearance</summary>

![SQ1 Free Options showing page size, theme, language and installed version](Resource/img_3.png)
</details>

To report a problem, include the SQ1 version, the steps that led to the issue and the error shown. Send it to [contato@gilbertoshimokawafalcao.com.br](mailto:contato@gilbertoshimokawafalcao.com.br).
