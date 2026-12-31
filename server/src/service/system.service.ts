import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { QueryTypes } from 'sequelize';

import sequelize from '@/config/mysql';
import { redisClient } from '@/config/redis';
import { REDIS_PREFIX_ENV } from '@/constant';
import { CustomError } from '@/model/customError.model';

type CommandResult = { stdout: string; stderr: string };

const CONTAINER_NAMES = [
  'deskcontrol-mysql',
  'deskcontrol-redis',
  'deskcontrol-caddy',
  'deskcontrol-coturn',
];
const DOCKER_LOG_CONTAINERS: Record<string, string> = {
  caddy: 'deskcontrol-caddy',
  coturn: 'deskcontrol-coturn',
  mysql: 'deskcontrol-mysql',
  redis: 'deskcontrol-redis',
};
const LOG_DIR = path.resolve(process.env.DC_LOG_DIR || path.join(process.cwd(), '../logs'));

function runCommand(file: string, args: string[], timeout = 6000, maxBuffer = 2 * 1024 * 1024): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { timeout, maxBuffer, encoding: 'utf8', windowsHide: true },
      (error: any, stdout, stderr) => {
        const result = { stdout: String(stdout || ''), stderr: String(stderr || '') };
        if (error) {
          const wrapped: any = new Error(error.message || `执行 ${file} 失败`);
          wrapped.code = error.code;
          wrapped.stdout = result.stdout;
          wrapped.stderr = result.stderr;
          reject(wrapped);
        } else {
          resolve(result);
        }
      }
    );
  });
}

async function runCommandLoose(file: string, args: string[], timeout = 6000, maxBuffer = 2 * 1024 * 1024): Promise<CommandResult> {
  try {
    return await runCommand(file, args, timeout, maxBuffer);
  } catch (error: any) {
    return { stdout: String(error?.stdout || ''), stderr: String(error?.stderr || error?.message || '') };
  }
}

function toNumber(value: any, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function parseSizeBytes(text: string) {
  const match = String(text || '').trim().match(/^([\d.]+)\s*([A-Za-z]+)$/);
  if (!match) return 0;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return 0;
  const unit = match[2].toLowerCase();
  const table: Record<string, number> = {
    b: 1,
    kb: 1024,
    kib: 1024,
    k: 1024,
    mb: 1024 ** 2,
    mib: 1024 ** 2,
    m: 1024 ** 2,
    gb: 1024 ** 3,
    gib: 1024 ** 3,
    g: 1024 ** 3,
    tb: 1024 ** 4,
    tib: 1024 ** 4,
    t: 1024 ** 4,
  };
  return Math.round(value * (table[unit] || 1));
}

function readLinuxMemInfo() {
  try {
    const text = fs.readFileSync('/proc/meminfo', 'utf8');
    const values: Record<string, number> = {};
    text.split(/\r?\n/).forEach((line) => {
      const match = line.match(/^(\w+):\s+(\d+)\s+kB/);
      if (match) values[match[1]] = Number(match[2]) * 1024;
    });
    return values;
  } catch (error) {
    return null;
  }
}

function getHostStats() {
  const mem = readLinuxMemInfo();
  const totalMemory = mem?.MemTotal || os.totalmem();
  const availableMemory = mem?.MemAvailable || mem?.MemFree || os.freemem();
  const usedMemory = Math.max(0, totalMemory - availableMemory);
  const swapTotal = mem?.SwapTotal || 0;
  const swapFree = mem?.SwapFree || 0;
  let disk: any = null;
  try {
    const root = path.parse(process.cwd()).root || '/';
    const stat: any = (fs as any).statfsSync(root);
    const total = Number(stat.blocks) * Number(stat.bsize);
    const free = Number(stat.bavail) * Number(stat.bsize);
    disk = {
      path: root,
      totalBytes: total,
      usedBytes: Math.max(0, total - free),
      freeBytes: free,
      usedPercent: total > 0 ? ((total - free) / total) * 100 : 0,
    };
  } catch (error) {
    disk = null;
  }
  return {
    hostname: os.hostname(),
    platform: process.platform,
    arch: process.arch,
    nodeVersion: process.version,
    cpuCount: os.cpus().length,
    uptimeSeconds: os.uptime(),
    loadAverage: os.loadavg().map((n) => Number(n.toFixed(2))),
    memory: {
      totalBytes: totalMemory,
      usedBytes: usedMemory,
      availableBytes: availableMemory,
      freeBytes: mem?.MemFree || os.freemem(),
      cachedBytes: (mem?.Cached || 0) + (mem?.Buffers || 0),
      usedPercent: totalMemory > 0 ? (usedMemory / totalMemory) * 100 : 0,
      swapTotalBytes: swapTotal,
      swapUsedBytes: Math.max(0, swapTotal - swapFree),
      swapUsedPercent: swapTotal > 0 ? ((swapTotal - swapFree) / swapTotal) * 100 : 0,
    },
    disk,
  };
}

function getProcessStats() {
  const usage = process.memoryUsage();
  return {
    pid: process.pid,
    uptimeSeconds: process.uptime(),
    rssBytes: usage.rss,
    heapTotalBytes: usage.heapTotal,
    heapUsedBytes: usage.heapUsed,
    heapUsedPercent: usage.heapTotal > 0 ? (usage.heapUsed / usage.heapTotal) * 100 : 0,
    externalBytes: usage.external,
    arrayBuffersBytes: usage.arrayBuffers,
  };
}

function directorySize(dir: string): number {
  try {
    let total = 0;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const target = path.join(dir, entry.name);
      try {
        if (entry.isDirectory()) total += directorySize(target);
        else if (entry.isFile()) total += fs.statSync(target).size;
      } catch (error) {
        // 忽略无权限或运行期间被轮转掉的日志文件。
      }
    }
    return total;
  } catch (error) {
    return 0;
  }
}

async function getJournalDiskBytes() {
  const result = await runCommandLoose('journalctl', ['--disk-usage'], 4000);
  const text = `${result.stdout} ${result.stderr}`;
  const match = text.match(/([\d.]+\s*[KMGT]?i?B)/i) || text.match(/([\d.]+)\s*([KMGT])/i);
  if (!match) return { bytes: 0, available: false, raw: text.trim() };
  const normalized = match.length > 2 && !/[a-z]$/i.test(match[1].trim()) ? `${match[1]}${match[2]}` : match[1];
  return { bytes: parseSizeBytes(normalized.replace(/\s+/g, ' ')), available: true, raw: text.trim() };
}

async function getLogsSummary() {
  const journal = await getJournalDiskBytes();
  const caddyDir = path.join(LOG_DIR, 'caddy');
  return {
    journal: {
      bytes: journal.bytes,
      available: journal.available,
      path: 'systemd-journald',
    },
    app: {
      bytes: directorySize(LOG_DIR),
      path: LOG_DIR,
      caddyBytes: directorySize(caddyDir),
    },
    dockerContainersBytes: directorySize('/var/lib/docker/containers'),
  };
}

async function getRedisStats() {
  try {
    const raw = await redisClient.info();
    const map: Record<string, string> = {};
    String(raw || '').split(/\r?\n/).forEach((line) => {
      if (!line || line.startsWith('#')) return;
      const idx = line.indexOf(':');
      if (idx > 0) map[line.slice(0, idx)] = line.slice(idx + 1);
    });
    const keys = await redisClient.dbSize().catch(() => 0);
    const maxMemory = toNumber(map.maxmemory);
    const usedMemory = toNumber(map.used_memory);
    return {
      reachable: true,
      version: map.redis_version || '',
      uptimeSeconds: toNumber(map.uptime_in_seconds),
      usedMemoryBytes: usedMemory,
      usedMemoryHuman: map.used_memory_human || '',
      usedMemoryRssBytes: toNumber(map.used_memory_rss),
      usedMemoryPeakBytes: toNumber(map.used_memory_peak),
      usedMemoryPeakHuman: map.used_memory_peak_human || '',
      maxMemoryBytes: maxMemory,
      maxMemoryHuman: map.maxmemory_human || '',
      maxMemoryPolicy: map.maxmemory_policy || '',
      usedMemoryPercent: maxMemory > 0 ? (usedMemory / maxMemory) * 100 : null,
      fragmentationRatio: toNumber(map.mem_fragmentation_ratio, 1),
      allocator: map.mem_allocator || '',
      connectedClients: toNumber(map.connected_clients),
      blockedClients: toNumber(map.blocked_clients),
      keys: toNumber(keys),
      expiredKeys: toNumber(map.expired_keys),
      evictedKeys: toNumber(map.evicted_keys),
    };
  } catch (error: any) {
    return { reachable: false, error: error?.message || 'Redis 状态读取失败' };
  }
}

async function getMysqlStats() {
  try {
    const statusRows: any[] = await sequelize.query('SHOW GLOBAL STATUS', { type: QueryTypes.SELECT });
    const status: Record<string, string> = {};
    statusRows.forEach((row) => {
      status[row.Variable_name] = String(row.Value);
    });
    const vars: any[] = await sequelize.query(
      `SELECT @@version AS version, @@innodb_buffer_pool_size AS buffer_pool_size,
              @@max_connections AS max_connections, @@innodb_page_size AS page_size,
              @@key_buffer_size AS key_buffer_size`,
      { type: QueryTypes.SELECT }
    );
    const tableRows: any[] = await sequelize.query('SHOW TABLE STATUS', { type: QueryTypes.SELECT });
    let dataBytes = 0;
    let indexBytes = 0;
    let freeBytes = 0;
    let estimatedRows = 0;
    tableRows.forEach((row) => {
      dataBytes += toNumber(row.Data_length);
      indexBytes += toNumber(row.Index_length);
      freeBytes += toNumber(row.Data_free);
      estimatedRows += toNumber(row.Rows);
    });
    const sessions: any[] = await sequelize.query(
      `SELECT
        (SELECT COUNT(*) FROM dc_user_session) AS user_sessions,
        (SELECT COUNT(*) FROM dc_user_session WHERE expires_at < NOW() OR revoked = 1) AS user_sessions_stale,
        (SELECT COUNT(*) FROM dc_admin_session) AS admin_sessions,
        (SELECT COUNT(*) FROM dc_admin_session WHERE expires_at < NOW() OR revoked = 1) AS admin_sessions_stale`,
      { type: QueryTypes.SELECT }
    );
    const info = vars[0] || {};
    const pageSize = toNumber(info.page_size, 16384);
    const bufferPoolBytes = toNumber(info.buffer_pool_size);
    const poolTotalPages = toNumber(status.Innodb_buffer_pool_pages_total);
    const poolDataPages = toNumber(status.Innodb_buffer_pool_pages_data);
    const poolFreePages = toNumber(status.Innodb_buffer_pool_pages_free);
    const poolDataBytes = toNumber(status.Innodb_buffer_pool_bytes_data, poolDataPages * pageSize);
    const threadsConnected = toNumber(status.Threads_connected);
    const maxConnections = toNumber(info.max_connections);
    return {
      reachable: true,
      version: info.version || '',
      uptimeSeconds: toNumber(status.Uptime),
      threadsConnected,
      threadsRunning: toNumber(status.Threads_running),
      threadsCreated: toNumber(status.Threads_created),
      maxUsedConnections: toNumber(status.Max_used_connections),
      maxConnections,
      connectionUsagePercent: maxConnections > 0 ? (threadsConnected / maxConnections) * 100 : 0,
      questions: toNumber(status.Questions),
      slowQueries: toNumber(status.Slow_queries),
      abortedConnects: toNumber(status.Aborted_connects),
      bufferPoolBytes,
      bufferPoolDataBytes: poolDataBytes,
      bufferPoolFreeBytes: poolFreePages > 0 ? poolFreePages * pageSize : Math.max(0, bufferPoolBytes - poolDataBytes),
      bufferPoolUsagePercent: bufferPoolBytes > 0 ? (poolDataBytes / bufferPoolBytes) * 100 : 0,
      bufferPoolPages: { total: poolTotalPages, data: poolDataPages, free: poolFreePages },
      keyBufferBytes: toNumber(info.key_buffer_size),
      tables: {
        count: tableRows.filter((row) => row.Name).length,
        dataBytes,
        indexBytes,
        freeBytes,
        totalBytes: dataBytes + indexBytes,
        estimatedRows,
      },
      sessions: {
        userSessions: toNumber(sessions[0]?.user_sessions),
        userSessionsStale: toNumber(sessions[0]?.user_sessions_stale),
        adminSessions: toNumber(sessions[0]?.admin_sessions),
        adminSessionsStale: toNumber(sessions[0]?.admin_sessions_stale),
      },
    };
  } catch (error: any) {
    return { reachable: false, error: error?.message || 'MySQL 状态读取失败' };
  }
}

async function getContainerStats() {
  const result = await runCommandLoose(
    'docker',
    ['stats', '--no-stream', '--no-trunc', '--format', '{{json .}}', ...CONTAINER_NAMES],
    7000
  );
  const containers: any[] = [];
  result.stdout.split(/\r?\n/).forEach((line) => {
    const text = line.trim();
    if (!text.startsWith('{')) return;
    try {
      const row = JSON.parse(text);
      const [usedText = '', limitText = ''] = String(row.MemUsage || '').split('/').map((s) => s.trim());
      containers.push({
        name: row.Name || row.Container || '',
        cpuPercent: Number(String(row.CPUPerc || '0').replace('%', '')) || 0,
        memUsage: String(row.MemUsage || ''),
        memUsedBytes: parseSizeBytes(usedText),
        memLimitBytes: parseSizeBytes(limitText),
        memPercent: Number(String(row.MemPerc || '0').replace('%', '')) || 0,
        pids: toNumber(row.PIDs),
      });
    } catch (error) {
      // 忽略无法解析的 Docker 输出行。
    }
  });
  return {
    available: containers.length > 0,
    containers,
    message: containers.length > 0 ? '' : '当前部署方式未提供 Docker 容器统计（仅支持本机 Docker 环境）',
  };
}

function readFileTail(filePath: string, maxLines: number, maxBytes = 384 * 1024) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const length = Math.min(size, maxBytes);
    const buffer = Buffer.alloc(length);
    fs.readSync(fd, buffer, 0, length, Math.max(0, size - length));
    let text = buffer.toString('utf8');
    if (size > length) {
      const firstNewline = text.indexOf('\n');
      if (firstNewline >= 0) text = text.slice(firstNewline + 1);
    }
    return text.split(/\r?\n/).filter(Boolean).slice(-maxLines);
  } finally {
    fs.closeSync(fd);
  }
}

function readCaddyLogs(tail: number) {
  const dir = path.join(LOG_DIR, 'caddy');
  try {
    const files = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.log'))
      .map((entry) => {
        const full = path.join(dir, entry.name);
        return { full, name: entry.name, mtime: fs.statSync(full).mtimeMs };
      })
      .sort((a, b) => a.mtime - b.mtime);
    if (!files.length) return { available: false, lines: [], message: `日志目录没有 Caddy 日志文件：${dir}` };
    const perFile = Math.max(20, Math.ceil(tail / files.length));
    const lines: string[] = [];
    files.forEach((file) => {
      readFileTail(file.full, perFile).forEach((line) => lines.push(`[${file.name}] ${line}`));
    });
    return { available: true, lines: lines.slice(-tail), message: '' };
  } catch (error: any) {
    return { available: false, lines: [], message: `读取 Caddy 日志失败：${error?.message || error}` };
  }
}

function affectedRows(result: any, metadata: any) {
  return toNumber(result?.affectedRows ?? metadata?.affectedRows);
}

class SystemService {
  async getOverview() {
    const [redis, mysql, containers, logs] = await Promise.all([
      getRedisStats(),
      getMysqlStats(),
      getContainerStats(),
      getLogsSummary(),
    ]);
    return {
      collectedAt: new Date().toISOString(),
      host: getHostStats(),
      process: getProcessStats(),
      redis,
      mysql,
      containers,
      logs,
    };
  }

  async readLogs(sourceInput: any, tailInput: any) {
    const source = String(sourceInput || 'backend').toLowerCase();
    if (!['backend', 'caddy', 'coturn', 'mysql', 'redis'].includes(source)) {
      throw new CustomError('不支持的日志来源', 400, 400);
    }
    const tail = Math.min(500, Math.max(20, Math.floor(toNumber(tailInput, 200)) || 200));
    if (source === 'backend') {
      const result = await runCommandLoose(
        'journalctl',
        ['-u', 'deskcontrol-backend', '-n', String(tail), '--no-pager', '-o', 'short-iso'],
        7000
      );
      const lines = result.stdout.split(/\r?\n/).filter(Boolean);
      const message = lines.length ? '' : result.stderr.trim() || '当前部署环境无法读取 systemd 后端日志';
      return { source, tail, available: lines.length > 0, lines, message };
    }
    if (source === 'caddy') {
      const caddy = readCaddyLogs(tail);
      if (caddy.available) return { source, tail, ...caddy };
      // Docker 部署没有宿主机日志目录时尝试读取容器标准输出。
    }
    const container = DOCKER_LOG_CONTAINERS[source];
    const result = await runCommandLoose('docker', ['logs', '--tail', String(tail), '--timestamps', container], 7000);
    const lines = `${result.stdout}${result.stderr ? `\n${result.stderr}` : ''}`
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(-tail);
    return {
      source,
      tail,
      available: lines.length > 0,
      lines,
      message: lines.length ? '' : '当前部署环境无法读取该容器日志，或容器暂无输出',
    };
  }

  async cleanup(actionInput: any, payload: any = {}) {
    const action = String(actionInput || '');
    if (action === 'redis-purge') {
      const result = await redisClient.sendCommand(['MEMORY', 'PURGE']);
      return {
        action,
        message: '已请求 Redis 释放空闲内存碎片',
        detail: String(result || 'OK'),
      };
    }
    if (action === 'redis-temp') {
      const prefixes = [
        `${REDIS_PREFIX_ENV}rate_limit___`,
        `${REDIS_PREFIX_ENV}dcAccountPresence___`,
        `${REDIS_PREFIX_ENV}deskUserUuid___`,
        `${REDIS_PREFIX_ENV}deskUserSocketId___`,
      ];
      let deleted = 0;
      for (const prefix of prefixes) {
        let cursor = 0;
        do {
          const reply: any = await redisClient.scan(cursor, { MATCH: `${prefix}*`, COUNT: 200 });
          cursor = Number(reply.cursor) || 0;
          const keys: string[] = Array.isArray(reply.keys) ? reply.keys : [];
          if (keys.length) deleted += toNumber(await redisClient.del(keys));
        } while (cursor !== 0);
      }
      return {
        action,
        message: `已清理 ${deleted} 个临时在线/限流键，不影响账号、会话和登录锁定`,
        deleted,
      };
    }
    if (action === 'mysql-prune-sessions') {
      const [userResult, userMeta]: any = await sequelize.query(
        `DELETE FROM dc_user_session
         WHERE expires_at < NOW() OR (revoked = 1 AND created_at < DATE_SUB(NOW(), INTERVAL 1 DAY))`
      );
      const [adminResult, adminMeta]: any = await sequelize.query(
        `DELETE FROM dc_admin_session
         WHERE expires_at < NOW() OR (revoked = 1 AND created_at < DATE_SUB(NOW(), INTERVAL 1 DAY))`
      );
      const userDeleted = affectedRows(userResult, userMeta);
      const adminDeleted = affectedRows(adminResult, adminMeta);
      return {
        action,
        message: `已清理 ${userDeleted} 条用户过期/撤销会话、${adminDeleted} 条管理员会话`,
        userDeleted,
        adminDeleted,
      };
    }
    if (action === 'mysql-optimize') {
      const rows: any[] = await sequelize.query('SHOW TABLES', { type: QueryTypes.SELECT });
      const tables = rows
        .map((row) => String(Object.values(row)[0] || ''))
        .filter((name) => /^(dc_|desk_)[a-z0-9_]+$/.test(name));
      if (!tables.length) throw new CustomError('没有可优化的 DeskControl 数据表', 404, 404);
      const results: any[] = [];
      for (const table of tables) {
        const tableResult: any = await sequelize.query(`OPTIMIZE TABLE \`${table}\``);
        const records = Array.isArray(tableResult?.[0]) ? tableResult[0] : [];
        results.push({
          table,
          ok: records.some((item: any) => String(item.Msg_type || '').toLowerCase() === 'status' && /ok/i.test(String(item.Msg_text || ''))),
        });
      }
      return {
        action,
        message: `已优化 ${tables.length} 张数据表，释放 InnoDB 表碎片`,
        tables: results,
      };
    }
    if (action === 'logs-vacuum') {
      const keepMb = Math.min(2048, Math.max(16, Math.floor(toNumber(payload.keepMb, 64)) || 64));
      await runCommandLoose('journalctl', ['--rotate'], 10000);
      const result = await runCommandLoose('journalctl', [`--vacuum-size=${keepMb}M`], 20000);
      const after = await getJournalDiskBytes();
      if (after.available && after.bytes > keepMb * 1024 * 1024 * 1.1) {
        throw new CustomError(
          result.stderr.trim() || '系统日志清理未生效，请检查后端服务是否有 journalctl 权限',
          500,
          500
        );
      }
      return {
        action,
        message: `已清理系统日志，保留上限约 ${keepMb} MB`,
        detail: `${result.stdout}${result.stderr}`.trim(),
        journalBytes: after.bytes,
        keepMb,
      };
    }
    throw new CustomError('不支持的内存管理操作', 400, 400);
  }
}

export default new SystemService();
