import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createApiClient } from '../src/api/apiClient.ts'

function makeMemoryStorage(initialToken: string | null = 'test-token') {
  let token = initialToken
  return {
    getToken: () => token,
    setToken: (next: string) => {
      token = next
    },
    clear: () => {
      token = null
    },
  }
}

test('downloadDocument surfaces backend JSON error messages on 404 and 503 instead of generic errors', async () => {
  const storage = makeMemoryStorage()
  const client404 = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async () =>
      new Response(
        JSON.stringify({
          statusCode: 404,
          message: 'Stored document file is unavailable on the server.',
        }),
        { status: 404, headers: { 'Content-Type': 'application/json' } },
      ),
  })

  await assert.rejects(
    () => client404.downloadDocument('doc-missing'),
    /Stored document file is unavailable on the server\./,
  )

  const client503 = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async () =>
      new Response(
        JSON.stringify({
          statusCode: 503,
          message: 'Document Trash requires database migration 20261228000000_trash_document_soft_delete to be applied.',
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      ),
  })

  await assert.rejects(
    () => client503.downloadDocument('doc-mig'),
    /20261228000000_trash_document_soft_delete/,
  )
})

test('previewDocument requests authenticated preview endpoint and clears session on 401', async () => {
  let calledUrl = ''
  let authHeader = ''
  const storage = makeMemoryStorage('bearer-123')
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async (url, init) => {
      calledUrl = String(url)
      authHeader = new Headers(init?.headers).get('Authorization') ?? ''
      return new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: {
          'Content-Type': 'image/png',
          'Content-Disposition':
            "inline; filename=\"passport.png\"; filename*=UTF-8''passport.png",
        },
      })
    },
  })

  const preview = await client.previewDocument('doc-png')
  assert.equal(calledUrl, 'https://api.example.test/api/v1/documents/doc-png/preview')
  assert.equal(authHeader, 'Bearer bearer-123')
  assert.equal(preview.contentType, 'image/png')
  assert.equal(preview.filename, 'passport.png')
  assert.equal(preview.blob.size, 4)

  let unauthorizedCalled = false
  const client401 = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async () =>
      new Response(JSON.stringify({ statusCode: 401, message: 'Session expired' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
  })
  client401.onUnauthorized(() => {
    unauthorizedCalled = true
  })

  await assert.rejects(() => client401.previewDocument('doc-png'), /Session expired/)
  assert.equal(storage.getToken(), null)
  assert.equal(unauthorizedCalled, true)
})

test('StudentProfile decouples delete confirmation from View, supports inline preview, and uses Trash wording', () => {
  const source = readFileSync(
    new URL('../src/features/students/StudentProfile.tsx', import.meta.url),
    'utf8',
  )
  assert.doesNotMatch(source, /window\.open/)
  assert.doesNotMatch(source, /permanently\?/)
  assert.match(source, /apiClient\.previewDocument\(/)
  assert.match(source, /Move to Trash/)
  assert.match(source, /detailError/)
  assert.match(source, /docRequestSeqRef/)
  assert.match(
    source,
    /setConfirmDeleteDoc\(\{ id: doc\.id, name: doc\.originalName \}\)/,
  )
})

test('previewDocument normalizes parameterized Content-Type and downloadDocument uses fallbackFilename', async () => {
  const storage = makeMemoryStorage('tok')
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async (url) => {
      if (String(url).endsWith('/preview')) {
        return new Response(new Uint8Array([37, 80, 68, 70]), {
          status: 200,
          headers: { 'Content-Type': 'application/pdf; charset=binary' },
        })
      }
      return new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      })
    },
  })

  const preview = await client.previewDocument('doc-pdf', 'offer-letter.pdf')
  assert.equal(preview.contentType, 'application/pdf')
  assert.equal(preview.filename, 'offer-letter.pdf')

  const dl = await client.downloadDocument('doc-png', 'passport.png')
  assert.equal(dl.filename, 'passport.png')
})

test('DocumentManagement supports inline preview, modal errors, and Trash confirmation; ArchivePanel surfaces linked-record warnings', () => {
  const docMgmt = readFileSync(
    new URL('../src/features/documents/DocumentManagement.tsx', import.meta.url),
    'utf8',
  )
  assert.match(docMgmt, /apiClient\.previewDocument\(/)
  assert.match(docMgmt, /apiClient\.getDocument\(/)
  assert.match(docMgmt, /Move to Trash/)
  assert.match(docMgmt, /detailRequestSeqRef/)

  const archivePanel = readFileSync(
    new URL('../src/features/archive/ArchivePanel.tsx', import.meta.url),
    'utf8',
  )
  assert.match(archivePanel, /linkedRecordArchived/)
  assert.match(archivePanel, /originating enquiry/)
  assert.match(archivePanel, /converted student/)
})

