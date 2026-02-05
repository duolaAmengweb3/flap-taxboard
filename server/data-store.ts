import Database from 'better-sqlite3';
import path from 'path';
import type { Token, AddressStats, FilterOptions } from './types';
import { KNOWN_QUOTE_TOKENS, BNB_QUOTE_TOKENS } from './types';

const DB_PATH = path.join(process.cwd(), 'data', 'tokens.db');

export class DataStore {
  private db: Database.Database;

  constructor() {
    this.db = new Database(DB_PATH);
    this.db.pragma('journal_mode = WAL');
    this.initTables();
    this.migrateQuoteToken();
  }

  private initTables() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS tokens (
        address TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        symbol TEXT NOT NULL,
        creator TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        tax_rate INTEGER DEFAULT 0,
        beneficiary TEXT DEFAULT '',
        quote_token TEXT DEFAULT '',
        quote_symbol TEXT DEFAULT 'BNB',
        total_volume TEXT DEFAULT '0',
        total_tax TEXT DEFAULT '0'
      );

      CREATE INDEX IF NOT EXISTS idx_tokens_created_at ON tokens(created_at);
      CREATE INDEX IF NOT EXISTS idx_tokens_tax_rate ON tokens(tax_rate);
      CREATE INDEX IF NOT EXISTS idx_tokens_beneficiary ON tokens(beneficiary);

      CREATE TABLE IF NOT EXISTS address_stats (
        address TEXT PRIMARY KEY,
        token_count INTEGER DEFAULT 0,
        total_tax_received TEXT DEFAULT '0'
      );

      CREATE TABLE IF NOT EXISTS address_tokens (
        address TEXT NOT NULL,
        token TEXT NOT NULL,
        PRIMARY KEY (address, token)
      );

      CREATE INDEX IF NOT EXISTS idx_address_tokens_address ON address_tokens(address);
    `);
  }

  // 迁移：为旧数据添加 quote_token 和 quote_symbol 列
  private migrateQuoteToken() {
    try {
      // 检查列是否存在
      const tableInfo = this.db.prepare("PRAGMA table_info(tokens)").all() as Array<{ name: string }>;
      const hasQuoteToken = tableInfo.some(col => col.name === 'quote_token');

      if (!hasQuoteToken) {
        console.log('[DataStore] Migrating: Adding quote_token and quote_symbol columns...');
        this.db.exec(`
          ALTER TABLE tokens ADD COLUMN quote_token TEXT DEFAULT '';
          ALTER TABLE tokens ADD COLUMN quote_symbol TEXT DEFAULT 'BNB';
        `);
        console.log('[DataStore] Migration complete');
      }
    } catch (err) {
      // 列可能已存在，忽略错误
    }
  }

  // 获取 quote token 的符号
  getQuoteSymbol(quoteToken: string): string {
    if (!quoteToken || BNB_QUOTE_TOKENS.has(quoteToken.toLowerCase())) {
      return 'BNB';
    }
    const known = KNOWN_QUOTE_TOKENS[quoteToken.toLowerCase()];
    return known ? known.symbol : 'BNB';
  }

  // Token operations
  createToken(token: Omit<Token, 'taxRate' | 'beneficiary' | 'totalVolume' | 'totalTax'>): Token {
    const quoteSymbol = token.quoteToken ? this.getQuoteSymbol(token.quoteToken) : 'BNB';

    const stmt = this.db.prepare(`
      INSERT INTO tokens (address, name, symbol, creator, created_at, tax_rate, beneficiary, quote_token, quote_symbol, total_volume, total_tax)
      VALUES (?, ?, ?, ?, ?, 0, '', ?, ?, '0', '0')
      ON CONFLICT(address) DO UPDATE SET
        name = excluded.name,
        symbol = excluded.symbol,
        quote_token = CASE WHEN excluded.quote_token != '' THEN excluded.quote_token ELSE tokens.quote_token END,
        quote_symbol = CASE WHEN excluded.quote_symbol != 'BNB' OR tokens.quote_symbol = '' THEN excluded.quote_symbol ELSE tokens.quote_symbol END
    `);

    stmt.run(
      token.address.toLowerCase(),
      token.name,
      token.symbol,
      token.creator.toLowerCase(),
      token.createdAt,
      (token.quoteToken || '').toLowerCase(),
      quoteSymbol
    );

    return this.getToken(token.address)!;
  }

  // 更新代币的 quote token
  updateTokenQuote(tokenAddress: string, quoteToken: string): void {
    const quoteSymbol = this.getQuoteSymbol(quoteToken);
    this.db.prepare(`
      UPDATE tokens SET quote_token = ?, quote_symbol = ? WHERE address = ?
    `).run(quoteToken.toLowerCase(), quoteSymbol, tokenAddress.toLowerCase());
  }

  getToken(address: string): Token | null {
    const stmt = this.db.prepare(`
      SELECT address, name, symbol, creator, created_at, tax_rate, beneficiary, quote_token, quote_symbol, total_volume, total_tax
      FROM tokens WHERE address = ?
    `);

    const row = stmt.get(address.toLowerCase()) as {
      address: string;
      name: string;
      symbol: string;
      creator: string;
      created_at: number;
      tax_rate: number;
      beneficiary: string;
      quote_token: string;
      quote_symbol: string;
      total_volume: string;
      total_tax: string;
    } | undefined;

    if (!row) return null;

    return {
      address: row.address,
      name: row.name,
      symbol: row.symbol,
      creator: row.creator,
      createdAt: row.created_at,
      taxRate: row.tax_rate,
      beneficiary: row.beneficiary,
      quoteToken: row.quote_token || '',
      quoteSymbol: row.quote_symbol || 'BNB',
      totalVolume: row.total_volume,
      totalTax: row.total_tax,
    };
  }

  updateTokenTax(tokenAddress: string, taxRate: number, beneficiary: string): void {
    const token = this.getToken(tokenAddress);
    if (!token) return;

    // Remove old beneficiary association if it exists
    if (token.beneficiary && token.beneficiary !== beneficiary) {
      this.removeTokenFromBeneficiary(token.beneficiary, tokenAddress);
    }

    // Update token
    const stmt = this.db.prepare(`
      UPDATE tokens SET tax_rate = ?, beneficiary = ? WHERE address = ?
    `);
    stmt.run(taxRate, beneficiary.toLowerCase(), tokenAddress.toLowerCase());

    // Add new beneficiary association
    if (beneficiary && beneficiary !== '0x0000000000000000000000000000000000000000') {
      this.addTokenToBeneficiary(beneficiary, tokenAddress);

      // 计算已有交易量的税费并加到 beneficiary
      // 这处理了 beneficiary 在第一笔交易后才被提取的情况
      const existingVolume = BigInt(token.totalVolume || '0');
      const effectiveTaxRate = taxRate > 0 ? taxRate : token.taxRate;
      if (existingVolume > 0 && effectiveTaxRate > 0) {
        const tax = (existingVolume * BigInt(effectiveTaxRate)) / BigInt(10000);
        this.updateBeneficiaryTax(beneficiary, tax);
      }
    }
  }

  private addTokenToBeneficiary(beneficiary: string, tokenAddress: string): void {
    const addr = beneficiary.toLowerCase();
    const token = tokenAddress.toLowerCase();

    // 过滤无效地址：零地址或太接近零地址的（前 30 位都是 0）
    if (!addr || addr === '0x0000000000000000000000000000000000000000') {
      return;
    }
    // 检查地址是否太小（太接近零地址）
    const addrNum = BigInt(addr);
    if (addrNum < BigInt('0x1000000000000000000000000000000000000')) {
      console.log(`[DataStore] Skipping invalid beneficiary address: ${addr}`);
      return;
    }

    // Insert or ignore address_tokens
    this.db.prepare(`
      INSERT OR IGNORE INTO address_tokens (address, token) VALUES (?, ?)
    `).run(addr, token);

    // Update address_stats
    this.db.prepare(`
      INSERT INTO address_stats (address, token_count, total_tax_received)
      VALUES (?, 1, '0')
      ON CONFLICT(address) DO UPDATE SET
        token_count = (SELECT COUNT(*) FROM address_tokens WHERE address = ?)
    `).run(addr, addr);
  }

  private removeTokenFromBeneficiary(beneficiary: string, tokenAddress: string): void {
    const addr = beneficiary.toLowerCase();
    const token = tokenAddress.toLowerCase();

    this.db.prepare(`
      DELETE FROM address_tokens WHERE address = ? AND token = ?
    `).run(addr, token);

    this.db.prepare(`
      UPDATE address_stats SET token_count = (SELECT COUNT(*) FROM address_tokens WHERE address = ?)
      WHERE address = ?
    `).run(addr, addr);
  }

  updateTokenVolume(tokenAddress: string, volume: bigint, tax: bigint): void {
    const token = this.getToken(tokenAddress);
    if (!token) return;

    const newVolume = (BigInt(token.totalVolume) + volume).toString();
    const newTax = (BigInt(token.totalTax) + tax).toString();

    this.db.prepare(`
      UPDATE tokens SET total_volume = ?, total_tax = ? WHERE address = ?
    `).run(newVolume, newTax, tokenAddress.toLowerCase());

    // Update beneficiary's tax received if exists
    // 税费 = 交易量 * 税率 / 10000 (taxRate 是 basis points, 1000 = 10%)
    if (token.beneficiary && token.beneficiary !== '0x0000000000000000000000000000000000000000' && token.taxRate > 0) {
      const beneficiaryTax = (volume * BigInt(token.taxRate)) / BigInt(10000);
      this.updateBeneficiaryTax(token.beneficiary, beneficiaryTax);
    }
  }

  private updateBeneficiaryTax(beneficiary: string, tax: bigint): void {
    const addr = beneficiary.toLowerCase();

    const current = this.db.prepare(`
      SELECT total_tax_received FROM address_stats WHERE address = ?
    `).get(addr) as { total_tax_received: string } | undefined;

    const currentTax = current ? BigInt(current.total_tax_received) : BigInt(0);
    const newTax = (currentTax + tax).toString();

    this.db.prepare(`
      INSERT INTO address_stats (address, token_count, total_tax_received)
      VALUES (?, 0, ?)
      ON CONFLICT(address) DO UPDATE SET total_tax_received = ?
    `).run(addr, newTax, newTax);
  }

  // Query operations
  getTokens(filters?: FilterOptions): Token[] {
    let query = `
      SELECT address, name, symbol, creator, created_at, tax_rate, beneficiary, quote_token, quote_symbol, total_volume, total_tax
      FROM tokens WHERE 1=1
    `;
    const params: (string | number)[] = [];

    if (filters) {
      if (filters.taxRateMin !== undefined) {
        query += ' AND tax_rate >= ?';
        params.push(filters.taxRateMin);
      }
      if (filters.taxRateMax !== undefined) {
        query += ' AND tax_rate <= ?';
        params.push(filters.taxRateMax);
      }
      if (filters.createdAfter !== undefined) {
        query += ' AND created_at >= ?';
        params.push(filters.createdAfter);
      }
      if (filters.createdBefore !== undefined) {
        query += ' AND created_at <= ?';
        params.push(filters.createdBefore);
      }
      if (filters.hasBeneficiary !== undefined) {
        if (filters.hasBeneficiary) {
          query += " AND beneficiary != '' AND beneficiary != '0x0000000000000000000000000000000000000000'";
        } else {
          query += " AND (beneficiary = '' OR beneficiary = '0x0000000000000000000000000000000000000000')";
        }
      }
    }

    query += ' ORDER BY created_at DESC LIMIT 1000';

    const stmt = this.db.prepare(query);
    const rows = stmt.all(...params) as Array<{
      address: string;
      name: string;
      symbol: string;
      creator: string;
      created_at: number;
      tax_rate: number;
      beneficiary: string;
      quote_token: string;
      quote_symbol: string;
      total_volume: string;
      total_tax: string;
    }>;

    return rows.map(row => ({
      address: row.address,
      name: row.name,
      symbol: row.symbol,
      creator: row.creator,
      createdAt: row.created_at,
      taxRate: row.tax_rate,
      beneficiary: row.beneficiary,
      quoteToken: row.quote_token || '',
      quoteSymbol: row.quote_symbol || 'BNB',
      totalVolume: row.total_volume,
      totalTax: row.total_tax,
    }));
  }

  getLeaderboard(limit = 100): AddressStats[] {
    // Get all beneficiary addresses with their stats
    const stmt = this.db.prepare(`
      SELECT address, token_count, total_tax_received
      FROM address_stats
      WHERE token_count > 0
      ORDER BY token_count DESC
      LIMIT ?
    `);

    const rows = stmt.all(limit) as Array<{
      address: string;
      token_count: number;
      total_tax_received: string;
    }>;

    return rows.map(row => {
      // Get associated tokens
      const tokenRows = this.db.prepare(`
        SELECT token FROM address_tokens WHERE address = ?
      `).all(row.address) as Array<{ token: string }>;

      const tokenAddresses = tokenRows.map(t => t.token);

      // Calculate total volume of associated tokens
      let totalVolume = BigInt(0);
      for (const tokenAddr of tokenAddresses) {
        const token = this.getToken(tokenAddr);
        if (token) {
          totalVolume += BigInt(token.totalVolume);
        }
      }

      // Calculate weighted score: tokenCount * 10 + volume(in BNB) * 1
      const volumeInBNB = Number(totalVolume) / 1e18;
      const score = row.token_count * 10 + volumeInBNB;

      return {
        address: row.address,
        tokenCount: row.token_count,
        totalTaxReceived: row.total_tax_received,
        totalVolume: totalVolume.toString(),
        tokens: tokenAddresses,
        score: Math.round(score * 100) / 100,
      };
    }).sort((a, b) => b.score - a.score); // Sort by score
  }

  getRecentTokens(limit = 50): Token[] {
    const stmt = this.db.prepare(`
      SELECT address, name, symbol, creator, created_at, tax_rate, beneficiary, quote_token, quote_symbol, total_volume, total_tax
      FROM tokens
      ORDER BY created_at DESC
      LIMIT ?
    `);

    const rows = stmt.all(limit) as Array<{
      address: string;
      name: string;
      symbol: string;
      creator: string;
      created_at: number;
      tax_rate: number;
      beneficiary: string;
      quote_token: string;
      quote_symbol: string;
      total_volume: string;
      total_tax: string;
    }>;

    return rows.map(row => ({
      address: row.address,
      name: row.name,
      symbol: row.symbol,
      creator: row.creator,
      createdAt: row.created_at,
      taxRate: row.tax_rate,
      beneficiary: row.beneficiary,
      quoteToken: row.quote_token || '',
      quoteSymbol: row.quote_symbol || 'BNB',
      totalVolume: row.total_volume,
      totalTax: row.total_tax,
    }));
  }

  close() {
    this.db.close();
  }
}
