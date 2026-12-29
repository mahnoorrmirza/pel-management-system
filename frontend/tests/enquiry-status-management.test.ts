import assert from 'node:assert/strict'
import test from 'node:test'
import { createApiClient, type SessionTokenStorage } from '../src/api/apiClient.ts'
import { getStatusTone } from '../src/components/ui/statusTone.ts'

function createMemoryStorage(initialToken: string | null = 'token-123'): SessionTokenStorage {
  let token = initialToken
  return {
    getToken: () => token,
    setToken: (value) => {
      token = value
    },
    clear: () => {
      token = null
    },
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

test('enquiry status API updates, follow-ups, pipeline filters, and summary counts work accurately', async () => {
  const requests: Array<{ url: string; method: string; body: unknown }> = []

  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage('token-123'),
    fetcher: async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      requests.push({ url, method, body })

      if (url.includes('/leads/summary')) {
        return jsonResponse({
          total: 7,
          uncontacted: 1,
          contacted: 1,
          followUpNeeded: 1,
          followUpDue: 1,
          interested: 1,
          qualified: 1,
          closed: 2,
          statusCounts: {
            New: 1,
            Contacted: 1,
            'Follow-up Needed': 1,
            Interested: 1,
            Qualified: 1,
            Converted: 1,
            Lost: 1,
          },
        })
      }

      if (method === 'PATCH' && url.endsWith('/leads/lead-1')) {
        return jsonResponse({ id: 'lead-1', status: (body as { status: string }).status })
      }

      if (method === 'POST' && url.endsWith('/leads/lead-1/follow-ups')) {
        return jsonResponse({ id: 'lead-1', status: (body as { status?: string }).status ?? 'Interested' })
      }

      return jsonResponse({
        data: [],
        pagination: { page: 1, pageSize: 15, total: 0, totalPages: 0 },
      })
    },
  })

  const contacted = await client.updateLead('lead-1', { status: 'Contacted' })
  assert.equal(contacted.status, 'Contacted')
  assert.equal(requests[0].method, 'PATCH')
  assert.deepEqual(requests[0].body, { status: 'Contacted' })

  const followedUp = await client.addLeadFollowUp('lead-1', {
    note: 'Called student',
    status: 'Follow-up Needed',
  })
  assert.equal(followedUp.status, 'Follow-up Needed')
  assert.deepEqual(requests[1].body, {
    note: 'Called student',
    status: 'Follow-up Needed',
  })

  await client.listLeads({ pipeline: 'contacted' })
  assert.equal(requests[2].url, 'https://api.example.test/api/v1/leads?pipeline=contacted')

  await client.listLeads({ pipeline: 'followUpNeeded' })
  assert.equal(requests[3].url, 'https://api.example.test/api/v1/leads?pipeline=followUpNeeded')

  const summary = await client.getLeadsSummary()
  assert.equal(summary.contacted, 1)
  assert.equal(summary.followUpNeeded, 1)
  assert.equal(summary.statusCounts?.Contacted, 1)
  assert.equal(summary.statusCounts?.Interested, 1)
})

test('Contacted, Follow-up Needed, and Interested use distinct status tones', () => {
  assert.equal(getStatusTone('New'), 'info')
  assert.equal(getStatusTone('Contacted'), 'info')
  assert.equal(getStatusTone('Follow-up Needed'), 'warn')
  assert.equal(getStatusTone('Interested'), 'gold')
  assert.equal(getStatusTone('Qualified'), 'ok')
  assert.equal(getStatusTone('Converted'), 'ok')
  assert.equal(getStatusTone('Lost'), 'bad')
})
