/* SQLite adapter shared by SQ1 modules. No network or server. */
(function (root) {
  'use strict';
  const namespace = root.SQCrazy = root.SQCrazy || {};
  function decodeBase64(value) {
    return Uint8Array.from(atob(value), char => char.charCodeAt(0));
  }
  function sameBytes(a, b) {
    return a.length === b.length && a.every((value, index) => value === b[index]);
  }
  function quoteIdentifier(name) { return '"' + String(name).replace(/"/g, '""') + '"'; }

  class DatabaseEngine {
    constructor(SQL, bytes) {
      this.SQL = SQL;
      this.db = this.open(bytes);
    }
    open(bytes) {
      const db = bytes ? new this.SQL.Database(bytes) : new this.SQL.Database();
      try {
        if (!bytes || !bytes.length) db.run('PRAGMA user_version = 0');
        db.run('PRAGMA foreign_keys = ON');
        const check = db.exec('PRAGMA quick_check');
        if (check[0]?.values[0]?.[0] !== 'ok') throw new Error('O arquivo não passou na verificação de integridade.');
        return db;
      } catch (error) { db.close(); throw error; }
    }
    static async create(init, wasm, initial) {
      return new DatabaseEngine(await init({wasmBinary: wasm}), initial);
    }
    export() {
      const bytes = this.db.export();
      this.db.run('PRAGMA foreign_keys = ON');
      return bytes;
    }
    inspect() {
      const result = this.db.exec("SELECT name, type FROM sqlite_schema WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name");
      return (result[0]?.values || []).map(([name,type]) => ({name,type}));
    }
    read(sql) {
      if(!/^\s*SELECT\b/i.test(sql) && !/^\s*PRAGMA\s+table_xinfo\s*\(/i.test(sql)) throw Error('Consulta interna somente leitura.');
      const statement=this.db.prepare(sql);
      try {
        const columns=statement.getColumnNames(), values=[];
        while(statement.step())values.push(statement.get());
        return {columns,values};
      } finally {statement.free();}
    }
    execute(sql) {
      if (!sql.trim()) throw new Error('Digite um comando SQL.');
      const before = this.export();
      const candidate = this.open(before);
      let adopted = false;
      try {
        // Execute a full batch on a working copy. Errors leave the live database intact.
        const results = [];
        for (const statement of candidate.iterateStatements(sql)) {
          const columns = statement.getColumnNames();
          const values = [];
          while (statement.step()) values.push(statement.get());
          if (columns.length) results.push({columns, values});
        }
        const changes = candidate.exec('SELECT total_changes()')[0].values[0][0];
        // An open transaction would be rolled back by SQL.js export. Reject it.
        try { candidate.run('BEGIN; ROLLBACK;'); }
        catch (_) { throw new Error('A transação ficou aberta. Inclua COMMIT ou ROLLBACK no mesmo lote.'); }
        const after = candidate.export();
        candidate.run('PRAGMA foreign_keys = ON');
        const changed = !sameBytes(before, after);
        if (changed) {
          const old = this.db;
          this.db = candidate;
          adopted = true;
          old.close();
        }
        return { results, changes, changed, bytes: changed ? after : before };
      } finally {
        if (!adopted) candidate.close();
      }
    }
    replace(bytes) {
      if (bytes && (bytes.length < 100 || String.fromCharCode(...bytes.slice(0, 16)) !== 'SQLite format 3\0')) {
        throw new Error('Selecione um arquivo SQLite 3 válido.');
      }
      const candidate = this.open(bytes);
      const old = this.db;
      this.db = candidate;
      old.close();
      return this.export();
    }
  }
  Object.assign(namespace, { DatabaseEngine, decodeBase64, quoteIdentifier });
  if (typeof module !== 'undefined' && module.exports) module.exports = namespace;
})(globalThis);
