<template>
  <div class="admin-root">
    <div
      v-if="!ready"
      class="center-card"
    >
      <div class="brand">DeskControl <b>管理台</b></div>
      <div class="muted">正在连接服务器…</div>
    </div>

    <div
      v-else-if="!token || !session.username"
      class="center-card login-card"
    >
      <div class="brand">DeskControl <b>管理台</b></div>
      <div class="muted">服务器管理端 · v1.3.0</div>
      <template v-if="origin">
        <label>管理员账号</label>
        <input
          v-model.trim="loginForm.username"
          class="input wide"
          autocomplete="off"
          maxlength="32"
        />
        <label>密码</label>
        <input
          v-model="loginForm.password"
          class="input wide"
          type="password"
          autocomplete="off"
          @keyup.enter="login"
        />
        <button
          class="btn primary wide-btn"
          :disabled="busy"
          @click="login"
        >登录</button>
      </template>
      <div
        v-if="error"
        class="error"
      >{{ error }}</div>
    </div>

    <div
      v-else-if="session.mustChangePassword"
      class="center-card login-card"
    >
      <div class="brand">首次登录 <b>修改初始密码</b></div>
      <div class="muted">默认初始密码仅用于新实例初始化。修改为至少 8 位的新密码后才能进入管理台。</div>
      <label>当前密码</label>
      <input v-model="pwdForm.current" class="input wide" type="password" autocomplete="off" />
      <label>新密码（8-64 位）</label>
      <input v-model="pwdForm.next" class="input wide" type="password" autocomplete="off" />
      <label>再次输入新密码</label>
      <input v-model="pwdForm.confirm" class="input wide" type="password" autocomplete="off" @keyup.enter="changeInitialPassword" />
      <button class="btn primary wide-btn" :disabled="busy" @click="changeInitialPassword">修改并进入管理台</button>
      <button class="link-btn" @click="logout">退出登录</button>
      <div v-if="error" class="error">{{ error }}</div>
    </div>

    <template v-else>
      <header class="topbar">
        <div>
          <div class="brand">DeskControl <b>管理台</b></div>
          <div class="muted small">{{ settings.name || serverName }} · {{ session.username }}</div>
        </div>
        <div class="top-actions">
          <button class="tab" :class="{ active: tab === 'devices' }" @click="switchTab('devices')">设备管理</button>
          <button class="tab" :class="{ active: tab === 'users' }" @click="switchTab('users')">用户管理</button>
          <button class="tab" :class="{ active: tab === 'system' }" @click="switchTab('system')">内存管理</button>
          <button class="tab" :class="{ active: tab === 'settings' }" @click="switchTab('settings')">服务器设置</button>
          <button class="btn small" @click="logout">退出登录</button>
        </div>
      </header>

      <main class="content">
        <div v-if="error" class="error top-error">{{ error }}</div>
        <div class="server-address-bar">
          <div class="server-address-info">
            <span>客户端连接地址</span>
            <code>{{ connectionAddress }}</code>
          </div>
          <button class="btn small copy-address-btn" :class="{ copied: addressCopied }" @click="copyConnectionAddress">{{ addressCopied ? '已复制' : '复制地址' }}</button>
        </div>
        <div v-if="tab !== 'system'" class="stats">
          <div class="stat"><span>普通用户</span><strong>{{ stats.totalUsers }}</strong></div>
          <div class="stat"><span>可被控设备</span><strong>{{ stats.totalDevices }}</strong></div>
          <div class="stat"><span>已登录账号的在线设备</span><strong>{{ stats.onlineDevices }}</strong></div>
          <div class="stat"><span>注册状态</span><strong class="status-text">{{ settings.registrationEnabled ? '开放' : '关闭' }}</strong></div>
        </div>

        <section v-if="tab === 'users'">
          <div class="section-head">
            <div><h2>用户管理</h2><p>每个普通用户默认最多 5 台设备，可为每个账号单独设置 1-100 台。关闭注册时管理员仍可在此开户。</p></div>
            <button class="btn primary" @click="showCreateUser = !showCreateUser">{{ showCreateUser ? '收起' : '新建用户' }}</button>
          </div>
          <div v-if="showCreateUser" class="inline-form">
            <input v-model.trim="newUser.username" class="input" placeholder="用户名 3-32 位" maxlength="32" />
            <input v-model="newUser.password" class="input" type="password" placeholder="初始密码 8-64 位" maxlength="64" />
            <input v-model.number="newUser.deviceLimit" class="input num" type="number" min="1" max="100" placeholder="设备配额" />
            <button class="btn primary" :disabled="busy" @click="createUser">创建用户</button>
            <span class="muted small">用户首次登录需修改初始密码</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>用户名</th><th>状态</th><th>设备 / 配额</th><th>在线</th><th>最后登录</th><th>操作</th></tr></thead>
              <tbody>
                <tr v-for="user in users" :key="user.id" :class="{ disabled: !user.status }">
                  <td><strong>{{ user.username }}</strong><div v-if="user.mustChangePassword" class="hint">待首次改密</div></td>
                  <td><span class="pill" :class="user.status ? 'green' : 'red'">{{ user.status ? '正常' : '已停用' }}</span></td>
                  <td>
                    <div class="quota">
                      <span>{{ user.deviceCount }} /</span>
                      <input v-model.number="user.editLimit" class="input tiny" type="number" min="1" max="100" />
                      <button class="btn tiny" :disabled="busy" @click="saveLimit(user)">保存</button>
                    </div>
                  </td>
                  <td>{{ user.onlineCount }}</td>
                  <td class="muted">{{ user.lastLoginAt || '从未登录' }}</td>
                  <td class="actions">
                    <button class="btn tiny" :disabled="busy" @click="toggleUser(user)">{{ user.status ? '停用' : '启用' }}</button>
                    <button class="btn tiny" :disabled="busy" @click="openResetPassword(user)">重置密码</button>
                    <button class="btn tiny danger" :disabled="busy" @click="deleteUser(user)">删除</button>
                  </td>
                </tr>
                <tr v-if="!users.length"><td colspan="6" class="empty">暂无用户</td></tr>
              </tbody>
            </table>
          </div>
          <div v-if="resetUser" class="reset-box">
            <strong>重置 {{ resetUser.username }} 的密码</strong>
            <div class="row">
              <input v-model="resetPasswordValue" class="input" type="password" placeholder="新初始密码 8-64 位" maxlength="64" />
              <button class="btn primary" :disabled="busy" @click="confirmResetPassword">确认重置</button>
              <button class="btn" @click="resetUser = null">取消</button>
            </div>
            <div class="muted small">重置后该用户已有登录会话会失效，下次登录须修改密码。</div>
          </div>
        </section>

        <section v-if="tab === 'devices'">
          <div class="section-head">
            <div><h2>设备管理</h2><p>包括用户设备与未登录账号的匿名临时被控设备。停用后自有连接和临时协助都会失效；踢下线默认冷却 30 秒。旧版客户端可能留下多条离线历史身份，可按状态筛选后清理。</p></div>
            <button class="btn" :disabled="busy" @click="refreshAll">刷新</button>
          </div>
          <div class="filters">
            <input v-model.trim="deviceSearch" class="input" placeholder="搜索设备名称、代码或所属账号" />
            <select v-model="deviceScope" class="input">
              <option value="all">全部设备</option>
              <option value="owned">已归属账号</option>
              <option value="anonymous">匿名临时设备</option>
            </select>
            <select v-model="deviceStatus" class="input">
              <option value="all">全部状态</option>
              <option value="online">在线</option>
              <option value="offline">离线</option>
              <option value="legacy">旧版离线匿名身份</option>
            </select>
            <button class="btn" :disabled="busy" @click="cleanupLegacyDevices">清理旧版离线身份</button>
          </div>
          <div class="device-grid">
            <article v-for="dev in filteredDevices" :key="dev.uuid" class="device-card" :class="{ off: !dev.enabled }">
              <div class="device-top">
                <div class="device-kind">{{ dev.platform === 'android' ? 'A' : 'W' }}</div>
                <div class="device-title">
                  <h3>{{ dev.name || dev.remark || '未命名设备' }}</h3>
                  <div class="code">{{ dev.uuid }} · {{ dev.platform === 'android' ? 'Android 手机' : 'Windows 电脑' }} <span v-if="dev.appVersion">· v{{ dev.appVersion }}</span></div>
                </div>
                <span class="pill" :class="dev.enabled ? (dev.online ? 'green' : 'gray') : 'red'">{{ !dev.enabled ? '已停用' : dev.online ? '在线' : '离线' }}</span>
              </div>
              <div class="device-owner">
                所属账号：<b>{{ dev.ownerUsername || '匿名（未登录）' }}</b>
                <span v-if="dev.ownerUsername" class="small muted"> · 账号在线状态 {{ dev.accountOnline ? '在线' : '离线' }}</span>
              </div>
              <div class="device-meta">
                临时密码规则：{{ ruleLabel(dev.tempRule, dev.tempIntervalMinutes) }} · 最近更新时间：{{ dev.tempUpdatedAt || '—' }} · 身份类型：{{ dev.installationBound ? '安装身份' : '旧版身份（无安装标识）' }}
              </div>
              <div class="device-actions">
                <button class="btn tiny" :disabled="busy" @click="toggleDevice(dev)">{{ dev.enabled ? '停用设备' : '启用设备' }}</button>
                <button class="btn tiny" :disabled="busy" @click="kickDevice(dev)">踢下线</button>
                <button class="btn tiny" :disabled="busy" @click="renameDevice(dev)">重命名</button>
                <button class="btn tiny danger" :disabled="busy" @click="deleteDevice(dev)">删除身份</button>
              </div>
            </article>
            <div v-if="!filteredDevices.length" class="empty card-empty">没有符合条件的设备</div>
          </div>
        </section>

        <section v-if="tab === 'settings'">
          <div class="section-head">
            <div><h2>服务器设置</h2><p>这些设置只属于当前服务器实例，不与其他服务器同步。</p></div>
          </div>
          <div class="setting-card admin-account-card">
            <div class="admin-account-head">
              <div>
                <strong>管理员账号</strong>
                <p>修改 Web 管理台登录用户名和密码。保存后当前会话保持登录，其他已登录管理会话会失效。</p>
              </div>
              <span class="pill green">当前账号：{{ session.username }}</span>
            </div>
            <div class="admin-account-grid">
              <label>
                <span>管理员用户名</span>
                <input v-model.trim="adminForm.username" class="input" maxlength="32" autocomplete="username" />
              </label>
              <label>
                <span>当前密码</span>
                <input v-model="adminForm.currentPassword" class="input" type="password" autocomplete="current-password" placeholder="修改前需验证当前密码" />
              </label>
              <label>
                <span>新密码</span>
                <input v-model="adminForm.newPassword" class="input" type="password" autocomplete="new-password" maxlength="64" placeholder="不修改密码请留空" />
              </label>
              <label>
                <span>确认新密码</span>
                <input v-model="adminForm.confirm" class="input" type="password" autocomplete="new-password" maxlength="64" placeholder="再次输入新密码" @keyup.enter="saveAdminAccount" />
              </label>
            </div>
            <div class="admin-account-actions">
              <button class="btn primary" :disabled="busy" @click="saveAdminAccount">{{ busy ? '保存中…' : '保存账号与密码' }}</button>
              <span class="muted small">用户名 3-32 位字母、数字、点、下划线或短横线；新密码 8-64 位</span>
            </div>
          </div>
          <div class="setting-card">
            <div class="setting-row">
              <div><strong>开放普通用户注册</strong><p>开启后任何能访问本服务器的人都可以用用户名和密码注册，无需审核。关闭后由管理员在用户管理中开户。</p></div>
              <button class="switch" :class="{ on: settings.registrationEnabled }" :disabled="busy" @click="toggleRegistration"><span></span></button>
            </div>
            <div class="setting-row">
              <div><strong>服务器显示名称</strong><p>显示在客户端和登录页，便于用户区分多个服务器。</p></div>
              <div class="row"><input v-model.trim="serverNameEdit" class="input" maxlength="32" /><button class="btn primary" :disabled="busy" @click="saveServerName">保存</button></div>
            </div>
            <div class="setting-row">
              <div><strong>登录失败锁定</strong><p>同一账号在同一 IP 连续输错密码达到次数后锁定指定分钟数；登录成功或锁定期结束后自动清零。</p></div>
              <div class="row security-policy-row">
                <input v-model.number="settings.loginMaxAttempts" class="input policy-input" type="number" min="1" max="20" />
                <span>次</span>
                <input v-model.number="settings.loginLockMinutes" class="input policy-input" type="number" min="1" max="1440" />
                <span>分钟</span>
                <button class="btn primary" :disabled="busy" @click="saveSecurityPolicy">保存</button>
              </div>
            </div>
            <div class="setting-info">
              <div><span>服务器 ID</span><code>{{ settings.serverId }}</code></div>
              <div><span>协议版本</span><code>v{{ settings.apiVersion }}</code></div>
              <div><span>可被控平台</span><code>Windows / Android</code></div>
            </div>
          </div>
        </section>

        <section v-if="tab === 'system'">
          <div class="section-head">
            <div>
              <h2>内存管理</h2>
              <p>查看云服务器内存、后端进程、Docker 容器、MySQL、Redis 与日志占用。清理操作立即在当前服务器执行，仅管理员可操作。</p>
            </div>
            <button class="btn" :disabled="systemLoading" @click="refreshSystem">{{ systemLoading ? '读取中…' : '刷新状态' }}</button>
          </div>

          <div v-if="!systemOverview && systemLoading" class="setting-card system-loading">正在读取服务器状态…</div>
          <div v-else-if="!systemOverview" class="setting-card system-loading">暂无监控数据，请点击“刷新状态”。</div>
          <template v-else>
            <div class="sys-grid">
              <article class="sys-card">
                <div class="sys-card-head">
                  <span>服务器内存</span>
                  <span class="pill" :class="tonePill(systemOverview.host.memory.usedPercent)">{{ formatPercent(systemOverview.host.memory.usedPercent) }}</span>
                </div>
                <div class="sys-big">{{ formatBytes(systemOverview.host.memory.usedBytes) }} <small>/ {{ formatBytes(systemOverview.host.memory.totalBytes) }}</small></div>
                <div class="sys-meter"><i :class="toneClass(systemOverview.host.memory.usedPercent)" :style="{ width: clampPercent(systemOverview.host.memory.usedPercent) }"></i></div>
                <div class="sys-kv">
                  <div><span>可用</span><b>{{ formatBytes(systemOverview.host.memory.availableBytes) }}</b></div>
                  <div><span>缓存 / Buffers</span><b>{{ formatBytes(systemOverview.host.memory.cachedBytes) }}</b></div>
                  <div><span>Swap 已用</span><b>{{ formatBytes(systemOverview.host.memory.swapUsedBytes) }}</b></div>
                </div>
                <div class="sys-foot">负载 {{ systemOverview.host.loadAverage.join(' / ') }} · 运行 {{ formatDuration(systemOverview.host.uptimeSeconds) }}</div>
              </article>

              <article class="sys-card">
                <div class="sys-card-head">
                  <span>后端 Node 进程</span>
                  <span class="pill" :class="tonePill(systemOverview.process.heapUsedPercent)">Heap {{ formatPercent(systemOverview.process.heapUsedPercent) }}</span>
                </div>
                <div class="sys-big">{{ formatBytes(systemOverview.process.rssBytes) }} <small>RSS · PID {{ systemOverview.process.pid }}</small></div>
                <div class="sys-meter"><i :class="toneClass(systemOverview.process.heapUsedPercent)" :style="{ width: clampPercent(systemOverview.process.heapUsedPercent) }"></i></div>
                <div class="sys-kv">
                  <div><span>Heap 已用</span><b>{{ formatBytes(systemOverview.process.heapUsedBytes) }}</b></div>
                  <div><span>Heap 总量</span><b>{{ formatBytes(systemOverview.process.heapTotalBytes) }}</b></div>
                  <div><span>Native / Buffer</span><b>{{ formatBytes(systemOverview.process.externalBytes + systemOverview.process.arrayBuffersBytes) }}</b></div>
                </div>
                <div class="sys-foot">Node {{ systemOverview.host.nodeVersion }} · 进程运行 {{ formatDuration(systemOverview.process.uptimeSeconds) }}</div>
              </article>

              <article class="sys-card">
                <div class="sys-card-head">
                  <span>Redis 缓存</span>
                  <span class="pill" :class="systemOverview.redis.reachable ? (systemOverview.redis.fragmentationRatio > 3 ? 'amber' : 'green') : 'red'">{{ systemOverview.redis.reachable ? (systemOverview.redis.fragmentationRatio > 3 ? '运行中 · 碎片偏高' : '运行中') : '不可用' }}</span>
                </div>
                <template v-if="systemOverview.redis.reachable">
                  <div class="sys-big">{{ systemOverview.redis.usedMemoryHuman || formatBytes(systemOverview.redis.usedMemoryBytes) }} <small>/ {{ systemOverview.redis.maxMemoryBytes ? formatBytes(systemOverview.redis.maxMemoryBytes) : '未设上限' }}</small></div>
                  <div class="sys-meter"><i :class="toneClass(systemOverview.redis.usedMemoryPercent || 0)" :style="{ width: clampPercent(systemOverview.redis.usedMemoryPercent || 0) }"></i></div>
                  <div class="sys-kv">
                    <div><span>峰值</span><b>{{ systemOverview.redis.usedMemoryPeakHuman || formatBytes(systemOverview.redis.usedMemoryPeakBytes) }}</b></div>
                    <div><span>碎片率</span><b>{{ Number(systemOverview.redis.fragmentationRatio || 0).toFixed(2) }}</b></div>
                    <div><span>Key / 客户端</span><b>{{ systemOverview.redis.keys }} / {{ systemOverview.redis.connectedClients }}</b></div>
                  </div>
                  <div class="sys-actions">
                    <button class="btn tiny" :disabled="busy" @click="redisPurge">释放内存碎片</button>
                    <button class="btn tiny" :disabled="busy" @click="redisClearTemp">清理临时在线缓存</button>
                  </div>
                  <div class="sys-foot">Redis {{ systemOverview.redis.version }} · 分配器 {{ systemOverview.redis.allocator || '—' }}</div>
                </template>
                <div v-else class="sys-error">{{ systemOverview.redis.error }}</div>
              </article>

              <article class="sys-card">
                <div class="sys-card-head">
                  <span>MySQL 数据库</span>
                  <span class="pill" :class="systemOverview.mysql.reachable ? 'green' : 'red'">{{ systemOverview.mysql.reachable ? '运行中' : '不可用' }}</span>
                </div>
                <template v-if="systemOverview.mysql.reachable">
                  <div class="sys-big">{{ formatBytes(systemOverview.mysql.bufferPoolDataBytes) }} <small>/ {{ formatBytes(systemOverview.mysql.bufferPoolBytes) }} Buffer Pool</small></div>
                  <div class="sys-meter"><i :class="toneClass(systemOverview.mysql.bufferPoolUsagePercent)" :style="{ width: clampPercent(systemOverview.mysql.bufferPoolUsagePercent) }"></i></div>
                  <div class="sys-kv">
                    <div><span>连接 / 运行线程</span><b>{{ systemOverview.mysql.threadsConnected }} / {{ systemOverview.mysql.threadsRunning }}</b></div>
                    <div><span>会话（可清理）</span><b>{{ systemOverview.mysql.sessions.userSessions + systemOverview.mysql.sessions.adminSessions }}（{{ systemOverview.mysql.sessions.userSessionsStale + systemOverview.mysql.sessions.adminSessionsStale }}）</b></div>
                    <div><span>数据库大小</span><b>{{ formatBytes(systemOverview.mysql.tables.totalBytes) }} · {{ systemOverview.mysql.tables.count }} 表</b></div>
                  </div>
                  <div class="sys-actions">
                    <button class="btn tiny" :disabled="busy" @click="pruneMysqlSessions">清理过期会话</button>
                    <button class="btn tiny" :disabled="busy" @click="optimizeMysql">优化数据表</button>
                  </div>
                  <div class="sys-foot">MySQL {{ systemOverview.mysql.version }} · 最大连接 {{ systemOverview.mysql.maxConnections }}</div>
                </template>
                <div v-else class="sys-error">{{ systemOverview.mysql.error }}</div>
              </article>
            </div>

            <div class="setting-card sys-block">
              <div class="sys-card-head">
                <span>Docker 容器内存</span>
                <span class="muted small">数据来自本机 docker stats</span>
              </div>
              <div v-if="systemOverview.containers.available" class="container-grid">
                <div v-for="c in systemOverview.containers.containers" :key="c.name" class="container-card">
                  <div class="container-head"><strong>{{ containerLabel(c.name) }}</strong><span>{{ formatPercent(c.memPercent) }}</span></div>
                  <div class="sys-meter small"><i :class="toneClass(c.memPercent)" :style="{ width: clampPercent(c.memPercent) }"></i></div>
                  <div class="container-meta">{{ c.memUsage }} · CPU {{ Number(c.cpuPercent || 0).toFixed(2) }}%</div>
                </div>
              </div>
              <div v-else class="muted small sys-empty">{{ systemOverview.containers.message }}</div>
            </div>

            <div class="setting-card sys-block">
              <div class="sys-card-head">
                <span>日志占用与清理</span>
                <span class="pill" :class="systemOverview.logs.journal.bytes > 200 * 1024 * 1024 ? 'red' : 'gray'">journal {{ formatBytes(systemOverview.logs.journal.bytes) }}</span>
              </div>
              <div class="sys-log-summary">
                <div><span>系统日志 journald</span><b>{{ formatBytes(systemOverview.logs.journal.bytes) }}</b></div>
                <div><span>DeskControl 日志目录</span><b>{{ formatBytes(systemOverview.logs.app.bytes) }}</b><em>{{ systemOverview.logs.app.path }}</em></div>
                <div><span>Docker 容器日志文件</span><b>{{ formatBytes(systemOverview.logs.dockerContainersBytes) }}</b></div>
              </div>
              <div class="sys-actions log-clean-actions">
                <label>系统日志保留上限 <input v-model.number="systemLogKeepMb" class="input sys-number" type="number" min="16" max="2048" /> MB</label>
                <button class="btn danger" :disabled="busy || !systemOverview.logs.journal.available" @click="vacuumSystemLogs">清理系统日志</button>
                <span class="muted small">清理 systemd-journald 旧日志，不会删除账号、设备、版本数据。Caddy 访问日志由自身按 5MB 轮转。</span>
              </div>
            </div>

            <div class="setting-card sys-block log-viewer-card">
              <div class="sys-card-head">
                <span>查看服务日志</span>
                <div class="row log-tools">
                  <select v-model="logSource" class="input sys-select" :disabled="logLoading" @change="loadSystemLogs">
                    <option value="backend">后端服务（journald）</option>
                    <option value="caddy">Caddy 访问日志</option>
                    <option value="coturn">coturn（Docker）</option>
                    <option value="mysql">MySQL（Docker）</option>
                    <option value="redis">Redis（Docker）</option>
                  </select>
                  <select v-model.number="logTail" class="input sys-select narrow" :disabled="logLoading" @change="loadSystemLogs">
                    <option :value="100">最近 100 行</option>
                    <option :value="200">最近 200 行</option>
                    <option :value="500">最近 500 行</option>
                  </select>
                  <button class="btn small" :disabled="logLoading" @click="loadSystemLogs">{{ logLoading ? '加载中…' : '刷新日志' }}</button>
                </div>
              </div>
              <div v-if="logMessage" class="muted small log-message">{{ logMessage }}</div>
              <pre v-if="logLines.length" class="log-viewer">{{ logLines.join('\n') }}</pre>
              <div v-else-if="!logLoading" class="muted small sys-empty">暂无日志可显示</div>
            </div>
          </template>
        </section>
      </main>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';

import {
  adminOrigin,
  adminRequest,
  setAdminToken,
  getAdminToken,
} from '@/api/admin';
import { discoverServer } from '@/api/account';

const ready = ref(false);
const busy = ref(false);
const error = ref('');
const origin = ref('');
const token = ref(getAdminToken());
const session = reactive({ username: '', mustChangePassword: false });
const settings = reactive<any>({ name: '', serverId: '', apiVersion: '', publicUrl: '', registrationEnabled: false, loginMaxAttempts: 5, loginLockMinutes: 15 });
const serverName = ref('');
const serverNameEdit = ref('');
const loginForm = reactive({ username: '', password: '' });
const pwdForm = reactive({ current: '', next: '', confirm: '' });
const adminForm = reactive({ username: '', currentPassword: '', newPassword: '', confirm: '' });
const tab = ref<'devices' | 'users' | 'settings' | 'system'>('devices');
const users = ref<any[]>([]);
const devices = ref<any[]>([]);
const stats = reactive({ totalUsers: 0, totalDevices: 0, onlineDevices: 0 });
const showCreateUser = ref(false);
const newUser = reactive({ username: '', password: '', deviceLimit: 5 });
const resetUser = ref<any>(null);
const resetPasswordValue = ref('');
const deviceSearch = ref('');
const deviceScope = ref<'all' | 'owned' | 'anonymous'>('all');
const deviceStatus = ref<'all' | 'online' | 'offline' | 'legacy'>('all');
let devicePollTimer: ReturnType<typeof setInterval> | undefined;
let deviceRefreshing = false;
const systemOverview = ref<any>(null);
const systemLoading = ref(false);
const systemLogKeepMb = ref(64);
const logSource = ref<'backend' | 'caddy' | 'coturn' | 'mysql' | 'redis'>('backend');
const logTail = ref(200);
const logLines = ref<string[]>([]);
const logMessage = ref('');
const logLoading = ref(false);
const addressCopied = ref(false);
let addressCopiedTimer: ReturnType<typeof setTimeout> | undefined;
const connectionAddress = computed(() => {
  // 优先使用部署时写入的规范公网地址，避免管理员从旧 IP 入口登录时把旧地址复制给客户端。
  const canonical = String(settings.publicUrl || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^\s]+$/i.test(canonical)) return canonical;
  return String(origin.value || adminOrigin() || window.location.origin || '').replace(/\/+$/, '');
});

const filteredDevices = computed(() => {
  const q = deviceSearch.value.toLowerCase();
  return devices.value.filter((d) => {
    if (deviceScope.value === 'owned' && !d.ownerId) return false;
    if (deviceScope.value === 'anonymous' && d.ownerId) return false;
    if (deviceStatus.value === 'online' && !d.online) return false;
    if (deviceStatus.value === 'offline' && d.online) return false;
    if (deviceStatus.value === 'legacy' && (d.installationBound || d.ownerId || d.online || !d.enabled)) return false;
    if (!q) return true;
    return `${d.name} ${d.remark || ''} ${d.uuid} ${d.ownerUsername || ''}`.toLowerCase().includes(q);
  });
});

function err(e: any) {
  error.value = e?.message || '操作失败';
  if (e?.status === 401) {
    token.value = '';
    setAdminToken('');
    session.username = '';
  }
}

async function login() {
  if (!origin.value) return;
  error.value = '';
  busy.value = true;
  try {
    const data = await adminRequest('/auth/login', {
      method: 'POST',
      body: loginForm,
      token: '',
      origin: origin.value,
    });
    token.value = data.token;
    setAdminToken(data.token);
    session.username = data.username;
    adminForm.username = data.username;
    session.mustChangePassword = Boolean(data.mustChangePassword);
    loginForm.password = '';
    if (!session.mustChangePassword) await refreshAll();
  } catch (e) {
    err(e);
  } finally {
    busy.value = false;
  }
}

async function changeInitialPassword() {
  error.value = '';
  if (pwdForm.next !== pwdForm.confirm) {
    error.value = '两次输入的新密码不一致';
    return;
  }
  busy.value = true;
  try {
    await adminRequest('/auth/password', {
      method: 'PUT',
      body: { currentPassword: pwdForm.current, newPassword: pwdForm.next },
    });
    session.mustChangePassword = false;
    adminForm.username = session.username;
    pwdForm.current = '';
    pwdForm.next = '';
    pwdForm.confirm = '';
    await refreshAll();
  } catch (e) {
    err(e);
  } finally {
    busy.value = false;
  }
}

async function logout() {
  try {
    if (token.value) await adminRequest('/auth/logout', { method: 'POST', body: {} });
  } catch (e) {
    // 会话已过期时直接清理本地登录状态。
  }
  token.value = '';
  setAdminToken('');
  session.username = '';
  session.mustChangePassword = false;
  adminForm.username = '';
  adminForm.currentPassword = '';
  adminForm.newPassword = '';
  adminForm.confirm = '';
  users.value = [];
  devices.value = [];
  systemOverview.value = null;
  logLines.value = [];
  logMessage.value = '';
  tab.value = 'devices';
  loginForm.username = '';
  loginForm.password = '';
}

async function refreshAll() {
  error.value = '';
  try {
    const [settingsData, usersData, devicesData] = await Promise.all([
      adminRequest('/settings'),
      adminRequest('/users'),
      adminRequest('/devices'),
    ]);
    Object.assign(settings, settingsData);
    serverNameEdit.value = settings.name;
    users.value = (usersData.users || []).map((u: any) => ({ ...u, editLimit: u.deviceLimit }));
    devices.value = devicesData.devices || [];
    Object.assign(stats, usersData.stats || {});
    stats.totalDevices = devices.value.length;
  } catch (e) {
    err(e);
  }
}

async function refreshDevices() {
  if (!token.value || !session.username || session.mustChangePassword || deviceRefreshing) return;
  deviceRefreshing = true;
  try {
    const devicesData = await adminRequest('/devices');
    devices.value = devicesData.devices || [];
    stats.totalDevices = devices.value.length;
  } catch (e) {
    if ((e as any)?.status === 401) err(e);
  } finally {
    deviceRefreshing = false;
  }
}

async function refreshSystem() {
  if (!token.value || !session.username || session.mustChangePassword) return;
  systemLoading.value = true;
  try {
    systemOverview.value = await adminRequest('/system/overview', { timeoutMs: 25000 });
  } catch (e) {
    err(e);
  } finally {
    systemLoading.value = false;
  }
}

async function loadSystemLogs() {
  if (!token.value || !session.username || session.mustChangePassword) return;
  logLoading.value = true;
  logMessage.value = '';
  try {
    const data = await adminRequest(
      `/system/logs?source=${encodeURIComponent(logSource.value)}&tail=${Number(logTail.value) || 200}`,
      { timeoutMs: 20000 }
    );
    logLines.value = Array.isArray(data.lines) ? data.lines : [];
    logMessage.value = data.message || '';
  } catch (e: any) {
    logLines.value = [];
    logMessage.value = e?.message || '读取日志失败';
    if (e?.status === 401) err(e);
  } finally {
    logLoading.value = false;
  }
}

async function runSystemAction(action: string, payload: Record<string, any>, confirmText: string) {
  if (!window.confirm(confirmText)) return;
  busy.value = true;
  error.value = '';
  try {
    const result = await adminRequest('/system/cleanup', {
      method: 'POST',
      body: { action, ...payload },
      timeoutMs: 60000,
    });
    if ((window as any).$message) {
      (window as any).$message.success(result?.message || '操作已完成');
    }
    await refreshSystem();
    if (action === 'logs-vacuum') await loadSystemLogs();
  } catch (e) {
    err(e);
  } finally {
    busy.value = false;
  }
}

function redisPurge() {
  return runSystemAction(
    'redis-purge',
    {},
    '向 Redis 发送 MEMORY PURGE，尝试把已释放的内存页归还操作系统。操作期间缓存服务可能有极短延迟，是否继续？'
  );
}

function redisClearTemp() {
  return runSystemAction(
    'redis-temp',
    {},
    '清理限流计数、账号在线状态和旧设备 socket 临时键？在线状态会自动重建，不会删除账号、会话、登录失败计数或管理员锁定策略。'
  );
}

function pruneMysqlSessions() {
  return runSystemAction(
    'mysql-prune-sessions',
    {},
    '删除过期、已撤销或已撤销超过一天的登录会话？当前仍有效的登录会话不会受影响。'
  );
}

function optimizeMysql() {
  return runSystemAction(
    'mysql-optimize',
    {},
    '对 DeskControl 的 MySQL 数据表执行 OPTIMIZE TABLE 释放碎片并整理索引。操作期间可能短暂占用 CPU 或锁表，是否继续？'
  );
}

async function vacuumSystemLogs() {
  const keepMb = Number(systemLogKeepMb.value);
  if (!Number.isInteger(keepMb) || keepMb < 16 || keepMb > 2048) {
    error.value = '系统日志保留上限需为 16-2048 MB 的整数';
    return;
  }
  return runSystemAction(
    'logs-vacuum',
    { keepMb },
    `轮转并清理 systemd-journald 历史日志，仅保留上限约 ${keepMb} MB？此操作不会删除 DeskControl 的账号、设备或版本数据。`
  );
}

function formatBytes(value: any) {
  const n = Number(value) || 0;
  if (n <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(i === 0 ? 0 : v >= 100 ? 0 : 1)} ${units[i]}`;
}

function formatPercent(value: any) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${n.toFixed(1)}%`;
}

function clampPercent(value: any) {
  const n = Number(value) || 0;
  return `${Math.max(0, Math.min(100, n))}%`;
}

function toneClass(value: any) {
  const n = Number(value) || 0;
  if (n >= 95) return 'hot';
  if (n >= 85) return 'warn';
  return 'ok';
}

function tonePill(value: any) {
  const tone = toneClass(value);
  return tone === 'hot' ? 'red' : tone === 'warn' ? 'amber' : 'green';
}

function formatDuration(value: any) {
  const total = Math.max(0, Math.floor(Number(value) || 0));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days > 0) return `${days} 天 ${hours} 小时`;
  if (hours > 0) return `${hours} 小时 ${minutes} 分钟`;
  return `${minutes} 分钟`;
}

function containerLabel(name: string) {
  const labels: Record<string, string> = {
    'deskcontrol-mysql': 'MySQL',
    'deskcontrol-redis': 'Redis',
    'deskcontrol-caddy': 'Caddy',
    'deskcontrol-coturn': 'coturn',
  };
  return labels[name] || name;
}

function legacyCopyText(text: string) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (e) {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

async function copyConnectionAddress() {
  const text = connectionAddress.value;
  if (!text) return;
  let ok = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch (e) {
    ok = false;
  }
  if (!ok) ok = legacyCopyText(text);
  if (!ok) {
    error.value = '自动复制未成功，请手动选中上方连接地址复制';
    return;
  }
  error.value = '';
  addressCopied.value = true;
  if ((window as any).$message) (window as any).$message.success('客户端连接地址已复制');
  if (addressCopiedTimer) clearTimeout(addressCopiedTimer);
  addressCopiedTimer = setTimeout(() => {
    addressCopied.value = false;
  }, 1800);
}

async function switchTab(next: typeof tab.value) {
  tab.value = next;
  if (next === 'system') {
    await Promise.all([refreshSystem(), loadSystemLogs()]);
    return;
  }
  await refreshAll();
}

async function runAction(fn: () => Promise<any>, success: string) {
  busy.value = true;
  error.value = '';
  try {
    await fn();
    if (success && (window as any).$message) (window as any).$message.success(success);
    await refreshAll();
  } catch (e) {
    err(e);
  } finally {
    busy.value = false;
  }
}

function createUser() {
  return runAction(async () => {
    await adminRequest('/users', { method: 'POST', body: newUser });
    newUser.username = '';
    newUser.password = '';
    newUser.deviceLimit = 5;
    showCreateUser.value = false;
  }, '用户已创建');
}

function saveLimit(user: any) {
  return runAction(() => adminRequest(`/users/${user.id}`, { method: 'PUT', body: { deviceLimit: user.editLimit } }), '设备配额已更新');
}

function toggleUser(user: any) {
  return runAction(() => adminRequest(`/users/${user.id}`, { method: 'PUT', body: { status: user.status ? 0 : 1 } }), user.status ? '用户已停用' : '用户已启用');
}

function openResetPassword(user: any) {
  resetUser.value = user;
  resetPasswordValue.value = '';
}

function confirmResetPassword() {
  return runAction(async () => {
    await adminRequest(`/users/${resetUser.value.id}/password`, { method: 'PUT', body: { newPassword: resetPasswordValue.value } });
    resetUser.value = null;
    resetPasswordValue.value = '';
  }, '密码已重置');
}

function deleteUser(user: any) {
  if (!window.confirm(`删除用户“${user.username}”？其登录会话会立即失效，名下设备释放为匿名临时设备。`)) return;
  return runAction(() => adminRequest(`/users/${user.id}`, { method: 'DELETE' }), '用户已删除');
}

function toggleDevice(dev: any) {
  return runAction(() => adminRequest(`/devices/${encodeURIComponent(dev.uuid)}`, { method: 'PUT', body: { enabled: !dev.enabled } }), dev.enabled ? '设备已停用并断开' : '设备已启用');
}

function kickDevice(dev: any) {
  return runAction(() => adminRequest(`/devices/${encodeURIComponent(dev.uuid)}/kick`, { method: 'POST', body: {} }), '设备已踢下线，30 秒内不允许重新上线');
}

async function renameDevice(dev: any) {
  const name = window.prompt('输入新的设备名称（1-32 个字符）', dev.name || '');
  if (name === null) return;
  busy.value = true;
  try {
    await adminRequest(`/devices/${encodeURIComponent(dev.uuid)}`, { method: 'PUT', body: { name } });
    await refreshAll();
  } catch (e) {
    err(e);
  } finally {
    busy.value = false;
  }
}

function deleteDevice(dev: any) {
  if (!window.confirm(`删除设备身份 ${dev.uuid}？删除后已有连接会断开，该设备下次启动会重新登记；此操作不可撤销。`)) return;
  return runAction(() => adminRequest(`/devices/${encodeURIComponent(dev.uuid)}`, { method: 'DELETE' }), '设备身份已删除');
}

function cleanupLegacyDevices() {
  const count = devices.value.filter((d) => !d.installationBound && !d.ownerId && d.enabled && !d.online).length;
  if (!count) {
    (window as any).$message?.info?.('没有可清理的旧版离线匿名身份');
    return;
  }
  if (!window.confirm(`清理 ${count} 条旧版客户端遗留的离线匿名身份？\n\n只删除没有安装身份标识、未归属账号且当前离线的记录；在线设备和已归属账号的设备不会受影响。`)) return;
  return runAction(
    () => adminRequest('/devices/cleanup-legacy', { method: 'POST', body: {} }).then((res: any) => {
      if (res?.skipped) (window as any).$message?.info?.(`另有 ${res.skipped} 条设备刚刚上线，已保留`);
      return res;
    }),
    '旧版离线身份已清理'
  );
}

function toggleRegistration() {
  return runAction(() => adminRequest('/settings', { method: 'PUT', body: { registrationEnabled: !settings.registrationEnabled } }), settings.registrationEnabled ? '已关闭注册' : '已开放注册');
}

function saveServerName() {
  return runAction(() => adminRequest('/settings', { method: 'PUT', body: { name: serverNameEdit.value } }), '服务器名称已保存');
}

function saveSecurityPolicy() {
  return runAction(
    () => adminRequest('/settings', {
      method: 'PUT',
      body: {
        loginMaxAttempts: settings.loginMaxAttempts,
        loginLockMinutes: settings.loginLockMinutes,
      },
    }),
    '登录失败锁定策略已保存'
  );
}

async function saveAdminAccount() {
  error.value = '';
  const username = adminForm.username.trim().toLowerCase();
  const newPassword = adminForm.newPassword;
  if (!username) {
    error.value = '请输入管理员用户名';
    return;
  }
  if (!adminForm.currentPassword) {
    error.value = '请输入当前密码';
    return;
  }
  if (username === session.username && !newPassword) {
    error.value = '请至少修改管理员账号或密码';
    return;
  }
  if (newPassword && newPassword !== adminForm.confirm) {
    error.value = '两次输入的新密码不一致';
    return;
  }
  busy.value = true;
  try {
    const data = await adminRequest('/auth/password', {
      method: 'PUT',
      body: {
        currentPassword: adminForm.currentPassword,
        newUsername: username,
        newPassword,
      },
    });
    session.username = data.username || username;
    session.mustChangePassword = false;
    adminForm.username = session.username;
    adminForm.currentPassword = '';
    adminForm.newPassword = '';
    adminForm.confirm = '';
    if ((window as any).$message) {
      (window as any).$message.success(data.passwordChanged ? '管理员账号与密码已更新' : '管理员账号已更新');
    }
  } catch (e) {
    err(e);
  } finally {
    busy.value = false;
  }
}

function ruleLabel(rule: string, minutes: number) {
  if (rule === 'after_connect') return '每次成功连接后';
  if (rule === 'timed') return `每 ${minutes} 分钟`;
  return '手动更新';
}

async function initialize() {
  ready.value = false;
  error.value = '';
  origin.value = adminOrigin();
  try {
    if (origin.value) {
      const info = await discoverServer(origin.value);
      serverName.value = info.name;
      Object.assign(settings, info);
      if (token.value) {
        try {
          const me = await adminRequest('/auth/session');
          session.username = me.username;
          adminForm.username = me.username;
          session.mustChangePassword = Boolean(me.mustChangePassword);
          if (!session.mustChangePassword) await refreshAll();
        } catch (e: any) {
          if (e?.status === 401) {
            token.value = '';
            setAdminToken('');
          } else throw e;
        }
      }
    }
  } catch (e) {
    err(e);
  } finally {
    ready.value = true;
  }
}

onMounted(() => {
  void initialize();
  devicePollTimer = setInterval(() => void refreshDevices(), 5000);
});

onUnmounted(() => {
  if (devicePollTimer) clearInterval(devicePollTimer);
  if (addressCopiedTimer) clearTimeout(addressCopiedTimer);
});
</script>

<style>
html,body,#app { margin:0; min-height:100%; }
body { background:#11120f; }
</style>

<style scoped lang="scss">
.admin-root { min-height:100vh; padding:24px; box-sizing:border-box; background:radial-gradient(circle at 15% 0%, #2b2717 0, #141510 36%, #0d0e0c 100%); color:#ece9dc; font-family:Inter,"PingFang SC","Microsoft YaHei",sans-serif; }
.center-card { box-sizing:border-box; max-width:430px; margin:9vh auto 0; padding:28px; border:1px solid rgba(255,220,90,.16); border-radius:16px; background:rgba(29,30,24,.94); box-shadow:0 20px 60px rgba(0,0,0,.28); }
.brand { font-size:21px; font-weight:500; letter-spacing:.3px; color:#fff7d8; }
.brand b { color:#ffd94f; }
.muted { color:#8e907f; font-size:13px; line-height:1.6; }
.small { font-size:12px; }
.center-card label { display:block; margin:14px 0 5px; color:#a5a694; font-size:12px; }
.input { box-sizing:border-box; display:block; min-width:0; height:46px; padding:0 13px; border:1px solid rgba(255,255,255,.13); border-radius:9px; outline:none; background:#171813; color:#f2efdf; font-size:15px; line-height:normal; appearance:none; -webkit-appearance:none; }
.input:focus { border-color:#d9b43a; }
.input.wide { width:100%; }
.row { display:flex; gap:8px; align-items:center; }
.row .input { flex:1; }
.btn { flex-shrink:0; height:44px; padding:0 16px; border:1px solid rgba(255,255,255,.15); border-radius:9px; background:#25261e; color:#e5e1ce; font-size:14px; cursor:pointer; }
.btn:hover:not(:disabled) { border-color:rgba(255,217,79,.5); }
.btn:disabled { opacity:.45; cursor:not-allowed; }
.btn.primary { border-color:#ebc747; background:linear-gradient(180deg,#ffe271,#eec032); color:#302706; font-weight:700; }
.btn.small { height:38px; font-size:13px; }
.btn.tiny { height:32px; padding:0 9px; border-radius:6px; font-size:12px; }
.btn.danger { color:#ff8b7b; }
.wide-btn { width:100%; margin-top:18px; height:40px; }
.login-card .btn.primary.wide { width:100%; }
.server-badge { margin-top:10px; padding:7px 9px; border-radius:7px; background:rgba(255,216,79,.08); color:#c9b367; font-size:12px; word-break:break-all; }
.link-btn { margin-top:12px; padding:0; border:0; background:transparent; color:#969785; cursor:pointer; }
.error { margin-top:12px; padding:9px 11px; border-radius:8px; background:rgba(255,96,75,.12); color:#ff9d90; font-size:13px; line-height:1.5; }
.server-address-bar { display:flex; align-items:center; justify-content:space-between; gap:14px; margin-top:18px; padding:12px 15px; border:1px solid rgba(255,217,79,.2); border-radius:11px; background:linear-gradient(90deg,rgba(255,217,79,.09),rgba(255,217,79,.025)); }
.server-address-info { display:flex; align-items:center; gap:12px; flex-wrap:wrap; min-width:0; }
.server-address-info span { color:#b9ad72; font-size:12px; white-space:nowrap; }
.server-address-info code { color:#ffe59a; font-size:14px; word-break:break-all; }
.copy-address-btn { min-width:88px; }
.copy-address-btn.copied { border-color:rgba(80,200,120,.45); color:#8be2a7; }
.topbar { display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; padding:2px 4px 18px; border-bottom:1px solid rgba(255,255,255,.08); }
.top-actions { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.tab { height:34px; padding:0 13px; border:0; border-radius:8px; background:transparent; color:#999b88; font-size:13px; cursor:pointer; }
.tab.active { background:rgba(255,217,79,.12); color:#ffdc62; }
.content { max-width:1280px; margin:0 auto; }
.stats { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px; margin-top:22px; }
.stat { padding:16px 18px; border:1px solid rgba(255,255,255,.08); border-radius:12px; background:rgba(29,30,24,.72); }
.stat span { display:block; color:#8f927f; font-size:12px; }
.stat strong { display:block; margin-top:7px; color:#fff2bb; font-size:29px; font-weight:600; }
.stat strong.status-text { font-size:23px; }
section { margin-top:26px; }
.section-head { display:flex; align-items:flex-start; justify-content:space-between; gap:16px; flex-wrap:wrap; margin-bottom:14px; }
h2 { margin:0; font-size:19px; font-weight:600; }
.section-head p { margin:5px 0 0; color:#8f927f; font-size:12px; line-height:1.65; max-width:780px; }
.inline-form { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:14px; padding:12px; border:1px solid rgba(255,255,255,.08); border-radius:10px; background:rgba(30,31,24,.7); }
.inline-form .num { width:100px; }
.table-wrap { overflow-x:auto; border:1px solid rgba(255,255,255,.08); border-radius:12px; background:rgba(25,26,20,.76); }
table { width:100%; border-collapse:collapse; min-width:800px; }
th { padding:11px 12px; color:#8f927f; font-size:11px; font-weight:600; text-align:left; letter-spacing:.3px; border-bottom:1px solid rgba(255,255,255,.08); }
td { padding:11px 12px; color:#d3d1c1; font-size:13px; border-bottom:1px solid rgba(255,255,255,.05); vertical-align:middle; }
tr:last-child td { border-bottom:0; }
tr.disabled td { opacity:.62; }
.hint { margin-top:3px; color:#e1b747; font-size:11px; }
.pill { display:inline-block; padding:3px 8px; border-radius:99px; font-size:11px; font-style:normal; }
.pill.green { background:rgba(80,200,120,.13); color:#81d79e; }
.pill.amber { background:rgba(255,190,60,.14); color:#ffd166; }
.pill.gray { background:rgba(255,255,255,.07); color:#989b8c; }
.pill.red { background:rgba(255,100,80,.13); color:#ff9285; }
.quota { display:flex; align-items:center; gap:5px; }
.input.tiny { width:64px; height:28px; padding:0 6px; font-size:12px; }
.actions { white-space:nowrap; }
.actions .btn { margin-right:3px; }
.empty { padding:26px !important; color:#868978 !important; text-align:center; }
.card-empty { grid-column:1/-1; padding:30px; border:1px dashed rgba(255,255,255,.12); border-radius:12px; }
.reset-box { margin-top:12px; padding:14px; border:1px solid rgba(255,217,79,.2); border-radius:10px; background:rgba(255,217,79,.04); }
.reset-box .row { margin:9px 0 5px; }
.filters { display:flex; gap:8px; margin-bottom:14px; }
.filters .input { min-width:190px; }
.device-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
.device-card { padding:15px; border:1px solid rgba(255,255,255,.09); border-radius:12px; background:rgba(29,30,24,.78); }
.device-card.off { opacity:.62; }
.device-top { display:flex; align-items:center; gap:10px; }
.device-kind { display:grid; place-items:center; flex-shrink:0; width:38px; height:38px; border-radius:9px; background:#ffdb58; color:#2b2100; font-weight:800; }
.device-title { flex:1; min-width:0; }
.device-title h3 { margin:0; overflow:hidden; color:#f0ecd6; font-size:15px; font-weight:600; text-overflow:ellipsis; white-space:nowrap; }
.code { margin-top:3px; color:#8e917e; font-size:11px; word-break:break-all; }
.device-owner { margin-top:11px; color:#afb09e; font-size:12px; }
.device-meta { margin-top:5px; color:#777a6b; font-size:11px; line-height:1.5; }
.device-actions { display:flex; gap:5px; margin-top:11px; flex-wrap:wrap; }
.setting-card { border:1px solid rgba(255,255,255,.09); border-radius:12px; background:rgba(29,30,24,.78); padding:2px 18px; }
.admin-account-card { margin-bottom:14px; padding:18px; }
.admin-account-head { display:flex; align-items:flex-start; justify-content:space-between; gap:16px; flex-wrap:wrap; }
.admin-account-head strong { font-size:15px; color:#fff2bb; }
.admin-account-head p { margin:5px 0 0; color:#8d907d; font-size:12px; line-height:1.6; max-width:680px; }
.admin-account-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px 16px; margin-top:16px; }
.admin-account-grid label { display:flex; flex-direction:column; gap:6px; color:#a5a694; font-size:12px; }
.admin-account-grid .input { width:100%; }
.admin-account-actions { display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-top:16px; }
.security-policy-row { flex-wrap:wrap; justify-content:flex-end; }
.security-policy-row .policy-input { width:78px; flex:none; }
.security-policy-row span { color:#a5a694; font-size:12px; }
.setting-row { display:flex; align-items:center; justify-content:space-between; gap:18px; padding:17px 0; border-bottom:1px solid rgba(255,255,255,.07); }
.setting-row strong { font-size:14px; }
.setting-row p { margin:4px 0 0; color:#8d907d; font-size:12px; line-height:1.6; max-width:600px; }
.switch { position:relative; flex-shrink:0; width:46px; height:26px; padding:0; border:0; border-radius:99px; background:#3b3d33; cursor:pointer; }
.switch span { position:absolute; top:3px; left:3px; width:20px; height:20px; border-radius:50%; background:#b2b3a3; transition:.2s; }
.switch.on { background:#d7ad26; }
.switch.on span { left:23px; background:#251d04; }
.setting-info { display:grid; gap:8px; padding:15px 0; color:#8e917e; font-size:12px; }
.setting-info div { display:flex; gap:10px; flex-wrap:wrap; }
.setting-info span { width:90px; color:#777a69; }
code { font-family:Consolas,monospace; color:#cfbf78; word-break:break-all; }
.top-error { margin-top:14px; }
.system-loading { padding:26px 18px; color:#9da08c; font-size:13px; }
.sys-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
.sys-card { display:flex; flex-direction:column; min-width:0; padding:16px 18px; border:1px solid rgba(255,255,255,.09); border-radius:12px; background:rgba(29,30,24,.78); }
.sys-card-head { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; color:#fff2bb; font-size:14px; font-weight:600; }
.sys-big { margin-top:12px; color:#fff7e0; font-size:24px; font-weight:600; line-height:1.25; }
.sys-big small { color:#8f927f; font-size:12px; font-weight:400; }
.sys-meter { height:7px; margin-top:12px; overflow:hidden; border-radius:99px; background:rgba(255,255,255,.08); }
.sys-meter i { display:block; height:100%; border-radius:inherit; background:#4cc38a; transition:width .25s ease; }
.sys-meter i.warn { background:#ffbe4d; }
.sys-meter i.hot { background:#ff7467; }
.sys-meter.small { height:5px; margin-top:8px; }
.sys-kv { display:grid; gap:7px; margin-top:13px; }
.sys-kv>div { display:flex; align-items:baseline; justify-content:space-between; gap:10px; color:#8f927f; font-size:12px; }
.sys-kv b { color:#dad6c3; font-weight:500; text-align:right; }
.sys-foot { margin-top:auto; padding-top:12px; color:#7f826f; font-size:11px; line-height:1.5; }
.sys-actions { display:flex; flex-wrap:wrap; gap:7px; margin-top:13px; }
.sys-error { padding:13px 0; color:#ff9d90; font-size:12px; word-break:break-word; }
.sys-block { margin-top:12px; padding:16px 18px; }
.container-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:10px; margin-top:13px; }
.container-card { padding:12px; border:1px solid rgba(255,255,255,.07); border-radius:10px; background:rgba(255,255,255,.025); }
.container-head { display:flex; align-items:center; justify-content:space-between; gap:8px; }
.container-head strong { color:#eae4c7; font-size:13px; }
.container-head span { color:#f1c85a; font-size:12px; font-weight:600; }
.container-meta { margin-top:7px; color:#8d907d; font-size:11px; line-height:1.5; word-break:break-word; }
.sys-empty { padding:12px 0; color:#8d907d; }
.sys-log-summary { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px; margin-top:14px; }
.sys-log-summary>div { min-width:0; padding:11px 12px; border:1px solid rgba(255,255,255,.07); border-radius:10px; background:rgba(255,255,255,.025); }
.sys-log-summary span { display:block; color:#888b79; font-size:11px; }
.sys-log-summary b { display:block; margin-top:5px; color:#f2e8b8; font-size:18px; font-weight:600; }
.sys-log-summary em { display:block; margin-top:4px; color:#6f7262; font-size:10px; font-style:normal; word-break:break-all; }
.log-clean-actions { align-items:center; margin-top:15px; padding-top:13px; border-top:1px solid rgba(255,255,255,.07); }
.log-clean-actions label { display:flex; align-items:center; gap:7px; color:#bcb9a4; font-size:12px; white-space:nowrap; }
.sys-number { width:84px; height:34px; padding:0 8px; font-size:13px; }
.log-clean-actions .muted { flex:1; min-width:220px; line-height:1.55; }
.btn.danger { border-color:rgba(255,120,100,.25); }
.log-tools { gap:6px!important; flex-wrap:wrap; justify-content:flex-end; }
.log-tools .input { flex:none; }
.sys-select { width:190px; height:34px; padding:0 9px; font-size:12px; }
.sys-select.narrow { width:126px; }
.log-message { padding:12px 0 0; }
.log-viewer { max-height:430px; margin:13px 0 0; padding:13px 14px; overflow:auto; border:1px solid rgba(255,255,255,.08); border-radius:9px; background:#0c0d0b; color:#cdd3bd; font:12px/1.65 Consolas,"Cascadia Mono",monospace; white-space:pre-wrap; word-break:break-word; }
@media(max-width:820px){ .admin-root{padding:15px;} .stats{grid-template-columns:repeat(2,1fr);} .device-grid{grid-template-columns:1fr;} .content{max-width:none;} .admin-account-grid{grid-template-columns:1fr;} .sys-grid{grid-template-columns:1fr;} .container-grid{grid-template-columns:repeat(2,minmax(0,1fr));} .sys-log-summary{grid-template-columns:1fr;} }
@media(max-width:520px){ .center-card{padding:20px;margin-top:4vh;} .stats{gap:8px;} .stat{padding:12px;} .stat strong{font-size:23px;} .setting-row{align-items:flex-start;flex-direction:column;} .filters{flex-direction:column;} .filters .input{width:100%;} .topbar{align-items:flex-start;flex-direction:column;} }
</style>
