import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

let definition
globalThis.window = {
  __ModuleLoader__: {
    load(value) {
      definition = value
    },
  },
}
await import(pathToFileURL(path.join(root, 'client.js')).href)

assert.ok(definition, 'client.js should register a Module Loader definition')
assert.equal(definition.id, '@local/dsh-session-folders')

// The factory only reads React, React hooks, and createElement. Pure helpers do
// not call any of the hooks, so a tiny placeholder is enough for these tests.
const reactStub = new Proxy({ createElement() {} }, {
  get(target, key) {
    return key in target ? target[key] : () => {}
  },
})
const client = definition.factory(name => {
  assert.equal(name, 'react')
  return reactStub
})
const {
  ZH,
  EN,
  normalizePathKey,
  folderLabel,
  parentFolderLabel,
  buildFolderModel,
  formatRelativeTime,
} = client.__test

function summary(id, cwd, patch = {}) {
  return {
    id,
    cwd,
    displayTitle: id,
    running: false,
    retainedBy: {},
    blank: false,
    updatedAt: 0,
    ...patch,
  }
}

function sessions(rows, phase = 'ready') {
  return {
    ids: rows.map(row => row.id),
    byId: Object.fromEntries(rows.map(row => [row.id, row])),
    phase,
    projectionsBySession: {},
  }
}

function workspaces(patch = {}) {
  return {
    items: [],
    archivedSessionIds: [],
    pinnedSessionIds: [],
    state: 'idle',
    phase: 'ready',
    error: null,
    ...patch,
  }
}

const byId = (rows, id) => rows.find(row => row.id === id)
const idsOf = group => group.sessions.map(row => row.id)

test('normalizes Windows, UNC and POSIX paths into comparison keys', () => {
  assert.equal(normalizePathKey('  D:\\Game\\LetLLMCook\\  '), 'd:/game/letllmcook')
  assert.equal(normalizePathKey('d:/game/LetLLMCook/'), 'd:/game/letllmcook')
  assert.equal(normalizePathKey('\\\\?\\D:\\Game\\Folder\\'), 'd:/game/folder')
  assert.equal(normalizePathKey('\\\\Server\\Share\\Dir\\'), '//server/share/dir')
  assert.equal(normalizePathKey('\\\\?\\UNC\\Server\\Share\\Dir\\'), '//server/share/dir')
  assert.equal(normalizePathKey('C:\\'), 'c:/')
  assert.equal(normalizePathKey('/Home/Alice/'), '/Home/Alice')
  assert.notEqual(normalizePathKey('/Home/Alice'), normalizePathKey('/home/alice'))
  assert.equal(normalizePathKey(''), '')
  assert.equal(normalizePathKey('   '), '')
  assert.equal(normalizePathKey(undefined), '')
})

test('derives readable folder and parent labels without losing display case', () => {
  assert.equal(folderLabel('D:\\game\\LetLLMCook'), 'LetLLMCook')
  assert.equal(folderLabel('D:\\game\\LetLLMCook\\'), 'LetLLMCook')
  assert.equal(folderLabel('D:\\'), 'D:\\')
  assert.equal(folderLabel('D:'), 'D:\\')
  assert.equal(folderLabel('/'), '/')
  assert.equal(folderLabel('/home/alice'), 'alice')
  assert.equal(folderLabel('//server/share/projects'), 'projects')
  assert.equal(folderLabel('\\\\?\\UNC\\server\\share\\deep'), 'deep')
  assert.equal(folderLabel(''), '')
  assert.equal(folderLabel(undefined), '')

  assert.equal(parentFolderLabel('D:\\game\\LetLLMCook'), 'game')
  assert.equal(parentFolderLabel('D:\\game'), 'D:\\')
  assert.equal(parentFolderLabel('/home/alice'), 'home')
  assert.equal(parentFolderLabel('/home'), '')
  assert.equal(parentFolderLabel('//server/share/folder'), 'share')
  assert.equal(parentFolderLabel('/'), '')
})

test('groups by the Session cwd, filters hidden rows and sorts pinned then recent', () => {
  const rows = [
    summary('a', 'D:\\game\\Alpha\\', { updatedAt: 100 }),
    summary('b', 'd:/game/alpha', { updatedAt: 300 }),
    summary('c', 'D:\\game\\Beta', { updatedAt: 200 }),
    summary('sub', 'D:\\game\\Alpha', { origin: 'subagent', updatedAt: 999 }),
    summary('side', 'D:\\game\\Alpha', { origin: 'side', updatedAt: 999 }),
    summary('old', 'D:\\game\\Alpha', { updatedAt: 150 }),
    summary('blank-hidden', 'D:\\game\\Beta', { blank: true, updatedAt: 997 }),
    summary('blank-current', 'D:\\game\\Beta', { blank: true, updatedAt: 50, retainedBy: { mainView: 1 } }),
  ]
  const workspaceSnapshot = workspaces({
    items: [
      { workspaceId: 'ws-alpha', path: 'D:\\game\\Alpha', title: 'Renamed Alpha', sessionIds: ['a', 'b'] },
      { workspaceId: 'ws-beta', path: 'D:\\game\\Beta', title: 'Beta', sessionIds: ['c', 'blank-current'] },
    ],
    archivedSessionIds: ['old'],
    pinnedSessionIds: ['a'],
  })
  const model = buildFolderModel(sessions(rows), workspaceSnapshot, { locale: 'en' })

  assert.equal(model.groups.length, 2)
  assert.equal(model.groups[0].key, 'dir:d:/game/alpha')
  assert.equal(model.groups[0].path, 'D:\\game\\Alpha')
  assert.equal(model.groups[0].workspaceId, 'ws-alpha')
  assert.equal(model.groups[0].label, 'Alpha')
  // Pinned a leads even though b was updated more recently.
  assert.deepEqual(idsOf(model.groups[0]), ['a', 'b'])
  assert.deepEqual(idsOf(model.groups[1]), ['c', 'blank-current'])
  assert.equal(model.groups[1].latestAt, 200)

  const withArchived = buildFolderModel(sessions(rows), workspaceSnapshot, { showArchived: true, locale: 'en' })
  const alpha = withArchived.groups.find(group => group.workspaceId === 'ws-alpha')
  assert.deepEqual(idsOf(alpha), ['a', 'b', 'old'])
  assert.ok(idsOf(withArchived.groups[1]).includes('old') === false)
})

test('falls back to Workspace membership when cwd is missing and keeps unknown folders last', () => {
  const rows = [
    summary('known', '', { updatedAt: 10 }),
    summary('orphan', undefined, { updatedAt: 500 }),
    summary('orphan-two', '   ', { updatedAt: 400 }),
  ]
  const workspaceSnapshot = workspaces({
    items: [{ workspaceId: 'ws-one', path: '/srv/project', title: 'Project', sessionIds: ['known'] }],
  })
  const model = buildFolderModel(sessions(rows), workspaceSnapshot, { locale: 'en' })
  assert.equal(model.groups.length, 2)
  assert.equal(model.groups[0].path, '/srv/project')
  assert.equal(model.groups[0].unassigned, false)
  assert.deepEqual(idsOf(model.groups[0]), ['known'])
  assert.equal(model.groups[1].unassigned, true)
  assert.equal(model.groups[1].key, '__unassigned__')
  assert.equal(model.groups[1].path, '')
  assert.deepEqual(idsOf(model.groups[1]), ['orphan', 'orphan-two'])
})

test('disambiguates equal folder basenames with their parent folder', () => {
  const rows = [
    summary('one', 'D:\\projects\\one\\src', { updatedAt: 20 }),
    summary('two', 'D:\\projects\\two\\src', { updatedAt: 10 }),
  ]
  const model = buildFolderModel(sessions(rows), workspaces(), { locale: 'en' })
  assert.deepEqual(model.groups.map(group => group.label), ['src · one', 'src · two'])
  assert.deepEqual(model.groups.map(group => group.path), ['D:\\projects\\one\\src', 'D:\\projects\\two\\src'])
})

test('search matches titles locally, paths with either separator, and whole folders', () => {
  const rows = [
    summary('one', 'D:\\game\\LetLLMCook', { displayTitle: 'Build plugin', updatedAt: 20 }),
    summary('two', 'D:\\game\\LetLLMCook', { displayTitle: 'Review notes', updatedAt: 10 }),
    summary('three', 'E:\\elsewhere\\Drafts', { displayTitle: 'Build a plugin draft', updatedAt: 5 }),
  ]
  const sessionList = sessions(rows)
  const emptyWorkspace = workspaces()

  const titleMatch = buildFolderModel(sessionList, emptyWorkspace, { query: 'REVIEW', locale: 'en' })
  assert.equal(titleMatch.groups.length, 1)
  assert.equal(titleMatch.groups[0].label, 'LetLLMCook')
  assert.deepEqual(idsOf(titleMatch.groups[0]), ['two'])
  assert.equal(titleMatch.groups[0].allSessions.length, 2)

  const pathWithForwardSlash = buildFolderModel(sessionList, emptyWorkspace, { query: 'game/letllm', locale: 'en' })
  assert.deepEqual(pathWithForwardSlash.groups.map(group => group.label), ['LetLLMCook'])
  assert.deepEqual(idsOf(pathWithForwardSlash.groups[0]), ['one', 'two'])

  const pathWithBackslash = buildFolderModel(sessionList, emptyWorkspace, { query: 'D:\\GAME\\', locale: 'en' })
  assert.deepEqual(pathWithBackslash.groups.map(group => group.label), ['LetLLMCook'])

  const sharedWord = buildFolderModel(sessionList, emptyWorkspace, { query: 'build', locale: 'en' })
  assert.equal(sharedWord.groups.length, 2)
  assert.deepEqual(idsOf(sharedWord.groups[0]), ['one'])
  assert.deepEqual(idsOf(sharedWord.groups[1]), ['three'])
})

test('search also matches a registered Workspace title but does not change grouping', () => {
  const rows = [
    summary('one', 'D:\\game\\Alpha', { updatedAt: 20 }),
    summary('two', 'D:\\game\\Beta', { updatedAt: 10 }),
  ]
  const workspaceSnapshot = workspaces({
    items: [{ workspaceId: 'ws-alpha', path: 'D:\\game\\Alpha', title: 'Rocket launch', sessionIds: ['one'] }],
  })
  const model = buildFolderModel(sessions(rows), workspaceSnapshot, { query: 'rocket', locale: 'en' })
  assert.equal(model.groups.length, 1)
  assert.equal(model.groups[0].label, 'Alpha')
  assert.deepEqual(idsOf(model.groups[0]), ['one'])
})

test('empty, partial and pending inputs stay safe', () => {
  assert.deepEqual(buildFolderModel(null, null, {}).groups, [])
  assert.deepEqual(buildFolderModel(sessions([]), workspaces()).groups, [])
  const partial = buildFolderModel({ ids: ['missing'], byId: {} }, workspaces())
  assert.deepEqual(partial.groups, [])
})

test('formats a relative time from the active locale without throwing', () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0)
  assert.equal(typeof formatRelativeTime(now - 3 * 60000, now, 'en'), 'string')
  assert.notEqual(formatRelativeTime(now - 3 * 60000, now, 'en'), '')
  assert.notEqual(formatRelativeTime(now - 3 * 60000, now, 'zh'), '')
  assert.equal(formatRelativeTime(0, now, 'en'), '')
  assert.equal(typeof formatRelativeTime(now - 1000, now, 'not-a-real-locale'), 'string')
})

test('Chinese and English dictionaries have the same keys and placeholders', () => {
  assert.deepEqual(Object.keys(ZH).sort(), Object.keys(EN).sort())
  const placeholders = text => [...text.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map(match => match[1]).sort()
  for (const key of Object.keys(ZH)) {
    assert.equal(typeof ZH[key], 'string')
    assert.ok(ZH[key].length > 0, `${key} should have Chinese copy`)
    assert.ok(EN[key].length > 0, `${key} should have English copy`)
    assert.deepEqual(placeholders(ZH[key]), placeholders(EN[key]), `placeholders for ${key}`)
  }
})

test('bundle manifest, patch, metadata and icon stay in sync', () => {
  const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
  assert.equal(manifest.name, '@local/dsh-session-folders')
  assert.equal(manifest.engines.dsh, '^0.3.0-rc.2')
  assert.equal(manifest.type, 'module')
  assert.equal(manifest.exports['./client'], './client.js')
  assert.equal(manifest.exports['./icon'], './icon.svg')
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.ok(existsSync(path.join(root, manifest.dsh.bundle.patch)))
  const patch = readFileSync(path.join(root, manifest.dsh.bundle.patch), 'utf8')
  assert.match(patch, /id:\s*session-folders/)
  assert.match(patch, /name:\s*["']@local\/dsh-session-folders["']/)

  for (const locale of ['zh', 'en']) {
    const meta = JSON.parse(readFileSync(path.join(root, `locale/${locale}.json`), 'utf8')).meta
    assert.equal(typeof meta.title, 'string')
    assert.ok(meta.title.length > 0)
    assert.equal(typeof meta.description, 'string')
    assert.ok(meta.description.length > 0)
    assert.equal(meta.detail, undefined)
  }
  const icon = readFileSync(path.join(root, 'icon.svg'), 'utf8')
  assert.match(icon, /<svg[^>]+width="36"[^>]+height="36"[^>]+viewBox="0 0 36 36"/)
  assert.doesNotMatch(icon, /<script|<style|<image|<foreignObject|onload=/i)
  assert.ok(Buffer.byteLength(icon, 'utf8') <= 256 * 1024)
  assert.equal(JSON.parse(readFileSync(path.join(root, 'locale/en.json'), 'utf8')).meta.title, 'Sessions by folder')
  assert.equal(JSON.parse(readFileSync(path.join(root, 'locale/zh.json'), 'utf8')).meta.title, '按文件夹分组会话')
})
