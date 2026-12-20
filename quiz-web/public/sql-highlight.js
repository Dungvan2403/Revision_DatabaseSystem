// Bộ tô màu cú pháp SQL nhẹ (không phụ thuộc thư viện ngoài)

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'GROUP', 'BY', 'HAVING', 'ORDER', 'ASC', 'DESC',
  'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
  'CREATE', 'ALTER', 'DROP', 'TABLE', 'SCHEMA', 'AUTHORIZATION', 'DOMAIN',
  'VIEW', 'ASSERTION', 'TRIGGER', 'PRIMARY', 'FOREIGN', 'KEY', 'REFERENCES',
  'UNIQUE', 'CHECK', 'DEFAULT', 'CONSTRAINT', 'NOT', 'NULL', 'AND', 'OR',
  'IN', 'EXISTS', 'ANY', 'SOME', 'ALL', 'DISTINCT', 'AS', 'LIKE', 'IS',
  'JOIN', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'OUTER', 'NATURAL', 'ON',
  'UNION', 'EXCEPT', 'INTERSECT', 'CASCADE', 'RESTRICT', 'ADD', 'COLUMN',
  'FOR', 'AFTER', 'INSTEAD', 'OF', 'BEGIN', 'END', 'DECLARE', 'IF', 'ELSE',
  'WHILE', 'BREAK', 'CONTINUE', 'PRINT', 'PROCEDURE', 'PROC', 'EXEC', 'EXECUTE',
  'OUTPUT', 'OUT', 'FUNCTION', 'RETURNS', 'RETURN', 'CURSOR', 'OPEN', 'FETCH',
  'NEXT', 'PRIOR', 'FIRST', 'LAST', 'CLOSE', 'DEALLOCATE', 'LOCAL', 'GLOBAL',
  'STATIC', 'KEYSET', 'DYNAMIC', 'FAST_FORWARD', 'FORWARD_ONLY', 'SCROLL',
  'TRY', 'CATCH', 'THROW', 'RAISERROR', 'ROLLBACK', 'COMMIT', 'TRANSACTION',
  'TRAN', 'GRANT', 'REVOKE', 'TO', 'WITH', 'OPTION', 'GO', 'CASE', 'WHEN',
  'THEN', 'NOCOUNT', 'BETWEEN', 'TOP', 'READONLY', 'DISABLE', 'ENABLE'
]);

const SQL_TABLES = new Set([
  'EMPLOYEE', 'DEPARTMENT', 'DEPT_LOCATIONS', 'PROJECT', 'WORKS_ON', 'DEPENDENT',
  'CUSTOMERS', 'CATEGORIES', 'PRODUCTS', 'ORDERS', 'ORDERDETAILS',
  'INSERTED', 'DELETED', 'WORKS_ON_NEW', 'A3EMPLOYEE', 'HCM_CUSTOMERS',
  'T1', 'T2', 'DEPTS_INFO'
]);

const SQL_FUNCS_TYPES = new Set([
  'INT', 'INTEGER', 'SMALLINT', 'BIGINT', 'TINYINT', 'FLOAT', 'REAL', 'DOUBLE',
  'PRECISION', 'DECIMAL', 'NUMERIC', 'MONEY', 'CHAR', 'CHARACTER', 'VARCHAR',
  'NCHAR', 'NVARCHAR', 'BIT', 'BOOLEAN', 'DATE', 'TIME', 'DATETIME', 'DATETIME2',
  'TIMESTAMP', 'INTERVAL', 'COUNT', 'SUM', 'AVG', 'MAX', 'MIN', 'AVERAGE',
  'CREATETAB', 'YEAR', 'MONTH', 'DAY', 'GETDATE', 'DATEPART', 'DATEDIFF',
  'ISNULL', 'COALESCE', 'CAST', 'CONVERT', 'CONCAT', 'LEN', 'UPPER', 'LOWER',
  'ERROR_NUMBER', 'ERROR_SEVERITY', 'ERROR_STATE', 'ERROR_PROCEDURE', 'ERROR_LINE',
  'ERROR_MESSAGE', 'XACT_STATE', 'FETCH_STATUS', 'ROWCOUNT', 'CURSOR_STATUS'
]);

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function highlightSQL(code) {
  if (!code) return '';
  const tokenRegex = /(--[^\n]*)|('(?:''|[^'])*')|(\b\d+(?:\.\d+)?\b)|(@@[A-Za-z_][A-Za-z0-9_]*)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let result = '';
  let lastIndex = 0;
  let match;

  while ((match = tokenRegex.exec(code)) !== null) {
    result += escapeHtml(code.slice(lastIndex, match.index));
    const [full, cmt, str, num, sysvar, word] = match;
    if (cmt) {
      result += `<span class="sql-cmt">${escapeHtml(cmt)}</span>`;
    } else if (str) {
      result += `<span class="sql-str">${escapeHtml(str)}</span>`;
    } else if (num) {
      result += `<span class="sql-num">${escapeHtml(num)}</span>`;
    } else if (sysvar) {
      result += `<span class="sql-fn">${escapeHtml(sysvar)}</span>`;
    } else if (word) {
      const upper = word.toUpperCase();
      if (SQL_KEYWORDS.has(upper)) {
        result += `<span class="sql-kw">${escapeHtml(word)}</span>`;
      } else if (SQL_TABLES.has(upper)) {
        result += `<span class="sql-tbl">${escapeHtml(word)}</span>`;
      } else if (SQL_FUNCS_TYPES.has(upper)) {
        result += `<span class="sql-fn">${escapeHtml(word)}</span>`;
      } else {
        result += escapeHtml(word);
      }
    }
    lastIndex = tokenRegex.lastIndex;
  }

  result += escapeHtml(code.slice(lastIndex));
  return result;
}
