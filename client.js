/* global window, document, localStorage, setTimeout, clearTimeout, setInterval, clearInterval */
/**
 * Client half of the session-folders bundle.
 *
 * While enabled, this registration shadows ui-workspace's occupant of the
 * single `sidebar.workspaces` slot. It reads only framework-provided snapshot
 * hooks and calls the normal uiWorkspace/workspaces client services, so
 * pinning, archiving and Session creation still go through DSH's own Host
 * commands. Removing the plugin removes this occupant and reveals the native
 * WorkspaceBrowser again.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-session-folders',
  factory(require) {
    const React = require('react')
    const { useCallback, useEffect, useId, useMemo, useRef, useState } = React
    const h = React.createElement

    const NS = 'sessionFolders'
    const COLLAPSED_KEY = 'dsh.session-folders.collapsed.v1'
    const UNASSIGNED_KEY = '__unassigned__'
    const EMPTY_STATUS = new Map()

    const ZH = {
      heading: '按文件夹',
      'toolbar.search': '搜索标题、文件夹或工作区',
      'toolbar.showArchived': '显示已归档会话',
      'toolbar.hideArchived': '隐藏已归档会话',
      'toolbar.addWorkspace': '添加工作区…',
      'rail.search': '展开侧边栏以搜索会话',
      'rail.addWorkspace': '添加工作区…',
      'search.placeholder': '搜索标题、文件夹或工作区',
      'search.clear': '清除搜索',
      'search.close': '关闭搜索',
      'group.toggleOne': '{name}，1 个会话，{state}',
      'group.toggle': '{name}，{count} 个会话，{state}',
      'group.expanded': '已展开',
      'group.collapsed': '已折叠',
      'group.noFolder': '未指定文件夹',
      'group.newSession': '在 {name} 中新建会话',
      'session.new': '新会话',
      'session.untitled': '未命名',
      'session.open': '打开会话 {title}',
      'session.archivedOpen': '已归档，取消归档后才能打开',
      'session.pin': '固定 {title}',
      'session.unpin': '取消固定 {title}',
      'session.archive': '归档 {title}',
      'session.unarchive': '取消归档 {title}',
      'session.pinned': '已固定',
      'status.waiting': '等待你处理',
      'status.unread': '有未读结果',
      'status.unreadFailed': '有未读的失败结果',
      'status.running': '正在运行',
      'notice.archived': '这个会话已归档。请先取消归档，再打开它。',
      'notice.archiveActive': '这个会话仍在运行，请先停止或等待它结束，再归档。',
      'notice.pinFailed': '固定失败：{message}',
      'notice.unpinFailed': '取消固定失败：{message}',
      'notice.archiveFailed': '归档失败：{message}',
      'notice.unarchiveFailed': '取消归档失败：{message}',
      'notice.addWorkspaceFailed': '添加工作区失败：{message}',
      'notice.createFailed': '新建会话失败：{message}',
      'empty.loading': '正在加载会话…',
      'empty.noSessions': '还没有会话',
      'empty.noMatches': '没有匹配的标题、文件夹或工作区',
      'empty.noActive': '当前没有未归档的会话',
      'empty.showArchived': '显示已归档会话',
      'empty.clearSearch': '清除搜索',
      'empty.addWorkspace': '添加工作区…',
    }

    const EN = {
      heading: 'Folders',
      'toolbar.search': 'Search titles, folders, or workspaces',
      'toolbar.showArchived': 'Show archived sessions',
      'toolbar.hideArchived': 'Hide archived sessions',
      'toolbar.addWorkspace': 'Add workspace…',
      'rail.search': 'Expand the sidebar to search sessions',
      'rail.addWorkspace': 'Add workspace…',
      'search.placeholder': 'Search titles, folders, or workspaces',
      'search.clear': 'Clear search',
      'search.close': 'Close search',
      'group.toggleOne': '{name}, 1 session, {state}',
      'group.toggle': '{name}, {count} sessions, {state}',
      'group.expanded': 'expanded',
      'group.collapsed': 'collapsed',
      'group.noFolder': 'No folder',
      'group.newSession': 'New session in {name}',
      'session.new': 'New session',
      'session.untitled': 'Untitled',
      'session.open': 'Open session {title}',
      'session.archivedOpen': 'Archived — unarchive it before opening',
      'session.pin': 'Pin {title}',
      'session.unpin': 'Unpin {title}',
      'session.archive': 'Archive {title}',
      'session.unarchive': 'Unarchive {title}',
      'session.pinned': 'Pinned',
      'status.waiting': 'Waiting for you',
      'status.unread': 'Unread result',
      'status.unreadFailed': 'Unread failed result',
      'status.running': 'Running',
      'notice.archived': 'This session is archived. Unarchive it before opening it.',
      'notice.archiveActive': 'This session still has running work. Stop or wait for it before archiving.',
      'notice.pinFailed': 'Could not pin: {message}',
      'notice.unpinFailed': 'Could not unpin: {message}',
      'notice.archiveFailed': 'Could not archive: {message}',
      'notice.unarchiveFailed': 'Could not unarchive: {message}',
      'notice.addWorkspaceFailed': 'Could not add workspace: {message}',
      'notice.createFailed': 'Could not start a session: {message}',
      'empty.loading': 'Loading sessions…',
      'empty.noSessions': 'No sessions yet',
      'empty.noMatches': 'No matching titles, folders, or workspaces',
      'empty.noActive': 'No unarchived sessions',
      'empty.showArchived': 'Show archived sessions',
      'empty.clearSearch': 'Clear search',
      'empty.addWorkspace': 'Add workspace…',
    }

    const CSS = `
.sf-root {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
}
.sf-root:not(.sf-rail) {
  flex: none;
  max-height: 100cqh;
}
.sf-root.sf-searchOpen:not(.sf-rail) {
  height: 100cqh;
}
.sf-toolbar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 2px;
  height: 36px;
  min-width: 0;
  box-sizing: border-box;
  padding-left: var(--dsh-sidebar-row-padding, 12px);
  color: var(--dsw-alias-label-secondary);
}
.sf-heading {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  font-weight: 500;
  line-height: 20px;
  letter-spacing: 0.02em;
  user-select: none;
}
.sf-iconBtn {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease, opacity 120ms ease;
}
.sf-iconBtn:hover:not(:disabled):not([aria-disabled='true']) {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.sf-iconBtn:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
.sf-iconBtn:disabled,
.sf-iconBtn[aria-disabled='true'] {
  cursor: default;
  opacity: 0.45;
}
.sf-iconBtn[aria-pressed='true'] {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent);
  color: var(--dsw-alias-brand-primary);
}
.sf-searchBox {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  height: 32px;
  margin: 0 2px 0 0;
  padding: 0 3px 0 7px;
  box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
}
.sf-searchBox:focus-within {
  border-color: var(--dsw-alias-brand-primary);
}
.sf-searchInput {
  flex: 1;
  width: 0;
  min-width: 0;
  height: 28px;
  padding: 0 4px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
}
.sf-searchInput::placeholder {
  color: var(--dsw-alias-label-secondary);
  opacity: 0.72;
}
.sf-searchInput::-webkit-search-cancel-button {
  display: none;
}
.sf-searchBox .sf-iconBtn {
  width: 24px;
  height: 24px;
  border-radius: 6px;
}
.sf-listArea {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 0 0 18px;
  scrollbar-width: thin;
  scrollbar-color: transparent transparent;
}
.sf-listArea:hover,
.sf-listArea:focus-within {
  scrollbar-color: var(--dsw-alias-border-l2) transparent;
}
.sf-group {
  position: relative;
}
.sf-group + .sf-group {
  margin-top: 2px;
}
.sf-groupHead {
  display: flex;
  align-items: center;
  gap: 1px;
  min-height: 44px;
  padding-right: 2px;
  box-sizing: border-box;
  border-radius: 10px;
  transition: background-color 120ms ease;
}
.sf-groupHead:hover {
  background: var(--dsw-alias-bg-layer-2);
}
.sf-groupToggle {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  height: 42px;
  margin: 0;
  padding: 3px 4px 3px var(--dsh-sidebar-row-padding, 12px);
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.sf-groupToggle:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
.sf-chevron {
  flex: none;
  color: var(--dsw-alias-label-secondary);
  transition: transform 140ms ease;
}
.sf-groupToggle[aria-expanded='true'] .sf-chevron {
  transform: rotate(90deg);
}
.sf-groupIcon {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--dsw-alias-brand-primary);
}
.sf-groupText {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.sf-groupName,
.sf-groupPath {
  display: block;
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sf-groupName {
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  font-weight: 600;
  line-height: 20px;
}
.sf-groupPath {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 15px;
  opacity: 0.8;
}
.sf-count {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 18px;
  padding: 0 5px;
  box-sizing: border-box;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}
.sf-groupHead:hover .sf-count {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
}
.sf-groupPlus {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  opacity: 0.72;
}
.sf-groupPlus:hover:not(:disabled):not([aria-disabled='true']) {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent);
  color: var(--dsw-alias-brand-primary);
  opacity: 1;
}
.sf-session {
  position: relative;
  display: flex;
  align-items: center;
  gap: 4px;
  height: 32px;
  margin-top: 1px;
  padding-left: calc(var(--dsh-sidebar-row-padding, 12px) + 19px);
  padding-right: 3px;
  box-sizing: border-box;
  border-radius: 8px;
  color: var(--dsw-alias-label-primary);
  transition: background-color 120ms ease;
}
.sf-session:hover {
  background: var(--dsw-alias-bg-layer-2);
}
.sf-session.is-selected {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent);
}
.sf-session.is-selected:hover {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent);
}
.sf-session.is-archived .sf-sessionTitle {
  color: var(--dsw-alias-label-secondary);
  opacity: 0.76;
}
.sf-sessionOpen {
  flex: 1;
  min-width: 0;
  height: 32px;
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.sf-sessionOpen:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
.sf-status {
  flex: none;
  width: 16px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--dsw-alias-label-secondary);
}
.sf-status.is-running {
  color: var(--dsw-alias-brand-primary);
}
.sf-status.is-waiting {
  color: var(--dsw-alias-state-warn-primary);
}
.sf-status.is-unread {
  color: var(--dsw-alias-state-success-primary);
}
.sf-status.is-failed {
  color: var(--dsw-alias-state-error-primary);
}
.sf-dot {
  display: block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}
.sf-spinner {
  display: block;
  width: 11px;
  height: 11px;
  box-sizing: border-box;
  border: 1.5px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent);
  border-top-color: var(--dsw-alias-brand-primary);
  border-radius: 50%;
  animation: sf-spin 850ms linear infinite;
}
@keyframes sf-spin {
  to { transform: rotate(360deg); }
}
.sf-sessionTitle {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  line-height: 20px;
}
.sf-rest {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--dsw-alias-label-secondary);
  opacity: 0.86;
}
.sf-time {
  flex: none;
  font-size: 11px;
  line-height: 16px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.sf-pinMark {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 16px;
}
.sf-rowActions {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 1px;
  max-width: 0;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
  transition: max-width 120ms ease, opacity 100ms ease;
}
.sf-rowActions .sf-iconBtn {
  width: 26px;
  height: 26px;
  border-radius: 7px;
}
.sf-session:hover .sf-rowActions,
.sf-session:focus-within .sf-rowActions {
  max-width: 60px;
  opacity: 1;
  pointer-events: auto;
}
.sf-session:hover .sf-rest,
.sf-session:focus-within .sf-rest {
  display: none;
}
.sf-notice {
  flex: none;
  margin: 2px 8px 8px;
  padding: 7px 9px;
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 17px;
  overflow-wrap: anywhere;
}
.sf-notice.is-error {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
  color: var(--dsw-alias-state-error-primary);
}
.sf-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  margin-top: 64px;
  padding: 0 16px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
  text-align: center;
}
.sf-emptyIcon {
  margin-bottom: 2px;
  color: var(--dsw-alias-label-secondary);
  opacity: 0.55;
}
.sf-linkBtn {
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--dsw-alias-brand-primary);
  font: inherit;
  cursor: pointer;
}
.sf-linkBtn:hover {
  text-decoration: underline;
}
.sf-linkBtn:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}
.sf-linkBtn:disabled {
  cursor: default;
  opacity: 0.5;
}
.sf-rail {
  flex: none;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
.sf-rail .sf-iconBtn {
  width: 36px;
  height: 36px;
  border-radius: 12px;
  color: var(--dsw-alias-label-primary);
}
@media (hover: none) {
  .sf-listArea {
    scrollbar-color: var(--dsw-alias-border-l2) transparent;
  }
  .sf-rowActions {
    max-width: 60px;
    opacity: 1;
    pointer-events: auto;
  }
  .sf-rest {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .sf-spinner {
    animation: none;
  }
  .sf-chevron,
  .sf-iconBtn,
  .sf-session,
  .sf-groupHead,
  .sf-rowActions {
    transition: none;
  }
}
`

    function identity(value) {
      return value
    }

    function lower(value, locale) {
      const text = String(value)
      try {
        return text.toLocaleLowerCase(locale)
      } catch {
        return text.toLowerCase()
      }
    }

    function compareText(left, right, locale) {
      const a = String(left)
      const b = String(right)
      try {
        return a.localeCompare(b, locale, { sensitivity: 'base', numeric: true })
      } catch {
        return a < b ? -1 : a > b ? 1 : 0
      }
    }

    /**
     * Canonical comparison key for a folder path, not a filesystem lookup.
     * Windows drive and UNC paths (including extended-length prefixes) compare
     * case-insensitively with either separator. POSIX paths keep their case.
     */
    function normalizePathKey(value) {
      if (typeof value !== 'string') return ''
      let path = value.trim()
      if (path === '') return ''
      if (path.startsWith('\\\\?\\UNC\\')) path = '\\\\' + path.slice(8)
      else if (path.startsWith('\\\\?\\')) path = path.slice(4)
      const inputUsedBackslash = path.includes('\\')
      path = path.replace(/\\/g, '/')
      const unc = path.startsWith('//')
      if (unc) path = '//' + path.slice(2).replace(/\/+/g, '/')
      else path = path.replace(/\/+/g, '/')
      if (path !== '/' && !/^[A-Za-z]:\/$/.test(path)) path = path.replace(/\/+$/, '')
      const drive = /^[A-Za-z]:/.test(path)
      if (drive && /^[A-Za-z]:$/.test(path)) path += '/'
      if (drive || unc || inputUsedBackslash) path = path.toLowerCase()
      return path
    }

    /** Human folder name from a path, preserving the display case. */
    function folderLabel(value) {
      if (typeof value !== 'string') return ''
      let path = value.trim()
      if (path === '') return ''
      if (path.startsWith('\\\\?\\UNC\\')) path = '\\\\' + path.slice(8)
      else if (path.startsWith('\\\\?\\')) path = path.slice(4)
      path = path.replace(/\\/g, '/')
      if (path === '/') return '/'
      path = path.replace(/\/+$/, '')
      if (path === '') return '/'
      if (/^[A-Za-z]:$/.test(path)) return path[0].toUpperCase() + ':\\'
      const parts = path.split('/').filter(Boolean)
      if (parts.length === 0) return path
      return parts[parts.length - 1]
    }

    /** Parent folder name used only to disambiguate equal basenames. */
    function parentFolderLabel(value) {
      if (typeof value !== 'string') return ''
      let path = value.trim()
      if (path === '') return ''
      if (path.startsWith('\\\\?\\UNC\\')) path = '\\\\' + path.slice(8)
      else if (path.startsWith('\\\\?\\')) path = path.slice(4)
      path = path.replace(/\\/g, '/').replace(/\/+$/, '')
      if (path === '' || path === '/' || /^[A-Za-z]:$/.test(path)) return ''
      const cut = path.lastIndexOf('/')
      if (cut <= 0) return ''
      return folderLabel(path.slice(0, cut))
    }

    /**
     * Build the folder model derived from Session summaries and the Workspace
     * Controller snapshot. No I/O: the same inputs always produce the same
     * grouping and ordering.
     */
    function buildFolderModel(sessions, workspaceSnapshot, options) {
      const opts = options || {}
      const locale = opts.locale || 'en'
      const showArchived = opts.showArchived === true
      const query = lower((opts.query || '').trim(), locale).replace(/\\/g, '/')
      const matchesQuery = (field) => lower(field || '', locale).replace(/\\/g, '/').includes(query)
      const list = sessions || {}
      const snapshot = workspaceSnapshot || {}
      const ids = Array.isArray(list.ids) ? list.ids : []
      const byId = list.byId || {}
      const workspaceItems = Array.isArray(snapshot.items) ? snapshot.items : []
      const archivedSet = new Set(Array.isArray(snapshot.archivedSessionIds) ? snapshot.archivedSessionIds : [])
      const pinnedSet = new Set(Array.isArray(snapshot.pinnedSessionIds) ? snapshot.pinnedSessionIds : [])
      const workspaceByPath = new Map()
      const workspaceBySession = new Map()
      for (const workspace of workspaceItems) {
        const key = normalizePathKey(workspace.path)
        if (key !== '' && !workspaceByPath.has(key)) workspaceByPath.set(key, workspace)
        if (Array.isArray(workspace.sessionIds)) {
          for (const id of workspace.sessionIds) workspaceBySession.set(id, workspace)
        }
      }

      const groupsByKey = new Map()
      for (const id of ids) {
        const summary = byId[id]
        if (summary == null) continue
        if (summary.origin === 'subagent' || summary.origin === 'side') continue
        if (archivedSet.has(id) && !showArchived) continue
        const mainViewCount = summary.retainedBy && typeof summary.retainedBy.mainView === 'number'
          ? summary.retainedBy.mainView : 0
        if (summary.blank && mainViewCount <= 0) continue

        const memberWorkspace = workspaceBySession.get(id)
        let rawPath = typeof summary.cwd === 'string' ? summary.cwd.trim() : ''
        if (rawPath === '' && memberWorkspace && typeof memberWorkspace.path === 'string') {
          rawPath = memberWorkspace.path.trim()
        }
        const pathKey = normalizePathKey(rawPath)
        const key = pathKey === '' ? UNASSIGNED_KEY : 'dir:' + pathKey
        const workspace = pathKey === ''
          ? undefined
          : workspaceByPath.get(pathKey) || (
            memberWorkspace && normalizePathKey(memberWorkspace.path) === pathKey ? memberWorkspace : undefined
          )
        let group = groupsByKey.get(key)
        if (group === undefined) {
          group = {
            key,
            pathKey,
            path: workspace ? workspace.path : rawPath,
            workspaceId: workspace ? workspace.workspaceId : undefined,
            workspaceTitle: workspace && typeof workspace.title === 'string' ? workspace.title : '',
            allSessions: [],
            pinnedSet,
            archivedSet,
          }
          groupsByKey.set(key, group)
        } else if (workspace && group.workspaceId === undefined) {
          group.workspaceId = workspace.workspaceId
          group.workspaceTitle = typeof workspace.title === 'string' ? workspace.title : ''
          group.path = workspace.path
        }
        group.allSessions.push(summary)
      }

      const groups = []
      for (const group of groupsByKey.values()) {
        const unassigned = group.pathKey === ''
        const baseLabel = unassigned ? '' : (folderLabel(group.path) || group.path)
        const sorted = group.allSessions.slice().sort((left, right) => {
          const leftPinned = group.pinnedSet.has(left.id) ? 1 : 0
          const rightPinned = group.pinnedSet.has(right.id) ? 1 : 0
          if (leftPinned !== rightPinned) return rightPinned - leftPinned
          const time = (Number(right.updatedAt) || 0) - (Number(left.updatedAt) || 0)
          if (time !== 0) return time
          return compareText(left.id, right.id, locale)
        })
        let latestAt = -Infinity
        for (const summary of sorted) {
          const time = Number(summary.updatedAt) || 0
          if (time > latestAt) latestAt = time
        }
        groups.push({
          key: group.key,
          unassigned,
          baseLabel,
          label: baseLabel,
          path: group.path,
          workspaceId: group.workspaceId,
          workspaceTitle: group.workspaceTitle,
          latestAt: Number.isFinite(latestAt) ? latestAt : 0,
          allSessions: sorted,
          sessions: sorted,
        })
      }

      // Only equal visible basenames need a parent hint; the full path is always shown below the name.
      const labelCounts = new Map()
      for (const group of groups) {
        if (group.unassigned) continue
        const folded = lower(group.baseLabel, locale)
        labelCounts.set(folded, (labelCounts.get(folded) || 0) + 1)
      }
      for (const group of groups) {
        if (group.unassigned) continue
        const folded = lower(group.baseLabel, locale)
        if ((labelCounts.get(folded) || 0) > 1) {
          const parent = parentFolderLabel(group.path)
          if (parent !== '' && lower(parent, locale) !== folded) group.label = group.baseLabel + ' · ' + parent
        }
      }

      if (query !== '') {
        for (const group of groups) {
          const folderFields = [group.baseLabel, group.label, group.path, group.workspaceTitle]
          const folderMatches = folderFields.some(matchesQuery)
          if (folderMatches) continue
          group.sessions = group.allSessions.filter((summary) => {
            return [summary.displayTitle, summary.title, summary.id]
              .some(matchesQuery)
          })
        }
      }

      const visible = groups.filter(group => group.sessions.length > 0)
      visible.sort((left, right) => {
        if (left.unassigned !== right.unassigned) return left.unassigned ? 1 : -1
        if (right.latestAt !== left.latestAt) return right.latestAt - left.latestAt
        const name = compareText(left.label, right.label, locale)
        if (name !== 0) return name
        return compareText(left.key, right.key, locale)
      })
      return { groups: visible }
    }

    function errorText(error) {
      if (error && typeof error.message === 'string' && error.message.trim() !== '') return error.message
      return String(error)
    }

    function describeActionError(error, failureKey, t) {
      const code = error && error.rpcError && typeof error.rpcError.code === 'string' ? error.rpcError.code : ''
      if (code === 'workspace/session-active') return t('notice.archiveActive')
      return t(failureKey, { message: errorText(error) })
    }

    function readCollapsedState() {
      try {
        const raw = localStorage.getItem(COLLAPSED_KEY)
        if (!raw) return {}
        const value = JSON.parse(raw)
        if (value === null || typeof value !== 'object' || Array.isArray(value)) return {}
        const clean = {}
        for (const [key, collapsed] of Object.entries(value)) {
          if (collapsed === true) clean[key] = true
        }
        return clean
      } catch {
        return {}
      }
    }

    function formatRelativeTime(timestamp, now, locale) {
      const time = Number(timestamp)
      if (!Number.isFinite(time) || time <= 0) return ''
      const diff = time - now
      const abs = Math.abs(diff)
      let divisor = 1000
      let unit = 'second'
      if (abs >= 60000) { divisor = 60000; unit = 'minute' }
      if (abs >= 3600000) { divisor = 3600000; unit = 'hour' }
      if (abs >= 86400000) { divisor = 86400000; unit = 'day' }
      if (abs >= 2592000000) { divisor = 2592000000; unit = 'month' }
      if (abs >= 31536000000) { divisor = 31536000000; unit = 'year' }
      try {
        return new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'narrow' }).format(Math.round(diff / divisor), unit)
      } catch {
        return new Date(time).toLocaleDateString()
      }
    }

    function formatAbsoluteTime(timestamp, locale) {
      const time = Number(timestamp)
      if (!Number.isFinite(time) || time <= 0) return ''
      try {
        return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(time))
      } catch {
        return new Date(time).toLocaleString()
      }
    }

    function IconBase(props) {
      const { size = 16, className, children } = props
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': true,
        focusable: 'false',
        className,
      }, children)
    }

    function SearchIcon(props) {
      return h(IconBase, props,
        h('circle', { cx: 7, cy: 7, r: 4.2, stroke: 'currentColor', strokeWidth: 1.4 }),
        h('path', { d: 'm10.2 10.2 3.1 3.1', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }))
    }

    function ChevronIcon(props) {
      return h(IconBase, props,
        h('path', { d: 'm6 3.8 4.2 4.2L6 12.2', stroke: 'currentColor', strokeWidth: 1.45, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function FolderGlyph(props) {
      return h(IconBase, props,
        h('path', {
          d: 'M1.8 4.3c0-.88.72-1.6 1.6-1.6h3.05l1.55 1.55h4.6c.88 0 1.6.72 1.6 1.6v5.75c0 .88-.72 1.6-1.6 1.6H3.4c-.88 0-1.6-.72-1.6-1.6V4.3Z',
          fill: 'currentColor', fillOpacity: 0.16, stroke: 'currentColor', strokeWidth: 1.25, strokeLinejoin: 'round',
        }),
        h('path', { d: 'M2.2 6.05h11.6', stroke: 'currentColor', strokeWidth: 1.1, strokeLinecap: 'round', opacity: 0.72 }))
    }

    function PlusIcon(props) {
      return h(IconBase, props,
        h('path', { d: 'M8 3.2v9.6M3.2 8h9.6', stroke: 'currentColor', strokeWidth: 1.45, strokeLinecap: 'round' }))
    }

    function CloseIcon(props) {
      return h(IconBase, props,
        h('path', { d: 'm4 4 8 8m0-8-8 8', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }))
    }

    function PinIcon(props) {
      const { filled = false, size = 14, className } = props
      const shared = {
        d: 'M5.1 2.25h5.8l-.82 3.35 1.72 1.72v1H4.2v-1l1.72-1.72L5.1 2.25Z',
      }
      return h(IconBase, { size, className },
        h('path', {
          ...shared,
          fill: filled ? 'currentColor' : 'none',
          stroke: 'currentColor',
          strokeWidth: 1.25,
          strokeLinejoin: 'round',
        }),
        h('path', { d: 'M8 8.32v5.15', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }))
    }

    function ArchiveBoxIcon(props) {
      const { restore = false, ...rest } = props
      return h(IconBase, rest,
        h('path', { d: 'M2.25 3.2h11.5v2.55H2.25z', stroke: 'currentColor', strokeWidth: 1.25, strokeLinejoin: 'round' }),
        h('path', { d: 'M3.35 5.75v6.25c0 .55.45 1 1 1h7.3c.55 0 1-.45 1-1V5.75', stroke: 'currentColor', strokeWidth: 1.25, strokeLinejoin: 'round' }),
        restore
          ? h('path', { d: 'M8 11V7.55m-1.65 1.55L8 7.55l1.65 1.55', stroke: 'currentColor', strokeWidth: 1.25, strokeLinecap: 'round', strokeLinejoin: 'round' })
          : h('path', { d: 'M8 7.55V11m-1.65-1.55L8 11l1.65-1.45', stroke: 'currentColor', strokeWidth: 1.25, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function IconButton(props) {
      const { label, onClick, disabled = false, busy = false, pressed, className, children, buttonRef } = props
      const buttonProps = {
        type: 'button',
        className: className ? 'sf-iconBtn ' + className : 'sf-iconBtn',
        'aria-label': label,
        title: label,
        onClick: busy ? (event) => { event.preventDefault(); event.stopPropagation() } : onClick,
      }
      if (disabled) buttonProps.disabled = true
      if (busy) buttonProps['aria-disabled'] = true
      if (buttonRef) buttonProps.ref = buttonRef
      if (pressed !== undefined) buttonProps['aria-pressed'] = pressed
      return h('button', buttonProps, children)
    }

    return {
      inject: ['slots', 'locale', 'uiWorkspace', 'workspaces'],
      __test: {
        ZH,
        EN,
        normalizePathKey,
        folderLabel,
        parentFolderLabel,
        buildFolderModel,
        formatRelativeTime,
      },
      apply(ctx) {
        const uiWorkspace = ctx.get('uiWorkspace')
        const workspaces = ctx.get('workspaces')
        if (!uiWorkspace || !workspaces) {
          throw new Error('session-folders requires the uiWorkspace and workspaces Client services')
        }
        const boundT = ctx.locale.bind(NS)
        const getLocaleId = () => {
          try {
            return ctx.locale.getSnapshot().active
          } catch {
            return 'en'
          }
        }

        ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'session-folders: dictionaries')
        ctx.effect(() => {
          const tag = document.createElement('style')
          tag.dataset.plugin = 'dsh-session-folders'
          tag.textContent = CSS
          document.head.appendChild(tag)
          return () => tag.remove()
        }, 'session-folders: styles')

        function Folders(props) {
          const t = typeof props.t === 'function' ? props.t : boundT
          const wide = props.wide !== false
          const locale = getLocaleId()
          const sessions = props.useSessions(identity)
          const workspaceSnapshot = props.useWorkspaces(identity)
          const statusMap = props.useSessionStatus(identity) || EMPTY_STATUS
          const panelInfo = props.usePanelInfo(identity)
          const instanceId = useId()
          const searchInputRef = useRef(null)
          const searchButtonRef = useRef(null)
          const restoreSearchFocus = useRef(false)
          const pendingKeys = useRef(new Set())
          const [searchOpen, setSearchOpen] = useState(false)
          const [query, setQuery] = useState('')
          const [showArchived, setShowArchived] = useState(false)
          const [collapsed, setCollapsed] = useState(readCollapsedState)
          const [notice, setNotice] = useState(null)
          const [adding, setAdding] = useState(false)
          const [pending, setPending] = useState(() => new Set())
          const [now, setNow] = useState(() => Date.now())

          useEffect(() => {
            try {
              localStorage.setItem(COLLAPSED_KEY, JSON.stringify(collapsed))
            } catch {
              // Private or restricted storage only loses expansion persistence.
            }
          }, [collapsed])

          useEffect(() => {
            const timer = setInterval(() => setNow(Date.now()), 60000)
            return () => clearInterval(timer)
          }, [])

          useEffect(() => {
            if (!notice) return undefined
            const timer = setTimeout(() => setNotice(null), 5500)
            return () => clearTimeout(timer)
          }, [notice])

          useEffect(() => {
            if (searchOpen) {
              if (searchInputRef.current) searchInputRef.current.focus()
              return
            }
            if (restoreSearchFocus.current) {
              restoreSearchFocus.current = false
              if (searchButtonRef.current) searchButtonRef.current.focus()
            }
          }, [searchOpen])

          const archivedSet = useMemo(() => {
            const ids = workspaceSnapshot && Array.isArray(workspaceSnapshot.archivedSessionIds)
              ? workspaceSnapshot.archivedSessionIds : []
            return new Set(ids)
          }, [workspaceSnapshot])
          const pinnedSet = useMemo(() => {
            const ids = workspaceSnapshot && Array.isArray(workspaceSnapshot.pinnedSessionIds)
              ? workspaceSnapshot.pinnedSessionIds : []
            return new Set(ids)
          }, [workspaceSnapshot])
          const selectedSessionId = useMemo(() => {
            if (panelInfo && panelInfo.activePanelId != null) return undefined
            const rows = sessions && sessions.byId ? sessions.byId : {}
            for (const id of Object.keys(rows)) {
              const row = rows[id]
              if (row && row.retainedBy && Number(row.retainedBy.mainView) > 0) return id
            }
            return undefined
          }, [sessions, panelInfo])
          const model = useMemo(() => buildFolderModel(sessions, workspaceSnapshot, {
            showArchived,
            query,
            locale,
          }), [sessions, workspaceSnapshot, showArchived, query, locale])
          const groups = model.groups
          const searching = query.trim() !== ''
          const loading = sessions && sessions.phase !== 'ready' && (!sessions.ids || sessions.ids.length === 0)
          const hiddenArchived = !showArchived && archivedSet.size > 0

          const runAction = useCallback(async (key, failureKey, action) => {
            if (pendingKeys.current.has(key)) return
            pendingKeys.current.add(key)
            setPending(new Set(pendingKeys.current))
            try {
              await action()
            } catch (error) {
              setNotice({ tone: 'error', text: describeActionError(error, failureKey, t) })
            } finally {
              pendingKeys.current.delete(key)
              setPending(new Set(pendingKeys.current))
            }
          }, [t])

          const handleAddWorkspace = async () => {
            if (adding) return
            setAdding(true)
            setNotice(null)
            try {
              const path = await uiWorkspace.pickDirectory()
              if (path === null || path === undefined) return
              const workspace = await workspaces.create({ path })
              uiWorkspace.startSession(workspace.workspaceId)
            } catch (error) {
              setNotice({ tone: 'error', text: t('notice.addWorkspaceFailed', { message: errorText(error) }) })
            } finally {
              setAdding(false)
            }
          }

          const handleNewSession = (group) => {
            try {
              uiWorkspace.startSession(group.workspaceId)
            } catch (error) {
              setNotice({ tone: 'error', text: t('notice.createFailed', { message: errorText(error) }) })
            }
          }

          const handleOpen = (summary, groupKey) => {
            const title = summary.blank ? t('session.new') : (summary.displayTitle || summary.title || t('session.untitled'))
            if (archivedSet.has(summary.id)) {
              setNotice({ tone: 'info', text: t('notice.archived') })
              return
            }
            // A search hit may come from a collapsed folder. Keep that folder
            // open once search closes, so the opened row does not disappear.
            if (groupKey) {
              setCollapsed((previous) => {
                if (previous[groupKey] !== true) return previous
                const next = { ...previous }
                delete next[groupKey]
                return next
              })
            }
            if (searchOpen) {
              setQuery('')
              setSearchOpen(false)
            }
            try {
              uiWorkspace.openSession(summary.id)
              if (props.expandSidebar) props.expandSidebar()
            } catch (error) {
              setNotice({ tone: 'error', text: errorText(error) })
            }
          }

          const toggleSearch = () => {
            setQuery('')
            setSearchOpen(true)
          }

          const closeSearch = () => {
            restoreSearchFocus.current = true
            setQuery('')
            setSearchOpen(false)
          }

          if (!wide) {
            return h('div', { className: 'sf-root sf-rail', 'data-dsh-session-folders': 'rail' },
              h(IconButton, {
                label: t('rail.search'),
                onClick: () => { if (props.expandSidebar) props.expandSidebar() },
              }, h(SearchIcon, {})),
              h(IconButton, {
                label: adding ? t('toolbar.addWorkspace') : t('rail.addWorkspace'),
                busy: adding,
                onClick: handleAddWorkspace,
              }, h(PlusIcon, {})))
          }

          const archiveTitle = showArchived ? t('toolbar.hideArchived') : t('toolbar.showArchived')
          const toolbar = searchOpen
            ? h('div', { className: 'sf-toolbar' },
              h('div', { className: 'sf-searchBox' },
                h(SearchIcon, {}),
                h('input', {
                  ref: searchInputRef,
                  type: 'search',
                  className: 'sf-searchInput',
                  value: query,
                  placeholder: t('search.placeholder'),
                  'aria-label': t('search.placeholder'),
                  autoComplete: 'off',
                  spellCheck: false,
                  onChange: event => setQuery(event.target.value),
                  onKeyDown: (event) => {
                    if (event.key === 'Escape') {
                      event.preventDefault()
                      closeSearch()
                    }
                  },
                }),
                h(IconButton, {
                  label: query === '' ? t('search.close') : t('search.clear'),
                  onClick: () => {
                    if (query === '') closeSearch()
                    else {
                      setQuery('')
                      if (searchInputRef.current) searchInputRef.current.focus()
                    }
                  },
                }, h(CloseIcon, {}))))
            : h('div', { className: 'sf-toolbar' },
              h('span', { className: 'sf-heading' }, t('heading')),
              h(IconButton, { label: t('toolbar.search'), onClick: toggleSearch, buttonRef: searchButtonRef }, h(SearchIcon, {})),
              h(IconButton, {
                label: archiveTitle,
                pressed: showArchived,
                onClick: () => setShowArchived(value => !value),
              }, h(ArchiveBoxIcon, { restore: showArchived })),
              h(IconButton, {
                label: t('toolbar.addWorkspace'),
                busy: adding,
                onClick: handleAddWorkspace,
              }, h(PlusIcon, {})))

          const noticeView = notice
            ? h('div', {
              className: notice.tone === 'error' ? 'sf-notice is-error' : 'sf-notice',
              role: notice.tone === 'error' ? 'alert' : 'status',
              'data-sf-notice': notice.tone || 'info',
            }, notice.text)
            : null

          const emptyActions = []
          let emptyText = t('empty.noSessions')
          if (loading) {
            emptyText = t('empty.loading')
          } else if (searching) {
            emptyText = t('empty.noMatches')
            emptyActions.push(h('button', {
              key: 'clear-search', type: 'button', className: 'sf-linkBtn', onClick: closeSearch,
            }, t('empty.clearSearch')))
          } else if (hiddenArchived) {
            emptyText = t('empty.noActive')
            emptyActions.push(h('button', {
              key: 'show-archived', type: 'button', className: 'sf-linkBtn', onClick: () => setShowArchived(true),
            }, t('empty.showArchived')))
          } else {
            emptyActions.push(h('button', {
              key: 'add-workspace', type: 'button', className: 'sf-linkBtn', disabled: adding, onClick: handleAddWorkspace,
            }, t('empty.addWorkspace')))
          }

          const emptyView = !loading && groups.length === 0
            ? h('div', { className: 'sf-empty', role: 'status' },
              h(FolderGlyph, { size: 30, className: 'sf-emptyIcon' }),
              h('span', {}, emptyText),
              ...emptyActions)
            : null

          const groupViews = groups.map((group, index) => {
            const expanded = searching || collapsed[group.key] !== true
            const groupTitle = group.unassigned ? t('group.noFolder') : group.label
            const groupPath = group.unassigned ? '' : group.path
            const stateText = expanded ? t('group.expanded') : t('group.collapsed')
            let toggleLabel = group.sessions.length === 1
              ? t('group.toggleOne', { name: groupTitle, count: 1, state: stateText })
              : t('group.toggle', { name: groupTitle, count: group.sessions.length, state: stateText })
            if (groupPath) toggleLabel += ' · ' + groupPath
            const bodyId = instanceId + '-group-' + index
            const canStart = Boolean(group.workspaceId) && typeof uiWorkspace.startSession === 'function'
            const groupHeader = h('div', { className: 'sf-groupHead', 'data-sf-group': group.pathKey || UNASSIGNED_KEY },
              h('button', {
                type: 'button',
                className: 'sf-groupToggle',
                'aria-expanded': expanded,
                'aria-label': toggleLabel,
                'aria-controls': expanded ? bodyId : undefined,
                title: groupPath || groupTitle,
                onClick: () => {
                  if (searching) return
                  setCollapsed((previous) => {
                    const next = { ...previous }
                    if (expanded) next[group.key] = true
                    else delete next[group.key]
                    return next
                  })
                },
              },
              h(ChevronIcon, { size: 12, className: 'sf-chevron' }),
              h(FolderGlyph, { size: 17, className: 'sf-groupIcon' }),
              h('span', { className: 'sf-groupText' },
                h('span', { className: 'sf-groupName' }, groupTitle),
                groupPath ? h('span', { className: 'sf-groupPath', title: groupPath }, groupPath) : null),
              h('span', { className: 'sf-count', 'aria-hidden': true }, String(group.sessions.length))),
              canStart
                ? h(IconButton, {
                  label: t('group.newSession', { name: groupTitle }),
                  className: 'sf-groupPlus',
                  onClick: () => handleNewSession(group),
                }, h(PlusIcon, {}))
                : null)

            if (!expanded) {
              return h('div', { className: 'sf-group', key: group.key, 'data-sf-group-key': group.key }, groupHeader)
            }

            const rows = group.sessions.map((summary) => {
              const archived = archivedSet.has(summary.id)
              const pinned = pinnedSet.has(summary.id)
              const selected = !archived && summary.id === selectedSessionId
              const entry = statusMap instanceof Map ? statusMap.get(summary.id) : undefined
              const running = entry && typeof entry.running === 'boolean' ? entry.running : summary.running === true
              const displayTitle = summary.blank
                ? t('session.new')
                : (String(summary.displayTitle || summary.title || '').trim() || t('session.untitled'))
              const openLabel = archived ? displayTitle + ' — ' + t('session.archivedOpen') : t('session.open', { title: displayTitle })
              let statusView = h('span', { className: 'sf-status', 'aria-hidden': true })
              if (entry && entry.pendingInteraction) {
                statusView = h('span', {
                  className: 'sf-status is-waiting', role: 'img', title: t('status.waiting'), 'aria-label': t('status.waiting'),
                }, h('span', { className: 'sf-dot' }))
              } else if (running) {
                statusView = h('span', {
                  className: 'sf-status is-running', role: 'img', title: t('status.running'), 'aria-label': t('status.running'),
                }, h('span', { className: 'sf-spinner' }))
              } else if (entry && entry.completionUnread) {
                const failed = entry.completionFailed === true
                const label = t(failed ? 'status.unreadFailed' : 'status.unread')
                statusView = h('span', {
                  className: 'sf-status ' + (failed ? 'is-failed' : 'is-unread'), role: 'img', title: label, 'aria-label': label,
                }, h('span', { className: 'sf-dot' }))
              }
              const absoluteTime = formatAbsoluteTime(summary.updatedAt, locale)
              const relativeTime = summary.blank ? '' : formatRelativeTime(summary.updatedAt, now, locale)
              const rowClasses = ['sf-session']
              if (selected) rowClasses.push('is-selected')
              if (archived) rowClasses.push('is-archived')

              const rowActions = []
              if (archived) {
                const key = summary.id + ':unarchive'
                rowActions.push(h(IconButton, {
                  key: 'unarchive',
                  label: t('session.unarchive', { title: displayTitle }),
                  busy: pending.has(key),
                  onClick: () => runAction(key, 'notice.unarchiveFailed', () => uiWorkspace.unarchiveSession(summary.id)),
                }, h(ArchiveBoxIcon, { restore: true })))
              } else {
                const pinKey = summary.id + ':pin'
                rowActions.push(h(IconButton, {
                  key: 'pin',
                  label: pinned
                    ? t('session.unpin', { title: displayTitle })
                    : t('session.pin', { title: displayTitle }),
                  busy: pending.has(pinKey),
                  onClick: () => runAction(
                    pinKey,
                    pinned ? 'notice.unpinFailed' : 'notice.pinFailed',
                    () => pinned ? uiWorkspace.unpinSession(summary.id) : uiWorkspace.pinSession(summary.id),
                  ),
                }, h(PinIcon, { filled: pinned })))
                const archiveKey = summary.id + ':archive'
                rowActions.push(h(IconButton, {
                  key: 'archive',
                  label: t('session.archive', { title: displayTitle }),
                  busy: pending.has(archiveKey),
                  onClick: () => runAction(
                    archiveKey, 'notice.archiveFailed', () => uiWorkspace.archiveSession(summary.id),
                  ),
                }, h(ArchiveBoxIcon, {})))
              }

              return h('div', {
                key: summary.id,
                className: rowClasses.join(' '),
                'data-sf-session': summary.id,
                'data-sf-archived': archived ? 'true' : undefined,
              },
              h('button', {
                type: 'button',
                className: 'sf-sessionOpen',
                'aria-label': openLabel,
                'aria-current': selected ? 'true' : undefined,
                title: archived ? t('session.archivedOpen') : displayTitle,
                onClick: () => handleOpen(summary, group.key),
              },
              statusView,
              h('span', { className: 'sf-sessionTitle' }, displayTitle)),
              h('span', { className: 'sf-rest', 'aria-hidden': relativeTime === '' && !pinned ? true : undefined },
                pinned
                  ? h('span', { className: 'sf-pinMark', role: 'img', title: t('session.pinned'), 'aria-label': t('session.pinned') },
                    h(PinIcon, { filled: true, size: 12 }))
                  : null,
                relativeTime
                  ? h('span', { className: 'sf-time', title: absoluteTime }, relativeTime)
                  : null),
              h('span', { className: 'sf-rowActions' }, ...rowActions))
            })

            return h('div', { className: 'sf-group', key: group.key, 'data-sf-group-key': group.key },
              groupHeader,
              h('div', { className: 'sf-groupBody', id: bodyId }, ...rows))
          })

          return h('div', {
            className: 'sf-root' + (searchOpen ? ' sf-searchOpen' : ''),
            'data-dsh-session-folders': 'wide',
          },
          toolbar,
          noticeView,
          h('div', { className: 'sf-listArea', 'data-sf-list-area': '' },
            emptyView,
            ...groupViews))
        }

        ctx.slots.inject('sidebar.workspaces', () => ctx.slots.register({
          name: 'sidebar.workspaces',
          priority: -100,
          locale: NS,
        }, Folders))
      },
    }
  },
})
