const base = process.env.APP_URL || 'http://127.0.0.1:3000';

const healthResponse = await fetch(base + '/api/health');
const health = await healthResponse.json();

if (!healthResponse.ok || health.database !== 'ok') {
  throw Error('Database unavailable: ' + JSON.stringify(health));
}

const pageResponse = await fetch(base);
const page = await pageResponse.text();

if (!pageResponse.ok || !page.includes('Discover restaurants')) {
  throw Error('Discovery page missing');
}

// Create a fresh evaluation user and bearer token.
const tokenResponse = await fetch(base + '/api/eval/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    diet: 'nonveg',
    allergens: [],
    city: 'Hyderabad',
    budget: 500
  })
});

const tokenBody = await tokenResponse.json();

if (!tokenResponse.ok || !tokenBody.token) {
  throw Error('Evaluation token creation failed: ' + JSON.stringify(tokenBody));
}

const headers = {
  'Content-Type': 'application/json',
  'Accept': 'application/json, text/event-stream',
  'Authorization': 'Bearer ' + tokenBody.token
};

async function rpc(body) {
  const response = await fetch(base + '/mcp', {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });

  const text = await response.text();

  if (!response.ok) {
    throw Error(response.status + ' ' + text);
  }

  return JSON.parse(text);
}

const init = await rpc({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'local-smoke', version: '1' }
  }
});

if (!init.result?.serverInfo) {
  throw Error('MCP initialization failed');
}

const list = await rpc({
  jsonrpc: '2.0',
  id: 2,
  method: 'tools/list',
  params: {}
});

if (list.result?.tools?.length !== 8) {
  throw Error('Expected eight MCP tools');
}

const menu = await rpc({
  jsonrpc: '2.0',
  id: 3,
  method: 'tools/call',
  params: {
    name: 'get_menu',
    arguments: { restaurantId: 'R001' }
  }
});

if (
  menu.result?.isError ||
  !menu.result?.structuredContent?.result?.length
) {
  throw Error('Authenticated menu call failed');
}

console.log('HTTP smoke passed', {
  health,
  authenticated: true,
  evaluationUserId: tokenBody.userId,
  tools: list.result.tools.map(tool => tool.name),
  menuDishes: menu.result.structuredContent.result.length
});
